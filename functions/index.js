// إشعارات نجوم البيت: تنرسل من السيرفر حتى لو التطبيق مقفل
// - لولي الأمر: إنجاز ينتظر الاعتماد، طلب انضمام، تعديل صفحة، مشروع جديد
// - للابن: لما ينعتمد إنجازه (حسب اختياره وسقف الوالدين وأوقات الراحة)
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
setGlobalOptions({ region: process.env.NJ_REGION || 'us-central1', maxInstances: 3, memory: '256MiB' });

const QUIET = [['07:00', '13:30'], ['21:30', '06:30']];
const mm = s => { const [h, x] = String(s).split(':').map(Number); return h * 60 + (x || 0); };
function localMinutes(tz) {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    return Number(p.find(x => x.type === 'hour').value) * 60 + Number(p.find(x => x.type === 'minute').value);
  } catch { return null; }
}
function inQuiet(quiet, tz) {
  const m = localMinutes(tz); if (m == null) return false;
  return (quiet || []).some(([a, b]) => { const A = mm(a), B = mm(b); return A <= B ? m >= A && m < B : m >= A || m < B; });
}
const kidAge = k => { if (!k.birth) return k.age || 10; const b = new Date(k.birth); const n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a; };
function kidPrefs(k) {
  const a = kidAge(k);
  const def = a < 8 ? { praise: false, cap: 0 } : { praise: true, cap: 3 };
  return { quiet: QUIET, ...def, ...(k.notifyAllow || {}), ...(k.notify || {}) };
}
const allowed = (k, t) => (k.notifyAllow?.[t] ?? true) !== false;

async function devices(fid) {
  const s = await db.collection('families').doc(fid).collection('devices').get();
  return s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() })).filter(d => d.fcmToken);
}
async function send(list, msg) {
  if (!list.length) return;
  const res = await admin.messaging().sendEach(list.map(d => ({
    token: d.fcmToken,
    data: { title: msg.title, body: msg.body.slice(0, 180), tag: msg.tag || '', url: msg.url || './' },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  })));
  await Promise.all(res.responses.map((r, i) => {
    const code = r.error?.code || '';
    if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) return list[i].ref.update({ fcmToken: admin.firestore.FieldValue.delete() }).catch(() => {});
    return null;
  }));
}
const parentsOf = (devs, cfg) => devs.filter(d => d.pushApprove !== false && (cfg.members || []).find(m => m.id === d.memberId && m.role === 'parent'));
async function familyCfg(fid) { const s = await db.collection('families').doc(fid).get(); return s.exists ? s.data() : null; }

// إنجاز جديد من الابن ينتظر الاعتماد
exports.onEntryCreated = onDocumentCreated('families/{fid}/entries/{id}', async ev => {
  const e = ev.data?.data(); if (!e) return;
  const { fid } = ev.params;
  const cfg = await familyCfg(fid); if (!cfg) return;
  const kid = (cfg.members || []).find(m => m.id === e.kidId) || {};
  const devs = await devices(fid);
  if (e.status === 'pending') {
    return send(parentsOf(devs, cfg), {
      title: e.kind === 'proud' ? `🌟 ${kid.name || 'واحد من العيال'} يفتخر بشيء` : `✅ ${kid.name || 'واحد من العيال'} سجّل إنجاز`,
      body: `${e.desc || ''} · ينتظر اعتمادك`, tag: `approve-${fid}`,
    });
  }
  if (e.status === 'approved') return praiseKid(fid, cfg, kid, e, devs);
});

// اعتماد الإنجاز: نفرح الابن
exports.onEntryUpdated = onDocumentUpdated('families/{fid}/entries/{id}', async ev => {
  const before = ev.data?.before.data(); const e = ev.data?.after.data();
  if (!before || !e || before.status === e.status || e.status !== 'approved') return;
  const { fid } = ev.params;
  const cfg = await familyCfg(fid); if (!cfg) return;
  const kid = (cfg.members || []).find(m => m.id === e.kidId); if (!kid) return;
  return praiseKid(fid, cfg, kid, e, await devices(fid));
});

async function praiseKid(fid, cfg, kid, e, devs) {
  if (!kid?.id || !(e.score > 0)) return;
  const pr = kidPrefs(kid);
  if (!pr.praise || !allowed(kid, 'praise') || !pr.cap) return;
  const now = Date.now();
  const mine = devs.filter(d => d.memberId === kid.id && !inQuiet(pr.quiet, d.tz) && (e.star || !(d.lastPraiseAt > now - 3 * 60e3)));
  if (!mine.length) return;
  await send(mine, e.star
    ? { title: '🌟 نجمة فخر!', body: `${e.praise || 'فخورين فيك'} · +${e.score}`, tag: `praise-${kid.id}` }
    : { title: '⭐ انعتمد إنجازك', body: `${e.desc || ''} +${e.score} نقطة. كمل يا بطل!`, tag: `praise-${kid.id}` });
  await Promise.all(mine.map(d => d.ref.update({ lastPraiseAt: now }).catch(() => {})));
}

// مشروع جديد من الابن ينتظر الموافقة
exports.onProjectCreated = onDocumentCreated('families/{fid}/projects/{id}', async ev => {
  const p = ev.data?.data(); if (!p?.pendingApproval) return;
  const { fid } = ev.params;
  const cfg = await familyCfg(fid); if (!cfg) return;
  const kid = (cfg.members || []).find(m => m.id === p.memberId) || {};
  return send(parentsOf(await devices(fid), cfg), { title: `🎯 ${kid.name || 'واحد من العيال'} يبي مشروع جديد`, body: `${p.title || ''} · ينتظر موافقتك`, tag: `approve-${fid}` });
});

// طلب انضمام ابن جديد، أو تعديل صفحة ابن
exports.onFamilyUpdated = onDocumentUpdated('families/{fid}', async ev => {
  const b = ev.data?.before.data() || {}; const a = ev.data?.after.data() || {};
  const prev = new Map((b.members || []).map(m => [m.id, m]));
  const msgs = [];
  for (const m of a.members || []) {
    const o = prev.get(m.id);
    if (m.status === 'pending' && (!o || o.status !== 'pending')) msgs.push({ title: '👋 طلب انضمام جديد', body: `${m.name || ''} يبي ينضم للعائلة · ينتظر موافقتك` });
    else if (m.pendingProfile && JSON.stringify(m.pendingProfile) !== JSON.stringify(o?.pendingProfile || null)) msgs.push({ title: `🙋 ${m.name || ''} عدّل صفحته`, body: 'التعديل ينتظر موافقتك' });
  }
  if (!msgs.length) return;
  const list = parentsOf(await devices(ev.params.fid), a);
  for (const m of msgs.slice(0, 3)) await send(list, { ...m, tag: `approve-${ev.params.fid}` });
});
