// نجوم البيت: شاشة تحفيز العائلة
// صفحة وحدة فيها: شاشة الدخول، لوحة الأبناء، لوحة الوالدين، وشاشة العرض (#display) للعرض فقط

const FIREBASE_VERSION = '11.0.2';
const LS = { session: 'nj_session', cfg: 'nj_demo_config', snapshot: 'nj_last_snapshot' };
const COLS = ['entries', 'projects'];

const AVATARS = ['🦁', '🐯', '🐼', '🦊', '🐸', '🐵', '🦄', '🐧', '🐨', '🐰', '🐻', '🐙', '🦖', '🐬', '🦋', '🐱', '🐶', '🚀', '⚽', '🌟', '👨', '👩', '🧔', '🧕'];
const COLORS = ['#ff8a5b', '#4aa8ff', '#a77bff', '#2ecc71', '#ffb142', '#ff6fb5', '#1abc9c', '#e67e22'];
// المجالات من جدول "أولادي" (علاقاتي)
const DEFAULT_CATEGORIES = [
  { id: 'god', name: 'مع ربي', icon: '🕌' },
  { id: 'parents', name: 'مع والدي', icon: '❤️' },
  { id: 'siblings', name: 'مع إخوتي', icon: '🤝' },
  { id: 'school', name: 'مع مدرستي', icon: '📚' },
  { id: 'home', name: 'في منزلي', icon: '🏠' },
  { id: 'time', name: 'في إدارة وقتي', icon: '⏰' },
  { id: 'community', name: 'في مجتمعي', icon: '🌍' },
  { id: 'growth', name: 'تطوير نفسي', icon: '🚀' },
];
const DEFAULT_VALUES = ['🤲 نحب الله ونطيعه', '❤️ نبر والدينا', '🤝 نتعاون ونحترم بعض', '💎 الصدق دايمًا', '🌱 كل يوم نتطور'];
// مستويات تشجيعية تظهر للطفل في جواله فقط (مو على الشاشة)
const DEFAULT_LEVELS = [
  { min: 350, label: 'أنت بطل', icon: '🦸' },
  { min: 250, label: 'قربت توصل للقمة', icon: '💪' },
  { min: 100, label: 'ماشي صح، كمل', icon: '🚶' },
  { min: 0, label: 'يلا نبدأ الأسبوع بقوة', icon: '🌱' },
];

const state = { config: null, configKnown: false, entries: [], projects: [], loaded: {}, online: navigator.onLine };
const ui = { kidTab: 'log', kidCat: null, kidItem: null, kidStars: 0, parentTab: 'approve', adjust: {}, add: { kids: [], cat: null, pts: 3, note: '' }, histKid: 'all', confirmDel: null, goalsMember: null, openProject: null };
let store = null;
let view = null;

// ---------- أدوات صغيرة ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeImg = s => (typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '');
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtDate = (ms, opts) => new Intl.DateTimeFormat('ar-u-nu-latn', opts).format(new Date(ms));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
function fail(err) { console.error(err); toast('صار خطأ في الحفظ، حاول مرة ثانية'); }

const members = () => state.config?.members || [];
const kids = () => members().filter(m => m.role === 'kid');
const parents = () => members().filter(m => m.role === 'parent');
const member = id => members().find(m => m.id === id);
const itemsFor = (c, kidId) => (c.items || []).filter(it => !it.kids?.length || it.kids.includes(kidId));
const cat = id => (state.config?.categories || []).find(c => c.id === id) || { id, name: 'أخرى', icon: '⭐' };
const settings = () => ({ weekStart: 5, maxPoints: 10, weeklyTarget: 400, ...(state.config?.settings || {}) });
const levels = () => [...(state.config?.levels || DEFAULT_LEVELS)].sort((a, b) => b.min - a.min);
const levelFor = n => levels().find(l => n >= l.min) || levels()[levels().length - 1];

function periodStart(kind, now = new Date()) {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  if (kind === 'week') d.setDate(d.getDate() - ((d.getDay() - settings().weekStart + 7) % 7));
  else if (kind === 'month') d.setDate(1);
  else if (kind === 'year') d.setMonth(0, 1);
  return d.getTime();
}
// النقاط إيجابية فقط: ما في خصم
function totals(kidId, kind) {
  const from = periodStart(kind);
  let pts = 0, pending = 0; const byCat = {};
  for (const e of state.entries) {
    if (e.kidId !== kidId || e.createdAt < from) continue;
    if (e.status === 'pending') { pending++; continue; }
    if (e.status !== 'approved') continue;
    const s = Math.max(0, Number(e.score) || 0);
    pts += s; byCat[e.catId] = (byCat[e.catId] || 0) + s;
  }
  return { pts, pending, byCat };
}
const weekPct = kidId => clamp(totals(kidId, 'week').pts / Math.max(1, settings().weeklyTarget), 0, 1);
const sortedEntries = () => [...state.entries].sort((a, b) => b.createdAt - a.createdAt);
const projectsOf = id => state.projects.filter(p => p.memberId === id).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
function projectPct(p) {
  const st = p.steps || [];
  if (st.length) return Math.round((st.filter(s => s.done).length / st.length) * 100);
  return clamp(Math.round(Number(p.manualProgress) || 0), 0, 100);
}
const weekStepOf = p => (p.steps || []).find(s => s.id === p.weekStep && !s.done);

// لو المستخدم يكتب في حقل، نأجل إعادة الرسم لين يخلص (عشان ما ينمسح اللي يكتبه)
function safeUpdate(el, fn) {
  const a = document.activeElement;
  if (a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
    if (!a._deferred) { a._deferred = true; a.addEventListener('blur', () => { a._deferred = false; setTimeout(fn, 0); }, { once: true }); }
    return;
  }
  fn();
}

// ---------- التخزين: وضع التجربة (على الجهاز) ----------
function localStore() {
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const key = c => 'nj_demo_' + c;
  let h;
  const emit = () => { h?.config(read(LS.cfg, null), false); COLS.forEach(c => h?.col(c, read(key(c), []))); };
  window.addEventListener('storage', e => { if (e.key === LS.cfg || COLS.some(c => e.key === key(c))) emit(); });
  return {
    mode: 'demo',
    subscribe(handlers) { h = handlers; setTimeout(emit, 0); },
    async saveConfig(c) { write(LS.cfg, c); emit(); },
    async add(c, d) { const l = read(key(c), []); l.push({ ...d, id: uid('x') }); write(key(c), l); emit(); },
    async update(c, id, p) { write(key(c), read(key(c), []).map(x => (x.id === id ? { ...x, ...p } : x))); emit(); },
    async remove(c, id) { write(key(c), read(key(c), []).filter(x => x.id !== id)); emit(); },
  };
}

// ---------- التخزين: Firebase (مشترك بين كل الأجهزة، ويشتغل بدون نت ويزامن بعدين) ----------
async function firebaseStore(cfg) {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
  const [A, Au, F] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const app = A.initializeApp(cfg);
  const auth = Au.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }
  await new Promise(res => {
    const t = setTimeout(res, 8000);
    const un = Au.onAuthStateChanged(auth, u => {
      if (u) { clearTimeout(t); un(); res(); }
      else Au.signInAnonymously(auth).catch(err => { console.warn(err); if (navigator.onLine) toast('تعذّر الدخول لقاعدة البيانات: ' + (err.code || '')); });
    });
  });
  const cfgRef = F.doc(db, 'family', 'config');
  // الكتابة ما ننتظرها: لو ما في نت تنحفظ في الجهاز وتتزامن أول ما يرجع
  const bg = p => { p.catch(fail); };
  return {
    mode: 'cloud',
    subscribe(h) {
      F.onSnapshot(cfgRef, { includeMetadataChanges: true }, s => h.config(s.exists() ? s.data() : null, s.metadata.fromCache), err => { console.error(err); toast('تعذّر قراءة الإعدادات: ' + err.code); });
      const since = periodStart('year') - 8 * 86400000;
      F.onSnapshot(F.query(F.collection(db, 'entries'), F.where('createdAt', '>=', since)), s => h.col('entries', s.docs.map(d => ({ ...d.data(), id: d.id }))), err => console.error(err));
      F.onSnapshot(F.collection(db, 'projects'), s => h.col('projects', s.docs.map(d => ({ ...d.data(), id: d.id }))), err => console.error(err));
    },
    async saveConfig(c) { bg(F.setDoc(cfgRef, c)); },
    async add(c, d) { bg(F.setDoc(F.doc(F.collection(db, c)), d)); },
    async update(c, id, p) { bg(F.updateDoc(F.doc(db, c, id), p)); },
    async remove(c, id) { bg(F.deleteDoc(F.doc(db, c, id))); },
  };
}

// ---------- التشغيل ----------
async function start() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('online', () => { state.online = true; render(); });
  window.addEventListener('offline', () => { state.online = false; render(); });
  window.addEventListener('hashchange', () => render(true));
  // البنود التفصيلية: كل مجال فيه بنود، وكل بند يحدد لأي ولد (حسب العمر)

  // نعرض آخر نسخة محفوظة على طول (عشان الشاشة تفتح بسرعة حتى بدون نت)
  try {
    const snap = JSON.parse(localStorage.getItem(LS.snapshot));
    if (snap?.config && window.FIREBASE_CONFIG) { Object.assign(state, { config: snap.config, entries: snap.entries || [], projects: snap.projects || [], configKnown: true }); }
  } catch {}

  try {
    store = window.FIREBASE_CONFIG ? await firebaseStore(window.FIREBASE_CONFIG) : localStore();
  } catch (err) {
    console.error(err);
    if (state.config) { toast('ما في اتصال، نعرض آخر بيانات محفوظة'); render(true); return; }
    $('#app').innerHTML = `<div class="loading"><div><div class="spinner">📡</div><p>ما قدرنا نتصل. تأكد من الإنترنت وحدّث الصفحة.</p></div></div>`;
    return;
  }

  store.subscribe({
    config(cfg, fromCache) { if (cfg || !fromCache) { state.config = cfg; state.configKnown = true; } saveSnapshot(); render(); },
    col(name, docs) { state[name] = docs; state.loaded[name] = true; saveSnapshot(); render(); },
  });
  render(true);
}
function saveSnapshot() {
  if (store?.mode !== 'cloud' || !state.config) return;
  try { localStorage.setItem(LS.snapshot, JSON.stringify({ config: state.config, entries: state.entries, projects: state.projects })); } catch {}
}

function session() { try { return JSON.parse(localStorage.getItem(LS.session)); } catch { return null; } }
function setSession(s) { if (s) localStorage.setItem(LS.session, JSON.stringify(s)); else localStorage.removeItem(LS.session); }

function render(force = false) {
  const route = location.hash.replace('#', '');
  let name;
  if (!state.configKnown) name = 'loading';
  else if (!state.config) name = 'setup';
  else if (route.startsWith('display')) name = 'display';
  else {
    const s = session(); const m = s && member(s.id);
    name = m ? (m.role === 'parent' ? 'parent' : 'kid') : 'login';
  }
  document.body.classList.toggle('display-mode', name === 'display');
  if (!force && view && view.name === name) { view.update?.(); return; }
  view?.destroy?.();
  view = { loading: loadingView, setup: setupView, display: displayView, login: loginView, kid: kidView, parent: parentView }[name]();
  view.name = name;
}

function banners() {
  let h = '';
  if (store?.mode === 'demo') h += `<div class="demo-banner">🧪 وضع التجربة: البيانات محفوظة على هذا الجهاز فقط لين نربط قاعدة البيانات</div>`;
  if (!state.online) h += `<div class="offline-banner">📡 ما في إنترنت حاليًا. نعرض آخر بيانات، واللي تسجله ينرسل أول ما يرجع النت</div>`;
  return h;
}
function face(m, cls = 'av') {
  const img = safeImg(m.photo);
  return img ? `<div class="${cls} photo" style="background-image:url('${img}')"></div>` : `<div class="${cls}" style="background:${esc(m.color)}22">${esc(m.avatar)}</div>`;
}
const avatarSel = (v, attr) => `<select class="t" ${attr}>${AVATARS.map(a => `<option ${a === v ? 'selected' : ''}>${a}</option>`).join('')}</select>`;

// ---------- شاشة التحميل ----------
function loadingView() {
  $('#app').innerHTML = `<div class="loading"><div><div class="spinner">⭐</div><p>جاري الاتصال…</p></div></div>`;
  return {};
}

// ---------- الإعداد لأول مرة ----------
function setupView() {
  const d = { parents: [{ name: 'بابا', pin: '', avatar: '👨' }, { name: 'ماما', pin: '', avatar: '👩' }], kids: [{ name: 'ليث', pin: '', avatar: '🦁' }, { name: 'أحمد', pin: '', avatar: '🐯' }, { name: 'يوسف', pin: '', avatar: '🐼' }] };
  const app = $('#app');
  const draw = () => {
    app.innerHTML = `${banners()}<div class="wrap">
      <div class="hero"><div class="logo">⭐</div><h1>نجوم البيت</h1><p class="muted">خلنا نجهز العائلة. تقدر تعدل كل شيء بعدين من الإعدادات (الصور، القيم، المجالات).</p></div>
      <div class="card"><h3>👨‍👩 الوالدين</h3>
        ${d.parents.map((p, i) => `<div class="member-row">${avatarSel(p.avatar, `data-g="parents" data-i="${i}" data-k="avatar"`)}
          <input class="t" placeholder="الاسم" value="${esc(p.name)}" data-g="parents" data-i="${i}" data-k="name">
          <input class="t" placeholder="رمز ٤ أرقام" inputmode="numeric" maxlength="4" value="${esc(p.pin)}" data-g="parents" data-i="${i}" data-k="pin"><span></span></div>`).join('')}
      </div>
      <div class="card"><h3>🧒 الأبناء</h3>
        ${d.kids.map((p, i) => `<div class="member-row">${avatarSel(p.avatar, `data-g="kids" data-i="${i}" data-k="avatar"`)}
          <input class="t" placeholder="الاسم" value="${esc(p.name)}" data-g="kids" data-i="${i}" data-k="name">
          <input class="t" placeholder="رمز ٤ أرقام" inputmode="numeric" maxlength="4" value="${esc(p.pin)}" data-g="kids" data-i="${i}" data-k="pin">
          <button class="x" data-del="${i}">✕</button></div>`).join('')}
        <button class="btn ghost sm" id="addKid">＋ إضافة ابن/بنت</button>
      </div>
      <p class="muted small">الرمز (PIN) يمنع الأبناء يعتمدون نقاطهم بأنفسهم 😄 رمز الأبناء اختياري.</p>
      <button class="btn green block" id="save">يلا نبدأ 🚀</button>
    </div>`;
    $$('[data-g]', app).forEach(el => el.addEventListener('input', () => { d[el.dataset.g][el.dataset.i][el.dataset.k] = el.dataset.k === 'pin' ? el.value.replace(/\D/g, '') : el.value; }));
    $$('[data-del]', app).forEach(b => b.onclick = () => { d.kids.splice(+b.dataset.del, 1); draw(); });
    $('#addKid').onclick = () => { d.kids.push({ name: '', pin: '', avatar: AVATARS[d.kids.length % 16] }); draw(); };
    $('#save').onclick = () => {
      const ps = d.parents.filter(p => p.name.trim()); const ks = d.kids.filter(k => k.name.trim());
      if (!ps.length) return toast('اكتب اسم واحد من الوالدين على الأقل');
      if (ps.some(p => !/^\d{4}$/.test(p.pin))) return toast('رمز الوالدين لازم يكون ٤ أرقام');
      if (!ks.length) return toast('أضف ابن أو بنت واحد على الأقل');
      if (ks.some(k => k.pin && !/^\d{4}$/.test(k.pin))) return toast('رمز الأبناء ٤ أرقام (أو خله فاضي)');
      store.saveConfig({
        members: [
          ...ps.map((p, i) => ({ id: uid('p'), role: 'parent', name: p.name.trim(), pin: p.pin, avatar: p.avatar, color: ['#e67e22', '#ff6fb5'][i % 2] })),
          ...ks.map((k, i) => ({ id: uid('k'), role: 'kid', name: k.name.trim(), pin: k.pin, avatar: k.avatar, color: COLORS[i % COLORS.length] })),
        ],
        categories: DEFAULT_CATEGORIES,
        values: DEFAULT_VALUES,
        settings: { weekStart: 5, maxPoints: 10, weeklyTarget: 400 },
        levels: DEFAULT_LEVELS,
        rewards: { week: '', month: '', year: '' },
        createdAt: Date.now(),
      }).then(() => toast('تم! 🎉'));
    };
  };
  draw();
  return {};
}

// ---------- الدخول ----------
function loginView() {
  const app = $('#app');
  let picked = null, typed = '';
  const personBtn = m => `<button class="person" data-id="${esc(m.id)}">${face(m)}<b>${esc(m.name)}</b></button>`;
  const drawPeople = () => {
    app.innerHTML = `${banners()}<div class="wrap">
      <div class="hero"><div class="logo">⭐</div><h1>نجوم البيت</h1><p class="muted">مين أنت؟</p></div>
      <div class="section-title">الأبناء</div><div class="people">${kids().map(personBtn).join('')}</div>
      <div class="section-title">الوالدين</div><div class="people">${parents().map(personBtn).join('')}</div>
      <a class="btn blue block" href="#display" style="display:block;text-align:center;text-decoration:none;margin-top:10px">📺 شاشة العرض</a>
    </div>`;
    $$('.person', app).forEach(b => b.onclick = () => {
      const m = member(b.dataset.id);
      if (!m.pin) { setSession({ id: m.id }); render(true); return; }
      picked = m; typed = ''; drawPin();
    });
  };
  const drawPin = () => {
    app.innerHTML = `${banners()}<div class="wrap"><div class="pinpad">
      <div class="hero">${face(picked, 'av big-av')}<h1>هلا ${esc(picked.name)}</h1><p class="muted">اكتب رمزك</p></div>
      <div class="pin-dots">${[0, 1, 2, 3].map(i => `<span class="${i < typed.length ? 'on' : ''}"></span>`).join('')}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-b="back">↩︎</button><button data-n="0">0</button><button data-b="del">⌫</button></div>
    </div></div>`;
    $$('[data-n]', app).forEach(b => b.onclick = () => press(b.dataset.n));
    $('[data-b="del"]', app).onclick = () => { typed = typed.slice(0, -1); drawPin(); };
    $('[data-b="back"]', app).onclick = () => { picked = null; drawPeople(); };
  };
  const press = n => {
    if (typed.length >= 4) return;
    typed += n; drawPin();
    if (typed.length === 4) {
      if (typed === String(picked.pin)) setTimeout(() => { setSession({ id: picked.id }); render(true); }, 150);
      else { $('.pin-dots').classList.add('shake'); setTimeout(() => { typed = ''; drawPin(); }, 450); }
    }
  };
  drawPeople();
  return { update() { if (!picked) drawPeople(); } };
}
function logout() { setSession(null); render(true); }

// ---------- محرر المشاريع (للطفل لنفسه، وللوالدين للكل) ----------
function projectsEditor(el, memberId, editorId) {
  let confirmDel = null;
  const draw = () => {
    const m = member(memberId); if (!m) { el.innerHTML = ''; return; }
    const list = projectsOf(memberId);
    el.innerHTML = `${list.map(p => {
      const pct = projectPct(p); const open = ui.openProject === p.id; const ws = weekStepOf(p);
      return `<div class="card proj">
        <button class="proj-head" data-open="${esc(p.id)}"><span class="pic">${esc(p.icon || '🎯')}</span><span class="grow"><b>${esc(p.title)}</b>
          <span class="pbar"><span style="width:${pct}%;background:${esc(m.color)}"></span></span>
          <span class="small muted">${pct}% ${ws ? `· 📌 هالأسبوع: ${esc(ws.title)}` : ''}</span></span><span class="chev">${open ? '▲' : '▼'}</span></button>
        ${open ? `<div class="proj-body">
          <div class="small muted" style="margin:6px 0">الخطوات: علّم ✓ لما تخلص، و📌 لخطوة هالأسبوع</div>
          ${(p.steps || []).map(s => `<div class="step ${s.done ? 'done' : ''}">
            <button class="tick" data-tick="${esc(p.id)}|${esc(s.id)}">${s.done ? '✅' : '⬜'}</button>
            <span class="grow">${esc(s.title)}</span>
            ${s.done ? '' : `<button class="pin ${p.weekStep === s.id ? 'on' : ''}" data-week="${esc(p.id)}|${esc(s.id)}" title="خطوة هالأسبوع">📌</button>`}
            <button class="x sm" data-rmstep="${esc(p.id)}|${esc(s.id)}">✕</button></div>`).join('')}
          <div class="row" style="margin-top:8px"><input class="t grow" placeholder="خطوة جديدة…" data-newstep="${esc(p.id)}" style="flex:1"><button class="btn sm" data-addstep="${esc(p.id)}">＋</button></div>
          ${(p.steps || []).length ? '' : `<label class="f">نسبة الإنجاز (لو ما في خطوات): <b>${pct}%</b></label><input type="range" min="0" max="100" step="5" value="${pct}" data-manual="${esc(p.id)}" style="width:100%">`}
          <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn ${confirmDel === p.id ? 'red' : 'ghost'} sm" data-delp="${esc(p.id)}">${confirmDel === p.id ? 'متأكد؟ حذف المشروع' : '🗑 حذف'}</button></div>
        </div>` : ''}
      </div>`;
    }).join('') || `<div class="card empty"><span class="ic">🎯</span>ما في مشاريع للحين</div>`}
      <div class="card"><b>مشروع جديد لهالسنة</b>
        <div class="row" style="margin-top:8px"><input class="t" id="np-icon" value="🎯" style="width:64px;text-align:center;font-size:22px"><input class="t grow" id="np-title" placeholder="مثال: حفظ جزء عم" style="flex:1"></div>
        <button class="btn green block" id="np-add" style="margin-top:10px">إضافة المشروع</button></div>`;
    const proj = id => state.projects.find(p => p.id === id);
    const setSteps = (p, steps, extra = {}) => store.update('projects', p.id, { steps, updatedAt: Date.now(), updatedBy: editorId, ...extra }).catch(fail);
    $$('[data-open]', el).forEach(b => b.onclick = () => { ui.openProject = ui.openProject === b.dataset.open ? null : b.dataset.open; draw(); });
    $$('[data-tick]', el).forEach(b => b.onclick = () => {
      const [pid, sid] = b.dataset.tick.split('|'); const p = proj(pid);
      const steps = p.steps.map(s => (s.id === sid ? { ...s, done: !s.done, doneAt: s.done ? null : Date.now() } : s));
      const becameDone = steps.find(s => s.id === sid).done;
      setSteps(p, steps, becameDone && p.weekStep === sid ? { weekStep: null } : {});
      if (becameDone) toast('أحسنت! خطوة للأمام 🎉');
    });
    $$('[data-week]', el).forEach(b => b.onclick = () => { const [pid, sid] = b.dataset.week.split('|'); const p = proj(pid); store.update('projects', pid, { weekStep: p.weekStep === sid ? null : sid, updatedAt: Date.now() }).catch(fail); });
    $$('[data-rmstep]', el).forEach(b => b.onclick = () => { const [pid, sid] = b.dataset.rmstep.split('|'); const p = proj(pid); setSteps(p, p.steps.filter(s => s.id !== sid)); });
    const addStep = pid => { const inp = $(`[data-newstep="${pid}"]`, el); const t = inp.value.trim(); if (!t) return; const p = proj(pid); inp.value = ''; inp.blur(); setSteps(p, [...(p.steps || []), { id: uid('s'), title: t, done: false }]); };
    $$('[data-addstep]', el).forEach(b => b.onclick = () => addStep(b.dataset.addstep));
    $$('[data-newstep]', el).forEach(i => i.onkeydown = e => { if (e.key === 'Enter') addStep(i.dataset.newstep); });
    $$('[data-manual]', el).forEach(r => r.onchange = () => store.update('projects', r.dataset.manual, { manualProgress: +r.value, updatedAt: Date.now() }).catch(fail));
    $$('[data-delp]', el).forEach(b => b.onclick = () => { if (confirmDel === b.dataset.delp) { store.remove('projects', b.dataset.delp).catch(fail); confirmDel = null; } else { confirmDel = b.dataset.delp; draw(); } });
    $('#np-add', el).onclick = () => {
      const title = $('#np-title', el).value.trim(); if (!title) return toast('اكتب اسم المشروع');
      store.add('projects', { memberId, title, icon: $('#np-icon', el).value.trim() || '🎯', steps: [], weekStep: null, manualProgress: 0, year: new Date().getFullYear(), createdAt: Date.now(), createdBy: editorId }).catch(fail);
      $('#np-title', el).value = ''; $('#np-title', el).blur(); toast('انضاف المشروع 🎯 افتحه وأضف خطواته');
    };
  };
  draw();
  return { update: () => safeUpdate(el, draw) };
}

// ---------- لوحة الأبناء ----------
function kidView() {
  const app = $('#app');
  const me = () => member(session().id);
  const m = me();
  ui.kidCat = null; ui.kidStars = 0;
  app.innerHTML = `<div id="bn"></div><div class="wrap">
    <div class="top"><h1>هلا يا ${esc(m.name)} 👋</h1><button class="icon-btn" id="out">خروج</button></div>
    <div id="hero"></div>
    <div class="seg" style="margin-bottom:14px"><button data-kt="log">⭐ إنجازاتي</button><button data-kt="goals">🎯 أهدافي</button></div>
    <div id="pane-log">
      <div class="card">
        <h3 style="margin-top:0">سجّل إنجاز ✨</h3>
        <div class="cats" id="cats"></div>
        <div id="items"></div>
        <label class="f">شنو سويت؟</label>
        <textarea class="t" id="desc" placeholder="مثال: ساعدت أخوي في الواجب"></textarea>
        <label class="f" style="text-align:center">كم تستاهل؟</label>
        <div class="stars" id="stars"></div>
        <div class="muted small" style="text-align:center;margin-bottom:10px">بابا أو ماما بيعتمدون التقييم</div>
        <button class="btn green block" id="send">أرسل 🚀</button>
      </div>
      <div class="card"><h3 style="margin-top:0">آخر إنجازاتي</h3><div id="list"></div></div>
    </div>
    <div id="pane-goals"></div>
  </div>`;
  $('#out').onclick = logout;
  const goals = projectsEditor($('#pane-goals'), m.id, m.id);
  const drawTab = () => {
    $$('[data-kt]').forEach(b => b.classList.toggle('on', b.dataset.kt === ui.kidTab));
    $('#pane-log').hidden = ui.kidTab !== 'log'; $('#pane-goals').hidden = ui.kidTab !== 'goals';
  };
  $$('[data-kt]').forEach(b => b.onclick = () => { ui.kidTab = b.dataset.kt; drawTab(); });
  const drawCats = () => {
    $('#cats').innerHTML = state.config.categories.map(c => `<button class="cat ${ui.kidCat === c.id ? 'sel' : ''}" data-c="${esc(c.id)}"><span class="ic">${esc(c.icon)}</span>${esc(c.name)}</button>`).join('');
    $$('#cats .cat').forEach(b => b.onclick = () => { ui.kidCat = b.dataset.c; ui.kidItem = null; drawCats(); });
    drawItems();
  };
  const drawItems = () => {
    const c = ui.kidCat && cat(ui.kidCat); const its = c ? itemsFor(c, me().id) : [];
    $('#items').innerHTML = its.length ? `<label class="f">اختار من القائمة (أو اكتب شيء ثاني)</label><div class="items">${its.map(it => `<button class="item ${ui.kidItem === it.id ? 'sel' : ''}" data-it="${esc(it.id)}">${esc(it.name)}${it.pts ? ` <small>⭐${it.pts}</small>` : ''}</button>`).join('')}</div>` : '';
    $$('#items .item').forEach(b => b.onclick = () => {
      const it = its.find(x => x.id === b.dataset.it);
      if (ui.kidItem === it.id) { ui.kidItem = null; } else { ui.kidItem = it.id; $('#desc').value = it.name; if (it.pts) { ui.kidStars = Math.min(it.pts, settings().maxPoints); drawStars(); } }
      drawItems();
    });
  };
  const drawStars = () => {
    const max = settings().maxPoints;
    $('#stars').classList.toggle('many', max > 5);
    $('#stars').innerHTML = Array.from({ length: max }, (_, i) => `<button class="${i < ui.kidStars ? 'on' : ''}" data-s="${i + 1}">⭐</button>`).join('');
    $$('#stars button').forEach(b => b.onclick = () => { ui.kidStars = +b.dataset.s; drawStars(); });
  };
  $('#send').onclick = () => {
    const desc = $('#desc').value.trim();
    if (!ui.kidCat) return toast('اختار المجال');
    if (!desc) return toast('اكتب شنو سويت');
    if (!ui.kidStars) return toast('اختار كم نجمة تستاهل');
    store.add('entries', { kidId: me().id, catId: ui.kidCat, itemId: ui.kidItem || null, desc, selfScore: ui.kidStars, score: null, status: 'pending', createdAt: Date.now(), createdBy: me().id }).catch(fail);
    $('#desc').value = ''; ui.kidCat = null; ui.kidItem = null; ui.kidStars = 0; drawCats(); drawStars();
    toast('انرسل! بانتظار اعتماد بابا أو ماما ⏳');
  };
  const update = () => {
    const k = me(); if (!k) return logout();
    $('#bn').innerHTML = banners();
    const t = totals(k.id, 'week'); const pct = Math.round(weekPct(k.id) * 100); const lv = levelFor(t.pts);
    $('#hero').innerHTML = `<div class="kid-hero" style="background:linear-gradient(135deg, ${esc(k.color)}, ${esc(k.color)}bb)">
      ${face(k, 'av hero-av')}<div>نقاطك هالأسبوع</div><div class="big">${t.pts}</div>
      <div class="hbar"><span style="width:${pct}%"></span></div>
      <div style="font-weight:800">${esc(lv.icon)} ${esc(lv.label)} · ${pct}% من الهدف</div>
      ${t.pending ? `<div class="small">⏳ ${t.pending} بانتظار الاعتماد</div>` : ''}</div>${nudge(k, t.pts)}`;
    const mine = sortedEntries().filter(e => e.kidId === k.id).slice(0, 30);
    $('#list').innerHTML = mine.length ? mine.map(e => entryRow(e)).join('') : `<div class="empty"><span class="ic">🌱</span>ما سجلت شيء للحين. يلا أول إنجاز!</div>`;
    goals.update();
  };
  drawTab(); drawCats(); drawStars(); update();
  return { update };
}

// رسائل خاصة للولد في جواله فقط: تقدّم، صدارة، أو تشجيع لطيف (ما تظهر على الشاشة)
function nudge(k, pts) {
  const b = weekBoard(); if (b.length < 2) return '';
  const rank = b.findIndex(x => x.k.id === k.id); const top = b[0].pts;
  const key = 'nj_rank_' + k.id + '_' + periodStart('week'); const prev = +localStorage.getItem(key) || null;
  localStorage.setItem(key, String(rank + 1));
  if (prev && rank + 1 < prev && pts > 0) toast(rank === 0 ? '🚀 صرت في الصدارة! ما شاء الله عليك' : '🚀 تقدمت! كمل يا بطل');
  if (rank === 0 && pts > 0 && (b[1].pts < pts)) return `<div class="card nudge good">👑 أنت متصدر الأسبوع! حافظ على مكانك يا بطل</div>`;
  const gap = top - pts;
  if (gap > 0) return `<div class="card nudge">💪 باقي لك <b>${gap}</b> نقطة وتوصل للصدارة. كل عمل حلو اليوم يقربك!</div>`;
  return '';
}

function statusChip(e) {
  if (e.status === 'pending') return `<span class="chip pending">⏳ بانتظار (${e.selfScore})</span>`;
  if (e.status === 'rejected') return `<span class="chip rej">ما انحسب</span>`;
  return `<span class="chip pos">⭐ +${Math.max(0, e.score)}</span>`;
}
function entryRow(e, opts = {}) {
  const c = cat(e.catId); const k = member(e.kidId);
  return `<div class="entry"><div class="ic">${esc(c.icon)}</div><div class="body">
    <div class="desc">${opts.showKid && k ? `${esc(k.avatar)} ${esc(k.name)}: ` : ''}${esc(e.desc || c.name)}</div>
    <div class="row small muted"><span>${esc(c.name)}</span><span>${fmtDate(e.createdAt, { weekday: 'short', day: 'numeric', month: 'short' })}</span>${statusChip(e)}</div>
    </div>${opts.del ? `<button class="btn ${ui.confirmDel === e.id ? 'red' : 'ghost'} sm" data-del="${esc(e.id)}">${ui.confirmDel === e.id ? 'متأكد؟' : '🗑'}</button>` : ''}</div>`;
}

// ---------- لوحة الوالدين ----------
function parentView() {
  const app = $('#app');
  const me = member(session().id);
  app.innerHTML = `<div id="bn"></div><div class="wrap">
    <div class="top"><h1>${esc(me.avatar)} ${esc(me.name)}</h1><a class="icon-btn" href="#display" style="text-decoration:none">📺 الشاشة</a><button class="icon-btn" id="out">خروج</button></div>
    <div id="tab"></div></div>
    <nav class="tabs" id="tabs"></nav>`;
  $('#out').onclick = logout;
  const tabs = [
    { id: 'approve', ic: '✅', label: 'الاعتماد' },
    { id: 'add', ic: '⭐', label: 'إضافة' },
    { id: 'goals', ic: '🎯', label: 'الأهداف' },
    { id: 'history', ic: '📜', label: 'السجل' },
    { id: 'settings', ic: '⚙️', label: 'الإعدادات' },
  ];
  const drawTabs = () => {
    const n = state.entries.filter(e => e.status === 'pending').length;
    $('#tabs').innerHTML = tabs.map(t => `<button class="${ui.parentTab === t.id ? 'on' : ''}" data-t="${t.id}"><span class="ic">${t.ic}</span>${t.label}${t.id === 'approve' && n ? `<span class="badge">${n}</span>` : ''}</button>`).join('');
    $$('#tabs button').forEach(b => b.onclick = () => { ui.parentTab = b.dataset.t; ui.confirmDel = null; mountTab(); });
  };
  let tabView = null;
  const mountTab = () => {
    drawTabs();
    tabView = { approve: approveTab, add: addTab, goals: goalsTab, history: historyTab, settings: settingsTab }[ui.parentTab]($('#tab'), me);
    window.scrollTo(0, 0);
  };
  mountTab();
  return {
    update() {
      if (!member(me.id)) return logout();
      $('#bn').innerHTML = banners();
      drawTabs(); tabView?.update?.();
    },
  };
}

function approveTab(el, me) {
  const update = () => {
    const pend = sortedEntries().filter(e => e.status === 'pending' && member(e.kidId));
    const max = settings().maxPoints;
    if (!pend.length) { el.innerHTML = `<div class="card empty"><span class="ic">🎉</span>ما في شيء بانتظار الاعتماد</div>`; return; }
    el.innerHTML = pend.map(e => {
      const k = member(e.kidId); const c = cat(e.catId);
      const v = ui.adjust[e.id] ?? Math.min(e.selfScore, max);
      return `<div class="card">
        <div class="row"><span style="font-size:34px">${esc(k.avatar)}</span><div class="grow"><b>${esc(k.name)}</b><div class="small muted">${esc(c.icon)} ${esc(c.name)} · ${fmtDate(e.createdAt, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div></div></div>
        <p style="font-weight:700;margin:10px 0">${esc(e.desc)}</p>
        <div class="small muted">قيّم نفسه: ${e.selfScore} ⭐</div>
        <label class="f">يستاهل كم؟</label>
        <div class="pts">${Array.from({ length: max }, (_, i) => `<button class="${v === i + 1 ? 'on' : ''}" data-e="${esc(e.id)}" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>
        <div class="row" style="margin-top:12px"><button class="btn green grow" data-ok="${esc(e.id)}">اعتماد ${v} ⭐</button><button class="btn ghost" data-no="${esc(e.id)}">ما ينحسب</button></div>
      </div>`;
    }).join('');
    $$('[data-v]', el).forEach(b => b.onclick = () => { ui.adjust[b.dataset.e] = +b.dataset.v; update(); });
    $$('[data-ok]', el).forEach(b => b.onclick = () => {
      const e = state.entries.find(x => x.id === b.dataset.ok); const v = ui.adjust[e.id] ?? Math.min(e.selfScore, max);
      store.update('entries', e.id, { status: 'approved', score: v, approvedBy: me.id, approvedAt: Date.now() }).catch(fail);
      toast(`تم اعتماد ${v} نقاط لـ${member(e.kidId).name} ⭐`);
    });
    $$('[data-no]', el).forEach(b => b.onclick = () => {
      store.update('entries', b.dataset.no, { status: 'rejected', score: 0, approvedBy: me.id, approvedAt: Date.now() }).catch(fail);
      toast('تم');
    });
  };
  update();
  return { update };
}

function addTab(el, me) {
  const a = ui.add;
  if (!a.cat) a.cat = state.config.categories[0]?.id;
  const draw = () => {
    const max = settings().maxPoints; a.pts = Math.min(a.pts, max);
    el.innerHTML = `<div class="card">
      <p class="muted small" style="margin-top:0">شفت منهم شيء حلو؟ أعطه نقاط على طول ⭐</p>
      <label class="f" style="margin-top:0">لمين؟</label>
      <div class="kidpick">${kids().map(k => `<button class="${a.kids.includes(k.id) ? 'on' : ''}" data-k="${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div>
      <label class="f">المجال</label>
      <div class="cats">${state.config.categories.map(c => `<button class="cat ${a.cat === c.id ? 'sel' : ''}" data-c="${esc(c.id)}"><span class="ic">${esc(c.icon)}</span>${esc(c.name)}</button>`).join('')}</div>
      <label class="f">النقاط</label>
      <div class="pts">${Array.from({ length: max }, (_, i) => `<button class="${a.pts === i + 1 ? 'on' : ''}" data-p="${i + 1}">+${i + 1}</button>`).join('')}</div>
      <label class="f">شنو سوى؟</label>
      <textarea class="t" id="note" placeholder="مثال: رتب غرفته بدون ما أحد يقول له">${esc(a.note)}</textarea>
      <button class="btn green block" id="go" style="margin-top:14px">إضافة ${a.pts} نقاط ⭐</button>
    </div>`;
    $('#note', el).oninput = e => (a.note = e.target.value);
    $$('[data-k]', el).forEach(b => b.onclick = () => { a.kids = a.kids.includes(b.dataset.k) ? a.kids.filter(x => x !== b.dataset.k) : [...a.kids, b.dataset.k]; draw(); });
    $$('[data-c]', el).forEach(b => b.onclick = () => { a.cat = b.dataset.c; draw(); });
    $$('[data-p]', el).forEach(b => b.onclick = () => { a.pts = +b.dataset.p; draw(); });
    $('#go', el).onclick = () => {
      const ks = a.kids.filter(id => member(id));
      if (!ks.length) return toast('اختار واحد من الأبناء');
      if (!a.cat) return toast('اختار المجال');
      const now = Date.now();
      ks.forEach(kidId => store.add('entries', { kidId, catId: a.cat, desc: a.note.trim(), selfScore: null, score: a.pts, status: 'approved', createdAt: now, createdBy: me.id, approvedBy: me.id, approvedAt: now }).catch(fail));
      toast('⭐ تمت الإضافة');
      a.note = ''; a.kids = []; draw();
    };
  };
  draw();
  return {};
}

function goalsTab(el, me) {
  if (!member(ui.goalsMember)) ui.goalsMember = kids()[0]?.id || me.id;
  el.innerHTML = `<div class="kidpick" id="gp" style="margin-bottom:12px"></div><div id="ged"></div>`;
  let ed;
  const mount = () => {
    $('#gp', el).innerHTML = [...kids(), ...parents()].map(m => `<button class="${ui.goalsMember === m.id ? 'on' : ''}" data-g="${esc(m.id)}">${esc(m.avatar)} ${esc(m.name)}</button>`).join('');
    $$('[data-g]', el).forEach(b => b.onclick = () => { ui.goalsMember = b.dataset.g; ui.openProject = null; mount(); });
    ed = projectsEditor($('#ged', el), ui.goalsMember, me.id);
  };
  mount();
  return { update: () => ed?.update() };
}

function historyTab(el) {
  const update = () => {
    const list = sortedEntries().filter(e => ui.histKid === 'all' || e.kidId === ui.histKid).slice(0, 80);
    el.innerHTML = `<div class="kidpick" style="margin-bottom:12px"><button class="${ui.histKid === 'all' ? 'on' : ''}" data-h="all">الكل</button>${kids().map(k => `<button class="${ui.histKid === k.id ? 'on' : ''}" data-h="${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div>
      <div class="card">${list.length ? list.map(e => entryRow(e, { showKid: true, del: true })).join('') : '<div class="empty"><span class="ic">📭</span>ما في سجل للحين</div>'}</div>`;
    $$('[data-h]', el).forEach(b => b.onclick = () => { ui.histKid = b.dataset.h; update(); });
    $$('[data-del]', el).forEach(b => b.onclick = () => {
      if (ui.confirmDel === b.dataset.del) { store.remove('entries', b.dataset.del).catch(fail); ui.confirmDel = null; toast('انحذف'); }
      else { ui.confirmDel = b.dataset.del; update(); }
    });
  };
  update();
  return { update };
}

// يصغر الصورة قبل الحفظ (عشان تكون خفيفة)
function resizeImage(file, size = 320) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height); const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = rej; img.src = url;
  });
}

function settingsTab(el) {
  const d = JSON.parse(JSON.stringify(state.config));
  d.settings = { ...settings(), ...(d.settings || {}) };
  d.rewards = { week: '', month: '', year: '', ...(d.rewards || {}) };
  d.values = d.values || [...DEFAULT_VALUES];
  d.levels = levels().map(l => ({ ...l }));
  let openCat = null;
  const draw = () => {
    const mRow = m => { const i = d.members.indexOf(m); const img = safeImg(m.photo); const happy = safeImg(m.photoHappy); return `<div class="mcard">
      <div class="member-row">${avatarSel(m.avatar, `data-m="${i}" data-k="avatar"`)}
      <input class="t" value="${esc(m.name)}" placeholder="الاسم" data-m="${i}" data-k="name">
      <input class="t" value="${esc(m.pin)}" placeholder="الرمز" inputmode="numeric" maxlength="4" data-m="${i}" data-k="pin">
      <button class="x" data-rm="${i}">✕</button></div>
      <div class="row photos">
        <label class="ph">${img ? `<img src="${img}" alt="">` : '📷'}<span>الصورة</span><input type="file" accept="image/*" hidden data-photo="${i}" data-k="photo"></label>
        <label class="ph">${happy ? `<img src="${happy}" alt="">` : '😁'}<span>صورة مبتسمة</span><input type="file" accept="image/*" hidden data-photo="${i}" data-k="photoHappy"></label>
        ${img || happy ? `<button class="btn ghost sm" data-clearph="${i}">إزالة الصور</button>` : ''}
      </div></div>`; };
    const displayUrl = location.origin + location.pathname + '#display';
    el.innerHTML = `
      <div class="card"><h3 style="margin-top:0">💎 قيم العائلة</h3><p class="small muted" style="margin-top:0">تظهر ثابتة فوق الشاشة. حط إيموجي في البداية لو تبي.</p>
        ${d.values.map((v, i) => `<div class="row" style="margin-bottom:8px"><input class="t" style="flex:1" value="${esc(v)}" data-val="${i}"><button class="x" style="width:40px" data-rmval="${i}">✕</button></div>`).join('')}
        <button class="btn ghost sm" id="addVal">＋ قيمة</button></div>
      <div class="card"><h3 style="margin-top:0">🧒 الأبناء</h3><p class="small muted" style="margin-top:0">الصورة المبتسمة اختيارية: تظهر على الشاشة لما يكون أداؤه في الأسبوع عالي.</p>${d.members.filter(m => m.role === 'kid').map(mRow).join('')}
        <button class="btn ghost sm" data-addm="kid">＋ إضافة</button></div>
      <div class="card"><h3 style="margin-top:0">👨‍👩 الوالدين</h3>${d.members.filter(m => m.role === 'parent').map(mRow).join('')}
        <button class="btn ghost sm" data-addm="parent">＋ إضافة</button></div>
      <div class="card"><h3 style="margin-top:0">🗂 المجالات</h3>
        <p class="small muted" style="margin-top:0">داخل كل مجال بنود تفصيلية، وكل بند تحدد لمين (حسب عمر كل واحد). البنود تطلع للولد في جواله بس.</p>
        ${d.categories.map((c, i) => `<div class="cat-block"><div class="cat-row"><input class="t icon" value="${esc(c.icon)}" data-c="${i}" data-k="icon"><input class="t" value="${esc(c.name)}" data-c="${i}" data-k="name"><button class="x" data-rmc="${i}">✕</button></div>
          <button class="btn ghost sm" data-openc="${i}">${openCat === i ? '▲' : '▼'} البنود (${(c.items || []).length})</button>
          ${openCat === i ? `<div class="items-ed">${(c.items || []).map((it, j) => `<div class="item-ed">
            <div class="row"><input class="t" style="flex:1" value="${esc(it.name)}" placeholder="اسم البند" data-it="${i}|${j}" data-k="name"><input class="t" style="width:70px" inputmode="numeric" value="${it.pts || ''}" placeholder="نقاط" data-it="${i}|${j}" data-k="pts"><button class="x" style="width:40px" data-rmit="${i}|${j}">✕</button></div>
            <div class="kidpick small">${d.members.filter(m => m.role === 'kid').map(k => `<button class="${!it.kids?.length || it.kids.includes(k.id) ? 'on' : ''}" data-itkid="${i}|${j}|${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div></div>`).join('')}
            <button class="btn ghost sm" data-additem="${i}">＋ بند</button></div>` : ''}</div>`).join('')}
        <button class="btn ghost sm" id="addCat">＋ مجال جديد</button></div>
      <div class="card"><h3 style="margin-top:0">⚙️ عام</h3>
        <label class="f">هدف الأسبوع (نقاط)</label><input class="t" id="wt" inputmode="numeric" value="${d.settings.weeklyTarget}">
        <label class="f">بداية الأسبوع</label>
        <select class="t" id="ws">${[[5, 'الجمعة'], [6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين']].map(([v, l]) => `<option value="${v}" ${d.settings.weekStart === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="f">وقت رسالة الشاشة اليومية 📣</label>
        <div class="row"><input class="t" type="time" id="st" value="${esc(d.settings.speakTime || '19:30')}" style="flex:1"><label class="row small"><input type="checkbox" id="so" ${d.settings.speakOn !== false ? 'checked' : ''}> مفعّلة</label></div>
        <p class="small muted" style="margin:4px 0 0">الشاشة تمدح متصدر الأسبوع وتشجع الباقين بشكل جماعي (بدون ما تذكر مين الأخير).</p>
        <button class="btn blue sm" id="annNow" style="margin-top:8px">📣 خل الشاشة تتكلم الحين</button>
        <label class="f">أعلى نقاط للعمل الواحد</label>
        <select class="t" id="mp">${[5, 10].map(v => `<option ${d.settings.maxPoints === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="card"><h3 style="margin-top:0">🏅 رسائل التشجيع</h3><p class="small muted" style="margin-top:0">تظهر للطفل في جواله فقط حسب نقاط أسبوعه (من كم نقطة تبدأ)</p>
        ${d.levels.map((l, i) => `<div class="lvl-row"><input class="t icon" value="${esc(l.icon)}" data-l="${i}" data-k="icon"><input class="t" value="${esc(l.label)}" data-l="${i}" data-k="label"><input class="t" inputmode="numeric" value="${l.min}" data-l="${i}" data-k="min"></div>`).join('')}</div>
      <div class="card"><h3 style="margin-top:0">🎁 المكافآت</h3><p class="small muted" style="margin-top:0">تظهر في أسفل الشاشة. (برنامج المكافآت الكامل بنضيفه بعدين)</p>
        <label class="f">مكافأة الأسبوع</label><input class="t" id="rw" value="${esc(d.rewards.week)}" placeholder="مثال: طلعة آيسكريم 🍦">
        <label class="f">مكافأة الشهر</label><input class="t" id="rm" value="${esc(d.rewards.month)}" placeholder="مثال: لعبة يختارها 🎮">
        <label class="f">مكافأة السنة</label><input class="t" id="ry" value="${esc(d.rewards.year)}" placeholder="مثال: رحلة 🏝"></div>
      <button class="btn green block" id="saveCfg">حفظ الإعدادات 💾</button>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">📺 رابط شاشة العرض</h3>
        <input class="t" readonly value="${esc(displayUrl)}" id="durl" style="direction:ltr">
        <div class="row" style="margin-top:8px"><button class="btn blue sm" id="copy">نسخ الرابط</button><button class="btn ghost sm" id="backup">تنزيل نسخة احتياطية</button></div></div>`;
    $$('[data-m]', el).forEach(i => i.oninput = () => { const k = i.dataset.k; d.members[i.dataset.m][k] = k === 'pin' ? i.value.replace(/\D/g, '') : i.value; });
    $$('[data-photo]', el).forEach(i => i.onchange = async () => {
      const f = i.files[0]; if (!f) return;
      try { d.members[i.dataset.photo][i.dataset.k] = await resizeImage(f); draw(); toast('الصورة جاهزة، لا تنسى تضغط حفظ'); } catch { toast('ما قدرنا نقرأ الصورة'); }
    });
    $$('[data-clearph]', el).forEach(b => b.onclick = () => { const m = d.members[b.dataset.clearph]; delete m.photo; delete m.photoHappy; draw(); });
    $$('[data-c]', el).forEach(i => i.oninput = () => { d.categories[i.dataset.c][i.dataset.k] = i.value; });
    $$('[data-openc]', el).forEach(b => b.onclick = () => { openCat = openCat === +b.dataset.openc ? null : +b.dataset.openc; draw(); });
    const itRef = v => { const [i, j] = v.split('|').map(Number); return d.categories[i].items[j]; };
    $$('[data-it]', el).forEach(inp => inp.oninput = () => { const it = itRef(inp.dataset.it); it[inp.dataset.k] = inp.dataset.k === 'pts' ? (parseInt(inp.value, 10) || 0) : inp.value; });
    $$('[data-rmit]', el).forEach(b => b.onclick = () => { const [i, j] = b.dataset.rmit.split('|').map(Number); d.categories[i].items.splice(j, 1); draw(); });
    $$('[data-additem]', el).forEach(b => b.onclick = () => { const c = d.categories[+b.dataset.additem]; (c.items = c.items || []).push({ id: uid('i'), name: '', pts: 0, kids: [] }); draw(); });
    $$('[data-itkid]', el).forEach(b => b.onclick = () => {
      const [i, j, kid] = b.dataset.itkid.split('|'); const it = d.categories[+i].items[+j];
      const allKids = d.members.filter(m => m.role === 'kid').map(m => m.id);
      let cur = it.kids?.length ? [...it.kids] : [...allKids];
      cur = cur.includes(kid) ? cur.filter(x => x !== kid) : [...cur, kid];
      it.kids = cur.length === allKids.length ? [] : cur; draw();
    });
    $$('[data-val]', el).forEach(i => i.oninput = () => { d.values[i.dataset.val] = i.value; });
    $$('[data-rmval]', el).forEach(b => b.onclick = () => { d.values.splice(+b.dataset.rmval, 1); draw(); });
    $('#addVal', el).onclick = () => { d.values.push(''); draw(); };
    $$('[data-l]', el).forEach(i => i.oninput = () => { d.levels[i.dataset.l][i.dataset.k] = i.dataset.k === 'min' ? (parseInt(i.value, 10) || 0) : i.value; });
    $$('[data-rm]', el).forEach(b => b.onclick = () => { d.members.splice(+b.dataset.rm, 1); draw(); });
    $$('[data-rmc]', el).forEach(b => b.onclick = () => { d.categories.splice(+b.dataset.rmc, 1); draw(); });
    $$('[data-addm]', el).forEach(b => b.onclick = () => { const role = b.dataset.addm; const n = d.members.filter(m => m.role === 'kid').length; d.members.push({ id: uid(role === 'kid' ? 'k' : 'p'), role, name: '', pin: '', avatar: role === 'kid' ? AVATARS[n % 16] : '🧔', color: role === 'kid' ? COLORS[n % COLORS.length] : '#e67e22' }); draw(); });
    $('#addCat', el).onclick = () => { d.categories.push({ id: uid('c'), name: '', icon: '⭐' }); draw(); };
    $('#wt', el).oninput = e => (d.settings.weeklyTarget = parseInt(e.target.value, 10) || 400);
    $('#ws', el).onchange = e => (d.settings.weekStart = +e.target.value);
    $('#mp', el).onchange = e => (d.settings.maxPoints = +e.target.value);
    $('#st', el).onchange = e => (d.settings.speakTime = e.target.value || '19:30');
    $('#so', el).onchange = e => (d.settings.speakOn = e.target.checked);
    $('#annNow', el).onclick = () => { store.saveConfig({ ...JSON.parse(JSON.stringify(state.config)), announceAt: Date.now() }).catch(fail); toast('📣 الشاشة بتتكلم الحين'); };
    $('#rw', el).oninput = e => (d.rewards.week = e.target.value);
    $('#rm', el).oninput = e => (d.rewards.month = e.target.value);
    $('#ry', el).oninput = e => (d.rewards.year = e.target.value);
    $('#copy', el).onclick = () => { navigator.clipboard?.writeText(displayUrl).then(() => toast('انسخ ✅'), () => $('#durl').select()); };
    $('#backup', el).onclick = () => {
      const blob = new Blob([JSON.stringify({ config: state.config, entries: state.entries, projects: state.projects }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `nujoom-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    };
    $('#saveCfg', el).onclick = () => {
      d.members = d.members.filter(m => m.name.trim()).map(m => ({ ...m, name: m.name.trim() }));
      d.categories = d.categories.filter(c => c.name.trim()).map(c => ({ ...c, name: c.name.trim(), icon: c.icon.trim() || '⭐', items: (c.items || []).filter(it => it.name.trim()).map(it => ({ ...it, name: it.name.trim() })) }));
      d.values = d.values.map(v => v.trim()).filter(Boolean);
      if (!d.members.some(m => m.role === 'parent')) return toast('لازم يكون في واحد من الوالدين على الأقل');
      if (d.members.some(m => m.role === 'parent' && !/^\d{4}$/.test(m.pin))) return toast('رمز الوالدين لازم ٤ أرقام');
      if (d.members.some(m => m.pin && !/^\d{4}$/.test(m.pin))) return toast('الرمز ٤ أرقام (أو فاضي للأبناء)');
      if (!d.categories.length) return toast('لازم مجال واحد على الأقل');
      store.saveConfig(JSON.parse(JSON.stringify(d))).catch(fail);
      toast('انحفظت الإعدادات ✅');
      draw();
    };
  };
  draw();
  return {};
}

// ---------- شاشة العرض (عرض فقط) ----------
// الزينة حول الصورة تكثر كل ما زاد إنجاز الأسبوع
const DECOR_TIERS = [
  { at: 0, items: [] },
  { at: 0.1, items: ['⭐', '✨'] },
  { at: 0.3, items: ['⭐', '😊', '✨', '🌟'] },
  { at: 0.55, items: ['🎈', '⭐', '😄', '🌟', '🎈', '✨'] },
  { at: 0.8, items: ['🎈', '🌟', '😁', '🎉', '🎈', '⭐', '🥳', '✨', '🎊', '🌈'] },
];
function decorFor(p) { let t = 0; DECOR_TIERS.forEach((x, i) => { if (p >= x.at) t = i; }); return { tier: t, items: DECOR_TIERS[t].items }; }
function decorHtml(items) {
  return items.map((e, i, arr) => { const ang = Math.PI + ((i + 0.5) / arr.length) * Math.PI; const r = 62 + (i % 2) * 14; return `<span style="left:${50 + Math.cos(ang) * r}%;top:${50 + Math.sin(ang) * r}%;animation-delay:-${(i * 0.37).toFixed(2)}s">${e}</span>`; }).join('');
}
function photoFor(m, tier) { return safeImg(tier >= 3 && m.photoHappy ? m.photoHappy : m.photo) || safeImg(m.photoHappy); }
function faceHtml(m, tier, cls) {
  const img = photoFor(m, tier);
  return img ? `<div class="${cls} photo" style="background-image:url('${img}');border-color:${esc(m.color)}"></div>` : `<div class="${cls}" style="background:#fff;border-color:${esc(m.color)}">${esc(m.avatar)}</div>`;
}
// ترتيب الأسبوع (للاحتفال بالمتصدر فقط)
function weekBoard(kind = 'week', at) {
  return kids().map(k => ({ k, pts: at ? totalsBetween(k.id, at[0], at[1]) : totals(k.id, kind).pts })).sort((a, b) => b.pts - a.pts);
}
function totalsBetween(kidId, from, to) {
  return state.entries.reduce((a, e) => a + (e.kidId === kidId && e.status === 'approved' && e.createdAt >= from && e.createdAt < to ? Math.max(0, Number(e.score) || 0) : 0), 0);
}
function lastWeekChampion() {
  const end = periodStart('week'); const start = end - 7 * 86400000;
  const b = weekBoard('week', [start, end]);
  return b.length && b[0].pts > 0 && (b.length < 2 || b[0].pts > b[1].pts) ? b[0] : null;
}
// رسالة الشاشة اليومية: مدح للمتصدر، وتشجيع جماعي للباقين بدون ذكر مين الأخير
function dailyMessage() {
  const b = weekBoard(); const tgt = settings().weeklyTarget;
  if (!b.length) return null;
  const top = b[0];
  if (!top.pts) return { kid: null, title: 'يلا يا أبطال! 🌟', text: 'الأسبوع لسه في أوله، كل عمل حلو يعطيكم نجوم. مين بيسجل أول نجمة؟' };
  const others = b.slice(1).map(x => x.k.name);
  const tie = b[1] && b[1].pts === top.pts;
  const praise = tie ? `ما شاء الله! ${b.filter(x => x.pts === top.pts).map(x => x.k.name).join(' و')} متساوين في الصدارة!` : `ما شاء الله يا ${top.k.name}! أنت متصدر الأسبوع بـ ${top.pts} نقطة. الله يحفظك، استمر يا بطل! 👑`;
  const enc = others.length && !tie ? ` ويا ${others.join(' و')}، أنتم قريبين! كل عمل حلو اليوم يرفع البار حقكم. نؤمن فيكم 💪` : '';
  return { kid: tie ? null : top.k, title: tie ? '🔥 منافسة قوية!' : `👑 ${top.k.name} متصدر الأسبوع`, text: praise + enc, pct: Math.round((top.pts / tgt) * 100) };
}
function speak(text) {
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    const v = synth.getVoices().find(x => /^ar/i.test(x.lang));
    if (!v) return; // ما في صوت عربي على الجهاز: نكتفي بالرسالة على الشاشة
    const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '')); u.voice = v; u.lang = v.lang; u.rate = 0.95;
    synth.cancel(); synth.speak(u);
  } catch {}
}

function displayView() {
  const app = $('#app');
  const clouds = ['☁️', '☁️', '☁️', '🎈'].map((c, i) => `<span style="top:${10 + i * 20}%;animation-duration:${80 + i * 25}s;animation-delay:-${i * 23}s">${c}</span>`).join('');
  app.innerHTML = `<div class="display">
    <div class="clouds">${clouds}</div>
    <div class="d-head"><h1 class="d-title">⭐ نجوم البيت</h1><div class="d-scene-title" id="stitle"></div><div class="d-clock" id="clock"></div></div>
    <div class="d-values" id="vals"></div>
    <div id="bn" style="z-index:1"></div>
    <div class="d-stage" id="stage"></div>
    <div class="d-foot"><span class="lbl">آخر الإنجازات</span><div class="ticker"><div class="track" id="tick"></div></div><span class="d-reward" id="rew"></span></div>
    <button class="icon-btn d-fs" id="fs">⛶ ملء الشاشة</button>
  </div>`;
  $('#fs').onclick = () => { document.documentElement.requestFullscreen?.().catch(() => {}); speechSynthesis?.getVoices(); };
  speechSynthesis?.getVoices?.();

  // المشاهد تتبدل: السباق (الأساسي)، المجالات، المشاريع، وأول يوم في الأسبوع: بطل الأسبوع الماضي
  const fixed = location.hash.split('/')[1];
  const SCENES = { main: { label: '🏆 أبطال الأسبوع', ms: 45000 }, projects: { label: '🎯 مشاريعنا لهالسنة', ms: 15000 }, champ: { label: '🏆 بطل الأسبوع الماضي', ms: 12000 } };
  const sceneList = () => {
    const l = ['main', 'projects'];
    const firstDay = Date.now() - periodStart('week') < 86400000;
    if (firstDay && lastWeekChampion()) l.unshift('champ');
    return l;
  };
  let si = 0; let scene = SCENES[fixed] ? fixed : 'main';

  const seen = new Map(state.entries.map(e => [e.id, e.status]));
  let ready = !!state.loaded.entries;
  const queue = []; let showing = false;
  let lastLeader = null; const lastPts = {};

  const drawClock = () => {
    const now = Date.now();
    $('#clock').innerHTML = `<b>${fmtDate(now, { hour: 'numeric', minute: '2-digit' })}</b><span>${fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</span><br><span>${new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(now)}</span>`;
  };
  const drawValues = () => { $('#vals').innerHTML = (state.config.values || []).map(v => `<span>${esc(v)}</span>`).join(''); };

  // المشهد الأساسي: فوق منصة التتويج (المجموع الكلي)، وتحت بارات كل مجال جنب بعض
  const drawMain = () => {
    const ks = kids(); const cs = state.config.categories; const tgt = settings().weeklyTarget;
    const board = ks.map(k => ({ k, t: totals(k.id, 'week') })).sort((a, b) => b.t.pts - a.t.pts);
    // الترتيب: المتساوين ياخذون نفس المركز
    let rank = 0, prev = null; board.forEach((x, i) => { if (x.t.pts !== prev) { rank = i + 1; prev = x.t.pts; } x.rank = rank; });
    const order = board.length >= 3 ? [board[1], board[0], board[2], ...board.slice(3)] : board.length === 2 ? [board[1], board[0]] : board;
    const heights = { 1: 58, 2: 44, 3: 33 };
    const medal = { 1: '🥇', 2: '🥈', 3: '🥉' };
    const podium = `<div class="podium">${order.map(x => {
      const pct = clamp(x.t.pts / tgt, 0, 1); const dec = decorFor(pct); const lead = x.rank === 1 && x.t.pts > 0;
      const bump = lastPts[x.k.id] !== undefined && lastPts[x.k.id] !== x.t.pts; lastPts[x.k.id] = x.t.pts;
      return `<div class="pod">
        <div class="pod-face">${lead ? '<div class="crown">👑</div>' : ''}<div class="decor">${decorHtml(dec.items)}</div>${faceHtml(x.k, dec.tier, 'kav')}</div>
        <div class="pod-name">${esc(x.k.name)}</div>
        <div class="pod-block" style="height:${heights[x.rank] || 26}%;--c:${esc(x.k.color)}">
          <div class="pod-rank">${medal[x.rank] || x.rank}</div>
          <div class="pod-pts ${bump ? 'bump' : ''}">${x.t.pts}<small> نقطة</small></div>
          <div class="pod-goal"><span style="width:${Math.round(pct * 100)}%"></span></div>
        </div></div>`;
    }).join('')}</div>`;
    const tot = ks.map(k => totals(k.id, 'week'));
    const maxV = Math.max(1, ...tot.flatMap(t => cs.map(c => t.byCat[c.id] || 0)));
    const bars = `<div class="clusters">${cs.map(c => `<div class="cluster">
      <div class="cl-bars">${ks.map((k, i) => { const v = tot[i].byCat[c.id] || 0; const best = v > 0 && v === Math.max(...tot.map(t => t.byCat[c.id] || 0));
        return `<div class="cb"><div class="cb-col" style="height:${4 + (v / maxV) * 96}%;--c:${esc(k.color)}"><div class="cb-top">${best ? '<i>⭐</i>' : ''}<b>${v}</b>${faceHtml(k, 0, 'cb-face')}</div></div></div>`; }).join('')}</div>
      <div class="cl-name"><span>${esc(c.icon)}</span>${esc(c.name)}</div>
    </div>`).join('')}</div>`;
    const daysLeft = 7 - Math.floor((Date.now() - periodStart('week')) / 86400000);
    return `<div class="main">
      <div class="main-top">${podium}<div class="main-side"><div class="ms-goal">🎯 هدف الأسبوع<br><b>${tgt}</b></div>${daysLeft > 0 ? `<div class="ms-days">⏳ باقي<br><b>${daysLeft}</b> ${daysLeft <= 2 ? (daysLeft === 1 ? 'يوم' : 'يومين') : 'أيام'}</div>` : ''}</div></div>
      ${bars}</div>`;
  };
  const drawProjects = () => {
    const all = [...kids(), ...parents()];
    return `<div class="pgrid" style="grid-template-columns:repeat(${Math.max(1, all.length)}, minmax(0,1fr))">${all.map(m => {
      const ps = projectsOf(m.id).slice(0, 4);
      return `<div class="pcard"><div class="pc-head">${faceHtml(m, 0, 'pav')}<b>${esc(m.name)}</b></div>
        ${ps.length ? ps.map(p => { const pct = projectPct(p); const ws = weekStepOf(p); return `<div class="dproj">
          <div class="dp-top"><span>${esc(p.icon || '🎯')} ${esc(p.title)}</span><b>${pct}%</b></div>
          <div class="dp-bar"><span style="width:${pct}%;background:${esc(m.color)}"></span></div>
          ${ws ? `<div class="dp-week">📌 هالأسبوع: ${esc(ws.title)}</div>` : ''}</div>`; }).join('') : '<div class="muted small" style="text-align:center;padding:2vh 0">🌱 مشاريع جاية قريب</div>'}
      </div>`; }).join('')}</div>`;
  };
  const drawChamp = () => {
    const c = lastWeekChampion(); if (!c) return drawMain();
    return `<div class="champ"><div class="champ-face"><div class="decor big">${decorHtml(DECOR_TIERS[4].items)}</div>${faceHtml(c.k, 4, 'kav')}</div>
      <div class="champ-t">🏆 ${esc(c.k.name)} بطل الأسبوع الماضي!</div><div class="champ-s">${c.pts} نقطة · فخورين فيك يا بطل 💛</div></div>`;
  };
  const drawScene = () => {
    $('#stitle').textContent = SCENES[scene].label;
    $('#stage').className = 'd-stage scene-' + scene;
    $('#stage').innerHTML = { main: drawMain, projects: drawProjects, champ: drawChamp }[scene]();
  };
  const drawFoot = () => {
    const recent = sortedEntries().filter(e => e.status === 'approved' && member(e.kidId) && e.score > 0).slice(0, 12);
    $('#tick').innerHTML = recent.length ? recent.map(e => { const k = member(e.kidId); const c = cat(e.catId); return `<span>${esc(k.avatar)} ${esc(k.name)} ⭐ +${e.score} ${esc(c.icon)} ${esc(e.desc || c.name)}</span>`; }).join('') : '<span>🌟 كل عمل حلو يحسب لك نقاط! 🌟</span>';
    const r = state.config.rewards || {};
    $('#rew').textContent = r.week ? `🎁 مكافأة الأسبوع: ${r.week}` : '';
  };

  // نافذة الاحتفال (اعتماد جديد، متصدر جديد، رسالة اليوم، بطل الأسبوع)
  const showNext = () => {
    if (showing || !queue.length) return;
    showing = true;
    const q = queue.shift(); const box = $('#celebrate');
    const img = q.kid && safeImg(q.kid.photoHappy || q.kid.photo);
    const faceEl = q.kid ? (img ? `<div class="cel-photo" style="background-image:url('${img}')"></div>` : `<div class="e">${esc(q.kid.avatar)}</div>`) : `<div class="e">${q.emoji || '🎉'}</div>`;
    box.innerHTML = `<div class="msg ${q.long ? 'long' : ''}">${faceEl}<div class="t">${esc(q.title)}</div><div class="s">${esc(q.text || '')}</div></div>`;
    box.hidden = false;
    if (q.confetti !== false) for (let i = 0; i < 40; i++) { const s = document.createElement('div'); s.className = 'confetti'; s.textContent = ['⭐', '🎉', '✨', '🌟', '🎈'][i % 5]; s.style.left = Math.random() * 100 + 'vw'; s.style.animationDuration = 2 + Math.random() * 2.5 + 's'; s.style.animationDelay = Math.random() * .8 + 's'; document.body.appendChild(s); setTimeout(() => s.remove(), 5500); }
    if (q.speak) speak(q.speak);
    setTimeout(() => { box.hidden = true; showing = false; setTimeout(showNext, 500); }, q.ms || 4500);
  };
  const announce = () => {
    const m = dailyMessage(); if (!m) return;
    queue.push({ kid: m.kid, emoji: '📣', title: m.title, text: m.text, speak: m.text, ms: 16000, long: true });
    showNext();
  };
  let lastAnnounceAt = state.config.announceAt || 0;

  const update = () => {
    $('#bn').innerHTML = banners();
    if (ready) for (const e of state.entries) {
      if (e.status === 'approved' && seen.get(e.id) !== 'approved' && e.score > 0 && Date.now() - (e.approvedAt || e.createdAt) < 10 * 60000) {
        const k = member(e.kidId); const c = cat(e.catId);
        if (k) queue.push({ kid: k, title: `${k.name} ⭐ +${e.score}`, text: `${c.icon} ${e.desc || c.name}` });
      }
    }
    state.entries.forEach(e => seen.set(e.id, e.status));
    // متصدر جديد؟ نحتفل فيه
    const b = weekBoard(); const leader = b[0] && b[0].pts > 0 && (!b[1] || b[0].pts > b[1].pts) ? b[0].k.id : null;
    if (ready && leader && lastLeader !== null && leader !== lastLeader) { const k = member(leader); queue.push({ kid: k, title: `🚀 ${k.name} صار في الصدارة!`, text: 'منافسة حلوة يا أبطال، مين بيرد؟ 😄', ms: 6000 }); }
    if (state.loaded.entries) { lastLeader = leader ?? lastLeader ?? ''; ready = true; }
    // زر "خل الشاشة تتكلم الحين" من لوحة الوالدين
    const at = state.config.announceAt || 0;
    if (at > lastAnnounceAt) { lastAnnounceAt = at; if (Date.now() - at < 5 * 60000) announce(); }
    drawValues(); drawScene(); drawFoot(); showNext();
  };

  const tickMinute = () => {
    const d = new Date(); const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const s = settings(); const today = d.toDateString();
    if (s.speakOn !== false && hm === (s.speakTime || '19:30') && localStorage.getItem('nj_spoke') !== today) { localStorage.setItem('nj_spoke', today); announce(); }
    // أول يوم في الأسبوع: احتفال ببطل الأسبوع الماضي (مرة وحدة)
    const wk = String(periodStart('week'));
    const champ = lastWeekChampion();
    if (champ && state.loaded.entries && localStorage.getItem('nj_champ') !== wk) { localStorage.setItem('nj_champ', wk); queue.push({ kid: champ.k, title: `🏆 ${champ.k.name} بطل الأسبوع!`, text: `${champ.pts} نقطة. مبروك يا بطل، والأسبوع الجديد بدأ للكل 🌟`, speak: `مبروك يا ${champ.k.name}، أنت بطل الأسبوع!`, ms: 10000 }); showNext(); }
    if (d.getHours() === 3 && d.getMinutes() < 2 && navigator.onLine) location.reload();
  };
  let sceneTimer;
  const nextScene = () => {
    if (!SCENES[fixed]) { const l = sceneList(); si = (si + 1) % l.length; scene = l[si]; drawScene(); }
    sceneTimer = setTimeout(nextScene, SCENES[scene].ms);
  };
  drawClock(); update(); tickMinute();
  sceneTimer = setTimeout(nextScene, SCENES[scene].ms);
  const timers = [setInterval(drawClock, 15000), setInterval(tickMinute, 30000)];
  let lock = null;
  const keepAwake = () => navigator.wakeLock?.request('screen').then(l => (lock = l)).catch(() => {});
  const onVis = () => { if (document.visibilityState === 'visible') keepAwake(); };
  keepAwake(); document.addEventListener('visibilitychange', onVis);
  return { update, destroy() { timers.forEach(clearInterval); clearTimeout(sceneTimer); document.removeEventListener('visibilitychange', onVis); lock?.release?.(); $('#celebrate').hidden = true; } };
}

start();
