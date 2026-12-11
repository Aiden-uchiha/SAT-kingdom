/* OFFLINE DEMO MODE (used only when SUPABASE_URL is empty). Everything stays in this browser's localStorage.
   It exists so you can try the whole app before connecting Supabase. Never use it with real students. */
(function () {
  const C = window.MB_CONFIG;
  if (C.SUPABASE_URL && C.SUPABASE_ANON_KEY) return;
  const KEY = 'mb_demo_v1', TEACHER_CODE = 'TEACHER-DEMO';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { users: {}, classes: [], progress: {}, me: null }; } catch (e) { return { users: {}, classes: [], progress: {}, me: null }; } };
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));
  const uid = () => 'u' + Math.random().toString(36).slice(2, 10);
  const norm = s => String(s).trim().toLowerCase();
  let answersReady = null;
  function answers() { // answer key is only loaded in demo mode
    if (answersReady) return answersReady;
    answersReady = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'data/day01.answers.js'; s.onload = () => res(window.MB_ANSWERS); s.onerror = () => rej(new Error('Missing data/day01.answers.js (run tools/build_content.py)')); document.head.appendChild(s); });
    return answersReady;
  }
  function num(t) { t = String(t).replace(/\s/g, ''); if (/^-?\d*\.?\d+$/.test(t)) return parseFloat(t); const m = t.match(/^(-?\d+)\/(\d+)$/); return m && +m[2] ? +m[1] / +m[2] : null; }
  function grade(k, a) {
    a = String(a).replace(/\s/g, '').toLowerCase();
    if (k.type === 'mc') return a.toUpperCase() === k.a;
    if ([k.a, ...k.acc].some(x => x.toLowerCase() === a)) return true;
    const n = num(a), m = num(k.a); return n !== null && m !== null && Math.abs(n - m) < 1e-4;
  }
  function record(d, sid, qid, k, ok, secs) {
    const p = (d.progress[sid] = d.progress[sid] || {}); const r = p[qid];
    p[qid] = r ? { ...r, correct: r.correct || ok, tries: r.tries + 1, secs: r.secs + secs, updated_at: new Date().toISOString() }
               : { correct: ok, first_try: ok, tries: 1, secs, lvl: k.lvl, day: +qid.slice(1, 3), updated_at: new Date().toISOString() };
  }
  window.API = {
    mode: 'demo',
    async session() { const d = load(); const u = d.users[d.me]; return u ? { id: u.id, full_name: u.name, role: u.role, class_id: u.classId } : null; },
    async signUp({ id, password, name, role, code }) {
      const d = load(); const un = norm(id); if (Object.values(d.users).some(u => u.un === un)) throw new Error('That username is already taken.');
      let classId = null;
      if (role === 'teacher') { if (code !== TEACHER_CODE) throw new Error('Wrong teacher code. In demo mode it is ' + TEACHER_CODE); }
      else { const c = d.classes.find(c => c.join_code === String(code).trim().toUpperCase()); if (!c) throw new Error('Class code not found. Teacher must create a class first.'); classId = c.id; }
      const u = { id: uid(), un, pw: password, name: name.trim(), role, classId }; d.users[u.id] = u; d.me = u.id; save(d);
    },
    async signIn(id, password) { const d = load(); const u = Object.values(d.users).find(u => u.un === norm(id) && u.pw === password); if (!u) throw new Error('Wrong username or password.'); d.me = u.id; save(d); },
    async signOut() { const d = load(); d.me = null; save(d); },
    async myClass() { const d = load(); const u = d.users[d.me]; const c = d.classes.find(c => c.id === u.classId); return c ? { id: c.id, name: c.name } : null; },
    async myProgress(id) { return load().progress[id] || {}; },
    async submit(qid, answer, secs) {
      const K = await answers(); const k = K[qid]; if (!k) throw new Error('Unknown question');
      const d = load(); const ok = grade(k, answer); record(d, d.me, qid, k, ok, secs || 0); const tries = d.progress[d.me][qid].tries; save(d);
      return ok || tries >= 2 ? { correct: ok, answer: k.a, solution: k.sol } : { correct: false, answer: null, solution: null };
    },
    async myClasses(id) { return load().classes.filter(c => c.teacher_id === id); },
    async createClass(id, name) { const d = load(); const c = { id: uid(), name, teacher_id: id, join_code: Math.random().toString(36).slice(2, 8).toUpperCase() }; d.classes.push(c); save(d); return c; },
    async classOverview(cid) {
      const d = load(); return Object.values(d.users).filter(u => u.role === 'student' && u.classId === cid).map(u => {
        const P = Object.values(d.progress[u.id] || {}); const last = P.map(p => p.updated_at).sort().pop() || null;
        return { student_id: u.id, full_name: u.name, solved: P.filter(p => p.correct).length, solved_medium: P.filter(p => p.correct && p.lvl === 'medium').length,
          solved_hard: P.filter(p => p.correct && p.lvl === 'hard').length, missed: P.filter(p => !p.correct).length, first_try: P.filter(p => p.first_try).length, tried: P.length, last_active: last }; })
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
    },
    async classQuestionStats(cid, day) {
      const d = load(); const ids = Object.values(d.users).filter(u => u.classId === cid).map(u => u.id); const out = [];
      (MB_DAYS[day] ? MB_DAYS[day].questions : []).forEach(q => { const rows = ids.map(i => (d.progress[i] || {})[q.id]).filter(Boolean);
        out.push({ question_id: q.id, lvl: q.lvl, tried: rows.length, solved: rows.filter(r => r.correct).length, first_try: rows.filter(r => r.first_try).length,
          avg_tries: rows.length ? rows.reduce((s, r) => s + r.tries, 0) / rows.length : 0 }); });
      return out;
    },
    async studentProgress(sid) { const p = load().progress[sid] || {}; return Object.entries(p).map(([question_id, r]) => ({ question_id, ...r })); },
    async studentInfo(sid) { const u = load().users[sid]; return { id: sid, full_name: u.name }; },
    // demo only: fills a class with fake students so the teacher dashboard can be previewed
    async loadSampleClass(teacherId) {
      const d = load(); const c = { id: uid(), name: 'Sample class 11A', teacher_id: teacherId, join_code: 'SAMPLE' }; d.classes.push(c);
      const names = ['Aziza Karimova', 'Bekzod Tursunov', 'Dilnoza Yusupova', 'Jasur Rahimov', 'Madina Aliyeva', 'Otabek Nazarov', 'Sevara Ismoilova', 'Timur Abdullayev', 'Zarina Qodirova', 'Sardor Mirzayev', 'Nilufar Hasanova', 'Javlon Saidov'];
      const K = await answers(); const qs = MB_DAYS[1].questions;
      names.forEach((n, i) => { const s = { id: uid(), un: 'sample' + i, pw: 'x', name: n, role: 'student', classId: c.id }; d.users[s.id] = s;
        const skill = 0.35 + Math.random() * 0.6, done = Math.floor(qs.length * (0.25 + Math.random() * 0.75));
        qs.slice(0, done).forEach(q => { const hardPenalty = q.lvl === 'hard' ? 0.25 : 0; const ok1 = Math.random() < skill - hardPenalty;
          record(d, s.id, q.id, K[q.id], ok1, 40 + Math.floor(Math.random() * 120));
          if (!ok1 && Math.random() < skill) record(d, s.id, q.id, K[q.id], true, 30); }); });
      save(d); return c;
    }
  };
})();
