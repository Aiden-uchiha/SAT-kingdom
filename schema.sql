-- =====================================================================
-- SAT MathBook - Supabase schema (run ONCE in Supabase > SQL Editor)
-- Safe to re-run: uses IF NOT EXISTS / CREATE OR REPLACE where possible.
-- Security model:
--   * Students can only read/write their OWN progress.
--   * Teachers can only read progress of students in THEIR classes.
--   * The answer key is NOT readable by anyone through the API; grading
--     happens inside submit_answer() on the server.
--   * Roles cannot be self-assigned: register_profile() checks a secret
--     teacher code (students need a class join code).
-- =====================================================================

-- ---------- tables ----------
create table if not exists public.app_settings (
  key text primary key,
  value text not null
);
insert into public.app_settings(key, value)
values ('teacher_code', 'CHANGE-ME-TEACHER-CODE')
on conflict (key) do nothing;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 80),
  role text not null check (role in ('student','teacher')),
  class_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  join_code text not null unique default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)),
  created_at timestamptz not null default now()
);

do $$ begin
  alter table public.profiles
    add constraint profiles_class_fk foreign key (class_id)
    references public.classes(id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.answer_key (
  question_id text primary key,
  day int not null,
  lvl text not null check (lvl in ('medium','hard')),
  qtype text not null check (qtype in ('mc','grid')),
  answer text not null,
  accepted text[] not null default '{}',
  solution text
);

-- One compact row per (student, question): ~1,000 rows per student for a whole
-- 24-day course, so 500 students stay far below the 500 MB free limit.
create table if not exists public.progress (
  student_id uuid not null references public.profiles(id) on delete cascade,
  question_id text not null references public.answer_key(question_id) on delete cascade,
  day int not null,
  lvl text not null,
  correct boolean not null default false,      -- solved at least once
  first_try boolean not null default false,    -- correct on the very first attempt
  tries int not null default 0,
  last_answer text,
  secs int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (student_id, question_id)
);
create index if not exists progress_question_idx on public.progress(question_id);
create index if not exists profiles_class_idx on public.profiles(class_id);

-- ---------- row level security ----------
alter table public.app_settings enable row level security;   -- no policies = nobody via API
alter table public.answer_key   enable row level security;   -- no policies = nobody via API
alter table public.profiles     enable row level security;
alter table public.classes      enable row level security;
alter table public.progress     enable row level security;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_teacher_of(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles s
    join public.classes c on c.id = s.class_id
    where s.id = p_student and c.teacher_id = auth.uid());
$$;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select using (id = auth.uid());
drop policy if exists profiles_teacher_reads_students on public.profiles;
create policy profiles_teacher_reads_students on public.profiles for select using (public.is_teacher_of(id));

drop policy if exists classes_teacher_select on public.classes;
create policy classes_teacher_select on public.classes for select using (teacher_id = auth.uid());
drop policy if exists classes_teacher_insert on public.classes;
create policy classes_teacher_insert on public.classes for insert
  with check (teacher_id = auth.uid() and public.my_role() = 'teacher');
drop policy if exists classes_teacher_update on public.classes;
create policy classes_teacher_update on public.classes for update using (teacher_id = auth.uid());
drop policy if exists classes_teacher_delete on public.classes;
create policy classes_teacher_delete on public.classes for delete using (teacher_id = auth.uid());

drop policy if exists progress_self on public.progress;
create policy progress_self on public.progress for select using (student_id = auth.uid());
drop policy if exists progress_teacher on public.progress;
create policy progress_teacher on public.progress for select using (public.is_teacher_of(student_id));
-- no insert/update/delete policies: writes happen only inside submit_answer()

-- ---------- helper: parse "12", "-3.5", "7/8" ----------
create or replace function public.parse_num(t text) returns numeric
language plpgsql immutable as $$
declare s text := regexp_replace(coalesce(t,''), '\s', '', 'g');
begin
  if s ~ '^-?\d+(\.\d+)?$' then return s::numeric;
  elsif s ~ '^-?\.\d+$' then return s::numeric;
  elsif s ~ '^-?\d+/\d+$' then
    if split_part(s,'/',2)::numeric = 0 then return null; end if;
    return split_part(s,'/',1)::numeric / split_part(s,'/',2)::numeric;
  end if;
  return null;
end $$;

-- ---------- sign-up ----------
create or replace function public.register_profile(p_name text, p_role text, p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_class uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from profiles where id = v_uid) then raise exception 'Profile already exists'; end if;
  if p_role = 'teacher' then
    if p_code is distinct from (select value from app_settings where key = 'teacher_code') then
      raise exception 'Wrong teacher code';
    end if;
    insert into profiles(id, full_name, role) values (v_uid, trim(p_name), 'teacher');
  elsif p_role = 'student' then
    select id into v_class from classes where join_code = upper(trim(p_code));
    if v_class is null then raise exception 'Class code not found. Ask your teacher.'; end if;
    insert into profiles(id, full_name, role, class_id) values (v_uid, trim(p_name), 'student', v_class);
  else
    raise exception 'Bad role';
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.my_class() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', c.id, 'name', c.name)
  from profiles p join classes c on c.id = p.class_id where p.id = auth.uid();
$$;

-- ---------- grading (server side) ----------
create or replace function public.submit_answer(p_qid text, p_answer text, p_secs int default 0)
returns json language plpgsql security definer set search_path = public as $$
declare k answer_key%rowtype; ok boolean := false; a text; n numeric; m numeric; v_secs int; v_tries int;
begin
  if (select role from profiles where id = auth.uid()) is distinct from 'student' then
    raise exception 'Only students can submit answers';
  end if;
  select * into k from answer_key where question_id = p_qid;
  if not found then raise exception 'Unknown question'; end if;
  a := lower(regexp_replace(coalesce(p_answer,''), '\s', '', 'g'));
  if a = '' then raise exception 'Empty answer'; end if;
  if k.qtype = 'mc' then
    ok := upper(a) = upper(k.answer);
  else
    ok := a = any (select lower(regexp_replace(x, '\s', '', 'g')) from unnest(k.accepted || k.answer) x);
    if not ok then
      n := parse_num(a); m := parse_num(k.answer);
      ok := n is not null and m is not null and abs(n - m) < 0.0001;
    end if;
  end if;
  v_secs := greatest(0, least(coalesce(p_secs,0), 3600));
  insert into progress(student_id, question_id, day, lvl, correct, first_try, tries, last_answer, secs)
  values (auth.uid(), k.question_id, k.day, k.lvl, ok, ok, 1, left(p_answer, 40), v_secs)
  on conflict (student_id, question_id) do update
    set correct = progress.correct or ok,
        tries = progress.tries + 1,
        last_answer = left(p_answer, 40),
        secs = progress.secs + v_secs,
        updated_at = now()
  returning tries into v_tries;
  -- the answer and solution are only sent back once solved, or after the 2nd attempt
  if ok or v_tries >= 2 then
    return json_build_object('correct', ok, 'answer', k.answer, 'solution', k.solution);
  end if;
  return json_build_object('correct', false, 'answer', null, 'solution', null);
end $$;

-- ---------- teacher reports (all check that the caller owns the class) ----------
create or replace function public.class_overview(p_class uuid)
returns table(student_id uuid, full_name text, solved int, solved_medium int, solved_hard int,
              missed int, first_try int, tried int, last_active timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.full_name,
         count(p.question_id) filter (where p.correct)::int,
         count(p.question_id) filter (where p.correct and p.lvl = 'medium')::int,
         count(p.question_id) filter (where p.correct and p.lvl = 'hard')::int,
         count(p.question_id) filter (where not p.correct)::int,
         count(p.question_id) filter (where p.first_try)::int,
         count(p.question_id)::int,
         max(p.updated_at)
  from profiles s
  left join progress p on p.student_id = s.id
  where s.class_id = p_class and s.role = 'student'
    and exists (select 1 from classes c where c.id = p_class and c.teacher_id = auth.uid())
  group by s.id, s.full_name
  order by s.full_name;
$$;

create or replace function public.class_question_stats(p_class uuid, p_day int)
returns table(question_id text, lvl text, tried int, solved int, first_try int, avg_tries numeric)
language sql stable security definer set search_path = public as $$
  select k.question_id, k.lvl,
         count(p.student_id)::int,
         count(p.student_id) filter (where p.correct)::int,
         count(p.student_id) filter (where p.first_try)::int,
         round(avg(p.tries), 2)
  from answer_key k
  left join progress p on p.question_id = k.question_id
       and p.student_id in (select id from profiles where class_id = p_class)
  where k.day = p_day
    and exists (select 1 from classes c where c.id = p_class and c.teacher_id = auth.uid())
  group by k.question_id, k.lvl
  order by k.question_id;
$$;

-- tiny public function used by the keep-alive job (prevents free-tier pausing)
create or replace function public.ping() returns int language sql stable as $$ select 1; $$;

-- ---------- permissions ----------
revoke all on function public.register_profile(text,text,text) from public, anon;
revoke all on function public.my_class() from public, anon;
revoke all on function public.submit_answer(text,text,int) from public, anon;
revoke all on function public.class_overview(uuid) from public, anon;
revoke all on function public.class_question_stats(uuid,int) from public, anon;
grant execute on function public.register_profile(text,text,text) to authenticated;
grant execute on function public.my_class() to authenticated;
grant execute on function public.submit_answer(text,text,int) to authenticated;
grant execute on function public.class_overview(uuid) to authenticated;
grant execute on function public.class_question_stats(uuid,int) to authenticated;
grant execute on function public.ping() to anon, authenticated;
