// قوالب جاهزة يختار منها ولي الأمر عند الإعداد، وكل شيء فيها قابل للتعديل بعدين.
// البند يحدد الفئة العمرية: small (أقل من ٨)، mid (٨ إلى ١٢)، teen (١٣ وفوق). بدون فئة = للكل.

const it = (name, pts, ages) => ({ name, pts, ages });
// كل مساحة تبدأ ببند "مبادرة" عام لكل الأبناء: المبادرة هي أهم شيء نبي نحفزه
export const initiativeItem = name => ({ name, pts: 10, initiative: true });
const ini = initiativeItem;

export const TEMPLATES = {
  nujoom: {
    label: 'قالب نجوم البيت',
    target: 400,
    desc: '٨ مساحات (مع ربي، مع والدي، مع إخوتي...) وبنود تختلف حسب العمر، فيها الصلاة والقرآن والأدعية والحسينية',
    values: ['🤲 نحب الله ونطيعه', '❤️ نبر والدينا', '🤝 نتعاون ونحترم بعض', '💎 الصدق دايمًا', '🌱 كل يوم نتطور'],
    categories: [
      { id: 'god', name: 'مع ربي', icon: '🕌', items: [
        ini('مبادرة بعمل عبادي'), it('قلدت الصلاة مع بابا أو ماما', 10, ['small']), it('حفظت سورة قصيرة', 10, ['small']), it('حضرت الحسينية', 10, ['small', 'mid']),
        it('صليت الصلاة في وقتها', 10, ['mid']), it('قرأت صفحة قرآن', 10, ['mid']), it('حفظت دعاء قصير', 10, ['mid']),
        it('صليت في أول الوقت', 10, ['teen']), it('ورد القرآن اليومي', 10, ['teen']), it('دعاء كميل أو التوسل', 10, ['teen']),
        it('حضرت الحسينية أو المسجد', 10, ['teen']), it('تعلمت حكم شرعي جديد', 10, ['teen']),
      ] },
      { id: 'parents', name: 'مع والدي', icon: '❤️', items: [
        ini('مبادرة في خدمة والدي'), it('سمعت الكلام من أول مرة', 10, ['small']), it('قلت شكرًا ومن فضلك', 10, ['small']),
        it('أطعت بدون نقاش طويل', 10, ['mid']), it('ساعدت لما انطلب مني', 10, ['mid']),
        it('حاورت باحترام', 10, ['teen']), it('استشرت بابا أو ماما', 10, ['teen']), it('بادرت بخدمتهم من نفسي', 10, ['teen']),
      ] },
      { id: 'siblings', name: 'مع إخوتي', icon: '🤝', items: [
        ini('مبادرة مع إخوتي'), it('شاركت ألعابي', 10, ['small']), it('اعتذرت لأخوي', 10, ['small']),
        it('حليت الخلاف بهدوء', 10, ['mid']), it('ساعدت أخوي', 10, ['mid']),
        it('كنت قدوة لإخواني', 10, ['teen']), it('ساعدت أخوي في الدراسة', 10, ['teen']),
      ] },
      { id: 'school', name: 'مع مدرستي', icon: '📚', items: [
        ini('مبادرة في دراستي'), it('تعلمت حرف أو رقم جديد', 10, ['small']), it('جهزت شنطتي', 10, ['small']),
        it('حليت الواجب بدون تذكير', 10, ['mid']), it('ذاكرت اليوم', 10, ['mid']),
        it('خططت لمذاكرتي', 10, ['teen']), it('اشتغلت على مادة صعبة علي', 10, ['teen']), it('اجتهدت في اختبار', 10, ['teen']),
      ] },
      { id: 'home', name: 'في منزلي', icon: '🏠', items: [
        ini('مبادرة في شؤون المنزل'), it('رجعت ألعابي مكانها', 10, ['small']),
        it('رتبت غرفتي', 10, ['mid']), it('سويت مهمتي المنزلية', 10, ['mid']),
        it('تحملت مسؤولية في البيت', 10, ['teen']), it('غرفتي نظيفة', 10, ['teen']),
      ] },
      { id: 'time', name: 'في إدارة وقتي', icon: '⏰', items: [
        ini('مبادرة في تنظيم وقتي'), it('نمت في وقتي', 10, ['small']),
        it('التزمت بوقت الشاشة', 10, ['mid']),
        it('وازنت بين الجوال والدراسة', 10, ['teen']), it('نمت قبل الوقت المتفق عليه', 10, ['teen']),
      ] },
      { id: 'community', name: 'في مجتمعي', icon: '🌍', items: [
        ini('مبادرة في نشاط اجتماعي'), it('سلمت على الضيوف', 10, ['small']),
        it('زرت الأهل', 10, ['mid']), it('احترمت الكبير', 10, ['mid']),
        it('تطوعت في الحسينية أو عمل خيري', 10, ['teen']), it('وصلت رحمي', 10, ['teen']),
      ] },
      { id: 'growth', name: 'تطوير نفسي', icon: '🚀', items: [
        ini('مبادرة لتطوير نفسي'), it('قصة قبل النوم', 10, ['small']), it('رسمت أو لعبت رياضة', 10, ['small']),
        it('قرأت من كتاب', 10, ['mid']), it('تمرنت على هوايتي أو رياضتي', 10, ['mid']),
        it('قرأت كتاب ديني أو ثقافي', 10, ['teen']), it('تعلمت مهارة جديدة', 10, ['teen']), it('اشتغلت على مشروع السنة', 10, ['teen']),
      ] },
    ],
  },
  simple: {
    label: 'قالب بسيط',
    target: 150,
    desc: '٥ مساحات عامة تناسب أي عائلة، وبنود قليلة تبدأ فيها',
    values: ['🤝 نحترم بعض', '💎 الصدق', '🌱 نتعلم كل يوم'],
    categories: [
      { id: 'faith', name: 'عبادتي', icon: '🕌', items: [ini('مبادرة بعمل عبادي'), it('صليت في وقتي', 10), it('قرأت قرآن', 10)] },
      { id: 'study', name: 'دراستي', icon: '📚', items: [ini('مبادرة في دراستي'), it('حليت واجبي', 10), it('ذاكرت', 10)] },
      { id: 'manners', name: 'أخلاقي', icon: '🤝', items: [ini('مبادرة في التعامل مع الآخرين'), it('ساعدت أحد', 10), it('تكلمت بأدب', 10)] },
      { id: 'home', name: 'بيتي', icon: '🏠', items: [ini('مبادرة في شؤون المنزل'), it('رتبت غرفتي', 10), it('ساعدت في البيت', 10)] },
      { id: 'initiative', name: 'مبادراتي', icon: '💡', items: [ini('مبادرة بعمل خير'), it('سويت شيء حلو بدون ما أحد يطلب', 10)] },
    ],
  },
  empty: {
    label: 'من الصفر',
    target: 100,
    desc: 'مساحة وحدة تبدأ منها وتضيف اللي تبي',
    values: [],
    categories: [{ id: 'general', name: 'إنجازاتي', icon: '⭐', items: [ini('مبادرة'), ] }],
  },
};

export const AGE_GROUPS = [
  { id: 'small', label: 'صغار (٣ إلى ٧)' },
  { id: 'mid', label: 'وسط (٨ إلى ١٢)' },
  { id: 'teen', label: 'مراهقين (١٣ إلى ١٧)' },
  { id: 'young', label: 'شباب (١٨ إلى ٢٠)' },
];
export const ageGroup = age => (!age ? null : age < 8 ? 'small' : age < 13 ? 'mid' : age < 18 ? 'teen' : 'young');
// الشباب ياخذون بنود المراهقين بعد إذا ما لها بنود خاصة
export const ageMatch = (ages, g) => !ages?.length || !g || ages.includes(g) || (g === 'young' && ages.includes('teen'));

// ثيمات صفحة الابن: كل ثيم سباق بشكل مختلف، والتقدم يبين كأن اللاعب يتقدم في المضمار
// ages: الفئات العمرية اللي يطلع لها الثيم كاقتراح أول (يقدر يختار أي ثيم بعد)
export const THEMES = [
  { id: 'jump', name: 'مسابقة القفز', ages: ['small'], runner: '🐸', finish: '🏆', deco: ['☁️', '🌼', '🌈'], bg: 'linear-gradient(180deg,#8fe3ff,#c9f7d0)', track: '#7bd389', accent: '#2ecc71', motion: 'hop' },
  { id: 'unicorn', name: 'أرض الأحلام', ages: ['small'], runner: '🦄', finish: '🏰', deco: ['✨', '🌈', '⭐'], bg: 'linear-gradient(180deg,#ffd1f0,#e3d4ff)', track: '#f3a6dc', accent: '#c26bd6', motion: 'hop' },
  { id: 'ocean', name: 'سباق البحر', ages: ['small', 'mid'], runner: '🐬', finish: '🏝️', deco: ['🐠', '🫧', '🐚'], bg: 'linear-gradient(180deg,#7fd8ff,#3a9bdc)', track: '#bfe9ff', accent: '#1f7fc4', motion: 'swim' },
  { id: 'space', name: 'رحلة الفضاء', ages: ['small', 'mid', 'teen'], runner: '🚀', finish: '🪐', deco: ['⭐', '🌙', '✨'], bg: 'linear-gradient(180deg,#1b1f4b,#4b2c83)', track: '#6b5bd6', accent: '#9b8cff', motion: 'fly', dark: true },
  { id: 'cars', name: 'حلبة السيارات', ages: ['mid', 'teen'], runner: '🏎️', finish: '🏁', deco: ['🚦', '🏆', '🔥'], bg: 'linear-gradient(180deg,#3a3f47,#1f2329)', track: '#555c66', accent: '#ff3b3b', motion: 'drive', dark: true },
  { id: 'football', name: 'ملعب الكورة', ages: ['mid', 'teen'], runner: '⚽', finish: '🥅', deco: ['🏟️', '🏆', '👟'], bg: 'linear-gradient(180deg,#5fd068,#2e9e45)', track: '#86e08d', accent: '#1f7a34', motion: 'roll' },
  { id: 'bike', name: 'سباق الدراجات', ages: ['mid'], runner: '🚴', finish: '🏁', deco: ['🌳', '⛰️', '☀️'], bg: 'linear-gradient(180deg,#ffe29a,#ffb86b)', track: '#e8a15a', accent: '#d9711f', motion: 'drive' },
  { id: 'marathon', name: 'الماراثون', ages: ['teen'], runner: '🏃', finish: '🏁', deco: ['🏙️', '💧', '🏅'], bg: 'linear-gradient(180deg,#ff9a76,#ff5f6d)', track: '#ffc2a8', accent: '#d9363e', motion: 'run' },
  { id: 'science', name: 'مختبر العلوم', ages: ['mid', 'teen'], runner: '🔬', finish: '🧪', deco: ['⚗️', '🧬', '💡'], bg: 'linear-gradient(180deg,#a8edea,#6fb7e9)', track: '#d4f3f2', accent: '#1d7fa8', motion: 'roll' },
  { id: 'books', name: 'رحلة المعرفة', ages: ['mid', 'teen'], runner: '📖', finish: '🎓', deco: ['📚', '✏️', '🌟'], bg: 'linear-gradient(180deg,#fbe3b5,#e8b77a)', track: '#f7d79d', accent: '#a0622d', motion: 'fly' },
  { id: 'party', name: 'حفلة الإنجاز', ages: ['small', 'mid'], runner: '🎈', finish: '🎁', deco: ['🎉', '🎊', '🍭'], bg: 'linear-gradient(180deg,#ffd86f,#fc6262)', track: '#ffe7a3', accent: '#e0473f', motion: 'fly' },
  { id: 'lanterns', name: 'فوانيس وأنوار', ages: ['small', 'mid', 'teen'], runner: '🏮', finish: '🌙', deco: ['✨', '⭐', '🕌'], bg: 'linear-gradient(180deg,#2b2d6e,#7a3f8f)', track: '#5e4aa6', accent: '#ffc24b', motion: 'fly', dark: true },
  { id: 'climb', name: 'تسلق القمة', ages: ['teen'], runner: '🧗', finish: '🚩', deco: ['⛰️', '🦅', '❄️'], bg: 'linear-gradient(180deg,#9ecbff,#e8f2ff)', track: '#b8c7d9', accent: '#3d6fa8', motion: 'run' },
];
const DEFAULT_THEME = { small: 'jump', mid: 'cars', teen: 'marathon', young: 'climb' };
export const themeFor = (id, group) => THEMES.find(t => t.id === id) || THEMES.find(t => t.id === DEFAULT_THEME[group]) || THEMES[3];

// مكتبة المكافآت: أمثلة يختار منها الوالدين أو الابن، أو يكتبون مكافأتهم. ولا وحدة إجبارية.
// المكافأة دايمًا امتياز للفائز (يختار، يجرب، ينكرم)، وما تكون أبد خدمة يسويها أخوه له.
// period: week | month | season | year · ages: الفئات (بدون = للكل) · kind: النوع
const r = (icon, name, period, ages, kind) => ({ icon, name, period, ages, kind });
export const REWARD_KINDS = { choice: 'يختار', time: 'وقت خاص', experience: 'تجربة', honor: 'تكريم', trust: 'ثقة ومسؤولية', gift: 'هدية', cash: 'مبلغ' };
export const REWARDS = [
  // أسبوعي
  r('📖', 'يختار قصة النوم', 'week', ['small'], 'choice'),
  r('🍦', 'طلعة آيس كريم', 'week', ['small', 'mid'], 'experience'),
  r('🌳', 'طلعة حديقة', 'week', ['small', 'mid'], 'experience'),
  r('⭐', 'ستيكر أو لعبة صغيرة', 'week', ['small'], 'gift'),
  r('👨‍👦', 'وقت خاص مع بابا', 'week', null, 'time'),
  r('👩‍👦', 'وقت خاص مع ماما', 'week', null, 'time'),
  r('🍽️', 'يختار وجبة العشاء', 'week', null, 'choice'),
  r('🍔', 'يختار مطعم الويكند', 'week', ['mid', 'teen', 'young'], 'choice'),
  r('🎮', 'ساعة لعب زيادة', 'week', ['mid', 'teen'], 'time'),
  r('🧑‍🤝‍🧑', 'يعزم صديق للبيت', 'week', ['mid', 'teen'], 'choice'),
  r('🎬', 'يختار فيلم العائلة (مناسب للعائلة)', 'week', ['mid', 'teen', 'young'], 'choice'),
  r('☕', 'طلعة كافيه مع بابا', 'week', ['teen', 'young'], 'time'),
  // شهري
  r('🤸', 'ترامبولين', 'month', ['small', 'mid'], 'experience'),
  r('🏎️', 'كارتنق', 'month', ['mid', 'teen', 'young'], 'experience'),
  r('⚽', 'طلعة ملعب مع أصدقائه', 'month', ['mid', 'teen', 'young'], 'experience'),
  r('🗓️', 'يختار برنامج يوم العائلة', 'month', null, 'choice'),
  r('📚', 'كتاب يختاره', 'month', ['mid', 'teen', 'young'], 'gift'),
  r('🛠️', 'أداة لهوايته', 'month', ['mid', 'teen', 'young'], 'gift'),
  r('✉️', 'رسالة بخط يد بابا: ليش فخور فيه', 'month', null, 'honor'),
  r('🖼️', 'صورته في "جدار الأبطال"', 'month', null, 'honor'),
  r('🔑', 'مسؤول عن شي حقيقي في البيت بصلاحيات', 'month', ['mid', 'teen'], 'trust'),
  // فصلي
  r('🏅', 'ميدالية معدن حقيقية (برونزي/فضي/ذهبي)', 'season', null, 'honor'),
  r('🏆', 'كأس محفور عليه اسمه', 'season', null, 'honor'),
  r('👴', 'حفل تكريم بحضور الجد والجدة', 'season', null, 'honor'),
  r('🐎', 'ركوب خيل', 'season', ['small', 'mid', 'teen'], 'experience'),
  r('🔬', 'ورشة علوم أطفال (مثل إثراء)', 'season', ['small', 'mid'], 'experience'),
  r('🎢', 'يوم في مدينة ألعاب', 'season', ['small', 'mid'], 'experience'),
  r('🤖', 'دورة روبوتات أو برمجة', 'season', ['mid', 'teen'], 'experience'),
  r('🎣', 'رحلة صيد بالقارب', 'season', ['mid', 'teen', 'young'], 'experience'),
  r('🏕️', 'تخييم ليلة في البر يخطط له هو', 'season', ['mid', 'teen', 'young'], 'trust'),
  r('🤿', 'دورة غوص', 'season', ['teen', 'young'], 'experience'),
  r('🎯', 'دورة رماية', 'season', ['teen', 'young'], 'experience'),
  r('💼', 'يرافق بابا يوم في دوامه', 'season', ['teen', 'young'], 'trust'),
  r('🕌', 'يحضر مع بابا الديوانية أو المجلس كرجل', 'season', ['teen', 'young'], 'trust'),
  r('💰', 'مبلغ نهاية الفصل (صرف + ادخار + صدقة)', 'season', null, 'cash'),
  // سنوي
  r('🧭', 'يخطط رحلة العائلة كاملة بميزانية', 'year', ['teen', 'young'], 'trust'),
  r('✈️', 'رحلة خاصة مع بابا لحاله', 'year', ['mid', 'teen', 'young'], 'time'),
  r('🕋', 'عمرة أو زيارة للعتبات', 'year', null, 'experience'),
  r('🗺️', 'صاحب أعلى أوسمة يختار وجهة رحلة العائلة', 'year', null, 'choice'),
];
