/* Real mode: Supabase auth + Postgres. Grading and permissions are enforced by the database. */
(function () {
  const C = window.MB_CONFIG;
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) return;
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const toEmail = id => { id = String(id).trim().toLowerCase();
    return id.includes('@') ? id : id.replace(/[^a-z0-9._-]/g, '') + '@' + C.STUDENT_EMAIL_DOMAIN; };
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  async function all(builder) { // read past PostgREST's 1000-row page limit
    let out = [], from = 0;
    for (;;) { const rows = must(await builder().range(from, from + 999)); out = out.concat(rows); if (rows.length < 1000) return out; from += 1000; }
  }
  window.API = {
    mode: 'supabase',
    async session() {
      const { data: { session } } = await sb.auth.getSession(); if (!session) return null;
      const p = must(await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle());
      return p ? { id: p.id, ...p } : null;
    },
    async signUp({ id, password, name, role, code }) {
      let { data, error } = await sb.auth.signUp({ email: toEmail(id), password });
      if (error && /already/i.test(error.message)) { // half-finished earlier sign-up: just sign in and finish
        ({ data, error } = await sb.auth.signInWithPassword({ email: toEmail(id), password }));
      }
      if (error) throw new Error(error.message);
      if (!data.session) throw new Error('Email confirmation is still ON in Supabase. Turn it off: Authentication > Providers > Email > "Confirm email".');
      const { data: have } = await sb.from('profiles').select('id').eq('id', data.user.id).maybeSingle();
      if (!have) { const r = await sb.rpc('register_profile', { p_name: name, p_role: role, p_code: code });
        if (r.error) { await sb.auth.signOut(); throw new Error(r.error.message); } }
    },
    async signIn(id, password) {
      const { error } = await sb.auth.signInWithPassword({ email: toEmail(id), password });
      if (error) throw new Error(/invalid/i.test(error.message) ? 'Wrong username or password.' : error.message);
    },
    async signOut() { await sb.auth.signOut(); },
    async myClass() { return must(await sb.rpc('my_class')); },
    async myProgress(uid) {
      const rows = await all(() => sb.from('progress').select('question_id,correct,first_try,tries').eq('student_id', uid).order('question_id'));
      const m = {}; rows.forEach(r => m[r.question_id] = { correct: r.correct, first_try: r.first_try, tries: r.tries }); return m;
    },
    async submit(qid, answer, secs) { return must(await sb.rpc('submit_answer', { p_qid: qid, p_answer: String(answer), p_secs: secs })); },
    // ---- teacher ----
    async myClasses(uid) { return must(await sb.from('classes').select('*').eq('teacher_id', uid).order('created_at')); },
    async createClass(uid, name) { return must(await sb.from('classes').insert({ name, teacher_id: uid }).select().single()); },
    async classOverview(cid) { return must(await sb.rpc('class_overview', { p_class: cid })); },
    async classQuestionStats(cid, day) { return must(await sb.rpc('class_question_stats', { p_class: cid, p_day: day })); },
    async studentProgress(sid) {
      return await all(() => sb.from('progress').select('question_id,correct,first_try,tries,last_answer,secs,updated_at').eq('student_id', sid).order('question_id'));
    },
    async studentInfo(sid) { return must(await sb.from('profiles').select('id,full_name').eq('id', sid).single()); }
  };
})();
