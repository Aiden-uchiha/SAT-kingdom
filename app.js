/* SAT MathBook - single-page app (no build step). Hash routes:
   #/login  #/home  #/day/1  #/day/1/q/d01-m03  #/teacher  #/teacher/class/<id>  #/teacher/class/<id>/student/<id> */
(function () {
  'use strict';
  const C = window.MB_CONFIG, API = window.API;
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app'), topbar = $('#topbar');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const days = () => Object.values(window.MB_DAYS || {}).sort((a, b) => a.day - b.day);
  const allQs = () => days().flatMap(d => d.questions);
  const qById = id => allQs().find(q => q.id === id);
  let me = null, progress = {}, myClass = null, token = 0;

  /* ---------- helpers ---------- */
  function math(node) {
    if (window.renderMathInElement) renderMathInElement(node || app, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false });
  }
  function show(html) { app.innerHTML = html; math(app); window.scrollTo(0, 0); }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
  const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const qState = qid => { const p = progress[qid]; return !p ? '' : p.correct ? (p.first_try ? 'ok ft' : 'ok') : 'bad'; };
  function ago(t) { if (!t) return '—'; const s = (Date.now() - new Date(t)) / 1000; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }
  const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${v}%"></i></div>`;

  function renderTop() {
    topbar.innerHTML = `<a href="#/">📐 ${esc(C.APP_NAME)}</a><div class="who">` +
      (me ? `<span>${esc(me.full_name)} · ${me.role}</span><button class="mini alt" id="logout">Log out</button>` : '') +
      (API.mode === 'demo' ? '<span class="pill y">DEMO MODE</span>' : '') + '</div>';
    const lo = $('#logout'); if (lo) lo.onclick = async () => { await API.signOut(); me = null; progress = {}; renderTop(); go('/login'); };
  }

  /* ---------- Desmos ---------- */
  const dm = { calc: null, loading: null, states: {}, current: null };
  function loadDesmos() {
    if (dm.calc) return Promise.resolve(dm.calc);
    if (dm.loading) return dm.loading;
    dm.loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://www.desmos.com/api/v1.12/calculator.js?apiKey=' + encodeURIComponent(C.DESMOS_API_KEY);
      s.onload = () => { $('#dmHost').innerHTML = ''; dm.calc = Desmos.GraphingCalculator($('#dmHost'), { keypad: true, expressions: true, settingsMenu: true, zoomButtons: true, expressionsTopbar: true }); res(dm.calc); };
      s.onerror = () => { dm.loading = null; rej(new Error('Desmos could not load. Check the internet connection, or open desmos.com/calculator in another tab.')); };
      document.head.appendChild(s);
    });
    return dm.loading;
  }
  function setDesmos(open) {
    document.body.classList.toggle('dm-open', open);
    $('#dmFab').hidden = open || !document.body.classList.contains('q-page');
    if (open) loadDesmos().then(c => { c.resize(); if (dm.current && dm.states[dm.current]) c.setState(dm.states[dm.current]); }).catch(e => { $('#dmHost').innerHTML = `<p class="err" style="margin:12px">${esc(e.message)}</p>`; });
  }
  function desmosForQuestion(qid) {
    saveDesmosState();
    dm.current = qid;
    document.body.classList.add('q-page');
    if (dm.calc) { if (dm.states[qid]) dm.calc.setState(dm.states[qid]); else dm.calc.setBlank(); }
    const wide = matchMedia('(min-width:1000px)').matches;
    setDesmos(wide || document.body.classList.contains('dm-open'));
  }
  function saveDesmosState() { if (dm.calc && dm.current) dm.states[dm.current] = dm.calc.getState(); }
  function leaveQuestion() { saveDesmosState(); dm.current = null; document.body.classList.remove('q-page', 'dm-open'); $('#dmFab').hidden = true; }
  $('#dmFab').onclick = () => setDesmos(true);
  $('#dmClose').onclick = () => setDesmos(false);
  $('#dmClear').onclick = () => { if (dm.calc) { dm.calc.setBlank(); if (dm.current) delete dm.states[dm.current]; } };

  /* ---------- auth ---------- */
  function viewLogin(mode = 'login') {
    const su = mode === 'signup';
    show(`<div class="card" style="max-width:440px;margin:30px auto">
      <h1>${su ? 'Create account' : 'Welcome back'}</h1><p class="muted small">SAT Math practice · Desmos only</p>
      <div class="tabs"><button class="${su ? '' : 'on'}" id="tLogin">Log in</button><button class="${su ? 'on' : ''}" id="tSign">Sign up</button></div>
      <form id="f" autocomplete="on">
        ${su ? `<label>I am a</label><div class="tabs"><button type="button" class="on" data-role="student">Student</button><button type="button" data-role="teacher">Teacher</button></div>
        <label>Full name</label><input id="name" required minlength="2" maxlength="80" autocomplete="name" placeholder="Aziza Karimova">` : ''}
        <label>Username or email</label><input id="uid" required autocomplete="username" autocapitalize="none" placeholder="aziza.k">
        <label>Password</label><input id="pw" type="password" required minlength="6" autocomplete="${su ? 'new-password' : 'current-password'}">
        ${su ? `<label id="codeLbl">Class code (from your teacher)</label><input id="code" required autocapitalize="characters" placeholder="e.g. 7F3A9C">` : ''}
        <div id="msg"></div><button style="width:100%;margin-top:14px" id="go">${su ? 'Create account' : 'Log in'}</button>
      </form>
      ${API.mode === 'demo' ? `<p class="small muted" style="margin-top:12px">Demo mode: nothing is sent to a server. Teacher code: <b>TEACHER-DEMO</b>. Create a teacher first, make a class, then students join with its code.</p>` : ''}</div>`);
    let role = 'student';
    $('#tLogin').onclick = () => viewLogin('login'); $('#tSign').onclick = () => viewLogin('signup');
    document.querySelectorAll('[data-role]').forEach(b => b.onclick = () => {
      role = b.dataset.role; document.querySelectorAll('[data-role]').forEach(x => x.classList.toggle('on', x === b));
      $('#codeLbl').textContent = role === 'teacher' ? 'Teacher code (from the school admin)' : 'Class code (from your teacher)'; });
    $('#f').onsubmit = async e => {
      e.preventDefault(); const btn = $('#go'), msg = $('#msg'); btn.disabled = true; msg.innerHTML = '';
      try {
        if (su) await API.signUp({ id: $('#uid').value, password: $('#pw').value, name: $('#name').value, role, code: $('#code').value.trim() });
        else await API.signIn($('#uid').value, $('#pw').value);
        await boot();
      } catch (err) { msg.innerHTML = `<div class="err">${esc(err.message)}</div>`; btn.disabled = false; }
    };
  }

  /* ---------- student ---------- */
  async function viewHome() {
    leaveQuestion();
    const total = allQs().length, solved = Object.values(progress).filter(p => p.correct).length;
    const topics = C.TOPICS.map((t, i) => {
      const d = (window.MB_DAYS || {})[i + 1];
      if (!d) return `<div class="card daycard locked"><div class="daynum">${i + 1}</div><div class="grow"><b>${esc(t)}</b><div class="small muted">Coming soon</div></div></div>`;
      const m = d.questions.filter(q => q.lvl === 'medium'), h = d.questions.filter(q => q.lvl === 'hard');
      const sm = m.filter(q => progress[q.id] && progress[q.id].correct).length, sh = h.filter(q => progress[q.id] && progress[q.id].correct).length;
      return `<a class="card daycard" href="#/day/${d.day}"><div class="daynum">${d.day}</div><div class="grow"><b>${esc(d.title)}</b>
        <div class="small muted">Medium ${sm}/${m.length} · Hard ${sh}/${h.length}</div>${bar(pct(sm + sh, m.length + h.length))}</div></a>`;
    }).join('');
    show(`<h1>Hi, ${esc(me.full_name.split(' ')[0])} 👋</h1>
      <p class="muted">${myClass ? 'Class: <b>' + esc(myClass.name) + '</b> · ' : ''}${solved} of ${total} questions solved so far</p>${bar(pct(solved, total))}
      <h2>Your days</h2>${topics}`);
  }

  function viewDay(n) {
    leaveQuestion();
    const d = (window.MB_DAYS || {})[n]; if (!d) return go('/home');
    const tab = sessionStorage.getItem('mb_tab') || 'medium';
    const qs = d.questions.filter(q => q.lvl === tab);
    const cnt = l => { const x = d.questions.filter(q => q.lvl === l); return `${x.filter(q => progress[q.id] && progress[q.id].correct).length}/${x.length}`; };
    const next = qs.find(q => !(progress[q.id] && progress[q.id].correct)) || qs[0];
    show(`<a href="#/home" class="small">← All days</a><h1>Day ${d.day}: ${esc(d.title)}</h1>
      <p class="muted">${esc(d.intro)}</p><p class="small muted">MathBook 2.0 pp. ${esc(d.pages)} · every question can be solved with Desmos alone</p>
      <div class="tabs"><button class="${tab === 'medium' ? 'on' : ''}" data-t="medium">Medium ${cnt('medium')}</button><button class="${tab === 'hard' ? 'on' : ''}" data-t="hard">Hard ${cnt('hard')}</button></div>
      <div class="tiles">${qs.map(q => `<a class="tile ${qState(q.id)}" href="#/day/${n}/q/${q.id}">${q.i}</a>`).join('')}</div>
      <p class="small muted">🟩 solved · 🟥 missed (try again) · gold ring = solved on the first try</p>
      <a class="btn" style="display:inline-block;text-decoration:none;margin-top:8px" href="#/day/${n}/q/${next.id}">${Object.keys(progress).some(k => k.startsWith('d' + String(n).padStart(2, '0') + '-' + tab[0])) ? 'Continue' : 'Start'} ${tab} →</a>`);
    document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { sessionStorage.setItem('mb_tab', b.dataset.t); viewDay(n); });
  }

  function viewQuestion(n, qid) {
    const d = (window.MB_DAYS || {})[n], q = qById(qid); if (!d || !q) return go('/home');
    const list = d.questions.filter(x => x.lvl === q.lvl), idx = list.indexOf(q);
    const prev = list[idx - 1], next = list[idx + 1], letters = 'ABCD';
    let picked = null, startedAt = Date.now(), lastSolution = null, solved = !!(progress[qid] && progress[qid].correct);
    sessionStorage.setItem('mb_tab', q.lvl);
    show(`<div class="row sb"><a href="#/day/${n}" class="small">← Day ${n}</a>
        <span><span class="badge ${q.lvl}">${q.lvl.toUpperCase()} ${q.i}/${list.length}</span> <span class="small muted">Real exam · ${esc(q.exam)} · book #${q.book}</span></span></div>
      <div class="card"><div class="stem">${q.q}</div>
        ${q.type === 'mc' ? q.c.map((c, i) => `<button class="choice" data-i="${i}"><b>${letters[i]}</b><span>${c}</span></button>`).join('')
          : `<label>Your answer</label><input id="grid" inputmode="decimal" autocomplete="off" placeholder="number, fraction (7/8) or decimal" style="max-width:320px">
             <p class="small muted">Type just the number. Fractions like 1/8 and decimals like 0.125 both work.</p>`}
        <div id="fb"></div>
        <div class="row" style="margin-top:12px"><button id="check">Check answer</button><button class="alt" id="tipBtn">💡 Desmos method</button></div>
        <div id="tip" class="tipbox" hidden>${q.tip}</div></div>
      <div class="row sb"><button class="alt" ${prev ? '' : 'disabled'} id="pv">← Previous</button><button class="alt" ${next ? '' : 'disabled'} id="nx">Next →</button></div>`);
    desmosForQuestion(qid);
    $('#tipBtn').onclick = () => { $('#tip').hidden = !$('#tip').hidden; };
    $('#pv').onclick = () => prev && go(`/day/${n}/q/${prev.id}`);
    $('#nx').onclick = () => next && go(`/day/${n}/q/${next.id}`);
    const choices = [...document.querySelectorAll('.choice')];
    choices.forEach(b => b.onclick = () => { if (solved) return; picked = +b.dataset.i; choices.forEach(x => x.classList.toggle('sel', x === b)); });
    const fb = $('#fb');
    function showFeedback(r, reveal) {
      fb.innerHTML = r.correct ? `<div class="fb ok"><b>✅ Correct!</b><p style="margin-top:6px"><b>Solution.</b> ${r.solution}</p></div>`
        : r.solution == null ? `<div class="fb bad"><b>❌ Not quite.</b> Use the Desmos method and try again. The solution unlocks after your 2nd try.</div>`
        : reveal ? `<div class="fb bad"><b>❌ Not yet.</b> The answer is <b>${q.type === 'mc' ? r.answer + ') ' + q.c[letters.indexOf(r.answer)] : esc(r.answer)}</b><p style="margin-top:6px"><b>Solution.</b> ${r.solution}</p></div>`
        : `<div class="fb bad"><b>❌ Not quite.</b> Try the Desmos method, then check again. <button class="mini alt" id="rev">Show solution</button></div>`;
      math(fb); const rev = $('#rev'); if (rev) rev.onclick = () => showFeedback(r, true);
    }
    $('#check').onclick = async () => {
      if (solved) return toast('Already solved ✔ Use Next →');
      const ans = q.type === 'mc' ? (picked === null ? '' : letters[picked]) : $('#grid').value.trim();
      if (!ans) return toast(q.type === 'mc' ? 'Pick A, B, C or D first' : 'Type your answer first');
      const btn = $('#check'); btn.disabled = true;
      try {
        const secs = Math.round((Date.now() - startedAt) / 1000); startedAt = Date.now();
        const r = await API.submit(qid, ans, secs); lastSolution = r;
        const old = progress[qid]; progress[qid] = old ? { ...old, correct: old.correct || r.correct, tries: old.tries + 1 } : { correct: r.correct, first_try: r.correct, tries: 1 };
        if (q.type === 'mc') choices.forEach((b, i) => { b.classList.toggle('right', r.correct && i === picked); b.classList.toggle('wrong', !r.correct && i === picked); });
        if (r.correct) { solved = true; toast('Correct! 🎉'); }
        showFeedback(r, false);
      } catch (e) { fb.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
      btn.disabled = false;
    };
    if (solved && q.type === 'mc') fb.innerHTML = '<div class="fb ok">✅ You already solved this one.</div>';
  }

  /* ---------- teacher ---------- */
  async function viewTeacher() {
    leaveQuestion(); const t = ++token;
    show('<p class="muted center">Loading classes…</p>');
    const classes = await API.myClasses(me.id); if (t !== token) return;
    show(`<h1>Your classes</h1>
      ${classes.map(c => `<a class="card daycard" href="#/teacher/class/${c.id}"><div class="daynum">👥</div><div class="grow"><b>${esc(c.name)}</b>
         <div class="small muted">Join code for students: <b style="font-size:1.1rem;letter-spacing:2px">${esc(c.join_code)}</b></div></div></a>`).join('') || '<p class="muted">No class yet. Create one and give its code to your students.</p>'}
      <div class="card"><h3>Create a class</h3><form id="cf" class="row" style="margin-top:8px"><input id="cn" class="grow" required maxlength="80" placeholder="e.g. 11A SAT Math"><button>Create</button></form></div>
      ${API.mode === 'demo' ? '<button class="alt" id="sample">Load sample class with 12 fake students</button>' : ''}`);
    $('#cf').onsubmit = async e => { e.preventDefault(); try { const c = await API.createClass(me.id, $('#cn').value.trim()); toast('Class created. Code: ' + c.join_code); viewTeacher(); } catch (err) { toast(err.message); } };
    const s = $('#sample'); if (s) s.onclick = async () => { await API.loadSampleClass(me.id); viewTeacher(); };
  }

  let sortKey = 'full_name', sortDir = 1;
  async function viewClass(cid) {
    leaveQuestion(); const t = ++token;
    show('<p class="muted center">Loading report…</p>');
    const classes = await API.myClasses(me.id); const cls = classes.find(c => c.id === cid);
    if (!cls) return go('/teacher');
    const rows = await API.classOverview(cid); if (t !== token) return;
    const D = days(), total = allQs().length, totM = allQs().filter(q => q.lvl === 'medium').length, totH = total - totM;
    const qstats = (await Promise.all(D.map(d => API.classQuestionStats(cid, d.day)))).flat(); if (t !== token) return;
    const n = rows.length, active = rows.filter(r => r.tried > 0).length;
    const avgSolved = n ? rows.reduce((s, r) => s + r.solved, 0) / n : 0;
    const triedAll = rows.reduce((s, r) => s + r.tried, 0), ftAll = rows.reduce((s, r) => s + r.first_try, 0);
    const sorted = [...rows].sort((a, b) => (typeof a[sortKey] === 'string' ? a[sortKey].localeCompare(b[sortKey]) : ((a[sortKey] || 0) > (b[sortKey] || 0) ? 1 : -1)) * sortDir);
    const hardest = qstats.filter(s => s.tried >= Math.min(3, n)).map(s => ({ ...s, rate: pct(s.first_try, s.tried) })).sort((a, b) => a.rate - b.rate).slice(0, 8);
    const head = (k, l) => `<th data-k="${k}">${l}${sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    show(`<a href="#/teacher" class="small">← Classes</a>
      <div class="row sb"><h1>${esc(cls.name)}</h1><span class="card" style="margin:0;padding:6px 14px">Join code <b style="letter-spacing:2px">${esc(cls.join_code)}</b></span></div>
      <div class="stats">
        <div class="card stat"><b>${n}</b><span class="small muted">students</span></div>
        <div class="card stat"><b>${active}</b><span class="small muted">started</span></div>
        <div class="card stat"><b>${avgSolved.toFixed(1)}</b><span class="small muted">avg solved / ${total}</span></div>
        <div class="card stat"><b>${pct(ftAll, triedAll)}%</b><span class="small muted">first-try accuracy</span></div></div>
      <div class="card"><div class="row sb"><h3>Students</h3><button class="mini alt" id="csv">⬇ Export CSV</button></div>
        <div class="tw"><table><thead><tr>${head('full_name', 'Student')}${head('solved', 'Solved')}${head('solved_medium', 'Med')}${head('solved_hard', 'Hard')}${head('missed', 'Missed')}${head('tried', 'Not tried')}${head('first_try', '1st-try')}${head('last_active', 'Last active')}</tr></thead>
        <tbody>${sorted.map(r => `<tr><td><a href="#/teacher/class/${cid}/student/${r.student_id}">${esc(r.full_name)}</a></td>
          <td><b>${r.solved}</b>/${total}</td><td>${r.solved_medium}/${totM}</td><td>${r.solved_hard}/${totH}</td>
          <td>${r.missed ? `<span class="pill r">${r.missed}</span>` : '0'}</td><td>${total - r.tried}</td><td>${pct(r.first_try, r.tried)}%</td><td>${ago(r.last_active)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">No students yet. Share the join code above.</td></tr>'}</tbody></table></div></div>
      <div class="card"><h3>Hardest questions for this class</h3><p class="small muted">Lowest first-try success (at least ${Math.min(3, n)} students tried)</p>
        ${hardest.map(s => { const q = qById(s.question_id); return `<div class="row" style="margin:8px 0"><span class="badge ${s.lvl}">${s.lvl} ${q ? q.i : ''}</span><span class="grow small">Day ${q ? q.id.slice(1, 3) * 1 : ''} · book #${q ? q.book : ''}</span><span class="pill ${s.rate < 40 ? 'r' : s.rate < 70 ? 'y' : 'g'}">${s.rate}% first try</span><span class="small muted">${s.solved}/${s.tried} solved</span></div>`; }).join('') || '<p class="muted small">Not enough attempts yet.</p>'}</div>`);
    document.querySelectorAll('th[data-k]').forEach(h => h.onclick = () => { sortDir = sortKey === h.dataset.k ? -sortDir : 1; sortKey = h.dataset.k; viewClass(cid); });
    $('#csv').onclick = () => {
      const lines = [['Student', 'Solved', 'Solved medium', 'Solved hard', 'Missed', 'Not tried', 'First-try %', 'Last active'].join(',')].concat(
        rows.map(r => [`"${r.full_name.replace(/"/g, '""')}"`, r.solved, r.solved_medium, r.solved_hard, r.missed, total - r.tried, pct(r.first_try, r.tried), r.last_active || ''].join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `${cls.name.replace(/\W+/g, '_')}_progress.csv`; a.click();
    };
  }

  async function viewStudent(cid, sid) {
    leaveQuestion(); const t = ++token; show('<p class="muted center">Loading…</p>');
    const [info, rows] = await Promise.all([API.studentInfo(sid), API.studentProgress(sid)]); if (t !== token) return;
    const P = {}; rows.forEach(r => P[r.question_id] = r);
    const st = q => { const p = P[q.id]; return !p ? '' : p.correct ? (p.first_try ? 'ok ft' : 'ok') : 'bad'; };
    const solved = rows.filter(r => r.correct).length, missed = rows.filter(r => !r.correct).length, total = allQs().length;
    const secs = rows.reduce((s, r) => s + (r.secs || 0), 0);
    show(`<a href="#/teacher/class/${cid}" class="small">← Class</a><h1>${esc(info.full_name)}</h1>
      <div class="stats"><div class="card stat"><b>${solved}/${total}</b><span class="small muted">solved</span></div><div class="card stat"><b>${missed}</b><span class="small muted">missed (still wrong)</span></div>
        <div class="card stat"><b>${total - rows.length}</b><span class="small muted">not tried</span></div><div class="card stat"><b>${Math.round(secs / 60)} min</b><span class="small muted">time on questions</span></div></div>
      ${days().map(d => ['medium', 'hard'].map(l => `<div class="card"><h3>Day ${d.day} · ${esc(d.title)} · ${l}</h3><div class="tiles">${d.questions.filter(q => q.lvl === l).map(q => {
        const p = P[q.id]; return `<span class="tile ${st(q)}" title="${p ? 'tries: ' + p.tries + ', last answer: ' + esc(p.last_answer) : 'not tried'}">${q.i}</span>`; }).join('')}</div></div>`).join('')).join('')}
      <p class="small muted">Green = solved · red = missed · gold ring = solved on first try · grey = not tried. Hover/long-press a tile for tries and last answer.</p>`);
  }

  /* ---------- router ---------- */
  async function route() {
    ++token;
    const parts = (location.hash.slice(1) || '/').split('/').filter(Boolean);
    try {
      if (!me) return viewLogin();
      const isT = me.role === 'teacher';
      if (!parts.length || parts[0] === 'login') return go(isT ? '/teacher' : '/home');
      if (parts[0] === 'home' && !isT) return viewHome();
      if (parts[0] === 'day' && !isT) return parts[2] === 'q' ? viewQuestion(+parts[1], parts[3]) : viewDay(+parts[1]);
      if (parts[0] === 'teacher' && isT) {
        if (parts[1] === 'class' && parts[3] === 'student') return viewStudent(parts[2], parts[4]);
        if (parts[1] === 'class') return viewClass(parts[2]);
        return viewTeacher();
      }
      go(isT ? '/teacher' : '/home');
    } catch (e) { show(`<div class="err">Something went wrong: ${esc(e.message)}</div><button onclick="location.reload()">Reload</button>`); }
  }

  async function boot() {
    me = await API.session(); progress = {}; myClass = null; renderTop();
    if (me && me.role === 'student') { [progress, myClass] = await Promise.all([API.myProgress(me.id), API.myClass()]); }
    if (!me) { leaveQuestion(); return viewLogin(); }
    if (location.hash.length < 3 || location.hash === '#/login') location.hash = me.role === 'teacher' ? '/teacher' : '/home';
    route();
  }
  window.addEventListener('hashchange', () => { if (me) route(); else viewLogin(); });
  boot().catch(e => show(`<div class="err">Could not start: ${esc(e.message)}<br><br>Check <code>js/config.js</code> (Supabase URL and key).</div>`));
})();
