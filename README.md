# SAT MathBook – online practice app (school project)

Student accounts, teacher dashboard, built-in Desmos, 22 medium + 22 hard questions per day,
all taken from **MathBook 2.0** and checked to be solvable with Desmos alone.
Free stack: **GitHub Pages** (hosting) + **Supabase** (accounts + database) + **Desmos API**.

## What works today
| Part | Status |
|---|---|
| Day 1 – Expressions (44 questions, MathBook pp. 9–30) | done, answer key verified by code (`tools/verify_day01.py`) |
| Student app: login, day page, questions, Desmos panel, Desmos tip per question, progress | done |
| Teacher dashboard: classes + join codes, per-student solved/missed/not tried, hardest questions, CSV | done |
| Server-side grading; the answer and solution unlock after a correct answer or the 2nd attempt | done and security-tested (`supabase/schema.sql`) |
| Offline demo mode (no Supabase needed, data only in your browser) | done |
| Days 2–21 | content pipeline ready, questions still to be added |

## 1. Try it locally (2 minutes, no accounts needed)
```bash
python3 -m http.server 8000     # run inside this folder
# open http://localhost:8000
```
Demo mode is on while `SUPABASE_URL` in `js/config.js` is empty. Teacher code in demo mode: `TEACHER-DEMO`.
Teacher → "Load sample class" fills the dashboard with 12 fake students.

## 2. Go online for real (about 20 minutes, all free)

### A. Supabase (accounts + database)
1. https://supabase.com → New project (free). Pick a region close to your students.
2. **Authentication → Providers → Email**: turn **"Confirm email" OFF** (students log in with usernames, no email is sent).
3. **SQL Editor** → paste all of `supabase/schema.sql` → Run. Then paste `supabase/seed_day01.sql` → Run.
4. Set your secret teacher code (only teachers who know it can register as teachers):
   ```sql
   update public.app_settings set value = 'PICK-A-LONG-SECRET' where key = 'teacher_code';
   ```
5. **Project Settings → API**: copy the *Project URL* and the *anon public* key into `js/config.js`.
   (The anon key is meant to be public. The database rules protect the data.)

### B. Desmos key
Get a free key at https://www.desmos.com/my-api and put it in `DESMOS_API_KEY` (`js/config.js`).
The key in the file is Desmos' public demo key – OK for testing only.

### C. GitHub Pages (hosting)
1. Create a GitHub repo, upload **all files in this folder**.
2. Repo → Settings → Pages → Deploy from branch → `main` / `(root)`. Your site: `https://<user>.github.io/<repo>/`.
3. Repo → Settings → Secrets → Actions: add `SUPABASE_URL` and `SUPABASE_ANON_KEY` so `.github/workflows/keepalive.yml`
   pings the database twice a week (free Supabase projects pause after 7 days without activity).

### D. First use
Teacher signs up (role Teacher + secret teacher code) → creates a class → gives the 6-letter class code to students →
students sign up with that code. The teacher sees progress live.

## Why Supabase, not Firebase
* **Firebase Spark** caps *daily* reads (about 50,000) and writes (20,000). A teacher dashboard that reads every student's
  progress burns reads fast, and when the cap is hit the app stops until the next day.
* **Supabase Free**: 500 MB database, unlimited API requests, 50,000 monthly users. This app stores one compact row per
  student per question (~1,000 rows per student for all 21 days), so 500 students ≈ 60 MB.
* Postgres makes teacher reports (solved/missed per student, hardest questions) simple SQL, and row-level security keeps
  students from seeing each other's data.
* Free-plan limits to know: no automatic backups (use the teacher **Export CSV** regularly) and the 7-day pause (handled by keep-alive).

## Adding a new day
1. Copy `content/day01.py` → `content/day02.py`, replace `DAY`, `MEDIUM`, `HARD` (22 each, with answer, Desmos tip, solution).
2. `python3 tools/build_content.py 2` → creates `data/day02.js`, `data/day02.answers.js`, `supabase/seed_day02.sql`.
3. Add `<script src="data/day02.js"></script>` to `index.html`. For the demo answer key also add day 2 to `js/api-demo.js`.
4. Run `supabase/seed_day02.sql` in Supabase. Commit and push.

## Important notes
* **Content rights.** Questions come from *MathBook 2.0 by @satashkent*, which compiles College Board real exam questions
  and says it is not affiliated with College Board. Before a school-wide launch, ask the MathBook authors for permission
  and check College Board's terms. Keep the app private to your school (no public marketing) until that is settled.
* **Student privacy.** Use usernames instead of real emails for minors and ask your school which data rules apply.
* **Transcription.** Questions were rebuilt from a text export of the PDF (figures were not exported). Have a teacher
  solve all 44 once in Desmos before launch to catch any typo.
