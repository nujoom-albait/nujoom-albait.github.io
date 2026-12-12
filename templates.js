// قوالب جاهزة يختار منها ولي الأمر عند الإعداد، وكل شيء فيها قابل للتعديل بعدين.
// البند يحدد الفئة العمرية: small (أقل من ٨)، mid (٨ إلى ١٢)، teen (١٣ وفوق). بدون فئة = للكل.

const it = (name, pts, ages) => ({ name, pts, ages });
// كل مساحة تبدأ ببند "مبادرة" عام لكل الأبناء: المبادرة هي أهم شيء نبي نحفزه
export const initiativeItem = name => ({ name, pts: 8, initiative: true });
const ini = initiativeItem;

export const TEMPLATES = {
  nujoom: {
    label: 'قالب نجوم البيت',
    target: 400,
    desc: '٨ مساحات (مع ربي، مع والدي، مع إخوتي...) وبنود تختلف حسب العمر، فيها الصلاة والقرآن والأدعية والحسينية',
    values: ['🤲 نحب الله ونطيعه', '❤️ نبر والدينا', '🤝 نتعاون ونحترم بعض', '💎 الصدق دايمًا', '🌱 كل يوم نتطور'],
    categories: [
      { id: 'god', name: 'مع ربي', icon: '🕌', items: [
        ini('مبادرة بعمل عبادي'), it('قلدت الصلاة مع بابا أو ماما', 5, ['small']), it('حفظت سورة قصيرة', 8, ['small']), it('حضرت الحسينية', 5, ['small', 'mid']),
        it('صليت الصلاة في وقتها', 5, ['mid']), it('قرأت صفحة قرآن', 5, ['mid']), it('حفظت دعاء قصير', 6, ['mid']),
        it('صليت في أول الوقت', 5, ['teen']), it('ورد القرآن اليومي', 5, ['teen']), it('دعاء كميل أو التوسل', 6, ['teen']),
        it('حضرت الحسينية أو المسجد', 5, ['teen']), it('تعلمت حكم شرعي جديد', 6, ['teen']),
      ] },
      { id: 'parents', name: 'مع والدي', icon: '❤️', items: [
        ini('مبادرة في خدمة والدي'), it('سمعت الكلام من أول مرة', 4, ['small']), it('قلت شكرًا ومن فضلك', 3, ['small']),
        it('أطعت بدون نقاش طويل', 4, ['mid']), it('ساعدت لما انطلب مني', 4, ['mid']),
        it('حاورت باحترام', 4, ['teen']), it('استشرت بابا أو ماما', 4, ['teen']), it('بادرت بخدمتهم من نفسي', 6, ['teen']),
      ] },
      { id: 'siblings', name: 'مع إخوتي', icon: '🤝', items: [
        ini('مبادرة مع إخوتي'), it('شاركت ألعابي', 4, ['small']), it('اعتذرت لأخوي', 4, ['small']),
        it('حليت الخلاف بهدوء', 5, ['mid']), it('ساعدت أخوي', 4, ['mid']),
        it('كنت قدوة لإخواني', 5, ['teen']), it('ساعدت أخوي في الدراسة', 6, ['teen']),
      ] },
      { id: 'school', name: 'مع مدرستي', icon: '📚', items: [
        ini('مبادرة في دراستي'), it('تعلمت حرف أو رقم جديد', 5, ['small']), it('جهزت شنطتي', 3, ['small']),
        it('حليت الواجب بدون تذكير', 6, ['mid']), it('ذاكرت اليوم', 5, ['mid']),
        it('خططت لمذاكرتي', 5, ['teen']), it('اشتغلت على مادة صعبة علي', 7, ['teen']), it('اجتهدت في اختبار', 6, ['teen']),
      ] },
      { id: 'home', name: 'في منزلي', icon: '🏠', items: [
        ini('مبادرة في شؤون المنزل'), it('رجعت ألعابي مكانها', 4, ['small']),
        it('رتبت غرفتي', 5, ['mid']), it('سويت مهمتي المنزلية', 5, ['mid']),
        it('تحملت مسؤولية في البيت', 6, ['teen']), it('غرفتي نظيفة', 4, ['teen']),
      ] },
      { id: 'time', name: 'في إدارة وقتي', icon: '⏰', items: [
        ini('مبادرة في تنظيم وقتي'), it('نمت في وقتي', 4, ['small']),
        it('التزمت بوقت الشاشة', 5, ['mid']),
        it('وازنت بين الجوال والدراسة', 5, ['teen']), it('نمت قبل الوقت المتفق عليه', 4, ['teen']),
      ] },
      { id: 'community', name: 'في مجتمعي', icon: '🌍', items: [
        ini('مبادرة في نشاط اجتماعي'), it('سلمت على الضيوف', 3, ['small']),
        it('زرت الأهل', 4, ['mid']), it('احترمت الكبير', 4, ['mid']),
        it('تطوعت في الحسينية أو عمل خيري', 8, ['teen']), it('وصلت رحمي', 5, ['teen']),
      ] },
      { id: 'growth', name: 'تطوير نفسي', icon: '🚀', items: [
        ini('مبادرة لتطوير نفسي'), it('قصة قبل النوم', 3, ['small']), it('رسمت أو لعبت رياضة', 3, ['small']),
        it('قرأت من كتاب', 4, ['mid']), it('تمرنت على هوايتي أو رياضتي', 4, ['mid']),
        it('قرأت كتاب ديني أو ثقافي', 5, ['teen']), it('تعلمت مهارة جديدة', 6, ['teen']), it('اشتغلت على مشروع السنة', 6, ['teen']),
      ] },
    ],
  },
  simple: {
    label: 'قالب بسيط',
    target: 150,
    desc: '٥ مساحات عامة تناسب أي عائلة، وبنود قليلة تبدأ فيها',
    values: ['🤝 نحترم بعض', '💎 الصدق', '🌱 نتعلم كل يوم'],
    categories: [
      { id: 'faith', name: 'عبادتي', icon: '🕌', items: [ini('مبادرة بعمل عبادي'), it('صليت في وقتي', 5), it('قرأت قرآن', 5)] },
      { id: 'study', name: 'دراستي', icon: '📚', items: [ini('مبادرة في دراستي'), it('حليت واجبي', 5), it('ذاكرت', 5)] },
      { id: 'manners', name: 'أخلاقي', icon: '🤝', items: [ini('مبادرة في التعامل مع الآخرين'), it('ساعدت أحد', 4), it('تكلمت بأدب', 3)] },
      { id: 'home', name: 'بيتي', icon: '🏠', items: [ini('مبادرة في شؤون المنزل'), it('رتبت غرفتي', 4), it('ساعدت في البيت', 4)] },
      { id: 'initiative', name: 'مبادراتي', icon: '💡', items: [ini('مبادرة بعمل خير'), it('سويت شيء حلو بدون ما أحد يطلب', 6)] },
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
  { id: 'small', label: 'صغار (أقل من ٨)' },
  { id: 'mid', label: 'وسط (٨ إلى ١٢)' },
  { id: 'teen', label: 'كبار (١٣ وفوق)' },
];
export const ageGroup = age => (!age ? null : age < 8 ? 'small' : age < 13 ? 'mid' : 'teen');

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
const DEFAULT_THEME = { small: 'jump', mid: 'cars', teen: 'marathon' };
export const themeFor = (id, group) => THEMES.find(t => t.id === id) || THEMES.find(t => t.id === DEFAULT_THEME[group]) || THEMES[3];
