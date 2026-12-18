// نجوم البيت: شاشة تحفيز العائلة
// صفحة وحدة فيها: شاشة الدخول، لوحة الأبناء، لوحة الوالدين، وشاشة العرض (#display) للعرض فقط

import { TEMPLATES, AGE_GROUPS, ageGroup, ageMatch, THEMES, themeFor, REWARDS, REWARD_KINDS } from './templates.js';

const FIREBASE_VERSION = '11.0.2';
const LS = { session: 'nj_session', cfg: 'nj_demo_config', snapshot: 'nj_last_snapshot', family: 'nj_family' };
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

const state = { config: null, configKnown: false, entries: [], projects: [], loaded: {}, online: navigator.onLine, leagues: {} };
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
const kids = () => members().filter(m => m.role === 'kid' && m.status !== 'pending');
const parents = () => members().filter(m => m.role === 'parent');
const member = id => members().find(m => m.id === id);
// البند يطلع للولد إذا انختار له بالاسم، أو إذا يناسب فئته العمرية، أو إذا للكل
function itemsFor(c, kidId) {
  const k = member(kidId); const g = ageGroup(kidAge(k));
  return (c.items || []).filter(it => it.kids?.length ? it.kids.includes(kidId) : ageMatch(it.ages, g));
}
const cat = id => (state.config?.categories || []).find(c => c.id === id) || { id, name: 'أخرى', icon: '⭐' };
const settings = () => ({ weekStart: 5, maxPoints: 10, weeklyTarget: 400, period: 'week', scoring: 'self', ...(state.config?.settings || {}) });
// فترة المنافسة: أسبوعية أو يومية
const P = () => (settings().period === 'day' ? 'day' : 'week');
const PL = () => (P() === 'day' ? 'اليوم' : 'هالأسبوع');
const levels = () => [...(state.config?.levels || DEFAULT_LEVELS)].sort((a, b) => b.min - a.min);
const levelFor = n => levels().find(l => n >= l.min) || levels()[levels().length - 1];

function periodStart(kind, now = new Date()) {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  if (kind === 'day') { /* بداية اليوم */ }
  else if (kind === 'week') d.setDate(d.getDate() - ((d.getDay() - settings().weekStart + 7) % 7));
  else if (kind === 'month') d.setDate(1);
  else if (kind === 'season') d.setMonth(Math.floor(d.getMonth() / 3) * 3, 1);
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
const weekPct = kidId => clamp(totals(kidId, P()).pts / Math.max(1, settings().weeklyTarget), 0, 1);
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
    familyId: () => 'demo',
    subscribe(handlers) { h = handlers; setTimeout(emit, 0); },
    async createFamily(c) { write(LS.cfg, { ...c, joinCode: 'DEMO' }); emit(); return 'demo'; },
    async joinFamily() { throw new Error('demo'); },
    leave() { [LS.cfg, ...COLS.map(key)].forEach(k => localStorage.removeItem(k)); },
    async saveConfig(c) { write(LS.cfg, c); emit(); },
    async add(c, d) { const l = read(key(c), []); l.push({ ...d, id: uid('x') }); write(key(c), l); emit(); },
    async update(c, id, p) { write(key(c), read(key(c), []).map(x => (x.id === id ? { ...x, ...p } : x))); emit(); },
    async remove(c, id) { write(key(c), read(key(c), []).filter(x => x.id !== id)); emit(); },
    googleUser: () => null,
    async signInGoogle() { throw new Error('demo'); },
    deviceId: () => 'this',
    async enablePush() { return null; }, async setPushPrefs() {},
    async touchDevice(info) { const d = read('nj_demo_devices', {}); d.this = { ...(d.this || {}), ...info, lastSeen: Date.now() }; write('nj_demo_devices', d); },
    watchDevices(cb) { const go = () => cb(Object.entries(read('nj_demo_devices', {})).map(([id, x]) => ({ id, ...x }))); setTimeout(go, 0); const t = setInterval(go, 3000); return () => clearInterval(t); },
    async removeDevice(id) { const d = read('nj_demo_devices', {}); delete d[id]; write('nj_demo_devices', d); },
    // الدوري بين العوائل (في وضع التجربة كله على هالجهاز)
    async createLeague(name, title) { const L = read('nj_demo_leagues', {}); const lid = uid('L'); const code = newCode(); L[lid] = { name, code, members: ['demo'], createdBy: 'demo', scores: {} }; write('nj_demo_leagues', L); return { lid, code }; },
    async peekLeague(code) { const L = read('nj_demo_leagues', {}); const lid = Object.keys(L).find(k => L[k].code === code); if (!lid) throw new Error('notfound'); const f = L[lid].scores[L[lid].createdBy]; return { lid, name: L[lid].name, from: f?.title || '' }; },
    async joinLeague(code) { const L = read('nj_demo_leagues', {}); const lid = Object.keys(L).find(k => L[k].code === code); if (!lid) throw new Error('notfound'); if (!L[lid].members.includes('demo')) L[lid].members.push('demo'); write('nj_demo_leagues', L); return { lid, name: L[lid].name }; },
    async leaveLeague(lid) { const L = read('nj_demo_leagues', {}); if (L[lid]) { L[lid].members = L[lid].members.filter(x => x !== 'demo'); delete L[lid].scores.demo; write('nj_demo_leagues', L); } },
    async renameLeague(lid, name, groupNames) { const L = read('nj_demo_leagues', {}); if (L[lid]) { L[lid].name = name; L[lid].groupNames = groupNames; write('nj_demo_leagues', L); } },
    async publishScore(lid, data) { const L = read('nj_demo_leagues', {}); if (L[lid]?.members.includes('demo')) { L[lid].scores.demo = data; write('nj_demo_leagues', L); } },
    watchLeague(lid, cb) { const go = () => { const x = read('nj_demo_leagues', {})[lid]; cb(x ? { name: x.name, groupNames: x.groupNames || {}, members: x.members, scores: Object.fromEntries(Object.entries(x.scores).filter(([k]) => x.members.includes(k))) } : null); }; setTimeout(go, 0); const t = setInterval(go, 3000); return () => clearInterval(t); },
  };
}

// ---------- التخزين: Firebase (لكل عائلة مساحتها المقفولة، ويشتغل بدون نت ويزامن بعدين) ----------
// families/{fid}: إعدادات العائلة + رمز الانضمام. families/{fid}/devices/{uid}: الأجهزة المنضمة.
// families/{fid}/entries و projects: النقاط والمشاريع. joinCodes/{code}: يدل على العائلة من الرمز.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), n => CODE_CHARS[n % CODE_CHARS.length]).join('');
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
      else Au.signInAnonymously(auth).catch(err => { console.warn(err); if (navigator.onLine) toast('تعذّر الاتصال: ' + (err.code || '')); });
    });
  });
  const fid = () => localStorage.getItem(LS.family);
  const fam = (...p) => F.doc(db, 'families', fid(), ...p);
  const col = c => F.collection(db, 'families', fid(), c);
  const bg = p => { p.catch(fail); };
  const unsubs = []; let subHandlers = null;
  // الحساب مربوط من قبل بجهاز ثاني: ندخل فيه ونربط هالجهاز بالعائلة من جديد
  const adoptGoogle = async (e, saved) => {
    if (e.code !== 'auth/credential-already-in-use' && e.code !== 'auth/email-already-in-use') throw e;
    const cred = Au.GoogleAuthProvider.credentialFromError(e); if (!cred) throw e;
    const code = saved?.code || state.config?.joinCode; const id = saved?.fid || fid();
    await Au.signInWithCredential(auth, cred);
    if (id && code) await F.setDoc(F.doc(db, 'families', id, 'devices', auth.currentUser.uid), { code, joinedAt: Date.now() }, { merge: true });
    if (id && subHandlers) store.subscribe(subHandlers);
  };
  const pendingRedirect = sessionStorage.getItem('nj_g_redirect');
  if (pendingRedirect) {
    sessionStorage.removeItem('nj_g_redirect');
    try { await Au.getRedirectResult(auth); } catch (e) { try { await adoptGoogle(e, JSON.parse(pendingRedirect)); } catch (e2) { console.warn(e2); setTimeout(() => toast('ما ضبط الدخول بقوقل (' + (e2.code || e2.message) + ')', 8000), 1500); } }
  }
  return {
    mode: 'cloud',
    familyId: fid,
    async createFamily(config) {
      if (!auth.currentUser) throw new Error('auth');
      const uidNow = auth.currentUser.uid;
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        if ((await F.getDoc(F.doc(db, 'joinCodes', code))).exists()) continue;
        const ref = F.doc(F.collection(db, 'families'));
        await F.setDoc(ref, { ...config, joinCode: code, createdBy: uidNow, createdAt: Date.now() });
        await F.setDoc(F.doc(db, 'families', ref.id, 'devices', uidNow), { code, joinedAt: Date.now() });
        await F.setDoc(F.doc(db, 'joinCodes', code), { fid: ref.id });
        localStorage.setItem(LS.family, ref.id);
        return ref.id;
      }
      throw new Error('code');
    },
    async joinFamily(code) {
      if (!auth.currentUser) throw new Error('auth');
      const snap = await F.getDoc(F.doc(db, 'joinCodes', code));
      if (!snap.exists()) throw new Error('notfound');
      const id = snap.data().fid;
      await F.setDoc(F.doc(db, 'families', id, 'devices', auth.currentUser.uid), { code, joinedAt: Date.now() });
      localStorage.setItem(LS.family, id);
      return id;
    },
    leave() {
      const id = fid(); unsubs.splice(0).forEach(u => u());
      if (id && auth.currentUser) F.deleteDoc(F.doc(db, 'families', id, 'devices', auth.currentUser.uid)).catch(() => {});
      localStorage.removeItem(LS.family);
    },
    subscribe(h) {
      subHandlers = h;
      unsubs.splice(0).forEach(u => u());
      if (!fid()) return;
      const lost = err => { console.error(err); if (err.code === 'permission-denied') h.lost?.(); };
      unsubs.push(F.onSnapshot(fam(), { includeMetadataChanges: true }, s => h.config(s.exists() ? s.data() : null, s.metadata.fromCache), lost));
      const since = Date.now() - 400 * 86400000;
      unsubs.push(F.onSnapshot(F.query(col('entries'), F.where('createdAt', '>=', since)), s => h.col('entries', s.docs.map(d => ({ ...d.data(), id: d.id }))), lost));
      unsubs.push(F.onSnapshot(col('projects'), s => h.col('projects', s.docs.map(d => ({ ...d.data(), id: d.id }))), lost));
    },
    async saveConfig(c) { bg(F.setDoc(fam(), c, { merge: true })); },
    async add(c, d) { bg(F.setDoc(F.doc(col(c)), d)); },
    async update(c, id, p) { bg(F.updateDoc(F.doc(col(c), id), p)); },
    async remove(c, id) { bg(F.deleteDoc(F.doc(col(c), id))); },
    // دخول الوالدين بحساب Google: نربطه بنفس الجهاز (نفس المعرف)، ولو الحساب مستخدم بجهاز ثاني ندخل فيه ونسجل الجهاز من جديد برمز العائلة
    googleUser() { const u = auth.currentUser; const g = u?.providerData?.find(x => x.providerId === 'google.com'); return g ? { email: g.email, name: g.displayName } : null; },
    async signInGoogle() {
      const provider = new Au.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
      // التطبيق المثبت على الآيفون ما يدعم النوافذ المنبثقة: نروح لصفحة قوقل ونرجع
      const useRedirect = window.NJ_SELF_AUTH && (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
      if (useRedirect) { sessionStorage.setItem('nj_g_redirect', JSON.stringify({ fid: fid(), code: state.config?.joinCode })); await Au.linkWithRedirect(auth.currentUser, provider); return null; }
      try { await Au.linkWithPopup(auth.currentUser, provider); }
      catch (e) {
        if (window.NJ_SELF_AUTH && /popup-blocked|operation-not-supported|cancelled-popup/.test(e.code || '')) { sessionStorage.setItem('nj_g_redirect', JSON.stringify({ fid: fid(), code: state.config?.joinCode })); await Au.linkWithRedirect(auth.currentUser, provider); return null; }
        await adoptGoogle(e);
      }
      return this.googleUser();
    },
    deviceId: () => auth.currentUser?.uid,
    async touchDevice(info) { if (!fid() || !auth.currentUser) return; await F.setDoc(F.doc(db, 'families', fid(), 'devices', auth.currentUser.uid), { ...info, lastSeen: Date.now() }, { merge: true }); },
    watchDevices(cb) { return F.onSnapshot(F.collection(db, 'families', fid(), 'devices'), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => console.warn(e)); },
    async removeDevice(id) { await F.deleteDoc(F.doc(db, 'families', fid(), 'devices', id)); },
    // إشعارات حقيقية حتى لو التطبيق مقفل (Firebase Cloud Messaging)
    async enablePush(prefs = {}) {
      if (!fid() || !auth.currentUser) return null;
      const M = await import(base + 'firebase-messaging.js');
      if (!(await M.isSupported())) return null;
      const reg = await navigator.serviceWorker.ready;
      const token = await M.getToken(M.getMessaging(app), { serviceWorkerRegistration: reg });
      if (!token) return null;
      await F.setDoc(F.doc(db, 'families', fid(), 'devices', auth.currentUser.uid), { fcmToken: token, pushAt: Date.now(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...prefs }, { merge: true });
      return token;
    },
    async setPushPrefs(prefs) { if (fid() && auth.currentUser) await F.setDoc(F.doc(db, 'families', fid(), 'devices', auth.currentUser.uid), prefs, { merge: true }); },
    // الدوري بين العوائل: leagues/{lid} فيه العوائل المشتركة، وكل عائلة تنشر نسبها فقط في scores/{fid}
    async createLeague(name) {
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        if ((await F.getDoc(F.doc(db, 'leagueCodes', code))).exists()) continue;
        const ref = F.doc(F.collection(db, 'leagues'));
        await F.setDoc(ref, { name, code, members: [fid()], createdBy: fid(), by: fid(), lastCode: code, createdAt: Date.now() });
        await F.setDoc(F.doc(db, 'leagueCodes', code), { lid: ref.id, fid: fid() });
        return { lid: ref.id, code };
      }
      throw new Error('code');
    },
    async peekLeague(code) {
      const s = await F.getDoc(F.doc(db, 'leagueCodes', code)); if (!s.exists()) throw new Error('notfound');
      const { lid } = s.data(); const l = (await F.getDoc(F.doc(db, 'leagues', lid))).data();
      const from = (await F.getDoc(F.doc(db, 'leagues', lid, 'scores', l.createdBy)).catch(() => null))?.data()?.title || '';
      return { lid, name: l.name, from };
    },
    async joinLeague(code) {
      const s = await F.getDoc(F.doc(db, 'leagueCodes', code)); if (!s.exists()) throw new Error('notfound');
      const { lid } = s.data(); const ref = F.doc(db, 'leagues', lid); const l = (await F.getDoc(ref)).data();
      if (!l.members.includes(fid())) await F.updateDoc(ref, { members: [...l.members, fid()], by: fid(), lastCode: code });
      return { lid, name: l.name };
    },
    async leaveLeague(lid) {
      const ref = F.doc(db, 'leagues', lid);
      await F.deleteDoc(F.doc(db, 'leagues', lid, 'scores', fid())).catch(() => {});
      const l = (await F.getDoc(ref)).data();
      if (l?.members.includes(fid())) await F.updateDoc(ref, { members: l.members.filter(x => x !== fid()), by: fid() });
    },
    async renameLeague(lid, name, groupNames) { await F.updateDoc(F.doc(db, 'leagues', lid), { name, groupNames, by: fid() }); },
    async publishScore(lid, data) { await F.setDoc(F.doc(db, 'leagues', lid, 'scores', fid()), data); },
    watchLeague(lid, cb) {
      let meta = null, scores = {};
      const emit = () => cb(meta ? { ...meta, scores: Object.fromEntries(Object.entries(scores).filter(([k]) => meta.members.includes(k))) } : null);
      const u1 = F.onSnapshot(F.doc(db, 'leagues', lid), s => { meta = s.exists() ? s.data() : null; emit(); }, e => console.warn(e));
      const u2 = F.onSnapshot(F.collection(db, 'leagues', lid, 'scores'), s => { scores = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); emit(); }, e => console.warn(e));
      return () => { u1(); u2(); };
    },
  };
}

// ---------- عرض العائلة النموذجية ----------
// أي عائلة جديدة تقدر تشوف المنصة "معبّاة" بعائلة مثالية، وبعدين تضغط "ابدأ عائلتك" ويتصفر كل شيء
const SHOWCASE_GENERIC = {
  title: 'بيت أبو سلمان', league: 'دوري بيت الجد',
  parents: [{ name: 'بابا', avatar: '👨', pin: '1234' }, { name: 'ماما', avatar: '👩', pin: '5678' }],
  kids: [
    { name: 'سلمان', avatar: '🦁', age: 15, pin: '1111', theme: 'space', bio: 'أحب الفلك والبرمجة', dream: 'مهندس فضاء 🚀', likes: 'كرة القدم، الروبوتات' },
    { name: 'نورة', avatar: '🦄', age: 10, pin: '2222', theme: 'unicorn', bio: 'أحب الرسم والقراءة', dream: 'طبيبة أطفال', likes: 'الرسم، القصص' },
    { name: 'حمد', avatar: '🐼', age: 6, pin: '3333', theme: 'cars', bio: 'أحب السيارات', dream: 'طيار ✈️', likes: 'الليغو' },
  ],
};
function showcaseActive() { try { return localStorage.getItem('nj_showcase') === '1'; } catch { return false; } }
function buildShowcase(pre) {
  const now = Date.now(); const day = 864e5;
  const t = TEMPLATES.nujoom; let n = 0; const id = p => p + (++n).toString(36) + Math.random().toString(36).slice(2, 6);
  const birthOf = age => { const d = new Date(); d.setFullYear(d.getFullYear() - age); d.setMonth((age * 3) % 12, 10 + (age % 15)); if (d > new Date()) d.setFullYear(d.getFullYear() - 1); return d.toISOString().slice(0, 10); };
  const members = [
    ...pre.parents.map((p, i) => ({ id: id('p'), role: 'parent', name: p.name, pin: p.pin, avatar: p.avatar, color: ['#e67e22', '#ff6fb5'][i % 2] })),
    ...pre.kids.map((k, i) => ({ id: id('k'), role: 'kid', name: k.name, birth: birthOf(k.age), age: k.age, pin: k.pin, avatar: k.avatar, color: COLORS[i % COLORS.length], theme: k.theme, bio: k.bio, dream: k.dream, likes: k.likes })),
  ];
  const categories = t.categories.map(c => ({ ...c, id: id('c'), items: c.items.map(x => ({ ...JSON.parse(JSON.stringify(x)), id: id('i') })) }));
  const config = {
    title: pre.title, members, categories, values: t.values,
    settings: { weekStart: 5, maxPoints: 10, weeklyTarget: 400, period: 'week', scoring: 'self', remindedPct: 50, defaultPts: 10, speakOn: true, speakTime: '19:30' },
    badges: { good: 80, tiers: [3, 6, 12], delta: 5, weeks: 3, hold: 90, joker: true }, levels: DEFAULT_LEVELS, rewards: { week: '', month: '', year: '' }, template: 'nujoom',
    profile: { city: pre.city || 'ahsa', madhhab: pre.madhhab || 'shia' },
  };
  { const t0 = ymd(now); const ev = (dd, n, title, type) => ({ id: id('ev'), title, start: addDays(t0, dd), end: addDays(t0, dd + n - 1), type, icon: CAL_TYPES[type].icon, source: 'manual' });
    config.calendar = { packs: { islamic: true, ahlulbayt: (pre.madhhab || 'shia') === 'shia', school: true, birthdays: true }, hijriOffset: 0, feeds: [],
      events: [ev(1, 1, 'زيارة بيت الجد 🏡', 'other'), ev(6, 1, 'طلعة البر والكشتة 🏕️', 'trip'), ev(29, 4, 'سفرة العائلة ✈️', 'trip')] }; }
  const kidsM = members.filter(m => m.role === 'kid'); const parentsM = members.filter(m => m.role === 'parent');
  const wk = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() - 5 + 7) % 7)); return d.getTime(); })();
  const entries = []; const W = 15;
  // كل أسبوع فوق ٨٥٪ في كل المساحات، ويتحسنون شوي شوي
  kidsM.forEach((k, ki) => {
    const g = ageGroup(k.age);
    for (let w = W; w >= 0; w--) {
      const start = wk - w * 7 * day; const elapsed = w === 0 ? Math.max(1, Math.min(7, (now - wk) / day)) : 7;
      const pct = w === 0 ? Math.min(0.97, 0.6 + elapsed * 0.06) : Math.min(1, 0.86 + (W - w) * 0.008 + (kidsM.length - ki) * 0.012);
      const perArea = Math.round(50 * pct);
      categories.forEach((c, ci) => {
        const its0 = c.items.filter(x => ageMatch(x.ages, g)); const its = its0.length ? its0 : c.items; let left = perArea; let j = 0;
        while (left > 0) {
          const it = its[(j + w + ki) % its.length]; const reminded = (j + w + ci) % 9 === 0; const sc = reminded ? 5 : 10; left -= sc;
          const at = Math.min(now - 60000, start + ((j * 7 + ci * 3 + ki) % Math.max(1, Math.floor(elapsed * 24))) * 3600e3 + 8 * 3600e3);
          entries.push({ id: id('e'), kidId: k.id, catId: c.id, itemId: it.id, kind: 'item', desc: it.name, base: 10, selfLevel: reminded ? 'reminded' : 'init', score: sc, level: reminded ? 'reminded' : 'init', status: 'approved', createdAt: at, approvedAt: at + 1800e3, approvedBy: parentsM[j % parentsM.length].id, createdBy: k.id });
          j++;
        }
      });
    }
  });
  // نجوم فخر (الابن كتبها بنفسه والوالدين أعطوه كامل النقاط)
  const PROUD = [
    [0, 'قريت دعاء كميل مع جدي في الحسينية وساعدته بالمشي', 'رفعت راسنا 👑'], [0, 'شرحت لأخوي درس الرياضيات لين فهمه', 'هذا اللي نبيه منك 🌟'], [0, 'نظمت جدول مذاكرتي للاختبارات بنفسي', 'ما شاء الله عليك!'],
    [1, 'سويت بطاقة شكر لمعلمتي', 'فخورين فيك 💛'], [1, 'رتبت غرفتي وغرفة أخوي بدون ما أحد يقول', 'الله يحفظك يا بطلة'], [1, 'تصدقت من مصروفي', 'ما شاء الله عليك!'],
    [2, 'صليت مع بابا في المسجد', 'الله يحفظك يا بطل'], [2, 'ساعدت ماما في ترتيب السفرة', 'فخورين فيك 💛'],
  ];
  PROUD.forEach(([ki, desc, praise], i) => { const k = kidsM[ki % kidsM.length]; const at = now - (i * 2 + 1) * 3 * 3600e3; entries.push({ id: id('e'), kidId: k.id, catId: categories[(i * 3) % categories.length].id, kind: 'proud', desc, base: 10, selfLevel: 'init', score: 15, level: 'init', status: 'approved', star: true, praise, praisedBy: parentsM[i % parentsM.length].name, createdAt: at, approvedAt: at + 900e3, createdBy: k.id }); });
  // طلبات تنتظر الاعتماد (عشان الوالدين يشوفون كيف)
  entries.push({ id: id('e'), kidId: kidsM[1 % kidsM.length].id, catId: categories[3].id, itemId: categories[3].items[1].id, kind: 'item', desc: categories[3].items[1].name, base: 10, selfLevel: 'init', score: null, status: 'pending', createdAt: now - 25 * 60000, createdBy: kidsM[1 % kidsM.length].id });
  entries.push({ id: id('e'), kidId: kidsM[2 % kidsM.length].id, catId: categories[4].id, kind: 'proud', desc: 'سقيت الزرع في الحوش بروحي', base: 10, selfLevel: 'init', score: null, status: 'pending', createdAt: now - 10 * 60000, createdBy: kidsM[2 % kidsM.length].id });
  // مشاريع السنة وخطواتها
  const step = (title, done) => ({ id: id('s'), title, done, ...(done ? { doneAt: now - day * 10 } : {}) });
  const PROJ = [
    [['📖', 'حفظ جزء عم', ['النبأ والنازعات', 'عبس والتكوير', 'الانفطار والمطففين', 'الانشقاق والبروج', 'الطارق والأعلى', 'الغاشية والفجر'], 4], ['💻', 'أتعلم برمجة بايثون', ['أساسيات', 'الشروط والحلقات', 'مشروع لعبة صغيرة', 'موقع شخصي'], 2], ['🏃', 'أركض ٥ كيلو', ['٢ كيلو', '٣ كيلو', '٤ كيلو', '٥ كيلو'], 3]],
    [['🎨', 'معرض رسوماتي', ['١٠ رسمات', 'أتعلم الألوان المائية', 'أختار أحلى ١٠', 'المعرض في البيت'], 2], ['📚', 'أقرأ ٢٠ قصة', ['٥ قصص', '١٠ قصص', '١٥ قصة', '٢٠ قصة'], 3], ['🕌', 'أحفظ أدعية الصباح', ['دعاء الصباح', 'دعاء العهد', 'زيارة عاشوراء'], 1]],
    [['🚲', 'أركب سيكل بدون عجلات', ['مع بابا', 'لحالي في الحوش', 'في الحديقة'], 2], ['🔤', 'أقرأ الحروف كلها', ['أ إلى خ', 'د إلى ض', 'ط إلى ق', 'ك إلى ي'], 3]],
  ];
  const projects = [];
  kidsM.forEach((k, ki) => (PROJ[ki % PROJ.length]).forEach(([icon, title, steps, done], pi) => { const ss = steps.map((s, i) => step(s, i < done)); projects.push({ id: id('j'), memberId: k.id, icon, title, steps: ss, weekStep: ss[done]?.id || null, manualProgress: 0, year: new Date().getFullYear(), createdAt: now - (60 + pi) * day, createdBy: k.id }); }));
  [[['🕋', 'رحلة عمرة للعائلة', ['جمع المبلغ', 'الحجز', 'تجهيز الأولاد', 'السفر'], 2], ['📘', 'أقرأ ١٢ كتاب', ['٣ كتب', '٦ كتب', '٩ كتب', '١٢ كتاب'], 3]], [['🌿', 'حديقة البيت', ['تصميم', 'زراعة', 'نظام ري'], 2], ['🧕', 'دورة تربية إيجابية', ['التسجيل', 'نص الدورة', 'الشهادة'], 2]]]
    .forEach((list, pi) => parentsM[pi] && list.forEach(([icon, title, steps, done]) => { const ss = steps.map((s, i) => step(s, i < done)); projects.push({ id: id('j'), memberId: parentsM[pi].id, icon, title, steps: ss, weekStep: ss[done]?.id || null, manualProgress: 0, year: new Date().getFullYear(), createdAt: now - 90 * day, createdBy: parentsM[pi].id }); }));
  // المكافآت والأمنيات
  const R = (icon, name, kids = []) => ({ id: id('r'), icon, name, kids });
  config.rewardPlan = {
    week: [R('🍽️', 'يختار وجبة العشاء'), R('👨‍👦', 'وقت خاص مع بابا'), R('📖', 'يختار قصة النوم', [kidsM[2]?.id].filter(Boolean))],
    month: [R('🏎️', 'كارتنق', [kidsM[0]?.id, kidsM[1]?.id].filter(Boolean)), R('🤸', 'ترامبولين', [kidsM[2]?.id].filter(Boolean)), R('✉️', 'رسالة بخط يد بابا: ليش فخور فيه')],
    season: [R('🐎', 'ركوب خيل'), R('🏅', 'ميدالية معدن حقيقية (برونزي/فضي/ذهبي)'), R('🎣', 'رحلة صيد بالقارب', [kidsM[0]?.id].filter(Boolean))],
    year: [R('🕋', 'عمرة أو زيارة للعتبات'), R('✈️', 'رحلة خاصة مع بابا لحاله', [kidsM[0]?.id].filter(Boolean))],
    cash: { on: true, base: 100, rank: [30, 20, 10], split: { spend: 50, save: 30, charity: 20 } },
  };
  config.wishes = [{ id: id('w'), kidId: kidsM[0].id, icon: '🤿', name: 'دورة غوص', period: 'season', status: 'new', at: now - 3600e3 }, { id: id('w'), kidId: kidsM[1 % kidsM.length].id, icon: '📚', name: 'كتاب يختاره', period: 'month', status: 'ok', at: now - 5 * day }];
  // دوري مع عوائل افتراضية
  const fam = (title, list) => ({ title, weekKey: wk, kids: list.map(([name, avatar, color, age, pct, streak, tier]) => ({ id: id('x'), name, avatar, color, age, group: age < 8 ? 'small' : age < 13 ? 'mid' : 'big', pct, streak, tier: tier || '' })) });
  const lid = 'Lshow'; config.leagues = [{ lid, name: pre.league, code: 'SHOW26' }];
  const leagues = { [lid]: { name: pre.league, code: 'SHOW26', members: ['f1', 'f2', 'f3', 'demo'], createdBy: 'f1', groupNames: {}, scores: {
    f1: fam('بيت عمو سالم', [['خالد', '🦊', '#3fa7f5', 14, 84, 7, '🥈'], ['جود', '🌸', '#ff7eb6', 9, 88, 5, '🥉'], ['عبدالله', '🐣', '#2ecc71', 6, 79, 2]]),
    f2: fam('بيت خالو فهد', [['ريم', '🌙', '#9b6bff', 17, 91, 12, '🥇'], ['فيصل', '⚽', '#ff9f43', 11, 86, 4, '🥉'], ['لولوة', '🦋', '#00b3a4', 7, 83, 3, '🥉']]),
    f3: fam('بيت عمو ناصر', [['مريم', '🔭', '#e74c3c', 19, 87, 6, '🥈'], ['يوسف', '🐯', '#1abc9c', 10, 81, 3, '🥉']]),
  } } };
  return { config, entries, projects, leagues };
}
function startShowcase(pre = SHOWCASE_GENERIC) {
  const d = buildShowcase(pre);
  localStorage.setItem('nj_demo_config', JSON.stringify({ ...d.config, joinCode: 'DEMO' }));
  localStorage.setItem('nj_demo_entries', JSON.stringify(d.entries));
  localStorage.setItem('nj_demo_projects', JSON.stringify(d.projects));
  localStorage.setItem('nj_demo_leagues', JSON.stringify(d.leagues));
  localStorage.setItem('nj_showcase', '1');
  ['nj_session', 'nj_last_snapshot'].forEach(k => localStorage.removeItem(k));
  Object.keys(localStorage).filter(k => /^nj_(badges|seen_star)_/.test(k)).forEach(k => localStorage.removeItem(k));
}
// "ابدأ عائلتك": يمسح العائلة النموذجية ويبدأ من الصفر
function endShowcase() {
  Object.keys(localStorage).filter(k => /^nj_(demo_(config|entries|projects|leagues|devices)$|badges_|seen_star_|showcase$|session$)/.test(k)).forEach(k => localStorage.removeItem(k));
  localStorage.setItem('nj_showcase_done', '1');
  location.hash = ''; location.reload();
}

// ---------- التقويم والمناسبات ----------
// مصادر: مناسبات يدوية، أعياد ميلاد الأبناء، مكتبة هجرية (أم القرى + تعديل أيام لكل عائلة)، التقويم الدراسي، وتقاويم iCal (رابط أو ملف)
const CAL_TYPES = {
  festive: { icon: '🎉', label: 'فرحة وعيد' }, ramadan: { icon: '🌙', label: 'رمضان' }, spiritual: { icon: '🤲', label: 'ليالي عبادة' },
  calm: { icon: '🖤', label: 'وفاة / حزن (هدوء)' }, exam: { icon: '📚', label: 'اختبارات' }, holiday: { icon: '🏖️', label: 'إجازة' },
  trip: { icon: '✈️', label: 'طلعة / سفرة' }, birthday: { icon: '🎂', label: 'عيد ميلاد' }, other: { icon: '📌', label: 'مناسبة' },
};
// m: الشهر الهجري، d: اليوم، n: كم يوم
const HIJRI_PACKS = {
  islamic: { name: 'مناسبات إسلامية عامة', list: [
    { m: 1, d: 1, title: 'رأس السنة الهجرية', icon: '🗓️', type: 'other' },
    { m: 9, d: 1, n: 30, title: 'شهر رمضان المبارك', icon: '🌙', type: 'ramadan' },
    { m: 10, d: 1, n: 3, title: 'عيد الفطر المبارك', icon: '🎉', type: 'festive' },
    { m: 12, d: 9, title: 'يوم عرفة', icon: '🤲', type: 'spiritual' },
    { m: 12, d: 10, n: 4, title: 'عيد الأضحى المبارك', icon: '🐑', type: 'festive' },
  ] },
  ahlulbayt: { name: 'مناسبات أهل البيت عليهم السلام', list: [
    { m: 1, d: 1, n: 10, title: 'عشرة محرم', icon: '🏴', type: 'calm' },
    { m: 1, d: 10, title: 'ذكرى عاشوراء', icon: '🏴', type: 'calm' },
    { m: 2, d: 20, title: 'أربعين الإمام الحسين (ع)', icon: '🏴', type: 'calm' },
    { m: 2, d: 28, title: 'وفاة النبي (ص) والإمام الحسن (ع)', icon: '🖤', type: 'calm' },
    { m: 3, d: 17, title: 'مولد النبي (ص) والإمام الصادق (ع)', icon: '🌹', type: 'festive' },
    { m: 6, d: 3, title: 'ذكرى وفاة السيدة الزهراء (ع)', icon: '🖤', type: 'calm' },
    { m: 6, d: 20, title: 'مولد السيدة الزهراء (ع)', icon: '🌸', type: 'festive' },
    { m: 7, d: 13, title: 'مولد الإمام علي (ع)', icon: '🌟', type: 'festive' },
    { m: 7, d: 27, title: 'المبعث النبوي الشريف', icon: '✨', type: 'festive' },
    { m: 8, d: 3, title: 'مولد الإمام الحسين (ع)', icon: '🌹', type: 'festive' },
    { m: 8, d: 15, title: 'مولد الإمام المهدي (عج)', icon: '🌟', type: 'festive' },
    { m: 9, d: 15, title: 'مولد الإمام الحسن (ع)', icon: '🌙', type: 'festive' },
    { m: 9, d: 19, title: 'ليلة القدر الأولى', icon: '🤲', type: 'spiritual' },
    { m: 9, d: 21, title: 'ليلة القدر · ذكرى استشهاد الإمام علي (ع)', icon: '🖤', type: 'calm' },
    { m: 9, d: 23, title: 'ليلة القدر الكبرى', icon: '🤲', type: 'spiritual' },
    { m: 12, d: 18, title: 'عيد الغدير الأغر', icon: '🎉', type: 'festive' },
  ] },
};
// التقويم الدراسي السعودي ١٤٤٨ (من إعلانات وزارة التعليم؛ تواريخ الاختبارات تقريبية وتنعدل)
const SCHOOL_1448 = [
  { start: '2026-08-23', end: '2026-08-23', title: 'بداية العام الدراسي', icon: '🎒', type: 'other' },
  { start: '2026-09-23', end: '2026-09-26', title: 'إجازة اليوم الوطني', icon: '🇸🇦', type: 'holiday' },
  { start: '2026-11-20', end: '2026-11-28', title: 'إجازة الخريف', icon: '🍂', type: 'holiday' },
  { start: '2026-12-27', end: '2027-01-07', title: 'اختبارات الفصل الأول (تقريبي)', icon: '📚', type: 'exam' },
  { start: '2027-01-08', end: '2027-01-16', title: 'إجازة منتصف العام', icon: '🏖️', type: 'holiday' },
  { start: '2027-02-19', end: '2027-02-22', title: 'إجازة يوم التأسيس', icon: '🇸🇦', type: 'holiday' },
  { start: '2027-02-26', end: '2027-03-13', title: 'إجازة عيد الفطر', icon: '🏖️', type: 'holiday' },
  { start: '2027-05-07', end: '2027-05-22', title: 'إجازة عيد الأضحى', icon: '🏖️', type: 'holiday' },
  { start: '2027-06-06', end: '2027-06-24', title: 'اختبارات نهاية العام (تقريبي)', icon: '📚', type: 'exam' },
  { start: '2027-06-25', end: '2027-08-21', title: 'الإجازة الصيفية', icon: '☀️', type: 'holiday' },
];
const ymd = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const HFMT = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric' });
const hijriMD = s => { const p = HFMT.formatToParts(new Date(s + 'T12:00')); return { m: +p.find(x => x.type === 'month').value, d: +p.find(x => x.type === 'day').value }; };
const calCfg = () => ({ events: [], packs: { islamic: true, ahlulbayt: false, school: true, birthdays: true }, hijriOffset: 0, feeds: [], ...(state.config?.calendar || {}) });
function guessType(title) {
  const t = title || '';
  return /وفاة|استشهاد|عاشوراء|محرم|أربعين|شهادة/.test(t) ? 'calm' : /رمضان/.test(t) ? 'ramadan' : /القدر|عرفة/.test(t) ? 'spiritual' : /عيد|مولد|ميلاد|الغدير|المبعث|زواج|فرح/.test(t) ? 'festive'
    : /اختبار|امتحان/.test(t) ? 'exam' : /إجازة|اجازة|عطلة/.test(t) ? 'holiday' : /رحلة|سفر|طلعة/.test(t) ? 'trip' : 'other';
}
// كل المناسبات بين يومين (نصوص YYYY-MM-DD)
function calEvents(from, to) {
  const c = calCfg(); const out = [];
  const inRange = e => e.end >= from && e.start <= to;
  (c.events || []).forEach(e => { const x = { ...e, end: e.end || e.start }; if (inRange(x)) out.push(x); });
  if (c.packs.school) SCHOOL_1448.forEach(e => { if (inRange(e) && !(c.hidden || []).includes('school:' + e.start)) out.push({ ...e, source: 'school', id: 'school:' + e.start }); });
  if (c.packs.birthdays) kids().forEach(k => { if (!k.birth) return; for (const y of [+from.slice(0, 4), +from.slice(0, 4) + 1]) { const s = `${y}${k.birth.slice(4)}`; if (s >= from && s <= to) out.push({ id: 'bd:' + k.id + y, start: s, end: s, title: `عيد ميلاد ${k.name} 🎂`, icon: '🎂', type: 'birthday', kidId: k.id, source: 'birthday' }); } });
  const packs = Object.entries(HIJRI_PACKS).filter(([k]) => c.packs[k]);
  if (packs.length) {
    const off = Number(c.hijriOffset) || 0;
    for (let s = addDays(from, -30); s <= to; s = addDays(s, 1)) {
      const h = hijriMD(addDays(s, -off));
      packs.forEach(([pk, p]) => p.list.forEach(o => { if (o.m === h.m && o.d === h.d) { const e = { id: `h:${pk}:${o.m}-${o.d}:${s}`, start: s, end: addDays(s, (o.n || 1) - 1), title: o.title, icon: o.icon, type: o.type, source: 'hijri' }; if (inRange(e) && !(c.hidden || []).includes(`h:${pk}:${o.m}-${o.d}`)) out.push(e); } }));
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}
const MOOD_RANK = ['calm', 'birthday', 'festive', 'exam', 'spiritual', 'ramadan', 'holiday', 'trip', 'other'];
// مزاج اليوم: الحزن له الأولوية (ما في احتفالات)، بعدين الفرح...
function todayMood() {
  const t = ymd(Date.now()); const today = calEvents(t, t);
  const soon = calEvents(addDays(t, 1), addDays(t, 21)).filter(e => e.start > t);
  const pick = today.slice().sort((a, b) => MOOD_RANK.indexOf(a.type) - MOOD_RANK.indexOf(b.type))[0] || null;
  const examSoon = soon.find(e => e.type === 'exam');
  return { today, pick, mood: pick?.type || (examSoon && daysBetween(t, examSoon.start) <= 7 ? 'prexam' : null), next: soon[0] || null, examSoon, soon };
}
const MOOD_TEXT = {
  calm: e => `${e.icon} ${e.title} · عظّم الله أجورنا وأجوركم`,
  festive: e => `${e.icon} ${e.title} · كل عام وأنتم بخير 🎉`,
  birthday: e => `🎂 ${e.title} · الله يحفظه ويسعده`,
  ramadan: e => `🌙 ${e.title} · اليوم ${hijriMD(ymd(Date.now())).d} · رمضان كريم`,
  spiritual: e => `🤲 ${e.title} · لا تنسونا من الدعاء`,
  exam: e => `📚 ${e.title} · بالتوفيق يا أبطال! ذاكروا وناموا بدري 💪`,
  holiday: e => `${e.icon} ${e.title} · إجازة سعيدة! استمتعوا ولا تنسون المبادرات 😄`,
  trip: e => `${e.icon} ${e.title} · رحلة سعيدة!`,
  other: e => `${e.icon} ${e.title}`,
};
function moodLine(m) {
  if (m.pick) return MOOD_TEXT[m.pick.type](m.pick);
  if (m.mood === 'prexam') return `📚 باقي ${daysBetween(ymd(Date.now()), m.examSoon.start)} أيام على ${m.examSoon.title}. يلا نستعد! 💪`;
  return '';
}
const countdown = e => { const n = daysBetween(ymd(Date.now()), e.start); return n === 1 ? 'بكرة' : n === 2 ? 'بعد بكرة' : `باقي ${n} أيام`; };
const fmtDay = s => new Date(s + 'T12:00').toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtHijri = s => new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long' }).format(new Date(s + 'T12:00'));

// قراءة ملف أو رابط iCal (Google / Apple / Outlook وغيرها)
function parseICS(text) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/); const evs = []; let cur = null;
  const dt = v => { const m = /^(\d{4})(\d{2})(\d{2})/.exec(v || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
  const unesc = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = {};
    else if (l === 'END:VEVENT') { if (cur?.start && cur.title) evs.push(cur); cur = null; }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) continue; const key = l.slice(0, i).split(';')[0].toUpperCase(); const val = l.slice(i + 1);
      if (key === 'SUMMARY') cur.title = unesc(val).slice(0, 80);
      else if (key === 'DTSTART') { cur.start = dt(val); cur.allDay = /VALUE=DATE/.test(l) || /^\d{8}$/.test(val); }
      else if (key === 'DTEND') cur.endRaw = dt(val);
      else if (key === 'RRULE' && /FREQ=YEARLY/.test(val)) cur.yearly = true;
    }
  }
  return evs.map(e => ({ title: e.title, start: e.start, end: e.endRaw ? (e.allDay && e.endRaw > e.start ? addDays(e.endRaw, -1) : e.endRaw) : e.start, yearly: e.yearly }));
}
function icsToEvents(list, src) {
  const t = ymd(Date.now()); const from = addDays(t, -7), to = addDays(t, 400); const out = [];
  list.forEach(e => {
    const span = Math.max(0, daysBetween(e.start, e.end || e.start));
    const add = s => { const end = addDays(s, span); if (end >= from && s <= to) { const type = guessType(e.title); out.push({ id: uid('ev'), title: e.title, start: s, end, type, icon: CAL_TYPES[type].icon, source: src }); } };
    if (e.yearly) for (const y of [+t.slice(0, 4), +t.slice(0, 4) + 1]) add(`${y}${e.start.slice(4)}`); else add(e.start);
  });
  return out.slice(0, 300);
}

// بطاقة "جاي قريب" للأبناء
function calendarCard() {
  const m = todayMood(); const line = moodLine(m); const up = m.soon.slice(0, 5);
  if (!line && !up.length) return '';
  return `<div class="card cal-card mood-${m.mood || 'none'}"><h3 style="margin-top:0">📅 مناسباتنا</h3>
    ${line ? `<div class="cal-today">${esc(line)}</div>` : ''}
    ${up.map(e => `<div class="cal-row"><span class="cal-ic">${esc(e.icon || '📌')}</span><span class="grow"><b>${esc(e.title)}</b><small>${fmtDay(e.start)}${e.end !== e.start ? ' ← ' + fmtDay(e.end) : ''}</small></span><em>${countdown(e)}</em></div>`).join('')}</div>`;
}

// تبويب التقويم للوالدين
function calendarTab(el) {
  const f = { title: '', start: ymd(Date.now()), end: '', type: 'trip', url: '' };
  const save = fn => saveFresh(c => { c.calendar = JSON.parse(JSON.stringify(calCfg())); fn(c.calendar); }).then(draw);
  const draw = () => {
    const c = calCfg(); const t = ymd(Date.now()); const list = calEvents(t, addDays(t, 120));
    el.innerHTML = `
      <div class="card"><h3 style="margin-top:0">📅 جاي في الأيام الجاية</h3>
        ${list.length ? list.slice(0, 40).map(e => `<div class="cal-row"><span class="cal-ic">${esc(e.icon || '📌')}</span><span class="grow"><b>${esc(e.title)}</b><small>${fmtDay(e.start)}${e.end !== e.start ? ' ← ' + fmtDay(e.end) : ''} · ${fmtHijri(e.start)} · ${CAL_TYPES[e.type]?.label || ''}</small></span>
          ${e.start <= t ? '<em>اليوم</em>' : `<em>${countdown(e)}</em>`}${e.source === 'birthday' ? '' : `<button class="icon-btn" data-evdel="${esc(e.id)}" title="حذف أو إخفاء">✕</button>`}</div>`).join('') : '<p class="small muted">ما في مناسبات قريبة.</p>'}</div>
      <div class="card"><h3 style="margin-top:0">➕ أضف مناسبة</h3>
        <input class="t" id="evT" placeholder="مثال: طلعة البر، سفرة الأحساء، زواج خالو" value="${esc(f.title)}">
        <div class="row" style="margin-top:6px"><label class="grow small">من<input class="t" type="date" id="evS" value="${esc(f.start)}"></label><label class="grow small">إلى (اختياري)<input class="t" type="date" id="evE" value="${esc(f.end)}"></label></div>
        <div class="kidpick small" style="margin-top:8px">${Object.entries(CAL_TYPES).filter(([k]) => k !== 'birthday').map(([k, v]) => `<button class="${f.type === k ? 'on' : ''}" data-evty="${k}">${v.icon} ${v.label}</button>`).join('')}</div>
        <button class="btn green block" id="evAdd" style="margin-top:10px">إضافة</button></div>
      <div class="card"><h3 style="margin-top:0">📚 مكتبة المناسبات</h3>
        ${[['islamic', HIJRI_PACKS.islamic.name + ' (رمضان، الأعياد، عرفة)'], ['ahlulbayt', HIJRI_PACKS.ahlulbayt.name + ' (المواليد، الوفيات، محرم، ليالي القدر، الغدير)'], ['school', 'التقويم الدراسي ١٤٤٨ (الإجازات والاختبارات)'], ['birthdays', 'أعياد ميلاد الأبناء']].map(([k, n]) => `<label class="row small cal-pack"><input type="checkbox" data-pack="${k}" ${c.packs[k] ? 'checked' : ''}> ${n}</label>`).join('')}
        <div class="bset"><label>تعديل التاريخ الهجري (حسب رؤية الهلال عندكم)</label><button class="btn ghost sm" data-hoff="-1">−</button><b>${c.hijriOffset > 0 ? '+' : ''}${c.hijriOffset || 0}</b><button class="btn ghost sm" data-hoff="1">+</button><span>يوم</span></div>
        <p class="small muted">التواريخ الهجرية حسب تقويم أم القرى. لو عندكم الشهر بدأ بعده بيوم، اضغط +.</p></div>
      <div class="card"><h3 style="margin-top:0">🔗 ربط تقويم</h3>
        <p class="small muted" style="margin-top:0">تقدر تربط تقويم Google أو Apple أو Outlook أو أي تقويم له رابط iCal (ينتهي بـ .ics).<br>في تقويم Google: الإعدادات ← اختار التقويم ← «العنوان السري بتنسيق iCal».</p>
        <div class="row"><input class="t grow" id="feedUrl" placeholder="https://…/basic.ics" style="direction:ltr" value="${esc(f.url)}"><button class="btn blue sm" id="feedAdd">ربط</button></div>
        <label class="btn ghost sm" style="margin-top:8px;display:inline-block">📄 أو ارفع ملف .ics<input type="file" accept=".ics,text/calendar" hidden id="icsFile"></label>
        ${(c.feeds || []).map(x => `<div class="cal-row"><span class="cal-ic">🔗</span><span class="grow"><b>${esc(x.name)}</b><small>${x.count || 0} مناسبة · آخر تحديث ${x.at ? fmtDay(ymd(x.at)) : '-'}</small></span>${x.url ? `<button class="btn ghost sm" data-fsync="${esc(x.id)}">تحديث</button>` : ''}<button class="icon-btn" data-fdel="${esc(x.id)}">✕</button></div>`).join('')}</div>`;
    $('#evT', el).oninput = e => (f.title = e.target.value);
    $('#evS', el).onchange = e => (f.start = e.target.value);
    $('#evE', el).onchange = e => (f.end = e.target.value);
    $('#feedUrl', el).oninput = e => (f.url = e.target.value.trim());
    $$('[data-evty]', el).forEach(b => b.onclick = () => { f.type = b.dataset.evty; draw(); });
    $('#evAdd', el).onclick = () => {
      if (!f.title.trim()) return toast('اكتب اسم المناسبة'); if (!f.start) return toast('اختار التاريخ');
      const end = f.end && f.end >= f.start ? f.end : f.start;
      save(cc => { cc.events.push({ id: uid('ev'), title: f.title.trim(), start: f.start, end, type: f.type, icon: CAL_TYPES[f.type].icon, source: 'manual' }); });
      f.title = ''; f.end = ''; toast('انضافت 📅');
    };
    $$('[data-evdel]', el).forEach(b => b.onclick = () => { const id = b.dataset.evdel; save(cc => { if (/^(h:|school:)/.test(id)) { const key = id.startsWith('h:') ? id.split(':').slice(0, 3).join(':') : id; cc.hidden = [...(cc.hidden || []), key]; } else cc.events = cc.events.filter(x => x.id !== id); }); });
    $$('[data-pack]', el).forEach(i => i.onchange = () => save(cc => { cc.packs[i.dataset.pack] = i.checked; }));
    $$('[data-hoff]', el).forEach(b => b.onclick = () => save(cc => { cc.hijriOffset = clamp((Number(cc.hijriOffset) || 0) + Number(b.dataset.hoff), -2, 2); }));
    const importList = (evs, name, url, id = uid('fd')) => save(cc => {
      cc.events = cc.events.filter(x => x.source !== 'feed:' + id).concat(icsToEvents(evs, 'feed:' + id));
      const n = cc.events.filter(x => x.source === 'feed:' + id).length;
      cc.feeds = (cc.feeds || []).filter(x => x.id !== id).concat([{ id, name, url: url || '', count: n, at: Date.now() }]);
    });
    const fetchFeed = async (url, id) => {
      const u = url.replace(/^webcal:\/\//i, 'https://');
      try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); const txt = await r.text(); const evs = parseICS(txt); if (!evs.length) throw new Error('empty');
        const name = (/X-WR-CALNAME:(.*)/.exec(txt)?.[1] || new URL(u).hostname).trim().slice(0, 40); await importList(evs, name, u, id); toast(`✅ انربط: ${evs.length} مناسبة`); f.url = '';
      } catch (e) { console.warn(e); toast('هالرابط ما يسمح بالقراءة المباشرة. نزّل التقويم كملف .ics وارفعه هنا', 6000); }
    };
    $('#feedAdd', el).onclick = () => { if (!/^(https?|webcal):\/\//i.test(f.url)) return toast('الصق رابط التقويم'); fetchFeed(f.url); };
    $$('[data-fsync]', el).forEach(b => b.onclick = () => { const x = calCfg().feeds.find(y => y.id === b.dataset.fsync); if (x) fetchFeed(x.url, x.id); });
    $$('[data-fdel]', el).forEach(b => b.onclick = () => save(cc => { cc.events = cc.events.filter(x => x.source !== 'feed:' + b.dataset.fdel); cc.feeds = cc.feeds.filter(x => x.id !== b.dataset.fdel); }));
    $('#icsFile', el).onchange = async e => { const file = e.target.files[0]; if (!file) return; const evs = parseICS(await file.text()); if (!evs.length) return toast('ما لقينا مناسبات في الملف'); await importList(evs, file.name.replace(/\.ics$/i, ''), ''); toast(`✅ انضافت ${evs.length} مناسبة`); };
  };
  draw();
  return { update() { safeUpdate(el, draw); } };
}
// ---------- المدينة والمذهب وأوقات الصلاة ----------
const CITIES = [
  ['riyadh', 'الرياض', 24.7136, 46.6753, 3], ['jeddah', 'جدة', 21.4858, 39.1925, 3, 'hajj'], ['makkah', 'مكة المكرمة', 21.3891, 39.8579, 3, 'hajj'],
  ['madinah', 'المدينة المنورة', 24.5247, 39.5692, 3, 'hajj'], ['taif', 'الطائف', 21.2703, 40.4158, 3, 'hajj'], ['dammam', 'الدمام', 26.4207, 50.0888, 3],
  ['khobar', 'الخبر', 26.2172, 50.1971, 3], ['ahsa', 'الأحساء', 25.3833, 49.5833, 3], ['qatif', 'القطيف', 26.5196, 50.0115, 3], ['jubail', 'الجبيل', 27.0174, 49.6225, 3],
  ['qassim', 'القصيم', 26.3592, 43.9818, 3], ['hail', 'حائل', 27.5114, 41.7208, 3], ['tabuk', 'تبوك', 28.3835, 36.5662, 3], ['abha', 'أبها', 18.2164, 42.5053, 3],
  ['jazan', 'جازان', 16.8892, 42.5511, 3], ['najran', 'نجران', 17.5656, 44.2289, 3], ['kuwait', 'الكويت', 29.3759, 47.9774, 3], ['manama', 'المنامة', 26.2285, 50.586, 3],
  ['doha', 'الدوحة', 25.2854, 51.531, 3], ['dubai', 'دبي', 25.2048, 55.2708, 4], ['abudhabi', 'أبوظبي', 24.4539, 54.3773, 4], ['muscat', 'مسقط', 23.588, 58.3829, 4],
].map(([id, name, lat, lng, tz, tag]) => ({ id, name, lat, lng, tz, tag }));
const MADHHAB = { shia: 'شيعي (جعفري)', sunni: 'سني' };
const profile = () => { const p = state.config?.profile || {}; const c = CITIES.find(x => x.id === p.city); return { madhhab: p.madhhab || '', city: p.city || '', ...(c ? { lat: c.lat, lng: c.lng, tz: c.tz, cityName: c.name, tag: c.tag } : { lat: p.lat, lng: p.lng, tz: p.tz ?? 3, cityName: p.cityName || '' }) }; };
const citySelect = (v, attr) => `<select class="t" ${attr}><option value="">اختار المدينة…</option>${CITIES.map(c => `<option value="${c.id}" ${c.id === v ? 'selected' : ''}>${c.name}</option>`).join('')}</select>`;
// حساب أوقات الصلاة محليًا: الجعفري (فجر ١٦°، مغرب ٤°، عشاء ١٤°) وأم القرى (فجر ١٨.٥°، العشاء بعد المغرب بـ ٩٠ دقيقة، ١٢٠ في رمضان)
function prayerTimes(date = new Date()) {
  const p = profile(); if (p.lat == null || p.lng == null) return null;
  const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const A = Math.floor((14 - m) / 12), Y = y + 4800 - A, M = m + 12 * A - 3;
  const jd = d + Math.floor((153 * M + 2) / 5) + 365 * Y + Math.floor(Y / 4) - Math.floor(Y / 100) + Math.floor(Y / 400) - 32045 - p.lng / 360;
  const D = jd - 2451545.0, g = rad(357.529 + 0.98560028 * D), q = 280.459 + 0.98564736 * D;
  const L = rad(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)), e = rad(23.439 - 0.00000036 * D);
  const RA = deg(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))) / 15, dec = Math.asin(Math.sin(e) * Math.sin(L));
  const fix = h => ((h % 24) + 24) % 24; let EqT = (((q % 360) + 360) % 360) / 15 - fix(RA); if (EqT > 12) EqT -= 24; if (EqT < -12) EqT += 24;
  const lat = rad(p.lat); const noon = 12 + p.tz - p.lng / 15 - EqT;
  const T = a => deg(Math.acos((-Math.sin(rad(a)) - Math.sin(dec) * Math.sin(lat)) / (Math.cos(dec) * Math.cos(lat)))) / 15;
  const asrA = Math.atan(1 / (1 + Math.tan(Math.abs(lat - dec))));
  const asr = noon + deg(Math.acos((Math.sin(asrA) - Math.sin(dec) * Math.sin(lat)) / (Math.cos(dec) * Math.cos(lat)))) / 15;
  const sunrise = noon - T(0.833), sunset = noon + T(0.833); const shia = p.madhhab === 'shia';
  const ramadan = hijriMD(ymd(date)).m === 9;
  const t = { fajr: noon - T(shia ? 16 : 18.5), sunrise, dhuhr: noon + (shia ? 0 : 1 / 60), asr, maghrib: shia ? noon + T(4) : sunset + 1 / 60 };
  t.isha = shia ? noon + T(14) : t.maghrib + (ramadan ? 2 : 1.5);
  const at = h => { const x = new Date(date); x.setHours(0, 0, 0, 0); return x.getTime() + Math.round(h * 60) * 60000 + (-(x.getTimezoneOffset() / 60) - p.tz) * 3600e3; };
  return Object.fromEntries(Object.entries(t).map(([k, h]) => [k, at(h)]));
}
const PRAYER_NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
// ---------- الأذان في شاشة البيت ----------
// الصوت: ملف على نفس الجهاز (يُحفظ في المتصفح) أو رابط mp3، أو الأذان المرفوع مع الموقع
const ADHAN_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const adhanCfg = () => ({ on: false, volume: 80, url: '', fajrUrl: '', ...(settings().adhan || {}), prayers: { fajr: true, dhuhr: false, asr: false, maghrib: false, isha: false, ...(settings().adhan?.prayers || {}) } });
const adhanIDB = (mode, fn) => new Promise((res, rej) => { const o = indexedDB.open('nj_audio', 1); o.onupgradeneeded = () => o.result.createObjectStore('f'); o.onerror = () => rej(o.error); o.onsuccess = () => { const tx = o.result.transaction('f', mode); const r = fn(tx.objectStore('f')); tx.oncomplete = () => res(r?.result); tx.onerror = () => rej(tx.error); }; });
const adhanSaveFile = (key, blob) => adhanIDB('readwrite', st => blob ? st.put(blob, key) : st.delete(key));
const adhanGetFile = key => adhanIDB('readonly', st => st.get(key)).catch(() => null);
let adhanAudio = null, adhanUrlNow = null;
async function adhanSrc(prayer) {
  const a = adhanCfg(); const fj = prayer === 'fajr';
  const blob = (fj && await adhanGetFile('fajr')) || await adhanGetFile('main');
  if (blob) { if (adhanUrlNow) URL.revokeObjectURL(adhanUrlNow); adhanUrlNow = URL.createObjectURL(blob); return adhanUrlNow; }
  return (fj && a.fajrUrl) || a.url || window.NJ_ADHAN_DEFAULT || '';
}
async function playAdhan(prayer) {
  const src = await adhanSrc(prayer); if (!src) return false;
  stopAdhan();
  adhanAudio = new Audio(src); adhanAudio.volume = Math.min(1, Math.max(0, (adhanCfg().volume ?? 80) / 100));
  try { await adhanAudio.play(); return true; } catch (e) { console.warn(e); adhanAudio = null; return false; }
}
function stopAdhan() { if (adhanAudio) { adhanAudio.pause(); adhanAudio = null; } }
// المتصفح ما يشغل صوت إلا بعد ضغطة على الصفحة: ضغطة وحدة بعد فتح الشاشة تكفي
let adhanUnlocked = false;
function unlockAudio() {
  if (adhanUnlocked) return; adhanUnlocked = true;
  try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='); a.volume = 0; a.play().catch(() => {}); } catch {}
  document.getElementById('adhanUnlock')?.remove();
}
function nextPrayer(now = Date.now()) {
  const t = prayerTimes(new Date(now)); if (!t) return null;
  const k = Object.keys(t).find(x => x !== 'sunrise' && t[x] > now);
  if (k) return { key: k, name: PRAYER_NAMES[k], at: t[k], times: t };
  const t2 = prayerTimes(new Date(now + 864e5)); return { key: 'fajr', name: PRAYER_NAMES.fajr, at: t2.fajr, times: t };
}
const hm = t => fmtDate(t, { hour: 'numeric', minute: '2-digit' });
const inMins = t => { const m = Math.max(0, Math.round((t - Date.now()) / 60000)); return m < 60 ? `بعد ${m} دقيقة` : `بعد ${Math.floor(m / 60)} س ${m % 60} د`; };

// ---------- إشعارات الجوال (قليلة ومحترمة) ----------
// أنواع: مدح واعتماد (دايمًا)، الصلاة، المناسبات، ملخص الأسبوع. حد يومي، وأوقات راحة (المدرسة والنوم)
const NOTIFY_TYPES = { praise: '🌟 لما بابا وماما يعتمدون أو يمدحون', prayer: '🕌 تذكير لطيف بالصلاة', occasions: '📅 المناسبات (عيد، اختبارات، طلعات)', weekly: '📊 ملخص الأسبوع يوم الجمعة' };
function notifyDefaults(k) {
  const a = kidAge(k) || 10;
  return a < 8 ? { praise: false, prayer: false, occasions: false, weekly: false, cap: 0 } : a < 13 ? { praise: true, prayer: true, occasions: true, weekly: false, cap: 3 } : { praise: true, prayer: false, occasions: true, weekly: true, cap: 3 };
}
// الوالدين يحددون المسموح (السقف)، والابن يختار داخله
const notifyPrefs = k => ({ quiet: [['07:00', '13:30'], ['21:30', '06:30']], ...notifyDefaults(k), ...(k.notifyAllow || {}), ...(k.notify || {}) });
const allowed = (k, type) => (k.notifyAllow?.[type] ?? true) !== false;
function inQuiet(pr, d = new Date()) {
  const m = d.getHours() * 60 + d.getMinutes(); const mm = s => { const [h, x] = s.split(':').map(Number); return h * 60 + x; };
  return (pr.quiet || []).some(([a, b]) => { const A = mm(a), B = mm(b); return A <= B ? m >= A && m < B : m >= A || m < B; });
}
async function pushLocal(title, body) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg) reg.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'ar', dir: 'rtl' }); else new Notification(title, { body });
      return;
    }
  } catch (e) { console.warn(e); }
  toast(`${title} · ${body}`, 5000);
}
// الإشعارات الحقيقية (تجي حتى لو التطبيق مقفل): تحتاج موافقة الجوال، وفي الآيفون لازم يكون مثبت على الشاشة الرئيسية
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushPossible = () => store?.mode === 'cloud' && 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;
const pushOn = () => pushPossible() && Notification.permission === 'granted' && localStorage.getItem('nj_push') === '1';
async function turnOnPush(prefs) {
  if (isIOS() && !isStandalone()) { toast('في الآيفون: ثبّت الموقع على الشاشة الرئيسية أول (زر المشاركة ⬆️ ثم إضافة إلى الشاشة الرئيسية)، وافتحه من هناك', 8000); return false; }
  if (!pushPossible()) { toast('هالجهاز ما يدعم الإشعارات'); return false; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('ما انسمح بالإشعارات. تقدر تفعلها من إعدادات الجوال'); return false; }
    const t = await store.enablePush(prefs);
    if (!t) { toast('هالمتصفح ما يدعم الإشعارات'); return false; }
    localStorage.setItem('nj_push', '1'); toast('تفعّلت الإشعارات 🔔'); return true;
  } catch (e) { console.warn(e); toast('ما قدرنا نفعل الإشعارات، جرّب مرة ثانية'); return false; }
}
// نجدد الرمز بهدوء كل ما فتح التطبيق (عشان يروح الإشعار للي داخل الحين)
function refreshPush() { if (pushOn()) store.enablePush().catch(e => console.warn(e)); }
function pushCard(el) {
  const draw = () => {
    const on = pushOn(); const ios = isIOS() && !isStandalone();
    el.innerHTML = `<div class="card"><h3 style="margin-top:0">🔔 إشعارات ولي الأمر</h3>
      <p class="small muted" style="margin-top:0">يوصلك إشعار على هالجوال لما واحد من العيال يسجل شيء ينتظر اعتمادك، أو يطلب انضمام أو تعديل صفحته، حتى لو التطبيق مقفل.</p>
      ${on ? '<p><b>✅ مفعّلة على هالجهاز</b></p><button class="btn ghost sm" id="pushTest">جرّب إشعار</button>'
        : ios ? '<p class="small">📲 في الآيفون: ثبّت الموقع على الشاشة الرئيسية أول (من Safari: زر المشاركة ⬆️ ثم «إضافة إلى الشاشة الرئيسية»)، وافتحه من الأيقونة، وبعدها فعّلها من هنا.</p>'
        : pushPossible() ? '<button class="btn blue block" id="pushOn">🔔 فعّل الإشعارات على هالجوال</button>' : '<p class="small muted">هالجهاز أو المتصفح ما يدعم الإشعارات.</p>'}</div>`;
    if ($('#pushOn', el)) $('#pushOn', el).onclick = async () => { await turnOnPush({ pushApprove: true }); draw(); };
    if ($('#pushTest', el)) $('#pushTest', el).onclick = () => pushLocal('⭐ نجوم البيت', 'هذا مثال على الإشعار 👍');
  };
  draw();
}
function kidNotifier(k) {
  if (!k || session().asParent || !state.loaded.entries) return;
  const pr = notifyPrefs(k); if (!pr.cap) return;
  const today = ymd(Date.now()); const key = `nj_nt_${k.id}`; let log; try { log = JSON.parse(localStorage.getItem(key)) || {}; } catch { log = {}; }
  if (log.day !== today) log = { day: today, n: 0, sent: log.sent || [] };
  const send = (id, type, title, body) => {
    if (log.sent.includes(id) || !pr[type] || !allowed(k, type)) return false;
    if (type !== 'praise' && (log.n >= pr.cap || inQuiet(pr))) return false;
    log.sent = [...log.sent.slice(-80), id]; if (type !== 'praise') log.n++; pushLocal(title, body); return true;
  };
  // مدح: آخر اعتماد أو نجمة فخر (أول مرة نسجلها بدون إشعار)
  const recent = state.entries.filter(e => e.kidId === k.id && e.status === 'approved' && (e.approvedAt || 0) > Date.now() - 6 * 3600e3);
  if (!log.init) { log.sent = [...log.sent, ...recent.map(e => 'a' + e.id)]; log.init = true; }
  const st = recent.find(e => e.star && !log.sent.includes('a' + e.id));
  if (st) send('a' + st.id, 'praise', '🌟 نجمة فخر!', `${st.praise || 'فخورين فيك'} · +${st.score}`);
  else { const ap = recent.filter(e => !log.sent.includes('a' + e.id)); if (ap.length) { ap.forEach(e => log.sent.push('a' + e.id)); const pts = ap.reduce((a, e) => a + (e.score || 0), 0); if (pts > 0) { log.sent.pop(); send('a' + ap[ap.length - 1].id, 'praise', '⭐ انعتمدت إنجازاتك', `+${pts} نقطة. كمل يا بطل!`); } } }
  // الصلاة: مرة وحدة بعد الأذان بعشر دقائق (بدون تكرار)
  const pt = prayerTimes(); if (pt) { const kk = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].find(x => Date.now() - pt[x] > 10 * 60000 && Date.now() - pt[x] < 40 * 60000); if (kk) send(`p${today}${kk}`, 'prayer', `🕌 صلاة ${PRAYER_NAMES[kk]}`, 'صليت؟ سجّلها وخذ نجومك 🤍'); }
  // المناسبات: مرة الصبح
  const m = todayMood(); const line = moodLine(m); if (line && new Date().getHours() >= 7) send(`o${today}`, 'occasions', '📅 اليوم', line);
  // ملخص الجمعة
  if (new Date().getDay() === 5 && new Date().getHours() >= 16) { const wk = periodStart('week'); const prev = totalsBetween(k.id, wk - 7 * 864e5, wk); send(`w${wk}`, 'weekly', '📊 أسبوعك اللي فات', `جمعت ${prev} نقطة. أسبوع جديد وفرصة جديدة 🌟`); }
  localStorage.setItem(key, JSON.stringify(log));
}
// إعدادات الإشعارات في صفحة الابن (داخل السقف اللي يحدده الوالدين)
function notifyCard(el, k, byParent) {
  const draw = () => {
    const kk = member(k.id); const pr = notifyPrefs(kk); const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    el.innerHTML = `<div class="card"><h3 style="margin-top:0">🔔 إشعاراتي</h3>
      <p class="small muted" style="margin-top:0">قليلة ومحترمة: ما توصلك وقت المدرسة أو النوم، وبحد أقصى ${pr.cap || 0} في اليوم.</p>
      ${Object.entries(NOTIFY_TYPES).map(([t, label]) => { const ok = allowed(kk, t); return `<label class="row small nt-row ${ok ? '' : 'off'}"><input type="checkbox" data-nt="${t}" ${pr[t] && ok ? 'checked' : ''} ${ok || byParent ? '' : 'disabled'}> ${label}${ok ? '' : ' <small>(موقفة من بابا وماما)</small>'}</label>`; }).join('')}
      ${byParent ? `<div class="bset"><label>الحد الأقصى باليوم</label><input class="t" id="ntCap" inputmode="numeric" value="${pr.cap}"></div>
        <div class="small muted">كأب أو أم: الإلغاء من هنا يوقفها عنه (ما يقدر يشغلها).</div>` : ''}
      ${byParent ? '' : perm === 'denied' ? '<p class="small muted">الإشعارات مقفلة من إعدادات الجوال.</p>' : pushOn() || (perm === 'granted' && !pushPossible()) ? '' : isIOS() && !isStandalone() ? '<p class="small muted">📲 عشان توصلك الإشعارات في الآيفون: ثبّت الموقع على الشاشة الرئيسية وافتحه من هناك.</p>' : '<button class="btn blue block" id="ntPerm" style="margin-top:8px">🔔 فعّل الإشعارات على هالجوال</button>'}</div>`;
    const setK = fn => saveFresh(c => { const m = c.members.find(x => x.id === k.id); if (m) fn(m); }).then(draw);
    $$('[data-nt]', el).forEach(i => i.onchange = () => setK(m => { const t = i.dataset.nt; if (byParent) { m.notifyAllow = { ...(m.notifyAllow || {}), [t]: i.checked }; } m.notify = { ...(m.notify || {}), [t]: i.checked }; }));
    if ($('#ntCap', el)) $('#ntCap', el).onchange = e => setK(m => { m.notify = { ...(m.notify || {}), cap: clamp(Number(e.target.value) || 0, 0, 6) }; });
    if ($('#ntPerm', el)) $('#ntPerm', el).onclick = async () => { await turnOnPush(); draw(); };
  };
  draw();
  return { update() { safeUpdate(el, draw); } };
}

// ---------- التشغيل ----------
async function start() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('online', () => { state.online = true; render(); });
  window.addEventListener('offline', () => { state.online = false; render(); });
  window.addEventListener('hashchange', () => render(true));
  // رابط الدعوة: ?join=CODE
  const j = new URLSearchParams(location.search).get('join');
  const lq = new URLSearchParams(location.search).get('league');
  if (lq) { ui.leagueCode = lq.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); ui.parentTab = 'league'; if (!j) history.replaceState(null, '', location.pathname + location.hash); }
  if (j) { ui.joinCode = j.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); history.replaceState(null, '', location.pathname + location.hash); }

  // نعرض آخر نسخة محفوظة على طول (عشان الشاشة تفتح بسرعة حتى بدون نت)
  try {
    const snap = JSON.parse(localStorage.getItem(LS.snapshot));
    if (snap?.config && window.FIREBASE_CONFIG && !showcaseActive() && snap.fid && snap.fid === localStorage.getItem(LS.family)) { Object.assign(state, { config: snap.config, entries: snap.entries || [], projects: snap.projects || [], configKnown: true }); }
  } catch {}

  try {
    const qs = new URLSearchParams(location.search);
    if (window.SHOWCASE_AUTO && !qs.get('join') && !qs.get('league') && !lq && !j && !localStorage.getItem('nj_family') && !localStorage.getItem('nj_demo_config') && !localStorage.getItem('nj_showcase_done')) { startShowcase(window.SHOWCASE_PRESET || SHOWCASE_GENERIC); if (!localStorage.getItem('nj_intro_seen')) history.replaceState(null, '', location.pathname + '#about'); }
    const after = sessionStorage.getItem('nj_after_intro'); sessionStorage.removeItem('nj_after_intro');
    if (after === 'new') ui.creating = true; else if (after === 'join') ui.joinOpen = true;
    store = window.FIREBASE_CONFIG && !showcaseActive() ? await firebaseStore(window.FIREBASE_CONFIG) : localStore();
  } catch (err) {
    console.error(err);
    if (state.config) { toast('ما في اتصال، نعرض آخر بيانات محفوظة'); render(true); return; }
    $('#app').innerHTML = `<div class="loading"><div><div class="spinner">📡</div><p>ما قدرنا نتصل. تأكد من الإنترنت وحدّث الصفحة.</p></div></div>`;
    return;
  }
  connect();
  setTimeout(refreshPush, 5000);
}
// نربط الجهاز ببيانات العائلة (بعد التشغيل، أو بعد إنشاء عائلة أو الانضمام لها)
function connect() {
  Object.assign(state, { config: state.config, loaded: {} });
  if (store.mode === 'cloud' && !store.familyId()) { state.configKnown = true; state.config = null; render(true); return; }
  store.subscribe({
    config(cfg, fromCache) {
      if (cfg || !fromCache) { state.config = cfg; state.configKnown = true; }
      if (!cfg && !fromCache && store.mode === 'cloud') { leaveFamily(); return; }
      saveSnapshot(); render();
    },
    col(name, docs) { state[name] = docs; state.loaded[name] = true; saveSnapshot(); render(); },
    lost() { toast('هذا الجهاز ما عاد مربوط بالعائلة'); leaveFamily(); },
  });
  render(true);
}
function leaveFamily() {
  store.leave(); setSession(null); localStorage.removeItem(LS.snapshot);
  Object.assign(state, { config: null, entries: [], projects: [], loaded: {}, configKnown: true });
  render(true);
}
function saveSnapshot() {
  if (store?.mode !== 'cloud' || !state.config) return;
  try { localStorage.setItem(LS.snapshot, JSON.stringify({ fid: store.familyId(), config: state.config, entries: state.entries, projects: state.projects })); } catch {}
}

function session() { try { return JSON.parse(localStorage.getItem(LS.session)); } catch { return null; } }
function setSession(s) {
  if (s) localStorage.setItem(LS.session, JSON.stringify(s)); else localStorage.removeItem(LS.session);
  if (s && !s.asParent) { const m = member(s.id); if (m) { touchDevice({ role: m.role, memberId: m.id, name: m.name }); refreshPush(); } }
}
// اسم الجهاز في قائمة الأجهزة: نوعه + آخر من دخل منه
const deviceKind = () => { const u = navigator.userAgent; return /iPad/.test(u) ? 'آيباد' : /iPhone/.test(u) ? 'آيفون' : /Android/.test(u) ? (/Mobile/.test(u) ? 'جوال أندرويد' : 'تابلت أندرويد') : /Windows/.test(u) ? 'كمبيوتر ويندوز' : /Mac/.test(u) ? 'ماك' : /CrOS/.test(u) ? 'كروم بوك' : 'جهاز'; };
function touchDevice(info = {}) { store?.touchDevice?.({ kind: deviceKind(), ...info, ...(store.googleUser?.() ? { email: store.googleUser().email } : {}) }).catch(e => console.warn(e)); }

function render(force = false) {
  syncLeagues();
  const route = location.hash.replace('#', '');
  let name;
  if (route === 'about') name = 'about';
  else if (!state.configKnown) name = 'loading';
  else if (ui.created) name = 'created';
  else if (!state.config) name = ui.creating ? 'setup' : 'welcome';
  else if (route.startsWith('display')) name = 'display';
  else {
    const s = session(); const m = s && member(s.id);
    name = m ? (m.role === 'parent' ? 'parent' : 'kid') : 'login';
  }
  document.body.classList.toggle('display-mode', name === 'display');
  if (!force && view && view.name === name) { view.update?.(); return; }
  view?.destroy?.();
  view = { loading: loadingView, welcome: welcomeView, setup: setupView, created: createdView, display: displayView, about: introView, login: loginView, kid: kidView, parent: parentView }[name]();
  view.name = name;
}

const inviteLink = code => `${location.origin}${location.pathname}?join=${encodeURIComponent(code)}`;
async function shareInvite(code) {
  const url = inviteLink(code);
  const text = `انضم لعائلتنا في نجوم البيت ⭐ الرمز: ${code}`;
  if (navigator.share) { try { await navigator.share({ title: 'نجوم البيت', text, url }); return; } catch {} }
  navigator.clipboard?.writeText(`${text}\n${url}`).then(() => toast('انسخ الرابط ✅'), () => toast(url, 6000));
}

document.addEventListener('click', e => {
  const b = e.target.closest?.('#endShow'); if (!b) return;
  if (b.dataset.armed) return endShowcase();
  b.dataset.armed = '1'; b.textContent = 'متأكد؟ بيتصفر كل شيء. اضغط مرة ثانية';
});
function banners() {
  let h = '';
  if (showcaseActive()) h += `<div class="show-banner">✨ هذي عائلة نموذجية عشان تشوف كل شيء. لما تجهز: <button id="endShow">🚀 ابدأ عائلتك من الصفر</button> <a class="about-link" href="#about">ℹ️ عن المنصة</a></div>`;
  else if (store?.mode === 'demo') h += `<div class="demo-banner">🧪 وضع التجربة: البيانات محفوظة على هذا الجهاز فقط لين نربط قاعدة البيانات</div>`;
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


// ---------- صفحة التعريف (أول زيارة، وتنفتح من "عن المنصة") ----------
const FOUNDER = {
  name: 'مختار',
  text: `السلام عليكم ورحمة الله وبركاته،

أنا أخوكم مختار، أب مثلكم أبحث عن طريقة تخلّي عيالي يبادرون بالشي الصح لأنهم يبونه، مو لأننا نذكّرهم فيه كل شوي.

ولدواعي مواكبة العصر بما فيه الإسلوب التحفيزي و الأدوات المستخدمة: عيالنا اليوم متعلقين بالجوالات، فقلت ليش ما نخلي الجوال نفسه وسيلة خير تشجعهم وتقربهم منا، بدل ما يكون شي نتنافس معه على وقتهم.

عشان كذا سوّينا «نجوم البيت»: كل إنجاز صغير ينحسب، واللي يبادر بنفسه ياخذ أكثر من اللي سوّاها بعد التذكير، وشاشة البيت تحتفل فيهم قدام الكل. ما فيها عقاب ولا فضيحة.

المنصة مجانية بالكامل، ونيتنا فيها خدمة للعوائل وصدقة جارية. جرّبوها مع عيالكم، وعدّلوا فيها على ذوقكم، وإذا شفتوا فيها خير لا تبخلون فيها على أهلكم وربعكم.

الله يصلح لنا ولكم الذرية ويجعلهم قرة عين.`,
};
function introView() {
  const app = $('#app');
  const hasFamily = !!state.config && !showcaseActive();
  const steps = [
    ['👨‍👩‍👧', 'الوالدين يجهزون العائلة', 'في دقيقتين: الأبناء وأعمارهم، والمجالات اللي تهمكم (صلاة، دراسة، بيت، أخلاق…) وكل شيء قابل للتعديل.'],
    ['📱', 'الأبناء يسجلون من جوالاتهم', 'كل مهمة لها ٣ خيارات: «بادرت بنفسي» ⭐ أو «بعد التذكير» أو «ما سويتها». والصغير يسجل له أبوه أو أمه.'],
    ['✅', 'الوالدين يعتمدون بضغطة', 'تشوفون اللي سجلوه وتعتمدونه، وتكتبون لهم كلمة فخر على إنجازاتهم الخاصة.'],
    ['📺', 'شاشة البيت تحتفل فيهم', 'منصة تتويج، أعمدة تصعد بصورهم، رسالة يومية مسموعة، أوسمة ومكافآت حقيقية آخر الأسبوع والشهر والسنة.'],
  ];
  const values = [
    ['🤍', 'بدون عقاب ولا فضح', 'ما في خصم ولا أحد يتفشل قدام إخوانه.'],
    ['🚀', 'المبادرة أغلى شي', 'في كل مجال بند «مبادرة»، و«شي أفتخر فيه» يكتبه الولد بنفسه.'],
    ['🎨', 'كل عائلة على ذوقها', 'الأسماء والمجالات والمكافآت والتقويم والمذهب والمدينة كلها لكم.'],
    ['🏆', 'دوري بين العوائل', 'تقدرون تتنافسون مع بيت الجد والأخوال والأعمام، كل عمر مع أقرانه.'],
    ['🔒', 'خصوصيتكم محفوظة', 'بيانات كل عائلة ما يشوفها غيرها، والدخول برمز العائلة وبرقم سري لكل ولد.'],
    ['💚', 'مجانية بالكامل', 'خدمة للعوائل، بدون اشتراكات ولا إعلانات.'],
  ];
  app.innerHTML = `${state.online ? '' : banners()}<div class="wrap intro">
    <div class="hero intro-hero"><div class="logo bounce">⭐</div><h1>نجوم البيت</h1>
      <p class="intro-tag">بيت يحتفل بإنجازات عياله كل يوم</p>
      <p class="muted">منصة مجانية تساعد الوالدين يحفّزون عيالهم على الصلاة والدراسة والأخلاق والمساعدة في البيت، بالتشجيع والفرحة مو بالعقاب.</p></div>
    ${hasFamily ? '' : `<button class="btn block show-choice intro-quick" onclick="document.querySelector('#iTour').click()">👀 خذ جولة سريعة</button>`}
    <h2 class="intro-h">كيف تشتغل؟</h2>
    <div class="intro-steps">${steps.map(([i, t, d], n) => `<div class="card intro-step"><div class="intro-num">${n + 1}</div><div class="intro-ic">${i}</div><div><b>${t}</b><p class="small muted">${d}</p></div></div>`).join('')}</div>
    <h2 class="intro-h">على وش مبنية؟</h2>
    <div class="intro-vals">${values.map(([i, t, d]) => `<div class="intro-val"><span>${i}</span><b>${t}</b><small>${d}</small></div>`).join('')}</div>
    <div class="card founder"><div class="founder-h">✉️ رسالة من صاحب الفكرة</div>
      ${FOUNDER.text.split('\n\n').map(p => `<p>${esc(p)}</p>`).join('')}
      <p class="founder-sign">أخوكم، ${esc(FOUNDER.name)}</p></div>
    <div class="intro-cta">
      ${hasFamily ? `<button class="btn green block big-choice" id="iBack"><span>⭐</span>رجوع لعائلتي</button>` : `
      <button class="btn block big-choice show-choice" id="iTour"><span>👀</span>خذ جولة في عائلة نموذجية<small>شوف كل شي مليان قبل ما تبدأ</small></button>
      <button class="btn green block big-choice" id="iNew"><span>✨</span>ابدأ عائلتك الحين<small>لولي الأمر: تجهزها في دقيقتين</small></button>
      <button class="btn blue block big-choice" id="iJoin"><span>🔑</span>عندي رمز عائلة<small>لجوال الابن أو الأم، أو شاشة البيت</small></button>`}
    </div>
    <p class="small muted" style="text-align:center">تشتغل على أي جوال أو كمبيوتر أو شاشة تلفزيون، من المتصفح وبدون تحميل من المتجر.</p>
  </div>`;
  const leave = () => { localStorage.setItem('nj_intro_seen', '1'); };
  const go = after => {
    leave();
    if (showcaseActive()) {
      Object.keys(localStorage).filter(k => /^nj_(demo_(config|entries|projects|leagues|devices)$|badges_|seen_star_|showcase$|session$)/.test(k)).forEach(k => localStorage.removeItem(k));
      localStorage.setItem('nj_showcase_done', '1');
      if (after) sessionStorage.setItem('nj_after_intro', after);
      history.replaceState(null, '', location.pathname); location.reload(); return;
    }
    if (after === 'new') ui.creating = true; else if (after === 'join') ui.joinOpen = true;
    location.hash = '';
  };
  $('#iBack') && ($('#iBack').onclick = () => { leave(); location.hash = ''; });
  $('#iTour') && ($('#iTour').onclick = () => {
    leave();
    if (showcaseActive()) { location.hash = ''; return; }
    localStorage.removeItem('nj_showcase_done'); startShowcase(window.SHOWCASE_PRESET || SHOWCASE_GENERIC);
    history.replaceState(null, '', location.pathname); location.reload();
  });
  $('#iNew') && ($('#iNew').onclick = () => go('new'));
  $('#iJoin') && ($('#iJoin').onclick = () => go('join'));
  window.scrollTo(0, 0);
  return {};
}

// ---------- الترحيب: عائلة جديدة أو انضمام برمز ----------
function welcomeView() {
  const app = $('#app');
  const demo = store.mode === 'demo';
  let joining = !!ui.joinCode || !!ui.joinOpen, busy = false; ui.joinOpen = false;
  const draw = () => {
    app.innerHTML = `${banners()}<div class="wrap">
      <div class="hero"><div class="logo bounce">⭐</div><h1>نجوم البيت</h1>
        <p class="muted">شاشة تحفيز للعائلة: الأبناء يسجلون إنجازاتهم، الوالدين يعتمدون، والشاشة في البيت تحتفل فيهم 🎉</p></div>
      ${joining ? `<div class="card">
          <h3 style="margin-top:0">🔑 الانضمام لعائلة</h3>
          <p class="small muted" style="margin-top:0">اكتب رمز العائلة (تلقاه عند ولي الأمر في الإعدادات)</p>
          <input class="t code-in" id="code" maxlength="6" placeholder="ABC123" value="${esc(ui.joinCode || '')}" autocomplete="off" autocapitalize="characters">
          <button class="btn green block" id="join" style="margin-top:12px" ${busy ? 'disabled' : ''}>${busy ? 'لحظة…' : 'انضمام'}</button>
          <button class="btn ghost block" id="back" style="margin-top:10px">رجوع</button></div>`
      : `<button class="btn green block big-choice" id="new"><span>✨</span>أسوي عائلة جديدة<small>لولي الأمر: تجهزها في دقيقتين</small></button>
         <button class="btn block big-choice show-choice" id="showcase"><span>👀</span>شوف عائلة نموذجية<small>جولة في كل المميزات قبل ما تبدأ</small></button>
         ${demo ? '' : `<button class="btn blue block big-choice" id="have"><span>🔑</span>عندي رمز عائلة<small>لجوال الابن أو الأم، أو شاشة البيت</small></button>`}
         <p style="text-align:center"><a class="about-link" href="#about">ℹ️ وش هي نجوم البيت؟ وكيف تشتغل</a></p>`}
    </div>`;
    if (joining) {
      const inp = $('#code');
      inp.oninput = () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); ui.joinCode = inp.value; };
      $('#back').onclick = () => { joining = false; draw(); };
      $('#join').onclick = async () => {
        const code = (ui.joinCode || '').trim();
        if (code.length !== 6) return toast('الرمز ٦ حروف وأرقام');
        busy = true; draw();
        try { await store.joinFamily(code); ui.joinCode = null; toast('أهلًا فيك 🎉'); connect(); }
        catch (e) { busy = false; draw(); toast(e.message === 'notfound' ? 'الرمز غلط، تأكد منه' : 'ما قدرنا ننضم، تأكد من الإنترنت'); }
      };
    } else {
      $('#new').onclick = () => { ui.creating = true; render(true); };
      $('#showcase').onclick = () => { localStorage.removeItem('nj_showcase_done'); startShowcase(); location.reload(); };
      $('#have') && ($('#have').onclick = () => { joining = true; draw(); });
    }
  };
  draw();
  return {};
}

// ---------- معالج الإعداد (خطوات بسيطة) ----------
function setupView() {
  const app = $('#app');
  const w = ui.wiz = ui.wiz || {
    step: 0, title: '', city: '', madhhab: '',
    parents: [{ name: 'بابا', pin: '', avatar: '👨' }, { name: 'ماما', pin: '', avatar: '👩' }],
    kids: [{ name: '', birth: '', pin: '', avatar: '🦁', photo: '' }],
    template: 'nujoom', scoring: 'self', period: 'week',
  };
  let busy = false;
  const steps = ['العائلة', 'الأبناء', 'المساحات', 'التقييم'];
  const draw = () => {
    const head = `<div class="wiz-steps">${steps.map((t, i) => `<span class="${i === w.step ? 'on' : i < w.step ? 'done' : ''}">${i < w.step ? '✓' : i + 1}<b>${t}</b></span>`).join('')}</div>`;
    let body = '';
    if (w.step === 0) body = `<div class="card"><h3 style="margin-top:0">👨‍👩‍👧 عائلتكم</h3>
      <label class="f">اسم العائلة (يطلع على الشاشة)</label><input class="t" id="title" placeholder="مثال: عائلة أبو ليث" value="${esc(w.title)}">
      <label class="f">الوالدين</label>
      ${w.parents.map((p, i) => `<div class="member-row">${avatarSel(p.avatar, `data-g="parents" data-i="${i}" data-k="avatar"`)}
        <input class="t" placeholder="الاسم" value="${esc(p.name)}" data-g="parents" data-i="${i}" data-k="name">
        <input class="t" placeholder="رمز سري" inputmode="numeric" maxlength="4" value="${esc(p.pin)}" data-g="parents" data-i="${i}" data-k="pin"><span></span></div>`).join('')}
      <p class="small muted">🔒 الرمز السري (٤ أرقام) يمنع الأبناء يعتمدون نقاطهم بأنفسهم. اتركه فاضي للي ما يبي يستخدم الصفحة.</p>
      <label class="f">📍 وين ساكنين؟ (لأوقات الصلاة والتقويم الدراسي)</label>${citySelect(w.city, 'id="wCity"')}
      <label class="f">🕌 المذهب (للمناسبات والرؤية وطريقة حساب أوقات الصلاة)</label>
      <div class="seg">${Object.entries(MADHHAB).map(([k, v]) => `<button class="${w.madhhab === k ? 'on' : ''}" data-mz="${k}">${v}</button>`).join('')}</div></div>`;
    if (w.step === 1) body = `<div class="card"><h3 style="margin-top:0">🧒 الأبناء</h3>
      <p class="small muted" style="margin-top:0">تاريخ الميلاد مطلوب (عشان كل واحد ياخذ البنود والمنافسة اللي تناسب عمره). وحطوا لكل واحد رقم سري من ٤ أرقام. الصورة اختيارية.</p>
      ${w.kids.map((k, i) => `<div class="kid-row">
        <label class="ph big">${safeImg(k.photo) ? `<img src="${safeImg(k.photo)}" alt="">` : `<span class="emo">${esc(k.avatar)}</span>`}<input type="file" accept="image/*" hidden data-kphoto="${i}"></label>
        <div class="grow"><input class="t" placeholder="الاسم" value="${esc(k.name)}" data-g="kids" data-i="${i}" data-k="name">
          <div class="row" style="margin-top:6px"><input class="t" type="date" style="width:150px" title="تاريخ الميلاد" value="${esc(k.birth || '')}" max="${new Date().toISOString().slice(0, 10)}" data-g="kids" data-i="${i}" data-k="birth"><input class="t" style="width:84px;direction:ltr;text-align:center" placeholder="رقم سري" inputmode="numeric" maxlength="4" value="${esc(k.pin || '')}" data-g="kids" data-i="${i}" data-k="pin">${avatarSel(k.avatar, `data-g="kids" data-i="${i}" data-k="avatar" style="width:80px"`)}
          ${w.kids.length > 1 ? `<button class="x" style="width:40px" data-del="${i}">✕</button>` : ''}</div></div></div>`).join('')}
      <button class="btn ghost sm" id="addKid">＋ إضافة ابن أو بنت</button></div>`;
    if (w.step === 2) body = `<div class="card"><h3 style="margin-top:0">🗂 مساحات التقييم</h3><p class="small muted" style="margin-top:0">اختار قالب تبدأ فيه، وتقدر تضيف وتعدل وتحذف أي مساحة أو بند بعدين.</p>
      ${Object.entries(TEMPLATES).map(([id, t]) => `<button class="choice ${w.template === id ? 'on' : ''}" data-tpl="${id}"><b>${esc(t.label)}</b><span>${esc(t.desc)}</span>
        ${t.categories.length > 1 ? `<span class="tpl-icons">${t.categories.map(c => esc(c.icon)).join(' ')}</span>` : ''}</button>`).join('')}</div>`;
    if (w.step === 3) body = `<div class="card"><h3 style="margin-top:0">⭐ طريقة التقييم</h3>
      <button class="choice ${w.scoring === 'self' ? 'on' : ''}" data-sc="self"><b>الابن يسجل، والوالدين يعتمدون</b><span>الابن يسجل اللي سواه من جواله، وأنتم تعتمدون بضغطة</span></button>
      <button class="choice ${w.scoring === 'parent' ? 'on' : ''}" data-sc="parent"><b>الوالدين يعطون النقاط</b><span>أنتم تسجلون، والأبناء يتابعون ويقدرون يرسلون "شيء أفتخر فيه" بس</span></button>
      <div class="howto"><b>كيف تنحسب النقاط؟</b> كل بند له نقاط. لما تعتمد تختار:<br>🌟 <b>بادر بنفسه</b> = النقاط كاملة · 👍 <b>بعد التذكير</b> = نصها · <b>ما سواه</b> = صفر (ما يطلع لأحد)</div>
      <label class="f">المنافسة</label>
      <div class="seg"><button class="${w.period === 'week' ? 'on' : ''}" data-pd="week">أسبوعية</button><button class="${w.period === 'day' ? 'on' : ''}" data-pd="day">يومية</button></div></div>`;
    app.innerHTML = `${banners()}<div class="wrap"><div class="top"><h1>تجهيز العائلة</h1><button class="icon-btn" id="cancel">إلغاء</button></div>${head}${body}
      <div class="row wiz-nav">${w.step > 0 ? '<button class="btn ghost" id="prev">السابق</button>' : ''}<button class="btn green grow" id="next" ${busy ? 'disabled' : ''}>${w.step < steps.length - 1 ? 'التالي ←' : busy ? 'لحظة…' : 'جاهزين! 🚀'}</button></div></div>`;
    $$('[data-g]', app).forEach(el => el.addEventListener('input', () => { const k = el.dataset.k; w[el.dataset.g][el.dataset.i][k] = k === 'pin' || k === 'age' ? el.value.replace(/\D/g, '') : el.value; if (k === 'avatar') draw(); }));
    $('#title') && ($('#title').oninput = e => (w.title = e.target.value));
    $('#wCity') && ($('#wCity').onchange = e => (w.city = e.target.value));
    $$('[data-mz]', app).forEach(b => b.onclick = () => { w.madhhab = b.dataset.mz; draw(); });
    $$('[data-del]', app).forEach(b => b.onclick = () => { w.kids.splice(+b.dataset.del, 1); draw(); });
    $('#addKid') && ($('#addKid').onclick = () => { w.kids.push({ name: '', birth: '', pin: '', avatar: AVATARS[w.kids.length % 16], photo: '' }); draw(); });
    $$('[data-kphoto]', app).forEach(i => i.onchange = async () => { const f = i.files[0]; if (!f) return; try { w.kids[i.dataset.kphoto].photo = await resizeImage(f); draw(); } catch { toast('ما قدرنا نقرأ الصورة'); } });
    $$('[data-tpl]', app).forEach(b => b.onclick = () => { w.template = b.dataset.tpl; draw(); });
    $$('[data-sc]', app).forEach(b => b.onclick = () => { w.scoring = b.dataset.sc; draw(); });
    $$('[data-pd]', app).forEach(b => b.onclick = () => { w.period = b.dataset.pd; draw(); });
    $('#cancel').onclick = () => { ui.creating = false; ui.wiz = null; render(true); };
    $('#prev') && ($('#prev').onclick = () => { w.step--; draw(); });
    $('#next').onclick = async () => {
      if (w.step === 0) {
        const ps = w.parents.filter(p => p.name.trim());
        if (!ps.length) return toast('اكتب اسم واحد من الوالدين على الأقل');
        if (!ps.some(p => /^\d{4}$/.test(p.pin))) return toast('حط رمز سري (٤ أرقام) لواحد من الوالدين على الأقل');
        if (ps.some(p => p.pin && !/^\d{4}$/.test(p.pin))) return toast('الرمز السري ٤ أرقام');
        if (!w.city) return toast('اختار مدينتكم');
        if (!w.madhhab) return toast('اختار المذهب');
      }
      if (w.step === 1 && !w.kids.some(k => k.name.trim())) return toast('اكتب اسم ابن أو بنت واحد على الأقل');
      if (w.step === 1) { const bad = w.kids.find(k => k.name.trim() && !validBirth(k.birth)); if (bad) return toast(`اختار تاريخ ميلاد ${bad.name.trim()}`); const np = w.kids.find(k => k.name.trim() && !/^\d{4}$/.test(k.pin || '')); if (np) return toast(`حط رقم سري (٤ أرقام) لـ${np.name.trim()}`); }
      if (w.step < steps.length - 1) { w.step++; draw(); window.scrollTo(0, 0); return; }
      busy = true; draw();
      const t = TEMPLATES[w.template];
      const config = {
        title: w.title.trim(),
        members: [
          ...w.parents.filter(p => p.name.trim() && p.pin).map((p, i) => ({ id: uid('p'), role: 'parent', name: p.name.trim(), pin: p.pin, avatar: p.avatar, color: ['#e67e22', '#ff6fb5', '#1abc9c'][i % 3] })),
          ...w.kids.filter(k => k.name.trim()).map((k, i) => ({ id: uid('k'), role: 'kid', name: k.name.trim(), birth: k.birth, age: kidAge({ birth: k.birth }), pin: k.pin, avatar: k.avatar, color: COLORS[i % COLORS.length], ...(safeImg(k.photo) ? { photo: k.photo } : {}) })),
        ],
        categories: t.categories.map(c => ({ ...c, items: c.items.map(x => JSON.parse(JSON.stringify({ ...x, id: uid('i') }))) })),
        values: t.values,
        settings: { weekStart: 5, maxPoints: 10, weeklyTarget: w.period === 'day' ? Math.round(t.target / 6) : t.target, period: w.period, scoring: w.scoring, remindedPct: 50, defaultPts: 10 },
        badges: { good: 80, tiers: [3, 6, 12], delta: 5, weeks: 3, hold: 90, joker: true },
        levels: DEFAULT_LEVELS,
        rewards: { week: '', month: '', year: '' },
        profile: { city: w.city, madhhab: w.madhhab },
        calendar: { events: [], packs: { islamic: true, ahlulbayt: w.madhhab === 'shia', school: true, birthdays: true }, hijriOffset: 0, feeds: [] },
        template: w.template,
      };
      try {
        await store.createFamily(config);
        ui.created = store.mode === 'cloud' ? '…' : 'DEMO'; ui.creating = false; ui.wiz = null;
        connect();
      } catch (e) { console.error(e); busy = false; draw(); toast('ما قدرنا نحفظ، تأكد من الإنترنت وحاول مرة ثانية'); }
    };
  };
  draw();
  return {};
}

// ---------- تم الإنشاء: الرمز وخطوات ربط الأجهزة ----------
function createdView() {
  const app = $('#app');
  const code = state.config?.joinCode || ui.created;
  const demo = store.mode === 'demo';
  app.innerHTML = `<div class="wrap"><div class="hero"><div class="logo bounce">🎉</div><h1>عائلتكم جاهزة!</h1></div>
    ${demo ? '' : `<div class="card" style="text-align:center"><div class="muted">رمز العائلة</div><div class="code-big">${esc(code)}</div>
      <p class="small muted">بهذا الرمز تنضم جوالات الأبناء والأم وشاشة البيت. تلقاه دايمًا في الإعدادات.</p>
      <button class="btn blue block" id="share">📤 أرسل رابط الانضمام</button></div>`}
    <div class="card"><h3 style="margin-top:0">الخطوات الجاية</h3>
      <ol class="steps-list">
        ${demo ? '' : '<li>افتح الرابط في جوال كل ابن واختار اسمه.</li>'}
        <li>على شاشة البيت: افتح الصفحة واضغط <b>📺 شاشة العرض</b>.</li>
        <li>من الإعدادات: أضف صور الأبناء، وعدّل البنود والمكافآت براحتك.</li>
      </ol></div>
    <button class="btn green block" id="go">ابدأ ←</button></div>`;
  $('#share') && ($('#share').onclick = () => shareInvite(code));
  $('#go').onclick = () => { ui.created = null; render(true); };
  return { update() { const c = state.config?.joinCode; const el = $('.code-big'); if (c && el && el.textContent !== c) el.textContent = c; } };
}

// ---------- الدخول ----------
function loginView() {
  const app = $('#app');
  let picked = null, typed = '';
  const personBtn = m => `<button class="person" data-id="${esc(m.id)}">${face(m)}<b>${esc(m.name)}</b></button>`;
  const drawPeople = () => {
    app.innerHTML = `${banners()}<div class="wrap">
      <div class="hero"><div class="logo">⭐</div><h1>نجوم البيت</h1><p class="muted">مين أنت؟</p></div>
      <div class="section-title">الأبناء</div><div class="people">${kids().map(personBtn).join('')}<button class="person new-kid" id="newKid"><div class="av">➕</div><b>أنا جديد</b></button></div>
      <div class="section-title">الوالدين</div><div class="people">${parents().map(personBtn).join('')}</div>
      <a class="btn blue block" href="#display" style="display:block;text-align:center;text-decoration:none;margin-top:10px">📺 شاشة العرض</a>
    </div>`;
    $('#newKid', app).onclick = () => kidSignup(app, drawPeople);
    $$('.person[data-id]', app).forEach(b => b.onclick = () => {
      const m = member(b.dataset.id);
      if (!m.pin) { setSession({ id: m.id }); render(true); return; }
      picked = m; typed = ''; drawPin();
    });
  };
  const drawPin = () => {
    app.innerHTML = `${banners()}<div class="wrap"><div class="pinpad">
      <div class="hero">${face(picked, 'av big-av')}<h1>هلا ${esc(picked.name)}</h1><p class="muted">اكتب رمزك</p>${showcaseActive() ? `<p class="small muted">في العرض النموذجي الرمز: <b>${esc(picked.pin)}</b></p>` : ''}</div>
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
      if (typed === String(picked.pin)) setTimeout(() => { if (picked.role === 'parent' && store.mode === 'cloud') return googleGate(app, picked, () => { setSession({ id: picked.id }); render(true); }, drawPeople); setSession({ id: picked.id }); render(true); }, 150);
      else { $('.pin-dots').classList.add('shake'); setTimeout(() => { typed = ''; drawPin(); }, 450); }
    }
  };
  drawPeople();
  return { update() { if (!picked) drawPeople(); } };
}
function logout() { setSession(null); render(true); }

// الوالدين يدخلون بحساب Google (مرة وحدة على كل جهاز). أول مرة ينربط الحساب باسم الأب أو الأم، وبعدها لازم نفس الحساب
function googleGate(app, parent, ok, back) {
  const check = g => {
    if (!g) return false;
    if (parent.googleEmail && parent.googleEmail.toLowerCase() !== (g.email || '').toLowerCase()) { toast(`هذا مو حساب ${parent.name}. ادخل بالحساب المربوط`); return false; }
    if (!parent.googleEmail) saveFresh(c => { const m = c.members.find(x => x.id === parent.id); if (m) m.googleEmail = g.email; });
    return true;
  };
  if (check(store.googleUser())) return ok();
  app.innerHTML = `${banners()}<div class="wrap"><div class="card" style="text-align:center">
    <div style="font-size:48px">🔐</div><h2>تأكيد إنك ${esc(parent.name)}</h2>
    <p class="muted">لحماية لوحة الوالدين، ادخل بحساب Google مرة وحدة على هالجهاز.${parent.googleEmail ? `<br><small>الحساب المربوط: ${esc(parent.googleEmail)}</small>` : ''}</p>
    <button class="btn blue block" id="gIn"><b>G</b>  الدخول بحساب Google</button>
    <button class="btn ghost block" id="gBack" style="margin-top:8px">رجوع</button></div></div>`;
  $('#gBack').onclick = back;
  $('#gIn').onclick = async () => {
    try { const g = await store.signInGoogle(); if (g && check(g)) ok(); }
    catch (e) {
      console.warn(e);
      const c = e.code || e.message || '';
      const msg = /popup-closed|cancelled-popup/.test(c) ? 'انقفلت نافذة قوقل قبل ما يكمل الدخول' : /popup-blocked/.test(c) ? 'المتصفح منع نافذة قوقل. اسمح بالنوافذ المنبثقة وجرب مرة ثانية' : /operation-not-allowed/.test(c) ? 'دخول Google مو مفعّل في Firebase' : /unauthorized-domain/.test(c) ? 'رابط الموقع مو مضاف في Firebase (Authorized domains)' : /network/.test(c) ? 'في مشكلة اتصال، جرب مرة ثانية' : 'ما قدرنا ندخل';
      toast(`${msg} · (${c})`, 9000);
    }
  };
}

// الأجهزة المربوطة: الوالدين يشوفونها ويفصلون أي جهاز بضغطة (مثلًا جوال ضاع أو تبدّل)
function devicesCard(el) {
  let list = [], armed = null;
  const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'الحين' : m < 60 ? `قبل ${m} دقيقة` : m < 1440 ? `قبل ${Math.round(m / 60)} ساعة` : `قبل ${Math.round(m / 1440)} يوم`; };
  const ROLE = { parent: '👨‍👩‍👦', kid: '🧒', display: '📺' };
  const draw = () => {
    const me = store.deviceId?.();
    el.innerHTML = `<div class="card"><h3 style="margin-top:0">📱 الأجهزة المربوطة</h3>
      <p class="small muted" style="margin-top:0">لو ضاع جوال أو تبدّل، افصله من هنا وما عاد يقدر يدخل.</p>
      ${list.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0)).map(d => `<div class="dev-row">
        <span class="dev-ic">${ROLE[d.role] || '📱'}</span>
        <span class="grow"><b>${esc(d.name || 'جهاز')}${d.id === me ? ' <small class="me-chip">هذا الجهاز</small>' : ''}</b><small class="muted">${esc(d.kind || '')}${d.email ? ' · ' + esc(d.email) : ''} · ${ago(d.lastSeen || d.joinedAt)}</small></span>
        ${d.id === me ? '' : `<button class="btn ${armed === d.id ? 'red' : 'ghost'} sm" data-devrm="${esc(d.id)}">${armed === d.id ? 'متأكد؟' : 'فصل'}</button>`}</div>`).join('') || '<p class="small muted">...</p>'}</div>`;
    $$('[data-devrm]', el).forEach(b => b.onclick = () => {
      if (armed !== b.dataset.devrm) { armed = b.dataset.devrm; return draw(); }
      armed = null; store.removeDevice(b.dataset.devrm).then(() => toast('انفصل الجهاز ✅')).catch(fail);
    });
  };
  const un = store.watchDevices?.(d => { list = d; draw(); });
  draw();
  return () => un?.();
}

// ---------- محرر المشاريع (للطفل لنفسه، وللوالدين للكل) ----------
function projectsEditor(el, memberId, editorId) {
  let confirmDel = null;
  const draw = () => {
    const m = member(memberId); if (!m) { el.innerHTML = ''; return; }
    const list = projectsOf(memberId);
    el.innerHTML = `${list.map(p => {
      const pct = projectPct(p); const open = ui.openProject === p.id; const ws = weekStepOf(p);
      return `<div class="card proj">
        <button class="proj-head" data-open="${esc(p.id)}"><span class="pic">${esc(p.icon || '🎯')}</span><span class="grow"><b>${esc(p.title)}</b>${p.pendingApproval ? ' <small class="wait-chip">⏳ بانتظار الموافقة</small>' : p.needsTalk ? ' <small class="wait-chip">💬 نتناقش فيه</small>' : ''}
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
      store.add('projects', { memberId, title, icon: $('#np-icon', el).value.trim() || '🎯', steps: [], weekStep: null, manualProgress: 0, year: new Date().getFullYear(), createdAt: Date.now(), createdBy: editorId, ...(member(editorId)?.role === 'kid' ? { pendingApproval: true } : {}) }).catch(fail);
      $('#np-title', el).value = ''; $('#np-title', el).blur(); toast(member(editorId)?.role === 'kid' ? 'انضاف 🎯 أضف خطواته، وبابا وماما بيوافقون عليه' : 'انضاف المشروع 🎯 افتحه وأضف خطواته');
    };
  };
  draw();
  return { update: () => safeUpdate(el, draw) };
}

// ---------- الأوسمة: أول إنجاز، الاستمرارية، التحسن ----------
// كل مساحة لها هدف أسبوعي (هدف الأسبوع ÷ عدد المساحات)، ونسبة الأسبوع = المحصّل ÷ الهدف
const badgeCfg = () => ({ good: 80, tiers: [3, 6, 12], delta: 5, weeks: 3, hold: 90, joker: true, ...(state.config?.badges || {}) });
const areaTarget = () => { const s = settings(); return s.areaTarget || Math.max(1, Math.round(s.weeklyTarget / Math.max(1, state.config.categories.length))); };
const TIER = [{ id: 'bronze', icon: '🥉', name: 'برونزي' }, { id: 'silver', icon: '🥈', name: 'فضي' }, { id: 'gold', icon: '🥇', name: 'ذهبي' }];

function analyzeSeries(pcts, weekStarts) {
  const b = badgeCfg(); const n = pcts.length - 1; // آخر أسبوع = الأسبوع الحالي (لسه ما خلص)
  let first = null, streak = 0, best = 0, jokerMonth = null, rises = 0, impCount = 0, prev = null;
  for (let i = 0; i < n; i++) {
    const p = pcts[i]; const good = p >= b.good;
    if (good) { if (first === null) first = weekStarts[i]; streak++; best = Math.max(best, streak); }
    else {
      const mo = new Date(weekStarts[i]).getMonth() + '-' + new Date(weekStarts[i]).getFullYear();
      if (b.joker && streak > 0 && jokerMonth !== mo) jokerMonth = mo; // أسبوع الجوكر: ما يكسر الاستمرارية
      else streak = 0;
    }
    if (prev !== null) {
      const up = p >= prev + b.delta || (p >= b.hold && prev >= b.hold); // الثبات فوق ٩٠٪ ينحسب صعود
      if (up) { rises++; if (rises >= b.weeks) { impCount++; rises = 0; } } else rises = 0;
    }
    prev = p;
  }
  const now = pcts[n] || 0; const liveStreak = streak + (now >= b.good ? 1 : 0);
  const tierIdx = b.tiers.reduce((t, need, i) => (best >= need ? i : t), -1);
  const nextNeed = b.tiers.find(x => x > best);
  return { first, streak, liveStreak, best, tier: tierIdx >= 0 ? TIER[tierIdx] : null, nextNeed, impCount, rises, now: Math.round(now) };
}

function badgeStats(kidId) {
  const cats = state.config.categories; const aT = areaTarget(); const wT = Math.max(1, settings().weeklyTarget);
  const mine = state.entries.filter(e => e.kidId === kidId && e.status === 'approved' && e.score > 0);
  const cur = periodStart('week');
  const startMs = mine.length ? Math.min(cur, ...mine.map(e => periodStart('week', new Date(e.createdAt)))) : cur;
  const weeks = []; for (let d = new Date(startMs); d.getTime() <= cur; d.setDate(d.getDate() + 7)) weeks.push(periodStart('week', d));
  const idx = new Map(weeks.map((w, i) => [w, i]));
  const tot = weeks.map(() => 0); const byCat = Object.fromEntries(cats.map(c => [c.id, weeks.map(() => 0)]));
  for (const e of mine) { const i = idx.get(periodStart('week', new Date(e.createdAt))); if (i === undefined) continue; tot[i] += e.score; if (byCat[e.catId]) byCat[e.catId][i] += e.score; }
  const pct = (v, t) => Math.min(100, (v / t) * 100);
  return {
    overall: analyzeSeries(tot.map(v => pct(v, wT)), weeks),
    areas: Object.fromEntries(cats.map(c => [c.id, analyzeSeries(byCat[c.id].map(v => pct(v, aT)), weeks)])),
  };
}
// قائمة الأوسمة المحققة (عشان نحتفل بالجديد منها)
function badgeKeys(st) {
  const keys = [];
  const add = (area, a) => { if (a.first) keys.push(`${area}|first`); if (a.tier) keys.push(`${area}|tier|${a.tier.id}`); for (let i = 1; i <= a.impCount; i++) keys.push(`${area}|imp|${i}`); };
  add('all', st.overall); Object.entries(st.areas).forEach(([k, a]) => add(k, a));
  return keys;
}
function badgeLabel(key) {
  const [area, kind, x] = key.split('|');
  const where = area === 'all' ? 'في المجموع' : `في ${cat(area).name}`;
  if (kind === 'first') return { icon: '🌟', title: 'وسام أول إنجاز', text: `أول أسبوع تتعدى فيه ${badgeCfg().good}٪ ${where}` };
  if (kind === 'tier') { const t = TIER.find(z => z.id === x); return { icon: t.icon, title: `وسام الاستمرارية ${t.name}`, text: `أسابيع متتالية فوق ${badgeCfg().good}٪ ${where} 🔥` }; }
  return { icon: '📈', title: 'وسام التحسن', text: `تحسنت ${badgeCfg().weeks} أسابيع ورا بعض ${where}` };
}
function newBadges(kidId, scope) {
  if (!state.loaded.entries) return [];
  const keys = badgeKeys(badgeStats(kidId)); const lsKey = `nj_badges_${scope}_${kidId}`;
  const prev = localStorage.getItem(lsKey);
  localStorage.setItem(lsKey, JSON.stringify(keys));
  if (prev === null) return []; // أول مرة: نحفظ بدون احتفال
  const seen = new Set(JSON.parse(prev)); return keys.filter(k => !seen.has(k));
}
function badgesCard(k) {
  const st = badgeStats(k.id); const b = badgeCfg();
  const row = (icon, name, a) => `<div class="bdg-row"><span class="bdg-name">${icon} ${esc(name)}</span>
    <span class="bdg-bar"><span style="width:${a.now}%"></span><em>${a.now}%</em></span>
    <span class="bdg-icons">${a.first ? '<i title="أول إنجاز">🌟</i>' : ''}${a.tier ? `<i>${a.tier.icon}</i>` : ''}${a.liveStreak ? `<i class="flame">🔥${a.liveStreak}</i>` : ''}${a.impCount ? `<i>📈${a.impCount > 1 ? '×' + a.impCount : ''}</i>` : ''}</span></div>`;
  const o = st.overall;
  const hint = o.nextNeed ? `🔥 ${o.liveStreak ? `عندك ${o.liveStreak} ${o.liveStreak === 1 ? 'أسبوع' : 'أسابيع'} فوق ${b.good}٪` : `اوصل ${b.good}٪ هالأسبوع وتبدأ شعلتك`} · وسام ${TIER[b.tiers.indexOf(o.nextNeed)]?.name || ''} عند ${o.nextNeed}` : '🥇 وصلت لأعلى وسام استمرارية!';
  return `<div class="card badges"><h3 style="margin-top:0">🏅 أوسمتي</h3>
    <div class="small muted" style="margin-bottom:8px">${hint}${o.rises ? ` · 📈 ${o.rises} من ${b.weeks} أسابيع تحسن` : ''}</div>
    ${row('⭐', 'المجموع', o)}
    ${state.config.categories.map(c => row(c.icon, c.name, st.areas[c.id])).join('')}
    <div class="small muted" style="margin-top:8px">🌟 أول مرة فوق ${b.good}٪ · 🔥 أسابيع ورا بعض فوق ${b.good}٪ (🥉${b.tiers[0]} 🥈${b.tiers[1]} 🥇${b.tiers[2]}) · 📈 ${b.weeks} أسابيع تحسن ورا بعض</div></div>`;
}

// ---------- المكافآت ----------
// برنامج المكافآت: أمثلة من المكتبة أو مكتوبة، لكل فترة. يستحقها اللي يوصل نسبة "الإنجاز" من هدف الفترة
const RP = { week: 'الأسبوع', month: 'الشهر', season: 'الفصل', year: 'السنة' };
const RP_ICON = { week: '📅', month: '🗓️', season: '🏅', year: '🏆' };
const CASH_DEF = { on: false, base: 0, rank: [0, 0, 0], split: { spend: 50, save: 30, charity: 20 } };
function periodEnd(kind) {
  const d = new Date(periodStart(kind));
  if (kind === 'week') d.setDate(d.getDate() + 7); else if (kind === 'month') d.setMonth(d.getMonth() + 1);
  else if (kind === 'season') d.setMonth(d.getMonth() + 3); else d.setFullYear(d.getFullYear() + 1);
  return d.getTime();
}
function rewardPlan() {
  const c = state.config || {}; const p = c.rewardPlan;
  const out = { week: [], month: [], season: [], year: [], ...(p || {}) };
  out.cash = { ...CASH_DEF, ...(p?.cash || {}), split: { ...CASH_DEF.split, ...(p?.cash?.split || {}) } };
  if (!p) { const r = c.rewards || {}; ['week', 'month', 'year'].forEach(k => r[k] && out[k].push({ id: 'legacy_' + k, icon: '🎁', name: r[k], kids: [] })); }
  return out;
}
const rewardsForKid = (kind, kidId) => rewardPlan()[kind].filter(x => !x.kids?.length || x.kids.includes(kidId));
function periodProgress(kidId, kind) {
  const from = periodStart(kind), to = periodEnd(kind); const days = Math.round((to - from) / 864e5);
  const perDay = P() === 'day' ? settings().weeklyTarget * 6 / 7 : settings().weeklyTarget / 7;
  const need = Math.max(1, Math.round(perDay * days * badgeCfg().good / 100));
  const pts = totalsBetween(kidId, from, to);
  return { pts, need, pct: clamp(Math.round(pts / need * 100), 0, 100), done: pts >= need, left: Math.max(0, need - pts) };
}
const saveFresh = fn => { const c = JSON.parse(JSON.stringify(state.config)); fn(c); return store.saveConfig(c).catch(fail); };
const rewardLib = (period, g) => REWARDS.filter(x => x.period === period && (!g || ageMatch(x.ages, g)));

function rewardsCard(k) {
  const plan = rewardPlan(); const g = ageGroup(kidAge(k));
  const rows = Object.keys(RP).map(kind => {
    const list = rewardsForKid(kind, k.id); const cash = kind === 'season' && plan.cash.on;
    if (!list.length && !cash) return '';
    const pr = periodProgress(k.id, kind);
    return `<div class="rw-row ${pr.done ? 'done' : ''}"><div class="rw-head"><b>${RP_ICON[kind]} مكافأة ${RP[kind]}</b><span>${pr.done ? '🎉 استحقيتها!' : `باقي ${pr.left} نقطة`}</span></div>
      <div class="rw-list">${list.map(x => `<span>${esc(x.icon || '🎁')} ${esc(x.name)}</span>`).join('')}${cash ? `<span>💰 ${plan.cash.base} ريال${plan.cash.rank[0] ? ` + زيادة للأول ${plan.cash.rank[0]}` : ''}</span>` : ''}</div>
      <div class="bdg-bar rw-bar"><span style="width:${pr.pct}%"></span><em>${pr.pct}%</em></div>
      ${cash ? `<div class="small muted">💰 تتقسم: ${plan.cash.split.spend}٪ تصرفها · ${plan.cash.split.save}٪ تدخرها · ${plan.cash.split.charity}٪ صدقة</div>` : ''}</div>`;
  }).join('');
  const wishes = (state.config.wishes || []).filter(w => w.kidId === k.id).slice(-6).reverse();
  const st = { new: '⏳ عند بابا وماما', ok: '✅ انضافت', later: '💛 بعدين' };
  return `<div class="card rewards"><h3 style="margin-top:0">🎁 مكافآتي</h3>
    ${rows || '<p class="small muted" style="margin-top:0">للحين ما في مكافآت. اكتب أمنيتك تحت وبابا وماما يشوفونها 👇</p>'}
    <p class="small muted">تستحق المكافأة لما توصل ${badgeCfg().good}٪ من هدف الفترة.</p>
    <button class="btn blue block" id="wishBtn">💭 عندي أمنية!</button>
    <div id="wishForm" hidden></div>
    ${wishes.length ? `<div class="rw-wishes">${wishes.map(w => `<div><span>${esc(w.icon || '💭')} ${esc(w.name)} <small class="muted">(${RP[w.period] || ''})</small></span><em>${st[w.status] || ''}</em></div>`).join('')}</div>` : ''}</div>`;
}
function wishForm(el, k) {
  const g = ageGroup(kidAge(k)); const f = { period: 'week' };
  const draw = () => {
    el.innerHTML = `<div class="wish-box"><div class="seg">${Object.keys(RP).map(p => `<button class="${f.period === p ? 'on' : ''}" data-wp="${p}">${RP[p]}</button>`).join('')}</div>
      <div class="small muted" style="margin:8px 0">اختار وحدة، أو اكتب أمنيتك بكلامك:</div>
      <div class="lib">${rewardLib(f.period, g).map((x, i) => `<button data-wl="${i}">${esc(x.icon)} ${esc(x.name)}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input class="t grow" id="wishTxt" placeholder="أمنيتي…"><button class="btn green sm" id="wishSend">أرسل</button></div></div>`;
    $$('[data-wp]', el).forEach(b => b.onclick = () => { f.period = b.dataset.wp; draw(); });
    const send = (icon, name) => { saveFresh(c => { c.wishes = [...(c.wishes || []), { id: uid('w'), kidId: k.id, icon, name, period: f.period, status: 'new', at: Date.now() }].slice(-60); }); el.hidden = true; toast('💭 انرسلت أمنيتك لبابا وماما'); };
    $$('[data-wl]', el).forEach(b => b.onclick = () => { const x = rewardLib(f.period, g)[+b.dataset.wl]; send(x.icon, x.name); });
    $('#wishSend', el).onclick = () => { const t = $('#wishTxt', el).value.trim(); if (!t) return toast('اكتب أمنيتك'); send('💭', t); };
  };
  draw();
}

function rewardsTab(el) {
  ui.rw = ui.rw || { period: 'week', age: null, custom: '' };
  const s = ui.rw;
  const draw = () => {
    const plan = rewardPlan(); const list = plan[s.period]; const ks = kids();
    const wishes = (state.config.wishes || []).filter(w => w.status === 'new' && member(w.kidId));
    const lib = rewardLib(s.period, s.age);
    const has = new Set(list.map(x => x.name));
    el.innerHTML = `
      ${wishes.length ? `<div class="card"><h3 style="margin-top:0">💭 أمنيات الأولاد</h3>${wishes.map(w => { const k = member(w.kidId); return `<div class="rw-wish"><span>${esc(k.avatar)} <b>${esc(k.name)}</b>: ${esc(w.icon || '')} ${esc(w.name)} <small class="muted">(${RP[w.period]})</small></span>
        <span class="row"><button class="btn green sm" data-wok="${esc(w.id)}">✅ أضفها</button><button class="btn ghost sm" data-wlater="${esc(w.id)}">💛 بعدين</button></span></div>`; }).join('')}</div>` : ''}
      <div class="card"><h3 style="margin-top:0">🎁 برنامج المكافآت</h3>
        <p class="small muted" style="margin-top:0">كله اختياري: اختاروا من الأمثلة أو اكتبوا مكافأتكم. المكافأة امتياز للفائز (يختار، يجرب، ينكرم). يستحقها اللي يوصل ${badgeCfg().good}٪ من هدف الفترة.</p>
        <div class="seg">${Object.keys(RP).map(p => `<button class="${s.period === p ? 'on' : ''}" data-rpd="${p}">${RP_ICON[p]} ${RP[p]}</button>`).join('')}</div>
        <div class="rw-plan">${list.length ? list.map((x, i) => `<div class="rw-item"><div class="row"><input class="t icon" data-ricon="${i}" value="${esc(x.icon || '🎁')}"><input class="t grow" data-rname="${i}" value="${esc(x.name)}"><button class="icon-btn" data-rdel="${i}">✕</button></div>
          <div class="kidpick small"><button class="${!x.kids?.length ? 'on' : ''}" data-rall="${i}">الكل</button>${ks.map(k => `<button class="${x.kids?.includes(k.id) ? 'on' : ''}" data-rkid="${i}|${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div></div>`).join('') : `<p class="small muted">ما في مكافآت لـ${RP[s.period]} للحين.</p>`}</div>
        <label class="f">✏️ اكتب مكافأة من عندكم</label>
        <div class="row"><input class="t icon" id="rwIcon" value="🎁"><input class="t grow" id="rwName" placeholder="مثال: يختار وجهة طلعة الجمعة"><button class="btn green sm" id="rwAdd">إضافة</button></div></div>
      <div class="card"><h3 style="margin-top:0">📚 أمثلة ومقترحات</h3>
        <div class="kidpick small" style="margin-bottom:8px"><button class="${!s.age ? 'on' : ''}" data-rage="">كل الأعمار</button>${AGE_GROUPS.map(a => `<button class="${s.age === a.id ? 'on' : ''}" data-rage="${a.id}">${esc(a.label.split(' ')[0])}</button>`).join('')}</div>
        <div class="lib">${lib.map((x, i) => `<button data-rlib="${i}" class="${has.has(x.name) ? 'on' : ''}">${esc(x.icon)} ${esc(x.name)} <small>${esc(REWARD_KINDS[x.kind] || '')}</small></button>`).join('') || '<p class="small muted">ما في أمثلة لهالفئة في هالفترة.</p>'}</div></div>
      ${s.period === 'season' ? `<div class="card"><h3 style="margin-top:0">💰 مبلغ نهاية الفصل (اختياري ونادر)</h3>
        <label class="row small"><input type="checkbox" id="cashOn" ${plan.cash.on ? 'checked' : ''}> تفعيل</label>
        <div class="bset"><label>مبلغ لكل من يوصل الهدف</label><input class="t" id="cashBase" inputmode="numeric" value="${plan.cash.base}"><span>ريال</span></div>
        <div class="bset"><label>زيادة بسيطة للأول / الثاني / الثالث</label>${[0, 1, 2].map(i => `<input class="t" data-crank="${i}" inputmode="numeric" value="${plan.cash.rank[i] || 0}">`).join('')}</div>
        <div class="bset"><label>صرف / ادخار / صدقة ٪</label>${['spend', 'save', 'charity'].map(k => `<input class="t" data-csplit="${k}" inputmode="numeric" value="${plan.cash.split[k]}">`).join('')}</div>
        <p class="small muted">الكل ياخذ المبلغ الأساسي إذا وصل الهدف، والترتيب يضيف شي بسيط بس.</p></div>` : ''}`;
    const setPlan = fn => saveFresh(c => { const p = { ...rewardPlan() }; fn(p); c.rewardPlan = JSON.parse(JSON.stringify(p)); }).then(draw);
    $$('[data-rpd]', el).forEach(b => b.onclick = () => { s.period = b.dataset.rpd; draw(); });
    $$('[data-rage]', el).forEach(b => b.onclick = () => { s.age = b.dataset.rage || null; draw(); });
    $$('[data-rdel]', el).forEach(b => b.onclick = () => setPlan(p => p[s.period].splice(+b.dataset.rdel, 1)));
    $$('[data-rname]', el).forEach(i => i.onchange = () => { const v = i.value.trim(); if (v) setPlan(p => { p[s.period][+i.dataset.rname].name = v; }); });
    $$('[data-ricon]', el).forEach(i => i.onchange = () => setPlan(p => { p[s.period][+i.dataset.ricon].icon = i.value.trim() || '🎁'; }));
    $$('[data-rall]', el).forEach(b => b.onclick = () => setPlan(p => { p[s.period][+b.dataset.rall].kids = []; }));
    $$('[data-rkid]', el).forEach(b => b.onclick = () => { const [i, id] = b.dataset.rkid.split('|'); setPlan(p => { const x = p[s.period][+i]; const cur = new Set(x.kids || []); cur.has(id) ? cur.delete(id) : cur.add(id); x.kids = cur.size === ks.length ? [] : [...cur]; }); });
    $$('[data-rlib]', el).forEach(b => b.onclick = () => {
      const x = lib[+b.dataset.rlib]; if (has.has(x.name)) return toast('موجودة في البرنامج');
      const fit = ks.filter(k => ageMatch(x.ages, ageGroup(kidAge(k)))).map(k => k.id);
      setPlan(p => p[s.period].push({ id: uid('r'), icon: x.icon, name: x.name, kids: fit.length === ks.length ? [] : fit }));
      toast('انضافت 🎁');
    });
    $('#rwAdd', el).onclick = () => { const n = $('#rwName', el).value.trim(); if (!n) return toast('اكتب المكافأة'); const ic = $('#rwIcon', el).value.trim() || '🎁'; setPlan(p => p[s.period].push({ id: uid('r'), icon: ic, name: n, kids: [] })); };
    const wishAct = (id, ok) => saveFresh(c => {
      const w = (c.wishes || []).find(x => x.id === id); if (!w) return; w.status = ok ? 'ok' : 'later';
      if (ok) { const p = { ...rewardPlan() }; p[w.period] = [...p[w.period], { id: uid('r'), icon: w.icon || '💭', name: w.name, kids: [w.kidId] }]; c.rewardPlan = JSON.parse(JSON.stringify(p)); }
    }).then(draw);
    $$('[data-wok]', el).forEach(b => b.onclick = () => { wishAct(b.dataset.wok, true); toast('✅ انضافت لبرنامج المكافآت'); });
    $$('[data-wlater]', el).forEach(b => b.onclick = () => wishAct(b.dataset.wlater, false));
    if ($('#cashOn', el)) {
      const num = v => Math.max(0, Number(String(v).replace(/[^\d]/g, '')) || 0);
      $('#cashOn', el).onchange = e => setPlan(p => { p.cash.on = e.target.checked; });
      $('#cashBase', el).onchange = e => setPlan(p => { p.cash.base = num(e.target.value); });
      $$('[data-crank]', el).forEach(i => i.onchange = () => setPlan(p => { p.cash.rank[+i.dataset.crank] = num(i.value); }));
      $$('[data-csplit]', el).forEach(i => i.onchange = () => setPlan(p => { p.cash.split[i.dataset.csplit] = clamp(num(i.value), 0, 100); }));
    }
  };
  draw();
  return { update() { safeUpdate(el, draw); } };
}

// ---------- الدوري بين العوائل ----------
// ولي أمر يسوي دوري ويرسل الرمز، وولي أمر العائلة الثانية يقبل. تنتشر النسب والأوسمة بس (بدون بنود أو تفاصيل أو صور)
const LG_DEF = { small: 'الصغار', mid: 'الوسط', big: 'الكبار' };
const LG = LG_DEF;
const lgName = (lid, g) => state.leagues[lid]?.groupNames?.[g] || LG_DEF[g];
const LG_ICON = { small: '🧸', mid: '⚽', big: '🎓' };
const leagueGroup = k => { const a = kidAge(k); return k.leagueGroup || (!a ? 'mid' : a < 8 ? 'small' : a < 13 ? 'mid' : 'big'); };
const myLeagues = () => (state.config?.leagues || []);
const leagueKids = () => kids().filter(k => k.league !== false);
const weekGoal = () => settings().weeklyTarget * (P() === 'day' ? 6 : 1);
function leagueSummary() {
  return {
    title: state.config.title || ('بيت ' + (parents()[0]?.name || '')), weekKey: periodStart('week'),
    kids: leagueKids().map(k => { const o = badgeStats(k.id).overall; return { id: k.id, name: k.name, avatar: k.avatar || '⭐', color: k.color, age: kidAge(k), group: leagueGroup(k), pct: clamp(Math.round(totals(k.id, 'week').pts / Math.max(1, weekGoal()) * 100), 0, 100), streak: o.liveStreak || 0, tier: o.tier?.icon || '' }; }),
  };
}
const leagueWatch = {}; const leaguePub = {};
let leaguePubTimer = null;
function syncLeagues() {
  if (!store?.watchLeague || !state.config) return;
  const want = new Set(myLeagues().map(l => l.lid));
  Object.keys(leagueWatch).forEach(lid => { if (!want.has(lid)) { leagueWatch[lid](); delete leagueWatch[lid]; delete state.leagues[lid]; } });
  want.forEach(lid => { if (!leagueWatch[lid]) leagueWatch[lid] = store.watchLeague(lid, d => { const old = JSON.stringify(state.leagues[lid] || null); state.leagues[lid] = d; if (JSON.stringify(d) !== old) render(); }); });
  if (state.loaded.entries && want.size && !leaguePubTimer) leaguePubTimer = setTimeout(publishLeagues, 1500);
}
function publishLeagues() {
  leaguePubTimer = null;
  if (!state.config || !state.loaded.entries) return;
  const sum = leagueSummary(); const j = JSON.stringify(sum);
  myLeagues().forEach(l => {
    const last = leaguePub[l.lid];
    if (last && last.j === j && Date.now() - last.at < 6 * 3600e3) return;
    leaguePub[l.lid] = { j, at: Date.now() };
    store.publishScore(l.lid, { ...sum, at: Date.now() }).catch(e => { console.warn(e); delete leaguePub[l.lid]; });
  });
}
// لوحة الدوري: العوائل المشتركة، وعائلتنا من بياناتنا الحية
function leagueBoard(lid) {
  const L = state.leagues[lid]; if (!L) return null;
  const mine = store.familyId(); const fams = [];
  for (const f of L.members || []) {
    const sc = f === mine ? leagueSummary() : L.scores?.[f]; if (!sc) continue;
    const fresh = Date.now() - (sc.weekKey || 0) < 7 * 864e5;
    const ks = (sc.kids || []).map(k => ({ ...k, pct: fresh ? k.pct : 0, fid: f, fam: sc.title, mine: f === mine }));
    fams.push({ fid: f, title: sc.title, mine: f === mine, kids: ks, avg: ks.length ? Math.round(ks.reduce((a, k) => a + k.pct, 0) / ks.length) : 0 });
  }
  const groups = {};
  fams.forEach(f => f.kids.forEach(k => (groups[k.group] = groups[k.group] || []).push(k)));
  Object.values(groups).forEach(g => g.sort((a, b) => b.pct - a.pct));
  return { name: L.name, lid, fams: fams.sort((a, b) => b.avg - a.avg), groups };
}
const MEDAL = ['🥇', '🥈', '🥉'];
function leagueRows(list, meId) {
  return list.map((k, i) => `<div class="lg-row ${k.mine ? 'mine' : ''} ${k.mine && k.id === meId ? 'me' : ''}">
    <span class="lg-medal">${k.pct > 0 && i < 3 ? MEDAL[i] : ''}</span><span class="lg-av">${esc(k.avatar)}</span>
    <span class="lg-name"><b>${esc(k.name)}</b><small>${esc(k.fam)}</small></span>
    <span class="bdg-bar lg-bar"><span style="width:${k.pct}%;background:${esc(k.color || '#ffb648')}"></span><em>${k.pct}%</em></span>
    <span class="lg-ic">${k.tier || ''}${k.streak ? `🔥${k.streak}` : ''}</span></div>`).join('');
}
function leagueCard(k) {
  if (k.league === false) return '';
  const out = myLeagues().map(l => {
    const b = leagueBoard(l.lid); if (!b || b.fams.length < 2) return '';
    const g = leagueGroup(k); const list = b.groups[g] || []; const i = list.findIndex(x => x.mine && x.id === k.id);
    const above = i > 0 ? list[i - 1] : null;
    const msg = i === 0 && list[0].pct > 0 ? '👑 أنت متصدر فئتك! حافظ عليها' : above ? `💪 باقي ${Math.max(1, above.pct - list[i].pct)}٪ وتلحق ${above.name}` : '🚀 يلا! كل إنجاز يرفع نسبتك';
    return `<div class="card league"><h3 style="margin-top:0">🤝 ${esc(b.name)}</h3>
      <div class="lg-fams">${b.fams.map(f => `<div class="${f.mine ? 'mine' : ''}"><b>${esc(f.title)}</b><span class="bdg-bar"><span style="width:${f.avg}%"></span><em>${f.avg}%</em></span></div>`).join('')}</div>
      <div class="lg-gtitle">${LG_ICON[g]} فئة ${esc(lgName(l.lid, g))}</div>${leagueRows(list, k.id)}
      <div class="lg-msg">${msg}</div></div>`;
  }).join('');
  return out;
}

function leagueTab(el, me) {
  ui.lg = ui.lg || { name: 'دوري ' + (state.config.title || 'العائلة'), code: ui.leagueCode || '', peek: null, armed: null };
  const s = ui.lg;
  const draw = () => {
    const ls = myLeagues();
    el.innerHTML = `
      ${s.peek ? `<div class="card lg-invite"><div class="lg-big">🤝</div><h3>${s.peek.from ? `${esc(s.peek.from)} يدعونكم` : 'دعوة'} لـ«${esc(s.peek.name)}»</h3>
        <p class="small muted">أولادكم بيتنافسون معهم حسب العمر. اللي يطلع لهم: الاسم الأول والعمر والنسبة والأوسمة بس.</p>
        <div class="row"><button class="btn green grow" id="lgAccept">✅ قبول</button><button class="btn ghost" id="lgNo">لا، شكرًا</button></div></div>` : ''}
      <div class="card"><h3 style="margin-top:0">🤝 التنافس مع العوائل</h3>
        <p class="small muted" style="margin-top:0">نافسوا بيت عمّو أو خالة بالنسب (عشان يكون عادل حتى لو البنود تختلف). كل فئة عمرية مع بعض. أي عائلة تقدر تطلع متى ما بغت.</p>
        ${ls.length ? ls.map(l => { const b = leagueBoard(l.lid); return `<div class="lg-item"><div class="row"><b class="grow">🏆 ${esc(state.leagues[l.lid]?.name || l.name)}</b>${l.code ? `<span class="code-chip">${esc(l.code)}</span>` : ''}</div>
          <div class="small muted">${b ? b.fams.map(f => esc(f.title)).join(' · ') : '...'}${b && b.fams.length < 2 ? ' · بانتظار عائلة تقبل الدعوة ⏳' : ''}</div>
          <details class="lg-edit"><summary>✏️ تعديل الاسم والفئات</summary>
            <label class="f">اسم الدوري</label><input class="t" data-lgname="${esc(l.lid)}" value="${esc(state.leagues[l.lid]?.name || l.name)}">
            <div class="lg-gnames">${Object.keys(LG_DEF).map(g => `<label>${LG_ICON[g]}<input class="t" data-lggn="${esc(l.lid)}|${g}" value="${esc(lgName(l.lid, g))}"></label>`).join('')}</div>
            <button class="btn green sm" data-lgsave="${esc(l.lid)}" style="margin-top:6px">حفظ</button>
            <div class="small muted">الاسم يتغير عند كل العوائل اللي في الدوري.</div></details>
          <div class="row" style="margin-top:6px">${l.code ? `<button class="btn blue sm" data-lgshare="${esc(l.lid)}">📤 أرسل الدعوة</button>` : ''}<button class="btn ghost sm" data-lgleave="${esc(l.lid)}">${s.armed === l.lid ? 'متأكد؟ اضغط مرة ثانية' : 'الخروج من الدوري'}</button></div></div>`; }).join('') : '<p class="small muted">ما دخلتوا أي دوري للحين.</p>'}</div>
      <div class="card"><h3 style="margin-top:0">➕ سوّ دوري وادعُ عائلة</h3>
        <div class="row"><input class="t grow" id="lgName" value="${esc(s.name)}"><button class="btn green sm" id="lgCreate">إنشاء</button></div>
        <h3>📩 عندي رمز دعوة</h3>
        <div class="row"><input class="t grow" id="lgCode" value="${esc(s.code)}" placeholder="الرمز" style="direction:ltr;text-align:center;letter-spacing:3px" maxlength="6"><button class="btn blue sm" id="lgPeek">عرض الدعوة</button></div></div>
      <div class="card"><h3 style="margin-top:0">👦 مين يشارك وفي أي فئة</h3>
        <p class="small muted" style="margin-top:0">الفئة تنحسب من العمر (أقل من ٨ صغار، ٨-١٢ وسط، ١٣ وفوق كبار). تقدر تغيرها.</p>
        ${kids().map(k => `<div class="lg-kid"><b>${esc(k.avatar)} ${esc(k.name)}</b>
          <div class="kidpick small"><button class="${k.league === false ? '' : 'on'}" data-lgon="${esc(k.id)}">${k.league === false ? 'ما يشارك' : 'يشارك ✓'}</button>
          ${Object.keys(LG).map(g => `<button class="${leagueGroup(k) === g ? 'on' : ''}" data-lgg="${esc(k.id)}|${g}">${LG_ICON[g]} ${LG[g]}</button>`).join('')}</div></div>`).join('')}</div>`;
    const err = e => toast(e.message === 'notfound' ? 'الرمز غلط أو انتهى' : 'ما قدرنا، تأكد من النت');
    $('#lgName', el).oninput = e => (s.name = e.target.value);
    $('#lgCode', el).oninput = e => (s.code = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    $('#lgCreate', el).onclick = async () => {
      const name = s.name.trim() || 'دوري العائلة';
      try { const r = await store.createLeague(name); await saveFresh(c => { c.leagues = [...(c.leagues || []), { lid: r.lid, name, code: r.code }]; }); toast('🏆 جاهز! أرسل الدعوة'); draw(); shareLeague(r.code, name); } catch (e) { err(e); }
    };
    $('#lgPeek', el).onclick = async () => {
      if (s.code.length !== 6) return toast('الرمز ٦ حروف');
      if (myLeagues().some(l => l.code === s.code)) return toast('أنتم في هالدوري أصلًا');
      try { s.peek = { ...(await store.peekLeague(s.code)), code: s.code }; draw(); } catch (e) { err(e); }
    };
    if ($('#lgAccept', el)) {
      $('#lgAccept', el).onclick = async () => {
        try { const r = await store.joinLeague(s.peek.code); await saveFresh(c => { c.leagues = [...(c.leagues || []).filter(x => x.lid !== r.lid), { lid: r.lid, name: r.name, code: s.peek.code }]; }); s.peek = null; s.code = ''; ui.leagueCode = null; toast('🎉 دخلتوا الدوري!'); draw(); } catch (e) { err(e); }
      };
      $('#lgNo', el).onclick = () => { s.peek = null; s.code = ''; ui.leagueCode = null; draw(); };
    }
    $$('[data-lgsave]', el).forEach(b => b.onclick = async () => {
      const lid = b.dataset.lgsave; const name = $(`[data-lgname="${lid}"]`, el).value.trim(); if (!name) return toast('اكتب اسم الدوري');
      const groupNames = {}; $$(`[data-lggn^="${lid}|"]`, el).forEach(i => { const g = i.dataset.lggn.split('|')[1]; const v = i.value.trim(); if (v && v !== LG_DEF[g]) groupNames[g] = v; });
      try { await store.renameLeague(lid, name, groupNames); await saveFresh(c => { const x = (c.leagues || []).find(y => y.lid === lid); if (x) x.name = name; }); toast('انحفظ ✅'); draw(); } catch (e) { console.warn(e); toast('ما قدرنا، تأكد من النت'); }
    });
    $$('[data-lgshare]', el).forEach(b => b.onclick = () => { const l = myLeagues().find(x => x.lid === b.dataset.lgshare); shareLeague(l.code, state.leagues[l.lid]?.name || l.name); });
    $$('[data-lgleave]', el).forEach(b => b.onclick = async () => {
      const lid = b.dataset.lgleave; if (s.armed !== lid) { s.armed = lid; return draw(); }
      s.armed = null; try { await store.leaveLeague(lid); } catch (e) { console.warn(e); }
      saveFresh(c => { c.leagues = (c.leagues || []).filter(x => x.lid !== lid); }).then(draw); toast('طلعتوا من الدوري');
    });
    const setKid = (id, patch) => saveFresh(c => { const m = c.members.find(x => x.id === id); Object.assign(m, patch); }).then(draw);
    $$('[data-lgon]', el).forEach(b => b.onclick = () => { const k = member(b.dataset.lgon); setKid(k.id, { league: k.league === false }); });
    $$('[data-lgg]', el).forEach(b => b.onclick = () => { const [id, g] = b.dataset.lgg.split('|'); setKid(id, { leagueGroup: g }); });
    if (ui.leagueCode && !s.peek && s.code.length === 6 && !s.autoPeeked) { s.autoPeeked = true; $('#lgPeek', el).click(); }
  };
  draw();
  return { update() { safeUpdate(el, draw); } };
}
const leagueLink = code => `${location.origin}${location.pathname}?league=${encodeURIComponent(code)}`;
async function shareLeague(code, name) {
  const url = leagueLink(code);
  const text = `ندعوكم لـ«${name}» في نجوم البيت 🏆 خلونا نتنافس بالإنجازات! افتحوا الرابط من جوال ولي الأمر، أو اكتبوا الرمز ${code} في تبويب «الدوري».`;
  if (navigator.share) { try { await navigator.share({ title: 'نجوم البيت', text, url }); return; } catch {} }
  navigator.clipboard?.writeText(`${text}\n${url}`).then(() => toast('انسخت الدعوة ✅'), () => toast(url, 6000));
}

// ---------- الابن يبني صفحته ----------
// العمر من تاريخ الميلاد (يكبر لحاله كل سنة)، وللبيانات القديمة نستخدم العمر المكتوب
function kidAge(k) {
  if (k?.birth && /^\d{4}-\d{2}-\d{2}$/.test(k.birth)) { const b = new Date(k.birth + 'T00:00'); const n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a >= 0 ? a : null; }
  return Number(k?.age) || null;
}
const validBirth = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && kidAge({ birth: s }) !== null && kidAge({ birth: s }) <= 25;
const PROFILE_KEYS = ['photo', 'photoHappy', 'avatar', 'bio', 'dream', 'likes'];
// اللي ينتظر موافقة الوالدين: أبناء جدد، تحديثات صفحاتهم، مشاريعهم الجديدة
const pendingKids = () => members().filter(m => m.role === 'kid' && m.status === 'pending');
const pendingProfiles = () => members().filter(m => m.role === 'kid' && m.status !== 'pending' && m.pendingProfile && Object.keys(m.pendingProfile).length);
const pendingProjects = () => state.projects.filter(p => p.pendingApproval && member(p.memberId));
const approvalsCount = () => pendingKids().length + pendingProfiles().length + pendingProjects().length;

function approveExtras() {
  const pk = pendingKids(), pp = pendingProfiles(), pj = pendingProjects();
  if (!pk.length && !pp.length && !pj.length) return '';
  const show = (k, v) => k === 'photo' || k === 'photoHappy' ? (safeImg(v) ? `<img class="pp-img" src="${safeImg(v)}" alt="">` : '') : esc(v);
  const LBL = { photo: '📷 صورته', photoHappy: '😁 صورة مبتسمة', avatar: 'الرمز', bio: '🙋 عني', dream: '🌠 حلمي', likes: '❤️ أحب' };
  return `${pk.map(k => `<div class="card appr-x"><div class="row">${face(k)}<div class="grow"><b>👋 ${esc(k.name)} يبي ينضم</b><div class="small muted">العمر ${kidAge(k) ?? '؟'} سنة</div></div></div>
      <div class="row" style="margin-top:10px"><button class="btn green grow" data-kidok="${esc(k.id)}">✅ موافق</button><button class="btn ghost" data-kidno="${esc(k.id)}">لا</button></div></div>`).join('')}
    ${pp.map(k => `<div class="card appr-x"><div class="row">${face(k)}<b class="grow">✏️ ${esc(k.name)} حدّث صفحته</b></div>
      <div class="pp-list">${Object.entries(k.pendingProfile).filter(([x]) => PROFILE_KEYS.includes(x)).map(([x, v]) => `<div><span>${LBL[x]}</span><b>${show(x, v)}</b></div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn green grow" data-ppok="${esc(k.id)}">✅ موافق</button><button class="btn ghost" data-ppno="${esc(k.id)}">لا</button></div></div>`).join('')}
    ${pj.map(p => { const k = member(p.memberId); return `<div class="card appr-x"><div class="row">${face(k)}<div class="grow"><b>🎯 مشروع جديد من ${esc(k.name)}</b><div>${esc(p.icon || '🎯')} ${esc(p.title)}</div>
      ${(p.steps || []).length ? `<div class="small muted">${p.steps.map(s => esc(s.title)).join(' · ')}</div>` : ''}</div></div>
      <div class="row" style="margin-top:10px"><button class="btn green grow" data-pjok="${esc(p.id)}">✅ موافق</button><button class="btn ghost" data-pjno="${esc(p.id)}">نتناقش فيه</button></div></div>`; }).join('')}`;
}
function bindApproveExtras(el) {
  const setM = (id, fn) => saveFresh(c => { const m = c.members.find(x => x.id === id); if (m) fn(m, c); });
  $$('[data-kidok]', el).forEach(b => b.onclick = () => { setM(b.dataset.kidok, m => { delete m.status; }); toast('🎉 أهلًا فيه!'); });
  $$('[data-kidno]', el).forEach(b => b.onclick = () => saveFresh(c => { c.members = c.members.filter(x => x.id !== b.dataset.kidno); }));
  $$('[data-ppok]', el).forEach(b => b.onclick = () => { setM(b.dataset.ppok, m => { Object.entries(m.pendingProfile || {}).forEach(([k, v]) => { if (PROFILE_KEYS.includes(k)) { if (v === '' || v === null) delete m[k]; else m[k] = v; } }); delete m.pendingProfile; }); toast('✅ تحدثت صفحته'); });
  $$('[data-ppno]', el).forEach(b => b.onclick = () => setM(b.dataset.ppno, m => { delete m.pendingProfile; }));
  $$('[data-pjok]', el).forEach(b => b.onclick = () => { store.update('projects', b.dataset.pjok, { pendingApproval: false, approvedAt: Date.now() }).catch(fail); toast('✅ المشروع صار رسمي'); });
  $$('[data-pjno]', el).forEach(b => b.onclick = () => { store.update('projects', b.dataset.pjno, { pendingApproval: false, needsTalk: true }).catch(fail); toast('تمام، تكلموا فيه مع بعض 💬'); });
}

// صفحتي: الابن يكتب عن نفسه ويحط صورته، والوالدين يوافقون
function profileEditor(el, kidId, byParent) {
  const k0 = member(kidId); const f = { ...Object.fromEntries(PROFILE_KEYS.map(x => [x, k0[x] || ''])), ...(k0.pendingProfile || {}) };
  const draw = () => {
    const k = member(kidId); const waiting = k.pendingProfile && Object.keys(k.pendingProfile).length;
    const img = safeImg(f.photo), happy = safeImg(f.photoHappy);
    el.innerHTML = `<div class="card"><h3 style="margin-top:0">🙋 صفحتي: أنا اللي أبنيها</h3>
      ${waiting ? '<div class="note-wait">⏳ تعديلاتك عند بابا وماما للموافقة</div>' : '<p class="small muted" style="margin-top:0">اكتب عن نفسك وحط صورتك. بابا وماما يشوفونها ويوافقون.</p>'}
      <div class="row photos">
        <label class="ph">${img ? `<img src="${img}" alt="">` : '📷'}<span>صورتي</span><input type="file" accept="image/*" hidden data-pf="photo"></label>
        <label class="ph">${happy ? `<img src="${happy}" alt="">` : '😁'}<span>صورتي وأنا مبتسم</span><input type="file" accept="image/*" hidden data-pf="photoHappy"></label>
        <label class="ph">${avatarSel(f.avatar || k.avatar, 'id="pfAv"')}<span>رمزي</span></label></div>
      <label class="f">🙋 عني</label><textarea class="t" id="pfBio" maxlength="200" placeholder="مثال: أحب الفلك وأبي أصير مهندس">${esc(f.bio)}</textarea>
      <label class="f">🌠 حلمي</label><input class="t" id="pfDream" maxlength="80" value="${esc(f.dream)}" placeholder="مثال: أصمم صاروخ">
      <label class="f">❤️ أشياء أحبها</label><input class="t" id="pfLikes" maxlength="100" value="${esc(f.likes)}" placeholder="مثال: كرة القدم، الرسم، الطبخ">
      <button class="btn green block" id="pfSave" style="margin-top:12px">${byParent ? 'حفظ 💾' : 'أرسل لبابا وماما 🚀'}</button></div>`;
    $$('[data-pf]', el).forEach(i => i.onchange = async () => { const file = i.files[0]; if (!file) return; try { f[i.dataset.pf] = await resizeImage(file); draw(); } catch { toast('ما قدرنا نقرأ الصورة'); } });
    $('#pfAv', el).onchange = e => (f.avatar = e.target.value);
    $('#pfBio', el).oninput = e => (f.bio = e.target.value);
    $('#pfDream', el).oninput = e => (f.dream = e.target.value);
    $('#pfLikes', el).oninput = e => (f.likes = e.target.value);
    $('#pfSave', el).onclick = () => {
      const k = member(kidId); const diff = {};
      PROFILE_KEYS.forEach(x => { const v = typeof f[x] === 'string' ? f[x].trim() : f[x]; if ((v || '') !== (k[x] || '')) diff[x] = v; });
      if (!Object.keys(diff).length) return toast('ما في تغيير');
      saveFresh(c => { const m = c.members.find(x => x.id === kidId); if (byParent) { Object.entries(diff).forEach(([x, v]) => { if (v) m[x] = v; else delete m[x]; }); delete m.pendingProfile; } else m.pendingProfile = diff; }).then(draw);
      toast(byParent ? 'انحفظ ✅' : '🚀 انرسلت لبابا وماما');
    };
  };
  draw();
  return { update() { safeUpdate(el, draw); } };
}

// ابن جديد يسوي حسابه بنفسه (من جهاز مربوط بالعائلة)، ويطلع للوالدين للموافقة
function kidSignup(app, back) {
  const f = { name: '', birth: '', avatar: AVATARS[kids().length % AVATARS.length], pin: '', photo: '' };
  const draw = () => {
    app.innerHTML = `${banners()}<div class="wrap"><div class="top"><h1>👋 حساب جديد</h1><button class="icon-btn" id="back">رجوع</button></div>
      <div class="card"><label class="ph big" style="margin:0 auto 10px">${safeImg(f.photo) ? `<img src="${safeImg(f.photo)}" alt="">` : `<span class="emo">${esc(f.avatar)}</span>`}<input type="file" accept="image/*" hidden id="suPhoto"></label>
        <label class="f">اسمك</label><input class="t" id="suName" value="${esc(f.name)}">
        <label class="f">تاريخ ميلادك</label><input class="t" type="date" id="suBirth" value="${esc(f.birth)}" max="${new Date().toISOString().slice(0, 10)}">
        <label class="f">رمزك</label>${avatarSel(f.avatar, 'id="suAv"')}
        <label class="f">رقمك السري (٤ أرقام)</label><input class="t" id="suPin" inputmode="numeric" maxlength="4" value="${esc(f.pin)}" style="direction:ltr;text-align:center;letter-spacing:6px">
        <button class="btn green block" id="suGo" style="margin-top:14px">أرسل لبابا وماما 🚀</button>
        <p class="small muted" style="text-align:center">بعد ما يوافقون تقدر تدخل صفحتك</p></div></div>`;
    $('#back').onclick = back;
    $('#suName').oninput = e => (f.name = e.target.value);
    $('#suBirth').onchange = e => (f.birth = e.target.value);
    $('#suAv').onchange = e => { f.avatar = e.target.value; draw(); };
    $('#suPin').oninput = e => (f.pin = e.target.value.replace(/\D/g, ''));
    $('#suPhoto').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { f.photo = await resizeImage(file); draw(); } catch { toast('ما قدرنا نقرأ الصورة'); } };
    $('#suGo').onclick = () => {
      if (!f.name.trim()) return toast('اكتب اسمك');
      if (!validBirth(f.birth)) return toast('اختار تاريخ ميلادك');
      if (!/^\d{4}$/.test(f.pin)) return toast('الرقم السري ٤ أرقام');
      saveFresh(c => { c.members.push({ id: uid('k'), role: 'kid', status: 'pending', name: f.name.trim(), birth: f.birth, age: kidAge({ birth: f.birth }), pin: f.pin, avatar: f.avatar, color: COLORS[c.members.length % COLORS.length], ...(safeImg(f.photo) ? { photo: f.photo } : {}) }); });
      app.innerHTML = `${banners()}<div class="wrap"><div class="card empty"><span class="ic">⏳</span>انرسل طلبك لبابا وماما. أول ما يوافقون يطلع اسمك هنا.<br><br><button class="btn blue" id="ok">تمام</button></div></div>`;
      $('#ok').onclick = back;
    };
  };
  draw();
}

// ---------- لوحة الأبناء ----------
// النقاط: كل بند له نقاط. "بادرت بنفسي" = كاملة، "بعد التذكير" = جزء منها (من الإعدادات)
const basePts = it => Number(it?.pts) || settings().defaultPts || 10;
const levelPts = (base, level) => (level === 'init' ? base : level === 'reminded' ? Math.max(1, Math.round(base * (settings().remindedPct ?? 50) / 100)) : 0);
// "شيء أفتخر فيه" لما ياخذ النقاط كاملة: يصير نجمة فخر، وياخذ زيادة، ويحتفلون فيه بالجوال والشاشة
const proudBonus = base => Math.max(1, Math.round(base * (settings().proudBonusPct ?? 50) / 100));
const PRAISES = ['فخورين فيك 💛', 'ما شاء الله عليك!', 'هذا اللي نبيه منك 🌟', 'الله يحفظك يا بطل', 'رفعت راسنا 👑'];
const LEVELS = { init: { icon: '🌟', label: 'بادر بنفسه', kid: 'من نفسي (بادرت)' }, reminded: { icon: '👍', label: 'بعد التذكير', kid: 'بعد ما ذكروني' } };

function kidView() {
  const app = $('#app');
  const me = () => member(session().id);
  const m = me();
  const f = { cat: null, item: null, proud: false, level: null };
  app.innerHTML = `<div id="bn"></div><div class="wrap">
    ${session().asParent ? `<div class="as-parent">👀 تشوف صفحة ${esc(m.name)} كأنك هو <button id="backParent">↩︎ رجوع للوالدين</button></div>` : ''}
    <div class="top"><h1>هلا يا ${esc(m.name)} 👋</h1><button class="icon-btn" id="themeBtn">🎨 الثيم</button>${session().asParent ? '' : '<button class="icon-btn" id="out">خروج</button>'}</div>
    <div id="hero"></div>
    <div id="themePick" hidden></div>
    <div class="seg" style="margin-bottom:14px"><button data-kt="log">⭐ إنجازاتي</button><button data-kt="goals">🎯 أهدافي</button><button data-kt="me">🙋 صفحتي</button></div>
    <div id="pane-log">
      <button class="proud-btn" id="proudBtn"><span>🌟</span><b>سويت شيء أفتخر فيه!</b><small>اكتبه بكلامك، وبابا وماما يقيمونه</small></button>
      <div class="card" id="formCard"></div>
      <div id="badges"></div>
      <div id="cal"></div>
      <div id="league"></div>
      <div id="rewards"></div>
      <div id="wall"></div>
      <div class="card"><h3 style="margin-top:0">آخر إنجازاتي</h3><div id="list"></div></div>
    </div>
    <div id="pane-goals"></div>
    <div id="pane-me"></div>
    <div id="pane-nt"></div>
  </div>`;
  if ($('#out')) $('#out').onclick = logout;
  if ($('#backParent')) $('#backParent').onclick = () => { setSession({ id: session().asParent }); render(true); };
  $('#themeBtn').onclick = () => { const el = $('#themePick'); el.hidden = !el.hidden; if (!el.hidden) drawThemePick(); };
  const drawThemePick = () => {
    const k = me(); const g = ageGroup(kidAge(k)); const cur = themeFor(k.theme, g).id;
    const list = [...THEMES].sort((a, b) => (ageMatch(b.ages, g) ? 1 : 0) - (ageMatch(a.ages, g) ? 1 : 0));
    $('#themePick').innerHTML = `<div class="card"><h3 style="margin-top:0">🎨 اختار جو صفحتك</h3>
      <div class="themes">${list.map(t => `<button class="theme-tile ${cur === t.id && !k.themeColor && !k.themeBg ? 'on' : ''}" data-th="${t.id}" style="background:${t.bg}"><span>${t.runner}</span><b class="${t.dark ? 'lt' : ''}">${esc(t.name)}</b>${g && ageMatch(t.ages, g) ? '<em>مقترح</em>' : ''}</button>`).join('')}</div>
      <label class="f">أو خصّصه بنفسك</label>
      <div class="row"><label class="ph">🎨 لون<input type="color" id="thColor" value="${esc(k.themeColor || '#4aa8ff')}" style="width:34px;height:28px;border:0;background:none"></label>
        <label class="ph">🖼️ صورة خلفية<input type="file" accept="image/*" hidden id="thBg"></label>
        ${k.themeColor || k.themeBg ? '<button class="btn ghost sm" id="thReset">إزالة التخصيص</button>' : ''}</div></div>`;
    const saveMe = patch => { const c = JSON.parse(JSON.stringify(state.config)); const mm = c.members.find(x => x.id === k.id); Object.assign(mm, patch); Object.keys(patch).forEach(key => patch[key] === null && delete mm[key]); store.saveConfig(c).catch(fail); };
    $$('[data-th]').forEach(b => b.onclick = () => { saveMe({ theme: b.dataset.th, themeColor: null, themeBg: null }); toast('حلو! 🎉'); setTimeout(drawThemePick, 100); });
    $('#thColor').onchange = e => { saveMe({ themeColor: e.target.value }); setTimeout(drawThemePick, 100); };
    $('#thBg').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { saveMe({ themeBg: await resizeImage(f, 640, true) }); setTimeout(drawThemePick, 100); } catch { toast('ما قدرنا نقرأ الصورة'); } };
    if ($('#thReset')) $('#thReset').onclick = () => { saveMe({ themeColor: null, themeBg: null }); setTimeout(drawThemePick, 100); };
  };
  const goals = projectsEditor($('#pane-goals'), m.id, session().asParent || m.id);
  const prof = profileEditor($('#pane-me'), m.id, !!session().asParent);
  const ntc = notifyCard($('#pane-nt'), m, !!session().asParent);
  const ntTimer = setInterval(() => kidNotifier(me()), 60000);
  const drawTab = () => {
    $$('[data-kt]').forEach(b => b.classList.toggle('on', b.dataset.kt === ui.kidTab));
    $('#pane-log').hidden = ui.kidTab !== 'log'; $('#pane-goals').hidden = ui.kidTab !== 'goals'; $('#pane-me').hidden = ui.kidTab !== 'me'; $('#pane-nt').hidden = ui.kidTab !== 'me';
  };
  $$('[data-kt]').forEach(b => b.onclick = () => { ui.kidTab = b.dataset.kt; drawTab(); });
  $('#proudBtn').onclick = () => { f.proud = true; f.cat = null; f.item = null; drawForm(); $('#formCard').scrollIntoView({ behavior: 'smooth' }); };
  const drawForm = () => {
    const el = $('#formCard'); const parentMode = settings().scoring === 'parent';
    if (f.proud) {
      el.innerHTML = `<h3 style="margin-top:0">🌟 شيء أفتخر فيه</h3>
        <label class="f">شنو سويت؟</label><textarea class="t" id="desc" placeholder="مثال: ساعدت جدتي توصل أغراضها للسيارة"></textarea>
        <label class="f">في أي مساحة؟ (اختياري)</label>
        <div class="cats small-cats">${state.config.categories.map(c => `<button class="cat ${f.cat === c.id ? 'sel' : ''}" data-c="${esc(c.id)}"><span class="ic">${esc(c.icon)}</span>${esc(c.name)}</button>`).join('')}</div>
        <div class="row" style="margin-top:14px"><button class="btn ghost" id="cancelP">رجوع</button><button class="btn green grow" id="send">أرسل 🚀</button></div>`;
      $$('[data-c]', el).forEach(b => b.onclick = () => { f.cat = f.cat === b.dataset.c ? null : b.dataset.c; const d = $('#desc').value; drawForm(); $('#desc').value = d; });
      $('#cancelP').onclick = () => { f.proud = false; drawForm(); };
      $('#send').onclick = () => {
        const desc = $('#desc').value.trim(); if (!desc) return toast('اكتب شنو سويت');
        store.add('entries', { kidId: me().id, catId: f.cat || state.config.categories[0]?.id, kind: 'proud', desc, base: settings().defaultPts || 10, selfLevel: 'init', score: null, status: 'pending', createdAt: Date.now(), createdBy: me().id }).catch(fail);
        f.proud = false; f.cat = null; drawForm(); toast('🌟 حلو! انرسل لبابا وماما');
      };
      return;
    }
    if (parentMode) { el.innerHTML = `<div class="empty"><span class="ic">⭐</span>بابا وماما يسجلون نقاطك. ولو سويت شيء تفتخر فيه، اضغط الزر اللي فوق!</div>`; return; }
    const c = f.cat && cat(f.cat); const its = c ? itemsFor(c, me().id) : [];
    el.innerHTML = `<h3 style="margin-top:0">سجّل إنجاز ✨</h3>
      <div class="cats">${state.config.categories.map(x => `<button class="cat ${f.cat === x.id ? 'sel' : ''}" data-c="${esc(x.id)}"><span class="ic">${esc(x.icon)}</span>${esc(x.name)}</button>`).join('')}</div>
      ${c ? `<label class="f">شنو سويت؟</label>
        ${its.length ? `<div class="items">${its.map(x => `<button class="item ${f.item === x.id ? 'sel' : ''}" data-it="${esc(x.id)}">${esc(x.name)} <small>⭐${basePts(x)}</small></button>`).join('')}</div>` : '<p class="small muted">ما في بنود هنا للحين. اضغط "سويت شيء أفتخر فيه" فوق.</p>'}` : ''}
      ${f.item ? `<label class="f">كيف سويته؟</label>
        <div class="lvl-pick">${Object.entries(LEVELS).map(([k, v]) => `<button class="${f.level === k ? 'on' : ''}" data-lv="${k}"><span>${v.icon}</span>${v.kid}<small>+${levelPts(basePts(its.find(x => x.id === f.item)), k)}</small></button>`).join('')}</div>
        <button class="btn green block" id="send" style="margin-top:14px">أرسل 🚀</button>
        <div class="muted small" style="text-align:center;margin-top:6px">بابا أو ماما بيعتمدون</div>` : ''}`;
    $$('[data-c]', el).forEach(b => b.onclick = () => { f.cat = b.dataset.c; f.item = null; f.level = null; drawForm(); });
    $$('[data-it]', el).forEach(b => b.onclick = () => { f.item = b.dataset.it; f.level = null; drawForm(); });
    $$('[data-lv]', el).forEach(b => b.onclick = () => { f.level = b.dataset.lv; drawForm(); });
    $('#send', el) && ($('#send', el).onclick = () => {
      if (!f.level) return toast('اختار كيف سويته');
      const x = its.find(i => i.id === f.item);
      store.add('entries', { kidId: me().id, catId: f.cat, itemId: x.id, kind: 'item', desc: x.name, base: basePts(x), selfLevel: f.level, score: null, status: 'pending', createdAt: Date.now(), createdBy: me().id }).catch(fail);
      f.cat = null; f.item = null; f.level = null; drawForm();
      toast('انرسل! بانتظار اعتماد بابا أو ماما ⏳');
    });
  };
  const update = () => {
    const k = me(); if (!k) return logout();
    $('#bn').innerHTML = banners();
    const t = totals(k.id, P()); const pct = Math.round(weekPct(k.id) * 100); const lv = levelFor(P() === 'day' ? t.pts * 6 : t.pts);
    $('#hero').innerHTML = themedHero(k, t, pct, lv) + (k.bio || k.dream ? `<div class="me-strip">${k.bio ? `<div>🙋 ${esc(k.bio)}</div>` : ''}${k.dream ? `<div>🌠 حلمي: <b>${esc(k.dream)}</b></div>` : ''}</div>` : '') + nudge(k, t.pts);
    const stars = sortedEntries().filter(e => e.kidId === k.id && e.star);
    $('#wall').innerHTML = stars.length ? `<div class="card wall"><h3 style="margin-top:0">🌟 لوحة فخري</h3>${stars.slice(0, 8).map(e => `<div class="wall-item"><b>${esc(e.desc)}</b>${e.praise ? `<div>💬 ${esc(e.praise)} <small>${esc(e.praisedBy || '')}</small></div>` : ''}<span>+${e.score}</span></div>`).join('')}</div>` : '';
    const seenKey = 'nj_seen_star_' + k.id; const seenStars = new Set(JSON.parse(localStorage.getItem(seenKey) || '[]'));
    const fresh = stars.filter(e => !seenStars.has(e.id));
    if (state.loaded.entries) {
      const first = localStorage.getItem(seenKey) === null;
      if (first || fresh.length) localStorage.setItem(seenKey, JSON.stringify(stars.map(e => e.id)));
      if (!first && fresh.length) celebratePhone(fresh[0]);
    }
    $('#badges').innerHTML = badgesCard(k);
    $('#league').innerHTML = leagueCard(k);
    { const np = nextPrayer(); $('#cal').innerHTML = (np ? `<div class="prayer-pill">🕌 صلاة ${np.name} ${hm(np.at)} · ${inMins(np.at)}</div>` : '') + calendarCard(); }
    safeUpdate($('#rewards'), () => { const open = $('#wishForm') && !$('#wishForm').hidden; $('#rewards').innerHTML = rewardsCard(k); $('#wishBtn').onclick = () => { const w = $('#wishForm'); w.hidden = !w.hidden; if (!w.hidden) wishForm(w, k); }; if (open) { $('#wishForm').hidden = false; wishForm($('#wishForm'), k); } });
    const nb = session().asParent ? [] : newBadges(k.id, 'phone');
    if (nb.length) { const l = badgeLabel(nb[0]); const box = $('#celebrate'); box.innerHTML = `<div class="msg gold"><div class="e">${l.icon}</div><div class="t">${esc(l.title)}!</div><div class="s">${esc(l.text)}</div></div>`; box.hidden = false; box.style.pointerEvents = 'auto'; confetti(50); const close = () => { box.hidden = true; box.style.pointerEvents = ''; }; box.onclick = close; setTimeout(close, 7000); }
    const mine = sortedEntries().filter(e => e.kidId === k.id && e.status !== 'missed').slice(0, 30);
    $('#list').innerHTML = mine.length ? mine.map(e => entryRow(e)).join('') : `<div class="empty"><span class="ic">🌱</span>ما سجلت شيء للحين. يلا أول إنجاز!</div>`;
    goals.update(); prof.update(); ntc.update(); kidNotifier(k);
  };
  drawTab(); drawForm(); update();
  return { update, destroy() { clearInterval(ntTimer); } };
}

// واجهة الابن حسب الثيم: مضمار، واللاعب يتقدم فيه حسب نسبة الهدف
function themedHero(k, t, pct, lv) {
  const th = themeFor(k.theme, ageGroup(kidAge(k)));
  const color = /^#[0-9a-f]{6}$/i.test(k.themeColor || '') ? k.themeColor : null;
  const bgImg = safeImg(k.themeBg);
  const bg = bgImg ? `linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35)), url('${bgImg}') center/cover` : color ? `linear-gradient(160deg, ${color}, ${color}aa)` : th.bg;
  const dark = th.dark || bgImg || color;
  const deco = th.deco.concat(th.deco).map((d, i) => `<span style="top:${8 + (i * 37) % 60}%;left:${(i * 23 + 7) % 90}%;animation-delay:-${i * 0.7}s">${d}</span>`).join('');
  const milestones = [25, 50, 75].map(m => `<i style="right:${m}%" class="${pct >= m ? 'hit' : ''}">${pct >= m ? '⭐' : '·'}</i>`).join('');
  const g = ageGroup(kidAge(k)) || 'mid';
  return `<div class="theme-hero age-${g} ${dark ? 'dark' : ''}" style="background:${bg}">
    <div class="th-deco">${deco}</div>
    <div class="th-top">${face(k, 'av hero-av')}<div><div class="th-label">نقاطك ${PL()}</div><div class="big">${t.pts}</div></div></div>
    <div class="lane" style="--track:${color || th.track}">
      <span class="finish">${th.finish}</span>${milestones}
      <span class="runner m-${th.motion}" style="right:calc(5% + ${Math.min(pct, 100)}% * .8)">${th.runner}</span>
    </div>
    <div class="th-foot"><b>${esc(lv.icon)} ${esc(lv.label)}</b> · ${pct}% من الهدف ${pct >= 100 ? '🏆 وصلت!' : ''}</div>
    ${t.pending ? `<div class="small" style="opacity:.9">⏳ ${t.pending} بانتظار الاعتماد</div>` : ''}
  </div>`;
}

function celebratePhone(e) {
  const box = $('#celebrate');
  box.innerHTML = `<div class="msg"><div class="e">🌟</div><div class="t">نجمة فخر!</div><div class="s">${esc(e.desc)}</div>${e.praise ? `<div class="s praise-big">💬 ${esc(e.praise)}<br><small>${esc(e.praisedBy || '')}</small></div>` : ''}<div class="t" style="color:var(--accent-dark)">+${e.score}</div></div>`;
  box.hidden = false; box.style.pointerEvents = 'auto';
  confetti(50);
  const close = () => { box.hidden = true; box.style.pointerEvents = ''; };
  box.onclick = close; setTimeout(close, 7000);
}
function confetti(n = 40) {
  for (let i = 0; i < n; i++) { const s = document.createElement('div'); s.className = 'confetti'; s.textContent = ['⭐', '🎉', '✨', '🌟', '🎈'][i % 5]; s.style.left = Math.random() * 100 + 'vw'; s.style.animationDuration = 2 + Math.random() * 2.5 + 's'; s.style.animationDelay = Math.random() * .8 + 's'; document.body.appendChild(s); setTimeout(() => s.remove(), 5500); }
}

// رسائل خاصة للولد في جواله فقط: تقدّم، صدارة، أو تشجيع لطيف (ما تظهر على الشاشة)
function nudge(k, pts) {
  const b = weekBoard(); if (b.length < 2) return '';
  const rank = b.findIndex(x => x.k.id === k.id); const top = b[0].pts;
  const key = 'nj_rank_' + k.id + '_' + periodStart(P()); const prev = +localStorage.getItem(key) || null;
  localStorage.setItem(key, String(rank + 1));
  if (prev && rank + 1 < prev && pts > 0) toast(rank === 0 ? '🚀 صرت في الصدارة! ما شاء الله عليك' : '🚀 تقدمت! كمل يا بطل');
  if (rank === 0 && pts > 0 && (b[1].pts < pts)) return `<div class="card nudge good">👑 أنت المتصدر ${PL()}! حافظ على مكانك يا بطل</div>`;
  const gap = top - pts;
  if (gap > 0) return `<div class="card nudge">💪 باقي لك <b>${gap}</b> نقطة وتوصل للصدارة. كل عمل حلو اليوم يقربك!</div>`;
  return '';
}

function statusChip(e) {
  if (e.status === 'pending') return `<span class="chip pending">⏳ بانتظار</span>`;
  if (e.status === 'rejected' || e.status === 'missed') return `<span class="chip rej">ما انحسب</span>`;
  if (e.star) return `<span class="chip star">🌟 نجمة فخر +${Math.max(0, e.score)}</span>`;
  return `<span class="chip pos">${e.level === 'reminded' ? '👍' : '🌟'} +${Math.max(0, e.score)}</span>`;
}
function entryRow(e, opts = {}) {
  const c = cat(e.catId); const k = member(e.kidId);
  return `<div class="entry ${e.star ? 'star' : ''}"><div class="ic">${e.star ? '🌟' : esc(c.icon)}</div><div class="body">
    <div class="desc">${e.kind === 'proud' ? '🌟 ' : ''}${opts.showKid && k ? `${esc(k.avatar)} ${esc(k.name)}: ` : ''}${esc(e.desc || c.name)}</div>
    <div class="row small muted"><span>${esc(c.name)}</span><span>${fmtDate(e.createdAt, { weekday: 'short', day: 'numeric', month: 'short' })}</span>${statusChip(e)}</div>
    ${e.star && e.praise ? `<div class="praise">💬 ${esc(e.praise)}${e.praisedBy ? ` <small>· ${esc(e.praisedBy)}</small>` : ''}</div>` : ''}
    </div>${opts.del ? `<button class="btn ${ui.confirmDel === e.id ? 'red' : 'ghost'} sm" data-del="${esc(e.id)}">${ui.confirmDel === e.id ? 'متأكد؟' : '🗑'}</button>` : ''}</div>`;
}

// ---------- لوحة الوالدين ----------
function parentView() {
  const app = $('#app');
  const me = member(session().id);
  app.innerHTML = `<div id="bn"></div><div class="wrap">
    <div class="top"><h1>${esc(me.avatar)} ${esc(me.name)}</h1><a class="icon-btn" href="#display" style="text-decoration:none">📺 الشاشة</a><button class="icon-btn" id="out">خروج</button></div>
    <div class="as-kid-row"><span>👀 افتح صفحة:</span>${kids().map(k => `<button data-askid="${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div>
    <div id="tab"></div></div>
    <nav class="tabs" id="tabs"></nav>`;
  $('#out').onclick = logout;
  $$('[data-askid]').forEach(b => b.onclick = () => { setSession({ id: b.dataset.askid, asParent: me.id }); ui.kidTab = 'log'; render(true); window.scrollTo(0, 0); });
  const tabs = [
    { id: 'approve', ic: '✅', label: 'الاعتماد' },
    { id: 'add', ic: '⭐', label: 'إضافة' },
    { id: 'goals', ic: '🎯', label: 'الأهداف' },
    { id: 'rewards', ic: '🎁', label: 'المكافآت' },
    { id: 'league', ic: '🤝', label: 'الدوري' },
    { id: 'cal', ic: '📅', label: 'التقويم' },
    { id: 'history', ic: '📜', label: 'السجل' },
    { id: 'settings', ic: '⚙️', label: 'الإعدادات' },
  ];
  const drawTabs = () => {
    const n = state.entries.filter(e => e.status === 'pending').length + approvalsCount(); const nw = (state.config.wishes || []).filter(w => w.status === 'new').length;
    $('#tabs').innerHTML = tabs.map(t => { const c = t.id === 'approve' ? n : t.id === 'rewards' ? nw : 0; return `<button class="${ui.parentTab === t.id ? 'on' : ''}" data-t="${t.id}"><span class="ic">${t.ic}</span>${t.label}${c ? `<span class="badge">${c}</span>` : ''}</button>`; }).join('');
    $$('#tabs button').forEach(b => b.onclick = () => { ui.parentTab = b.dataset.t; ui.confirmDel = null; mountTab(); });
  };
  let tabView = null;
  const mountTab = () => {
    drawTabs();
    tabView = { approve: approveTab, add: addTab, goals: goalsTab, rewards: rewardsTab, league: leagueTab, cal: calendarTab, history: historyTab, settings: settingsTab }[ui.parentTab]($('#tab'), me);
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

function approveTab(root, me) {
  // زر تسجيل الرسالة الصوتية فوق الاعتمادات (منفصل عشان تحديث القائمة ما يقطع التسجيل)
  root.innerHTML = `<div class="card voice-top"><button class="btn blue block" id="vOpen" style="font-size:18px;padding:14px">🎙️ تسجيل رسالة صوتية للشاشة</button><div id="vPanel" hidden style="margin-top:12px"><div id="vCard"></div><button class="btn green block" id="vNow" style="margin-top:10px">📣 خل الشاشة تتكلم الحين</button></div></div><div id="apprBody"></div>`;
  let vMounted = false;
  $('#vOpen', root).onclick = () => {
    const p = $('#vPanel', root); p.hidden = !p.hidden;
    $('#vOpen', root).textContent = p.hidden ? '🎙️ تسجيل رسالة صوتية للشاشة' : '▲ إخفاء التسجيل';
    if (!p.hidden && !vMounted) { vMounted = true; voiceCard($('#vCard', root)); }
  };
  $('#vNow', root).onclick = () => { store.saveConfig({ ...JSON.parse(JSON.stringify(state.config)), announceAt: Date.now() }).catch(fail); toast('📣 الشاشة بتتكلم الحين'); };
  const el = $('#apprBody', root);
  migrateVoices().catch(e => console.warn(e));
  const base = {}; const praise = {};
  const update = () => {
    const pend = sortedEntries().filter(e => e.status === 'pending' && kids().includes(member(e.kidId)));
    const extra = (pushPossible() && !pushOn() && !localStorage.getItem('nj_push_nudge') ? `<div class="card push-nudge"><b>🔔 تبي يوصلك إشعار لما العيال يسجلون؟</b><div class="row" style="margin-top:8px"><button class="btn blue sm" id="nudgeOn">فعّلها</button><button class="btn ghost sm" id="nudgeNo">مو الحين</button></div></div>` : '') + approveExtras();
    const bindNudge = () => { if ($('#nudgeOn', el)) { $('#nudgeOn', el).onclick = async () => { await turnOnPush({ pushApprove: true }); update(); }; $('#nudgeNo', el).onclick = () => { localStorage.setItem('nj_push_nudge', '1'); update(); }; } };
    if (!pend.length) { el.innerHTML = extra + (approveExtras() ? '' : `<div class="card empty"><span class="ic">🎉</span>ما في شيء بانتظار الاعتماد</div>`); bindApproveExtras(el); bindNudge(); return; }
    el.innerHTML = extra + pend.map(e => {
      const k = member(e.kidId); const c = cat(e.catId); const b = base[e.id] ?? (Number(e.base) || settings().defaultPts || 10);
      const said = e.kind === 'proud' ? '🌟 شيء يفتخر فيه' : e.selfLevel ? `يقول: ${LEVELS[e.selfLevel]?.icon} ${LEVELS[e.selfLevel]?.kid}` : '';
      return `<div class="card appr ${e.kind === 'proud' ? 'proud' : ''}">
        <div class="row"><span style="font-size:34px">${esc(k.avatar)}</span><div class="grow"><b>${esc(k.name)}</b><div class="small muted">${esc(c.icon)} ${esc(c.name)} · ${fmtDate(e.createdAt, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div></div></div>
        <p style="font-weight:700;margin:10px 0 4px">${esc(e.desc)}</p>
        ${said ? `<div class="small muted">${esc(said)}</div>` : ''}
        <div class="stepper"><span>نقاط البند</span><button data-dec="${esc(e.id)}">−</button><b>${b}</b><button data-inc="${esc(e.id)}">+</button></div>
        ${e.kind === 'proud' ? `<div class="praise-box"><label class="f">💬 كلمة له (تطلع له في جواله وعلى الشاشة)</label>
          <div class="items">${PRAISES.map(t => `<button class="item" data-praise="${esc(e.id)}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
          <input class="t" data-praisein="${esc(e.id)}" placeholder="أو اكتب كلمتك" value="${esc(praise[e.id] || '')}" style="margin-top:6px">
          <div class="small muted" style="margin-top:4px">🌟 لو اخترت "بادر بنفسه" تصير نجمة فخر وياخذ +${proudBonus(b)} زيادة</div></div>` : ''}
        <div class="lvl-pick three">
          <button data-ok="${esc(e.id)}" data-lv="init"><span>🌟</span>بادر بنفسه<small>+${levelPts(b, 'init') + (e.kind === 'proud' ? proudBonus(b) : 0)}</small></button>
          <button data-ok="${esc(e.id)}" data-lv="reminded"><span>👍</span>بعد التذكير<small>+${levelPts(b, 'reminded')}</small></button>
          <button data-ok="${esc(e.id)}" data-lv="none" class="none"><span>⚪</span>ما ينحسب<small>0</small></button>
        </div></div>`;
    }).join('');
    bindApproveExtras(el); bindNudge();
    $$('[data-dec],[data-inc]', el).forEach(btn => btn.onclick = () => {
      const id = btn.dataset.dec || btn.dataset.inc; const e = state.entries.find(x => x.id === id);
      const cur = base[id] ?? (Number(e.base) || settings().defaultPts || 10);
      base[id] = clamp(cur + (btn.dataset.inc ? 1 : -1), 1, 50); update();
    });
    $$('[data-praise]', el).forEach(btn => btn.onclick = () => { praise[btn.dataset.praise] = btn.dataset.t; const i = $(`[data-praisein="${btn.dataset.praise}"]`, el); if (i) i.value = btn.dataset.t; });
    $$('[data-praisein]', el).forEach(i => i.oninput = () => { praise[i.dataset.praisein] = i.value; });
    $$('[data-ok]', el).forEach(btn => btn.onclick = () => {
      const e = state.entries.find(x => x.id === btn.dataset.ok); const lv = btn.dataset.lv;
      const b = base[e.id] ?? (Number(e.base) || settings().defaultPts || 10);
      const star = e.kind === 'proud' && lv === 'init';
      const score = levelPts(b, lv) + (star ? proudBonus(b) : 0);
      const patch = lv === 'none' ? { status: 'rejected', score: 0, level: null } : { status: 'approved', score, base: b, level: lv, star, praise: (praise[e.id] || '').trim().slice(0, 140), praisedBy: me.name };
      store.update('entries', e.id, { ...patch, approvedBy: me.id, approvedAt: Date.now() }).catch(fail);
      toast(lv === 'none' ? 'تم' : star ? `🌟 نجمة فخر لـ${member(e.kidId).name}! +${score}` : `${LEVELS[lv].icon} +${score} لـ${member(e.kidId).name}`);
    });
  };
  update();
  return { update };
}

function addTab(el, me) {
  const a = ui.add; a.item = a.item ?? null; a.free = a.free ?? false;
  if (!a.cat || !state.config.categories.some(c => c.id === a.cat)) a.cat = state.config.categories[0]?.id;
  const draw = () => {
    const c = cat(a.cat);
    const its = (c.items || []).filter(x => !a.kids.length || a.kids.some(k => itemsFor(c, k).includes(x)));
    const chosen = its.find(x => x.id === a.item);
    const b = a.free ? (a.pts || settings().defaultPts || 10) : basePts(chosen);
    el.innerHTML = `<div class="card">
      <p class="muted small" style="margin-top:0">شفت منهم شيء حلو؟ سجله بضغطتين ⭐</p>
      <label class="f" style="margin-top:0">لمين؟</label>
      <div class="kidpick">${kids().map(k => `<button class="${a.kids.includes(k.id) ? 'on' : ''}" data-k="${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div>
      <label class="f">المساحة</label>
      <div class="cats small-cats">${state.config.categories.map(x => `<button class="cat ${a.cat === x.id ? 'sel' : ''}" data-c="${esc(x.id)}"><span class="ic">${esc(x.icon)}</span>${esc(x.name)}</button>`).join('')}</div>
      <label class="f">شنو سوى؟</label>
      <div class="items">${its.map(x => `<button class="item ${!a.free && a.item === x.id ? 'sel' : ''} ${x.initiative ? 'ini' : ''}" data-it="${esc(x.id)}">${esc(x.name)} <small>⭐${basePts(x)}</small></button>`).join('')}
        <button class="item ${a.free ? 'sel' : ''}" data-free="1">✏️ شيء ثاني</button></div>
      ${a.free ? `<textarea class="t" id="note" style="margin-top:8px" placeholder="اكتب شنو سوى">${esc(a.note)}</textarea>
        <div class="stepper"><span>النقاط</span><button data-pd="-1">−</button><b>${b}</b><button data-pd="1">+</button></div>` : ''}
      ${a.free || chosen ? `<div class="lvl-pick three" style="margin-top:12px">
        <button data-go="init"><span>🌟</span>بادر بنفسه<small>+${levelPts(b, 'init')}</small></button>
        <button data-go="reminded"><span>👍</span>بعد التذكير<small>+${levelPts(b, 'reminded')}</small></button>
        <button data-go="missed" class="none"><span>⚪</span>ما سواه<small>0 · ما يطلع لأحد</small></button></div>` : ''}
    </div>`;
    if ($('#note', el)) $('#note', el).oninput = e => (a.note = e.target.value);
    $$('[data-k]', el).forEach(btn => btn.onclick = () => { a.kids = a.kids.includes(btn.dataset.k) ? a.kids.filter(x => x !== btn.dataset.k) : [...a.kids, btn.dataset.k]; draw(); });
    $$('[data-c]', el).forEach(btn => btn.onclick = () => { a.cat = btn.dataset.c; a.item = null; a.free = false; draw(); });
    $$('[data-it]', el).forEach(btn => btn.onclick = () => { a.item = btn.dataset.it; a.free = false; draw(); });
    $('[data-free]', el).onclick = () => { a.free = true; a.item = null; draw(); };
    $$('[data-pd]', el).forEach(btn => btn.onclick = () => { a.pts = clamp(b + Number(btn.dataset.pd), 1, 50); draw(); });
    $$('[data-go]', el).forEach(btn => btn.onclick = () => {
      const ks = a.kids.filter(id => member(id));
      if (!ks.length) return toast('اختار واحد من الأبناء');
      const desc = a.free ? a.note.trim() : chosen.name;
      if (!desc) return toast('اكتب شنو سوى');
      const lv = btn.dataset.go; const now = Date.now();
      ks.forEach(kidId => store.add('entries', { kidId, catId: a.cat, itemId: a.free ? null : chosen.id, kind: a.free ? 'free' : 'item', desc, base: b,
        level: lv === 'missed' ? null : lv, score: levelPts(b, lv), status: lv === 'missed' ? 'missed' : 'approved', createdAt: now, createdBy: me.id, approvedBy: me.id, approvedAt: now }).catch(fail));
      toast(lv === 'missed' ? 'انسجل (ما يطلع لأحد)' : `${LEVELS[lv].icon} تمت الإضافة`);
      a.note = ''; a.item = null; a.free = false; draw();
    });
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
function resizeImage(file, size = 320, keepRatio = false) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas');
      if (keepRatio) { const r = Math.min(1, size / Math.max(img.width, img.height)); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); }
      else { const s = Math.min(img.width, img.height); c.width = c.height = size; c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); }
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', keepRatio ? 0.7 : 0.82));
    };
    img.onerror = rej; img.src = url;
  });
}

function adhanSettings(el, d) {
  const a = d.settings.adhan = { on: false, volume: 80, url: '', fajrUrl: '', ...(d.settings.adhan || {}), prayers: { fajr: true, dhuhr: false, asr: false, maghrib: false, isha: false, ...(d.settings.adhan?.prayers || {}) } };
  const draw = async () => {
    const hasMain = !!(await adhanGetFile('main')), hasFajr = !!(await adhanGetFile('fajr'));
    const t = prayerTimes();
    el.innerHTML = `<h3 style="margin-top:0">🕌 الأذان في شاشة البيت</h3>
      <label class="row"><input type="checkbox" id="adOn" ${a.on ? 'checked' : ''}> <b>شغّل الأذان في الشاشة</b></label>
      <div class="ad-prayers">${ADHAN_PRAYERS.map(k => `<label class="chip-check"><input type="checkbox" data-adp="${k}" ${a.prayers[k] ? 'checked' : ''}> ${PRAYER_NAMES[k]}${t ? ` <small>${hm(t[k])}</small>` : ''}</label>`).join('')}</div>
      <label class="f">مستوى الصوت <small id="adVolV">${a.volume}%</small></label><input type="range" min="10" max="100" step="5" id="adVol" value="${a.volume}" style="width:100%">
      <label class="f">صوت الأذان</label>
      <div class="small">📁 ملف على هالجهاز: ${hasMain ? '<b>✅ محفوظ</b> <button class="btn ghost sm" data-adclr="main">إزالة</button>' : '<span class="muted">ما في</span>'}</div>
      <input type="file" accept="audio/*" id="adFile" class="t" style="margin:4px 0 8px">
      <div class="small">🌅 أذان خاص للفجر (اختياري): ${hasFajr ? '<b>✅ محفوظ</b> <button class="btn ghost sm" data-adclr="fajr">إزالة</button>' : '<span class="muted">نفس الأذان العادي</span>'}</div>
      <input type="file" accept="audio/*" id="adFajrFile" class="t" style="margin:4px 0 8px">
      <label class="f">أو رابط ملف mp3 (يشتغل على كل شاشات العائلة)</label><input class="t" id="adUrl" dir="ltr" placeholder="https://.../adhan.mp3" value="${esc(a.url)}">
      <div class="row" style="margin-top:10px"><button class="btn blue sm" id="adTest">▶︎ جرّب الصوت</button><button class="btn ghost sm" id="adStop">⏹ إيقاف</button></div>
      <p class="small muted" style="margin:8px 0 0">💡 الملف المحفوظ «على هالجهاز» لازم تختاره من جهاز الشاشة نفسه (اللابتوب اللي ورا التلفزيون). وبعد ما تفتح الشاشة، اضغط عليها ضغطة وحدة عشان المتصفح يسمح بالصوت. وخل اللابتوب ما ينام، والتلفزيون شغّال أو الصوت طالع من اللابتوب.</p>`;
    $('#adOn', el).onchange = e => (a.on = e.target.checked);
    $$('[data-adp]', el).forEach(i => i.onchange = () => (a.prayers[i.dataset.adp] = i.checked));
    $('#adVol', el).oninput = e => { a.volume = Number(e.target.value); $('#adVolV', el).textContent = a.volume + '%'; if (adhanAudio) adhanAudio.volume = a.volume / 100; };
    $('#adUrl', el).onchange = e => (a.url = e.target.value.trim());
    const saveF = (key, inp) => inp.onchange = async () => { const f = inp.files[0]; if (!f) return; if (f.size > 25e6) return toast('الملف كبير، اختر ملف أصغر من 25 ميغا'); try { await adhanSaveFile(key, f); toast('انحفظ الأذان على هالجهاز ✅'); draw(); } catch (e) { console.warn(e); toast('ما قدرنا نحفظ الملف'); } };
    saveF('main', $('#adFile', el)); saveF('fajr', $('#adFajrFile', el));
    $$('[data-adclr]', el).forEach(b => b.onclick = async () => { await adhanSaveFile(b.dataset.adclr, null); draw(); });
    $('#adTest', el).onclick = async () => {
      const saved = state.config.settings.adhan; state.config.settings.adhan = a;
      const ok = await playAdhan('fajr'); state.config.settings.adhan = saved;
      if (!ok) toast('ما في صوت أذان. اختر ملف أو حط رابط');
    };
    $('#adStop', el).onclick = stopAdhan;
  };
  draw();
}
function settingsTab(el) {
  const d = JSON.parse(JSON.stringify(state.config));
  d.settings = { ...settings(), ...(d.settings || {}) };
  d.rewards = { week: '', month: '', year: '', ...(d.rewards || {}) };
  d.values = d.values || [...DEFAULT_VALUES];
  d.profile = { ...(d.profile || {}) }; let madhhabChanged = false;
  d.levels = levels().map(l => ({ ...l }));
  let openCat = null; let leaveArmed = false; let stopDev = null;
  // هل البند يطلع لهالولد؟ (بالاسم، أو حسب العمر، أو للكل)
  const effOn = (it, k) => { const g = ageGroup(kidAge(k)); return it.kids?.length ? it.kids.includes(k.id) : ageMatch(it.ages, g); };
  const draw = () => {
    const mRow = m => { const i = d.members.indexOf(m); const img = safeImg(m.photo); const happy = safeImg(m.photoHappy); return `<div class="mcard">
      <div class="member-row">${avatarSel(m.avatar, `data-m="${i}" data-k="avatar"`)}
      <input class="t" value="${esc(m.name)}" placeholder="الاسم" data-m="${i}" data-k="name">
      ${m.role === 'kid' ? `<input class="t" type="date" title="تاريخ الميلاد" value="${esc(m.birth || '')}" data-m="${i}" data-k="birth">` : ''}<input class="t" value="${esc(m.pin || '')}" placeholder="الرمز السري" inputmode="numeric" maxlength="4" data-m="${i}" data-k="pin" style="max-width:90px">
      <button class="x" data-rm="${i}">✕</button></div>
      <div class="row photos">
        <label class="ph">${img ? `<img src="${img}" alt="">` : '📷'}<span>الصورة</span><input type="file" accept="image/*" hidden data-photo="${i}" data-k="photo"></label>
        <label class="ph">${happy ? `<img src="${happy}" alt="">` : '😁'}<span>صورة مبتسمة</span><input type="file" accept="image/*" hidden data-photo="${i}" data-k="photoHappy"></label>
        ${img || happy ? `<button class="btn ghost sm" data-clearph="${i}">إزالة الصور</button>` : ''}
      </div></div>`; };
    const displayUrl = location.origin + location.pathname + '#display';
    const code = state.config.joinCode;
    el.innerHTML = `
      ${store.mode === 'cloud' && code ? `<div class="card fam-card"><h3 style="margin-top:0">👨‍👩‍👧 رمز العائلة</h3>
        <div class="code-big">${esc(code)}</div>
        <p class="small muted">أي جهاز يفتح الصفحة ويكتب هالرمز ينضم لعائلتكم (جوالات الأبناء، الأم، شاشة البيت).</p>
        <button class="btn blue block" id="shareCode">📤 أرسل رابط الانضمام</button></div>` : ''}
      <div class="card"><h3 style="margin-top:0">🏷 اسم العائلة</h3><input class="t" id="ftitle" value="${esc(d.title || '')}" placeholder="مثال: عائلة أبو ليث"></div>
      <div class="card"><h3 style="margin-top:0">📍 المدينة والمذهب</h3>${citySelect(d.profile.city, 'id="sCity"')}
        <div class="seg" style="margin-top:8px">${Object.entries(MADHHAB).map(([k, v]) => `<button class="${d.profile.madhhab === k ? 'on' : ''}" data-smz="${k}">${v}</button>`).join('')}</div>
        <p class="small muted">تحدد أوقات الصلاة، ومناسبات التقويم، وطريقة الحساب (الجعفري أو أم القرى).</p></div>
      <div class="card"><h3 style="margin-top:0">⭐ طريقة التقييم</h3>
        <div class="seg"><button class="${d.settings.scoring !== 'parent' ? 'on' : ''}" data-sc="self">الابن يسجل ونعتمد</button><button class="${d.settings.scoring === 'parent' ? 'on' : ''}" data-sc="parent">الوالدين يسجلون</button></div>
        <label class="f">نقاط "بعد التذكير" (من النقاط الكاملة)</label>
        <div class="seg">${[25, 50, 75].map(v => `<button class="${(d.settings.remindedPct ?? 50) === v ? 'on' : ''}" data-rp="${v}">${v}%</button>`).join('')}</div>
        <label class="f">المنافسة</label>
        <div class="seg"><button class="${d.settings.period !== 'day' ? 'on' : ''}" data-pd="week">أسبوعية</button><button class="${d.settings.period === 'day' ? 'on' : ''}" data-pd="day">يومية</button></div>
        <p class="small muted" style="margin-bottom:0">🌟 بادر بنفسه = النقاط كاملة · 👍 بعد التذكير = جزء منها · ما سواه = صفر وما يطلع لأحد</p></div>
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
            <div class="kidpick small">${d.members.filter(m => m.role === 'kid').map(k => `<button class="${effOn(it, k) ? 'on' : ''}" data-itkid="${i}|${j}|${esc(k.id)}">${esc(k.avatar)} ${esc(k.name)}</button>`).join('')}</div></div>`).join('')}
            <button class="btn ghost sm" data-additem="${i}">＋ بند</button></div>` : ''}</div>`).join('')}
        <button class="btn ghost sm" id="addCat">＋ مجال جديد</button></div>
      <div class="card"><h3 style="margin-top:0">⚙️ عام</h3>
        <label class="f">الهدف (نقاط ${d.settings.period === 'day' ? 'اليوم' : 'الأسبوع'})</label><input class="t" id="wt" inputmode="numeric" value="${d.settings.weeklyTarget}">
        <label class="f">بداية الأسبوع</label>
        <select class="t" id="ws">${[[5, 'الجمعة'], [6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين']].map(([v, l]) => `<option value="${v}" ${d.settings.weekStart === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="f">وقت رسالة الشاشة اليومية 📣</label>
        <div class="row"><input class="t" type="time" id="st" value="${esc(d.settings.speakTime || '19:30')}" style="flex:1"><label class="row small"><input type="checkbox" id="so" ${d.settings.speakOn !== false ? 'checked' : ''}> مفعّلة</label></div>
        <p class="small muted" style="margin:4px 0 0">الشاشة تمدح متصدر الأسبوع وتشجع الباقين بشكل جماعي (بدون ما تذكر مين الأخير).</p>
        <button class="btn blue sm" id="annNow" style="margin-top:8px">📣 خل الشاشة تتكلم الحين</button>
        <label class="f">نقاط "شيء أفتخر فيه" المقترحة</label><input class="t" id="dp" inputmode="numeric" value="${d.settings.defaultPts || 10}"></div>
      <div class="card"><h3 style="margin-top:0">📺 حجم الكلام والصور في شاشة البيت</h3>
        <div class="seg" id="dsz">${[['normal', 'عادي'], ['large', 'كبير'], ['xl', 'كبير جدًا']].map(([v, l]) => `<button data-dsz="${v}" class="${(d.settings.displaySize || 'large') === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="small muted" style="margin:6px 0 0">وتقدر تكبّر أو تصغّر من الشاشة نفسها: حرّك الماوس عليها وبتطلع أزرار A＋ و A－ (تنحفظ لهالشاشة بس).</p></div>
      <div class="card" id="adhanCard"></div>
      <div class="card"><h3 style="margin-top:0">🏅 الأوسمة</h3>
        <p class="small muted" style="margin-top:0">كل مساحة هدفها الأسبوعي ${Math.max(1, Math.round((d.settings.weeklyTarget || 400) / Math.max(1, d.categories.length)))} نقطة (هدف الأسبوع ÷ عدد المساحات).</p>
        <div class="bset"><label>🌟 النسبة المطلوبة</label><input class="t" data-b="good" inputmode="numeric" value="${(d.badges || {}).good ?? 80}"><span>%</span></div>
        <div class="bset"><label>🔥 أسابيع البرونزي / الفضي / الذهبي</label><input class="t" data-bt="0" inputmode="numeric" value="${((d.badges || {}).tiers || [3, 6, 12])[0]}"><input class="t" data-bt="1" inputmode="numeric" value="${((d.badges || {}).tiers || [3, 6, 12])[1]}"><input class="t" data-bt="2" inputmode="numeric" value="${((d.badges || {}).tiers || [3, 6, 12])[2]}"></div>
        <div class="bset"><label>📈 أسابيع التحسن المتتالية</label><input class="t" data-b="weeks" inputmode="numeric" value="${(d.badges || {}).weeks ?? 3}"></div>
        <div class="bset"><label>📈 أقل زيادة كل أسبوع</label><input class="t" data-b="delta" inputmode="numeric" value="${(d.badges || {}).delta ?? 5}"><span>%</span></div>
        <div class="bset"><label>الثبات فوق هالنسبة ينحسب تحسن</label><input class="t" data-b="hold" inputmode="numeric" value="${(d.badges || {}).hold ?? 90}"><span>%</span></div>
        <label class="row small" style="margin-top:6px"><input type="checkbox" id="joker" ${(d.badges || {}).joker !== false ? 'checked' : ''}> 🃏 أسبوع جوكر بالشهر (مرض أو سفر) ما يكسر الاستمرارية</label></div>
      <div class="card"><h3 style="margin-top:0">🏅 رسائل التشجيع</h3><p class="small muted" style="margin-top:0">تظهر للطفل في جواله فقط حسب نقاط أسبوعه (من كم نقطة تبدأ)</p>
        ${d.levels.map((l, i) => `<div class="lvl-row"><input class="t icon" value="${esc(l.icon)}" data-l="${i}" data-k="icon"><input class="t" value="${esc(l.label)}" data-l="${i}" data-k="label"><input class="t" inputmode="numeric" value="${l.min}" data-l="${i}" data-k="min"></div>`).join('')}</div>
      <button class="btn green block" id="saveCfg">حفظ الإعدادات 💾</button>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">📺 رابط شاشة العرض</h3>
        <input class="t" readonly value="${esc(displayUrl)}" id="durl" style="direction:ltr">
        <div class="row" style="margin-top:8px"><button class="btn blue sm" id="copy">نسخ الرابط</button><button class="btn ghost sm" id="backup">تنزيل نسخة احتياطية</button></div></div>
      <div id="pushc"></div>
      <div id="devices"></div>
      <div class="card"><h3 style="margin-top:0">📱 هذا الجهاز</h3><p class="small muted" style="margin-top:0">تفصل هالجهاز عن العائلة (البيانات تظل محفوظة، وترجع بالرمز).</p>
        <button class="btn ghost sm" id="leave">فصل هذا الجهاز</button></div>`;
    $$('[data-m]', el).forEach(i => i.oninput = () => { const k = i.dataset.k; const v = i.value.replace(/\D/g, ''); d.members[i.dataset.m][k] = k === 'pin' ? v : k === 'age' ? (Number(v) || null) : i.value; if (k === 'birth') d.members[i.dataset.m].age = kidAge({ birth: i.value }); });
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
      const kidsArr = d.members.filter(m => m.role === 'kid');
      let cur = kidsArr.filter(k => effOn(it, k)).map(k => k.id);
      cur = cur.includes(kid) ? cur.filter(x => x !== kid) : [...cur, kid];
      delete it.ages;
      it.kids = cur.length === allKids.length ? [] : cur.length ? cur : ['none']; draw();
    });
    $$('[data-val]', el).forEach(i => i.oninput = () => { d.values[i.dataset.val] = i.value; });
    $$('[data-rmval]', el).forEach(b => b.onclick = () => { d.values.splice(+b.dataset.rmval, 1); draw(); });
    $('#addVal', el).onclick = () => { d.values.push(''); draw(); };
    $$('[data-l]', el).forEach(i => i.oninput = () => { d.levels[i.dataset.l][i.dataset.k] = i.dataset.k === 'min' ? (parseInt(i.value, 10) || 0) : i.value; });
    $$('[data-rm]', el).forEach(b => b.onclick = () => { d.members.splice(+b.dataset.rm, 1); draw(); });
    $$('[data-rmc]', el).forEach(b => b.onclick = () => { d.categories.splice(+b.dataset.rmc, 1); draw(); });
    $$('[data-addm]', el).forEach(b => b.onclick = () => { const role = b.dataset.addm; const n = d.members.filter(m => m.role === 'kid').length; d.members.push({ id: uid(role === 'kid' ? 'k' : 'p'), role, name: '', pin: '', avatar: role === 'kid' ? AVATARS[n % 16] : '🧔', color: role === 'kid' ? COLORS[n % COLORS.length] : '#e67e22' }); draw(); });
    $('#addCat', el).onclick = () => { d.categories.push({ id: uid('c'), name: '', icon: '⭐', items: [{ id: uid('i'), name: 'مبادرة', pts: 10, initiative: true }] }); openCat = d.categories.length - 1; draw(); };
    $('#wt', el).oninput = e => (d.settings.weeklyTarget = parseInt(e.target.value, 10) || 400);
    $('#ws', el).onchange = e => (d.settings.weekStart = +e.target.value);
    $('#dp', el).oninput = e => (d.settings.defaultPts = parseInt(e.target.value, 10) || 10);
    d.badges = { good: 80, tiers: [3, 6, 12], delta: 5, weeks: 3, hold: 90, joker: true, ...(d.badges || {}) };
    $$('[data-b]', el).forEach(i => i.oninput = () => { d.badges[i.dataset.b] = parseInt(i.value, 10) || 0; });
    $$('[data-bt]', el).forEach(i => i.oninput = () => { d.badges.tiers = [...d.badges.tiers]; d.badges.tiers[+i.dataset.bt] = parseInt(i.value, 10) || 1; });
    $('#joker', el).onchange = e => (d.badges.joker = e.target.checked);
    $('#ftitle', el).oninput = e => (d.title = e.target.value);
    $('#sCity', el).onchange = e => (d.profile.city = e.target.value);
    $$('[data-smz]', el).forEach(b => b.onclick = () => { d.profile.madhhab = b.dataset.smz; madhhabChanged = true; draw(); });
    if ($('#shareCode', el)) $('#shareCode', el).onclick = () => shareInvite(code);
    $$('[data-sc]', el).forEach(b => b.onclick = () => { d.settings.scoring = b.dataset.sc; draw(); });
    $$('[data-rp]', el).forEach(b => b.onclick = () => { d.settings.remindedPct = +b.dataset.rp; draw(); });
    $$('[data-pd]', el).forEach(b => b.onclick = () => { d.settings.period = b.dataset.pd; draw(); });
    stopDev?.(); stopDev = devicesCard($('#devices', el)); pushCard($('#pushc', el));
    $('#leave', el).onclick = () => { if (leaveArmed) leaveFamily(); else { leaveArmed = true; $('#leave', el).textContent = 'متأكد؟ اضغط مرة ثانية'; } };
    $('#st', el).onchange = e => (d.settings.speakTime = e.target.value || '19:30');
    $('#so', el).onchange = e => (d.settings.speakOn = e.target.checked);
    adhanSettings($('#adhanCard', el), d);
    $$('[data-dsz]', el).forEach(b => b.onclick = () => { d.settings.displaySize = b.dataset.dsz; $$('[data-dsz]', el).forEach(x => x.classList.toggle('on', x === b)); localStorage.removeItem('nj_dz'); });
    $('#annNow', el).onclick = () => { store.saveConfig({ ...JSON.parse(JSON.stringify(state.config)), announceAt: Date.now() }).catch(fail); toast('📣 الشاشة بتتكلم الحين'); };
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
      if (d.members.some(m => m.pin && !/^\d{4}$/.test(m.pin))) return toast('الرمز ٤ أرقام');
      const nb = d.members.find(m => m.role === 'kid' && m.status !== 'pending' && !validBirth(m.birth)); if (nb) return toast(`تاريخ ميلاد ${nb.name} مطلوب`);
      const nk = d.members.find(m => m.role === 'kid' && m.status !== 'pending' && !/^\d{4}$/.test(m.pin || '')); if (nk) return toast(`حط رقم سري لـ${nk.name}`);
      if (!d.categories.length) return toast('لازم مجال واحد على الأقل');
      ['wishes', 'rewardPlan', 'rewards', 'leagues', 'calendar', 'voices'].forEach(k => { if (state.config[k] !== undefined) d[k] = state.config[k]; });
      if (madhhabChanged) { d.calendar = JSON.parse(JSON.stringify(calCfg())); d.calendar.packs.ahlulbayt = d.profile.madhhab === 'shia'; madhhabChanged = false; }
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
function weekBoard(kind = P(), at) {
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
  const praise = tie ? `ما شاء الله! ${b.filter(x => x.pts === top.pts).map(x => x.k.name).join(' و')} متساوين في الصدارة!` : `ما شاء الله يا ${top.k.name}! أنت المتصدر ${PL()} بـ ${top.pts} نقطة. الله يحفظك، استمر يا بطل! 👑`;
  const enc = others.length && !tie ? ` ويا ${others.join(' و')}، أنتم قريبين! كل عمل حلو اليوم يرفع البار حقكم. نؤمن فيكم 💪` : '';
  return { kid: tie ? null : top.k, title: tie ? '🔥 منافسة قوية!' : `👑 ${top.k.name} المتصدر ${PL()}`, text: praise + enc, pct: Math.round((top.pts / tgt) * 100) };
}
// ---------- صوت الشاشة ----------
// المتصفح ما يخلي الصفحة تتكلم إلا بعد ضغطة من أحد عليها، فنطلع زر كبير يفعّل الصوت مرة وحدة
let soundOn = false;
const arVoice = () => { const vs = window.speechSynthesis?.getVoices() || []; return vs.find(x => /^ar[-_]SA/i.test(x.lang)) || vs.find(x => /^ar/i.test(x.lang)) || null; };
function speak(text, opts = {}) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) { toast('🔇 هالمتصفح ما يدعم الصوت الآلي'); return; }
    if (!soundOn && !opts.unlock) { showSoundGate(); return; }
    const clean = text.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '');
    const go = () => {
      const v = arVoice();
      const u = new SpeechSynthesisUtterance(clean);
      if (v) u.voice = v;
      u.lang = v ? v.lang : 'ar-SA'; u.rate = 0.95; u.volume = 1;
      u.onerror = e => { if (e.error === 'not-allowed') { soundOn = false; showSoundGate(); } else if (e.error !== 'interrupted' && e.error !== 'canceled') toast('🔇 تعذر تشغيل الصوت: ' + e.error); };
      synth.cancel(); synth.resume?.(); synth.speak(u);
      if (!v) toast('⚠️ ما في صوت عربي على هالجهاز. سجّل الجمل بصوتك من الإعدادات، أو أضف صوت عربي من إعدادات الكلام في الجهاز', 7000);
    };
    // قائمة الأصوات تتحمل متأخر أحياناً: ننتظرها شوي بدل ما نسكت
    if (!synth.getVoices().length) {
      let done = false; const f = () => { if (done) return; done = true; go(); };
      synth.addEventListener?.('voiceschanged', f, { once: true }); setTimeout(f, 1500);
    } else go();
  } catch {}
}
function unlockSound() {
  soundOn = true;
  document.getElementById('sndGate')?.remove();
  drawSndState();
  speak('تم تفعيل الصوت', { unlock: true });
}
// زر صغير دايم في زاوية الشاشة: يبين حالة الصوت، والضغط عليه يجرب الصوت (تسجيلك أو الآلي)
function drawSndState() {
  if (!document.querySelector('.display')) return;
  let b = document.getElementById('sndState');
  if (!b) {
    b = document.createElement('button'); b.id = 'sndState';
    b.style.cssText = 'position:fixed;top:4px;right:4px;z-index:9998;font:700 13px inherit;padding:3px 10px;opacity:.85;border-radius:999px;border:0;background:rgba(255,255,255,.85);box-shadow:0 2px 8px rgba(0,0,0,.2);cursor:pointer;font-family:inherit';
    b.onclick = e => { e.stopPropagation(); if (!soundOn) unlockSound(); else say('daily', 'هذي تجربة لصوت الشاشة'); };
    document.body.appendChild(b);
  }
  b.textContent = soundOn ? '🔊 جرّب الصوت' : '🔇 فعّل الصوت';
}
function showSoundGate() {
  drawSndState();
  if (soundOn || document.getElementById('sndGate') || !document.querySelector('.display')) return;
  const b = document.createElement('button');
  b.id = 'sndGate'; b.className = 'btn blue';
  b.textContent = '🔊 اضغط هنا لتفعيل صوت الشاشة';
  b.style.cssText = 'position:fixed;bottom:96px;left:50%;transform:translateX(-50%);z-index:9999;font-size:24px;padding:16px 30px;border-radius:999px;box-shadow:0 8px 30px rgba(0,0,0,.35)';
  b.onclick = unlockSound;
  document.body.appendChild(b);
}

// ---------- صوت الوالدين: مقاطع مسجلة تشتغل في الشاشة بدل الصوت الآلي ----------
const VOICE_MAX_S = 8, VOICE_MAX_B64 = 90000, VOICE_TOTAL_B64 = 450000;
const voiceClips = () => (Array.isArray(state.config?.voices) ? state.config.voices : []);
const voiceClip = k => { const v = voiceClips().find(x => x.k === k); return v && typeof v.d === 'string' && /^data:audio\/[\w.+-]+(;[\w=.+-]+)*;base64,[A-Za-z0-9+/=]+$/.test(v.d) ? v.d : null; };
let voiceAudio = null;
function playVoice(keys) {
  const src = [].concat(keys || []).map(voiceClip).find(Boolean);
  if (!src) return Promise.resolve(false);
  try {
    window.speechSynthesis?.cancel(); voiceAudio?.pause();
    voiceAudio = new Audio(src); voiceAudio.volume = 1;
    return voiceAudio.play().then(() => true, e => { if (e?.name === 'NotAllowedError') { soundOn = false; showSoundGate(); } return false; });
  } catch { return Promise.resolve(false); }
}
// صوتك أولاً، وإذا ما في تسجيل نرجع للصوت الآلي
function say(keys, text) {
  if (!soundOn) { showSoundGate(); return; }
  playVoice(keys).then(ok => {
    if (ok) return;
    if (!window.speechSynthesis) { const has = [].concat(keys || []).some(voiceClip); toast(has ? '🔇 الشاشة ما قدرت تشغّل تسجيلك. افتح صفحة الوالدين في الجوال عشان يتحول لصيغة تناسب الشاشة' : '🎙️ ما في تسجيل بصوتك لهالرسالة. سجّله من صفحة الوالدين', 7000); return; }
    if (text) speak(text);
  });
}
const VOICE_SLOTS = () => [
  { k: 'daily', label: '📣 رسالة الشاشة العامة', hint: 'يلا يا أبطال! كل عمل حلو يعطيكم نجوم، نؤمن فيكم' },
  ...kids().flatMap(k => [
    { k: 'lead_' + k.id, label: `👑 ${k.name} في الصدارة (رسالة الشاشة)`, hint: `ما شاء الله يا ${k.name}! أنت المتصدر، استمر يا بطل` },
    { k: 'star_' + k.id, label: `🌟 لحظة فخر أو وسام لـ${k.name}`, hint: `ما شاء الله يا ${k.name}، فخورين فيك!` },
    { k: 'champ_' + k.id, label: `🏆 ${k.name} بطل الأسبوع`, hint: `مبروك يا ${k.name}، أنت بطل الأسبوع!` },
  ]),
  { k: 'prayer', label: '🕌 وقت الصلاة (إذا الأذان مو مفعّل)', hint: 'يلا يا أبطال، حان وقت الصلاة' },
];
const blobToDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
// إذا المقطع كبير (بعض الجوالات تسجل بجودة عالية) نصغّره لملف WAV أحادي بمعدل أقل
// نحول كل تسجيل لملف WAV بسيط: يشتغل على كل الشاشات والتلفزيونات (بعضها ما يشغل صيغة الجوال)
// ونقص السكوت من البداية والنهاية عشان يصغر الحجم
async function toWav(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx || !window.OfflineAudioContext) return null;
  const ctx = new Ctx(); let buf;
  try { buf = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close?.(); }
  const ch = buf.getChannelData(0); const sr = buf.sampleRate;
  let a = 0, z = ch.length - 1; const th = 0.02;
  while (a < z && Math.abs(ch[a]) < th) a++;
  while (z > a && Math.abs(ch[z]) < th) z--;
  a = Math.max(0, a - Math.floor(0.15 * sr)); z = Math.min(ch.length - 1, z + Math.floor(0.25 * sr));
  const dur = Math.max(0.3, Math.min((z - a) / sr, VOICE_MAX_S + 1));
  const rate = Math.max(6000, Math.min(11025, Math.floor((VOICE_MAX_B64 * 0.74 - 100) / dur)));
  const n = Math.floor(dur * rate);
  const off = new OfflineAudioContext(1, n, rate);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start(0, a / sr);
  const out = (await off.startRendering()).getChannelData(0);
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const gain = peak > 0.01 ? Math.min(4, 0.95 / peak) : 1; // نرفع الصوت شوي إذا التسجيل واطي
  const ab = new ArrayBuffer(44 + n); const dv = new DataView(ab);
  const str = (o, t) => [...t].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); dv.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate, true);
  dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); str(36, 'data'); dv.setUint32(40, n, true);
  for (let i = 0; i < n; i++) dv.setUint8(44 + i, Math.round((Math.max(-1, Math.min(1, out[i] * gain)) + 1) * 127.5));
  return new Blob([ab], { type: 'audio/wav' });
}
// التسجيلات القديمة (قبل التحويل لـ WAV) نحولها مرة وحدة من جوال الوالدين
async function migrateVoices() {
  const old = voiceClips().filter(v => voiceClip(v.k) && !v.d.startsWith('data:audio/wav'));
  if (!old.length) return;
  const conv = {};
  for (const v of old) { try { const w = await toWav(await (await fetch(v.d)).blob()); if (w) conv[v.k] = await blobToDataUrl(w); } catch (e) { console.warn(e); } }
  if (!Object.keys(conv).length) return;
  await saveFresh(c => { c.voices = (Array.isArray(c.voices) ? c.voices : []).map(v => conv[v.k] && conv[v.k].length <= VOICE_MAX_B64 ? { ...v, d: conv[v.k] } : v); });
}
function voiceCard(el) {
  migrateVoices().catch(e => console.warn(e));
  let rec = null; let testAudio = null;
  const stopTest = () => { testAudio?.pause(); testAudio = null; };
  const save = async (k, blob) => {
    if (blob.size < 1500) return toast('التسجيل قصير، جرّب مرة ثانية');
    let d = null;
    try { const w = await toWav(blob); if (w) d = await blobToDataUrl(w); } catch (e) { console.warn(e); }
    if (!d) d = await blobToDataUrl(blob);
    if (d.length > VOICE_MAX_B64) return toast('المقطع كبير، سجّل جملة أقصر');
    const total = voiceClips().filter(v => v.k !== k).reduce((a, v) => a + (v.d?.length || 0), 0) + d.length;
    if (total > VOICE_TOTAL_B64) return toast('امتلت مساحة الأصوات، احذف مقطع قبل');
    await saveFresh(c => { c.voices = [...(Array.isArray(c.voices) ? c.voices : []).filter(v => v.k !== k), { k, d, at: Date.now() }]; });
    toast('انحفظ صوتك ✅ والشاشة بتستخدمه');
  };
  const start = async k => {
    stopTest();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { console.warn(e); return toast('ما قدرنا نفتح المايك. اسمح للمتصفح يستخدم المايكروفون'); }
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
    let mr;
    try { mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 }); }
    catch { mr = new MediaRecorder(stream); }
    const chunks = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      stream.getTracks().forEach(t => t.stop()); clearInterval(rec?.timer); rec = null; draw();
      try { await save(k, new Blob(chunks, { type: (mr.mimeType || type || 'audio/webm').split(';')[0] })); } catch (e) { console.warn(e); toast('ما انحفظ التسجيل، جرّب مرة ثانية'); }
      draw();
    };
    rec = { k, mr, left: VOICE_MAX_S, timer: setInterval(() => { if (!rec) return; rec.left--; if (rec.left <= 0) { if (rec.mr.state === 'recording') rec.mr.stop(); } else draw(); }, 1000) };
    mr.start(); draw();
  };
  const draw = () => {
    const have = new Set(voiceClips().filter(v => voiceClip(v.k)).map(v => v.k));
    const sup = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
    el.innerHTML = `<h3 style="margin-top:0">🎙️ صوتك في شاشة البيت</h3>
      <p class="small muted" style="margin-top:0">سجّل الجمل بصوتك من جوالك، والشاشة تشغّلها بدل الصوت الآلي. كل مقطع لين ${VOICE_MAX_S} ثواني، واللي ما تسجله يطلع بالصوت الآلي.</p>
      ${sup ? '' : '<p class="small">⚠️ هالمتصفح ما يدعم التسجيل. جرّب من Chrome أو Safari محدّث.</p>'}
      ${VOICE_SLOTS().map(s => { const on = rec?.k === s.k; return `<div style="padding:8px 0;border-top:1px solid rgba(0,0,0,.08)">
        <div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap"><b class="small">${esc(s.label)} ${have.has(s.k) ? '✅' : ''}</b>
          <div class="row" style="gap:6px">
            <button class="btn ${on ? 'red' : 'blue'} sm" data-vrec="${esc(s.k)}" ${sup && (!rec || on) ? '' : 'disabled'}>${on ? `⏹ وقف (${rec.left})` : (have.has(s.k) ? '🎙️ أعد التسجيل' : '🎙️ سجّل')}</button>
            ${have.has(s.k) && !on ? `<button class="btn ghost sm" data-vplay="${esc(s.k)}">▶︎ اسمع</button><button class="btn ghost sm" data-vdel="${esc(s.k)}">🗑</button>` : ''}
          </div></div>
        <div class="small muted">مثال تقوله: «${esc(s.hint)}»</div></div>`; }).join('')}`;
    $$('[data-vrec]', el).forEach(b => b.onclick = () => { const k = b.dataset.vrec; if (rec?.k === k) { if (rec.mr.state === 'recording') rec.mr.stop(); } else if (!rec) start(k); });
    $$('[data-vplay]', el).forEach(b => b.onclick = () => { stopTest(); const src = voiceClip(b.dataset.vplay); if (!src) return; testAudio = new Audio(src); testAudio.play().catch(() => toast('ما اشتغل المقطع على هالجهاز')); });
    $$('[data-vdel]', el).forEach(b => b.onclick = () => { const k = b.dataset.vdel; stopTest(); saveFresh(c => { c.voices = (Array.isArray(c.voices) ? c.voices : []).filter(v => v.k !== k); }).then(() => { toast('انحذف المقطع'); draw(); }); });
  };
  draw();
}

// حجم عناصر الشاشة: إعداد للعائلة، وكل جهاز شاشة يقدر يكبّر أو يصغّر لنفسه
const DZ = { normal: 1, large: 1.3, xl: 1.6 };
const displayZoom = () => { const loc = Number(localStorage.getItem('nj_dz')); return loc > 0 ? loc : DZ[settings().displaySize || 'large'] || 1.3; };
function displayView() {
  const app = $('#app');
  const applyDz = v => { app.style.setProperty('--dz', v); app.style.setProperty('--dzh', 1 + (v - 1) * .5); };
  applyDz(displayZoom());
  const clouds = ['☁️', '☁️', '☁️', '🎈'].map((c, i) => `<span style="top:${10 + i * 20}%;animation-duration:${80 + i * 25}s;animation-delay:-${i * 23}s">${c}</span>`).join('');
  app.innerHTML = `<div class="display">
    <div class="clouds">${clouds}</div>
    <div class="d-head"><h1 class="d-title">⭐ ${esc(state.config.title || 'نجوم البيت')}</h1><div class="d-scene-title" id="stitle"></div><div class="d-clock" id="clock"></div></div>
    <div class="d-values" id="vals"></div>
    <div class="d-occ" id="occ"></div>
    <div id="bn" style="z-index:1"></div>
    <div class="d-stage" id="stage"></div>
    <div class="d-foot"><span class="lbl">آخر الإنجازات</span><div class="ticker"><div class="track" id="tick"></div></div><span class="d-reward" id="rew"></span></div>
    <button class="icon-btn d-fs" id="fs">⛶ ملء الشاشة</button>
    <div class="d-size"><button id="dzUp" title="كبّر">A＋</button><button id="dzDown" title="صغّر">A－</button></div>
  </div>`;
  const setDz = v => { v = Math.round(Math.min(2.2, Math.max(.8, v)) * 10) / 10; localStorage.setItem('nj_dz', v); applyDz(v); toast(`حجم الشاشة ${Math.round(v * 100)}%`); };
  $('#dzUp').onclick = () => setDz(displayZoom() + .1);
  $('#dzDown').onclick = () => setDz(displayZoom() - .1);
  $('#fs').onclick = () => { document.documentElement.requestFullscreen?.().catch(() => {}); if (!soundOn) unlockSound(); };
  window.speechSynthesis?.getVoices?.();
  if (navigator.userActivation?.hasBeenActive) soundOn = true; else showSoundGate();
  drawSndState();
  // أي ضغطة على الشاشة (أو زر في الكيبورد والريموت) تفعّل الصوت
  const firstTap = () => { if (!soundOn) unlockSound(); };
  document.addEventListener('pointerdown', firstTap, { once: true });
  document.addEventListener('keydown', firstTap, { once: true });

  // المشاهد تتبدل: السباق (الأساسي)، المجالات، المشاريع، وأول يوم في الأسبوع: بطل الأسبوع الماضي
  const fixed = location.hash.split('/')[1];
  touchDevice({ role: 'display', name: '📺 شاشة العرض' });
  const lgTitle = () => { const l = myLeagues().find(x => (leagueBoard(x.lid)?.fams.length || 0) > 1); return '🤝 ' + (l ? (state.leagues[l.lid]?.name || l.name) : 'دوري العوائل'); };
  const SCENES = { main: { label: P() === 'day' ? '🏆 أبطال اليوم' : '🏆 أبطال الأسبوع', ms: 45000 }, projects: { label: '🎯 مشاريعنا لهالسنة', ms: 15000 }, champ: { label: '🏆 بطل الأسبوع الماضي', ms: 12000 }, league: { get label() { return lgTitle(); }, ms: 25000 } };
  const sceneList = () => {
    const l = ['main', 'projects'];
    if (myLeagues().some(x => (leagueBoard(x.lid)?.fams.length || 0) > 1)) l.push('league');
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
    $('#clock').innerHTML = `<b>${fmtDate(now, { hour: 'numeric', minute: '2-digit' })}</b><span>${fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</span><br><span>${new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(now)}</span>${(() => { const np = nextPrayer(); return np ? `<div class="d-prayer">🕌 ${np.name} ${hm(np.at)}<small>${inMins(np.at)}</small></div>` : ''; })()}`;
    drawMood();
  };
  const drawValues = () => { $('#vals').innerHTML = (state.config.values || []).map(v => `<span>${esc(v)}</span>`).join(''); };

  // الشعلة: تكبر مع كل أسبوع متتالي فوق الهدف
  let statsCache = {};
  const flameOf = (kidId, area, small) => {
    const st = statsCache[kidId] || (statsCache[kidId] = badgeStats(kidId));
    const a = area === 'all' ? st.overall : st.areas[area]; if (!a || !a.liveStreak) return '';
    const size = Math.min(1 + a.liveStreak * 0.12, 2.2);
    return small ? (a.liveStreak >= 2 ? `<i class="cb-flame" style="font-size:${(1.6 * size).toFixed(1)}cqh">🔥</i>` : '') : ` <span class="pod-flame" style="font-size:${(2.6 * size).toFixed(1)}cqh">🔥<small>${a.liveStreak}</small></span>`;
  };
  // المشهد الأساسي: فوق منصة التتويج (المجموع الكلي)، وتحت بارات كل مجال جنب بعض
  const drawMain = () => {
    const ks = kids(); const cs = state.config.categories; const tgt = settings().weeklyTarget;
    const board = ks.map(k => ({ k, t: totals(k.id, P()) })).sort((a, b) => b.t.pts - a.t.pts);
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
        <div class="pod-name">${esc(x.k.name)}${flameOf(x.k.id, 'all')}</div>
        <div class="pod-block" style="--h:${heights[x.rank] || 26}%;--c:${esc(x.k.color)}">
          <div class="pod-rank">${medal[x.rank] || x.rank}</div>
          <div class="pod-pts ${bump ? 'bump' : ''}">${x.t.pts}<small> نقطة</small></div>
          <div class="pod-goal"><span style="width:${Math.round(pct * 100)}%"></span></div>
        </div></div>`;
    }).join('')}</div>`;
    const tot = ks.map(k => totals(k.id, P()));
    const maxV = Math.max(1, ...tot.flatMap(t => cs.map(c => t.byCat[c.id] || 0)));
    const bars = `<div class="clusters">${cs.map(c => `<div class="cluster">
      <div class="cl-bars">${ks.map((k, i) => { const v = tot[i].byCat[c.id] || 0; const best = v > 0 && v === Math.max(...tot.map(t => t.byCat[c.id] || 0));
        return `<div class="cb"><div class="cb-col" style="height:${4 + (v / maxV) * 96}%;--c:${esc(k.color)}"><div class="cb-top">${flameOf(k.id, c.id, true)}${best ? '<i>⭐</i>' : ''}<b>${v}</b>${faceHtml(k, 0, 'cb-face')}</div></div></div>`; }).join('')}</div>
      <div class="cl-name"><span>${esc(c.icon)}</span>${esc(c.name)}</div>
    </div>`).join('')}</div>`;
    const daysLeft = P() === 'day' ? 0 : 7 - Math.floor((Date.now() - periodStart('week')) / 86400000);
    return `<div class="main">
      <div class="main-top">${podium}<div class="main-side"><div class="ms-goal">🎯 هدف ${P() === 'day' ? 'اليوم' : 'الأسبوع'}<br><b>${tgt}</b></div>${daysLeft > 0 ? `<div class="ms-days">⏳ باقي<br><b>${daysLeft}</b> ${daysLeft <= 2 ? (daysLeft === 1 ? 'يوم' : 'يومين') : 'أيام'}</div>` : ''}</div></div>
      ${bars}</div>`;
  };
  const drawProjects = () => {
    const all = [...kids(), ...parents()];
    return `<div class="pgrid" style="grid-template-columns:repeat(${Math.max(1, all.length)}, minmax(0,1fr))">${all.map(m => {
      const ps = projectsOf(m.id).filter(p => !p.pendingApproval && !p.needsTalk).slice(0, 4);
      return `<div class="pcard"><div class="pc-head">${faceHtml(m, 0, 'pav')}<b>${esc(m.name)}</b></div>
        ${ps.length ? ps.map(p => { const pct = projectPct(p); const ws = weekStepOf(p); return `<div class="dproj">
          <div class="dp-top"><span>${esc(p.icon || '🎯')} ${esc(p.title)}</span><b>${pct}%</b></div>
          <div class="dp-bar"><span style="width:${pct}%;background:${esc(m.color)}"></span></div>
          ${ws ? `<div class="dp-week">📌 هالأسبوع: ${esc(ws.title)}</div>` : ''}</div>`; }).join('') : '<div class="muted small" style="text-align:center;padding:2cqh 0">🌱 مشاريع جاية قريب</div>'}
      </div>`; }).join('')}</div>`;
  };
  const drawLeague = () => {
    const l = myLeagues().find(x => (leagueBoard(x.lid)?.fams.length || 0) > 1); if (!l) return drawMain();
    const b = leagueBoard(l.lid); const gs = Object.keys(LG).filter(g => b.groups[g]?.length);
    return `<div class="dl-wrap"><div class="dl-fams">${b.fams.map((f, i) => `<div class="dl-fam ${f.mine ? 'mine' : ''}"><div class="dl-ft">${i === 0 && f.avg > 0 ? '👑 ' : ''}${esc(f.title)}</div><div class="dl-fbar"><span style="width:${f.avg}%"></span></div><b>${f.avg}%</b></div>`).join('')}</div>
      <div class="dl-groups" style="grid-template-columns:repeat(${gs.length}, minmax(0,1fr))">${gs.map(g => `<div class="dl-group"><h3>${LG_ICON[g]} ${esc(lgName(l.lid, g))}</h3>${b.groups[g].map((k, i) => { const own = k.mine && member(k.id); return `<div class="dl-kid ${k.mine ? 'mine' : ''}">
        <span class="dl-medal">${k.pct > 0 && i < 3 ? MEDAL[i] : ''}</span>${own ? faceHtml(own, 0, 'dl-av') : `<span class="dl-av emo">${esc(k.avatar)}</span>`}
        <span class="dl-name"><b>${esc(k.name)}</b><small>${esc(k.fam)}</small></span>
        <span class="dl-bar"><span style="width:${k.pct}%;background:${esc(k.color || '#ffb648')}"></span></span><b class="dl-pct">${k.pct}%</b>${k.streak ? `<span class="flame">🔥${k.streak}</span>` : ''}</div>`; }).join('')}</div>`).join('')}</div></div>`;
  };
  const drawChamp = () => {
    const c = lastWeekChampion(); if (!c) return drawMain();
    return `<div class="champ"><div class="champ-face"><div class="decor big">${decorHtml(DECOR_TIERS[4].items)}</div>${faceHtml(c.k, 4, 'kav')}</div>
      <div class="champ-t">🏆 ${esc(c.k.name)} بطل الأسبوع الماضي!</div><div class="champ-s">${c.pts} نقطة · فخورين فيك يا بطل 💛</div></div>`;
  };
  const drawScene = () => {
    $('#stitle').textContent = SCENES[scene].label;
    $('#stage').className = 'd-stage scene-' + scene;
    $('#stage').innerHTML = { main: drawMain, projects: drawProjects, champ: drawChamp, league: drawLeague }[scene]();
  };
  const drawFoot = () => {
    const recent = sortedEntries().filter(e => e.status === 'approved' && member(e.kidId) && e.score > 0).slice(0, 12);
    $('#tick').innerHTML = recent.length ? recent.map(e => { const k = member(e.kidId); const c = cat(e.catId); return e.star ? `<span class="tk-star">🌟 ${esc(k.name)}: ${esc(e.desc)} +${e.score}</span>` : `<span>${esc(k.avatar)} ${esc(k.name)} ⭐ +${e.score} ${esc(c.icon)} ${esc(e.desc || c.name)}</span>`; }).join('') : '<span>🌟 كل عمل حلو يحسب لك نقاط! 🌟</span>';
    const rp = rewardPlan(); const kind = ['week', 'month', 'season', 'year'].find(k => rp[k].length);
    $('#rew').textContent = kind ? `🎁 مكافأة ${RP[kind]}: ${rp[kind].slice(0, 3).map(x => `${x.icon || ''} ${x.name}`).join(' · ')}` : '';
  };

  // نافذة الاحتفال (اعتماد جديد، متصدر جديد، رسالة اليوم، بطل الأسبوع)
  let moodNow = null, lastPrayerKey = null;
  const drawMood = () => {
    const m = todayMood(); const line = moodLine(m); moodNow = m.mood;
    const disp = $('.display'); if (!disp) return;
    disp.className = 'display' + (m.mood ? ' mood-' + m.mood : '');
    const nxt = m.next && (!m.pick || m.next.id !== m.pick.id) ? `<span class="occ-next">${esc(m.next.icon || '📌')} ${esc(m.next.title)}: ${countdown(m.next)}</span>` : '';
    $('#occ').innerHTML = line || nxt ? `${line ? `<span class="occ-now">${esc(line)}</span>` : ''}${nxt}` : '';
    // وقت الصلاة: تنبيه هادي بدون احتفال
    const t = prayerTimes(); if (!t) return;
    const k = Object.keys(t).find(x => x !== 'sunrise' && Math.abs(Date.now() - t[x]) < 60000);
    if (k && k !== lastPrayerKey && ready) {
      lastPrayerKey = k; const ad = adhanCfg(); const withAdhan = ad.on && ad.prayers[k];
      queue.unshift({ emoji: '🕌', title: `حان الآن وقت صلاة ${PRAYER_NAMES[k]}`, text: withAdhan ? (k === 'fajr' ? 'صباح الخير والبركة 🤍 يلا نقوم للصلاة' : 'يلا يا أبطال، نقوم للصلاة 🤍') : 'يلا يا أبطال، نقوم للصلاة 🤍', ms: withAdhan ? 180000 : 12000, confetti: false, adhan: withAdhan ? k : null, speak: !withAdhan && settings().speakOn !== false ? `حان الآن وقت صلاة ${PRAYER_NAMES[k]}` : '', voice: !withAdhan && settings().speakOn !== false ? 'prayer' : null });
      showNext();
    }
  };
  const showNext = () => {
    if (showing || !queue.length) return;
    showing = true;
    const q = queue.shift();
    if (moodNow === 'calm') q.confetti = false; const box = $('#celebrate');
    const img = q.kid && safeImg(q.kid.photoHappy || q.kid.photo);
    const faceEl = q.kid ? (img ? `<div class="cel-photo" style="background-image:url('${img}')"></div>` : `<div class="e">${esc(q.kid.avatar)}</div>`) : `<div class="e">${q.emoji || '🎉'}</div>`;
    box.innerHTML = `<div class="msg ${q.long ? 'long' : ''} ${q.gold ? 'gold' : ''}">${faceEl}<div class="t">${esc(q.title)}</div><div class="s">${esc(q.text || '')}</div></div>`;
    box.hidden = false;
    if (q.confetti !== false) for (let i = 0; i < 40; i++) { const s = document.createElement('div'); s.className = 'confetti'; s.textContent = ['⭐', '🎉', '✨', '🌟', '🎈'][i % 5]; s.style.left = Math.random() * 100 + 'vw'; s.style.animationDuration = 2 + Math.random() * 2.5 + 's'; s.style.animationDelay = Math.random() * .8 + 's'; document.body.appendChild(s); setTimeout(() => s.remove(), 5500); }
    if (q.voice || q.speak) say(q.voice, q.speak);
    let closed = false; const close = () => { if (closed) return; closed = true; box.onclick = null; box.hidden = true; showing = false; setTimeout(showNext, 500); };
    if (q.adhan) {
      // الأذان: النافذة تبقى لين يخلص (ضغطة عليها توقفه)
      box.onclick = () => { stopAdhan(); close(); };
      playAdhan(q.adhan).then(ok => { if (!ok) { if (settings().speakOn !== false) speak(q.title); setTimeout(close, 15000); } else adhanAudio.onended = () => setTimeout(close, 4000); });
    }
    setTimeout(() => { if (q.adhan) stopAdhan(); close(); }, q.ms || 4500);
  };
  const announce = () => {
    const m = dailyMessage(); if (!m) return;
    const occ = moodLine(todayMood());
    const txt = (occ ? occ + ' · ' : '') + m.text;
    queue.push({ kid: m.kid, emoji: '📣', title: m.title, text: txt, speak: txt.replace(/[^\u0600-\u06FF0-9\s،.!؟]/g, ' '), voice: m.kid ? ['lead_' + m.kid.id, 'daily'] : 'daily', ms: 18000, long: true });
    showNext();
  };
  let lastAnnounceAt = state.config.announceAt || 0;

  const update = () => {
    $('#bn').innerHTML = banners();
    if (ready) for (const e of state.entries) {
      if (e.status === 'approved' && seen.get(e.id) !== 'approved' && e.score > 0 && Date.now() - (e.approvedAt || e.createdAt) < 10 * 60000) {
        const k = member(e.kidId); const c = cat(e.catId);
        if (k && e.star) queue.push({ kid: k, title: `🌟 لحظة فخر: ${k.name}!`, text: `${e.desc}${e.praise ? ` · 💬 ${e.praise}` : ''}`, speak: `ما شاء الله يا ${k.name}! ${e.praise || 'فخورين فيك'}`, voice: 'star_' + k.id, ms: 9000, long: true, gold: true });
        else if (k) queue.push({ kid: k, title: `${k.name} ⭐ +${e.score}`, text: `${c.icon} ${e.desc || c.name}` });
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
    statsCache = {};
    if (ready) kids().forEach(k => newBadges(k.id, 'display').forEach(key => { const l = badgeLabel(key); queue.push({ kid: k, title: `${l.icon} ${k.name}: ${l.title}!`, text: l.text, ms: 7000, gold: true, speak: `مبروك يا ${k.name}، ${l.title}`, voice: 'star_' + k.id }); }));
    drawValues(); drawScene(); drawFoot(); showNext();
  };

  const tickMinute = () => {
    const d = new Date(); const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const s = settings(); const today = d.toDateString();
    if (s.speakOn !== false && hm === (s.speakTime || '19:30') && localStorage.getItem('nj_spoke') !== today) { localStorage.setItem('nj_spoke', today); announce(); }
    // أول يوم في الأسبوع: احتفال ببطل الأسبوع الماضي (مرة وحدة)
    const wk = String(periodStart('week'));
    const champ = lastWeekChampion();
    if (champ && state.loaded.entries && localStorage.getItem('nj_champ') !== wk) { localStorage.setItem('nj_champ', wk); queue.push({ kid: champ.k, title: `🏆 ${champ.k.name} بطل الأسبوع!`, text: `${champ.pts} نقطة. مبروك يا بطل، والأسبوع الجديد بدأ للكل 🌟`, speak: `مبروك يا ${champ.k.name}، أنت بطل الأسبوع!`, voice: 'champ_' + champ.k.id, ms: 10000 }); showNext(); }
    // التحديث الليلي يقفل الصوت من جديد (يحتاج ضغطة)، فما نسويه إذا الصوت مفعّل
    if (!soundOn && d.getHours() === 3 && d.getMinutes() < 2 && navigator.onLine) location.reload();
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
  // الأذان يحتاج ضغطة وحدة على الشاشة بعد فتحها (قانون المتصفحات للصوت)
  if (adhanCfg().on && !adhanUnlocked) {
    const b = document.createElement('button'); b.id = 'adhanUnlock'; b.className = 'adhan-unlock'; b.textContent = '🔊 اضغط هنا مرة وحدة عشان يشتغل صوت الأذان';
    document.body.appendChild(b); b.onclick = e => { e.stopPropagation(); unlockAudio(); toast('تمام 🔊 الأذان جاهز'); };
    document.addEventListener('pointerdown', unlockAudio, { once: true });
  }
  return { update, destroy() { timers.forEach(clearInterval); clearTimeout(sceneTimer); document.removeEventListener('visibilitychange', onVis); lock?.release?.(); stopAdhan(); document.getElementById('adhanUnlock')?.remove(); document.getElementById('sndState')?.remove(); document.getElementById('sndGate')?.remove(); app.style.removeProperty('--dz'); app.style.removeProperty('--dzh'); $('#celebrate').hidden = true; } };
}

start();
