# تجهيز قاعدة البيانات (Firebase) — مرة وحدة، تقريبًا ١٠ دقايق

كل شيء مجاني، وتسويه من حساب Google حقك.

## ١. أنشئ المشروع
1. افتح https://console.firebase.google.com وادخل بحساب Google.
2. اضغط **Create a project** (أو Add project).
3. الاسم: `nujoom-albait` → Continue.
4. طفّ **Google Analytics** (ما نحتاجه) → **Create project**.

## ٢. فعّل طرق الدخول (المجهول + Google)
1. من القائمة الجانبية: **Build ← Authentication ← Get started**.
2. تبويب **Sign-in method** ← اختار **Anonymous** ← فعّل **Enable** ← **Save**.
3. بنفس الصفحة اضغط **Add new provider** ← اختار **Google** ← فعّل **Enable** ← اختار إيميلك في خانة **Support email** ← **Save**. (هذا عشان الوالدين يدخلون بحساب Google)
3. تبويب **Settings ← Authorized domains ← Add domain** واكتب: `nujoom-albait.github.io`

## ٣. أنشئ قاعدة البيانات
1. **Build ← Firestore Database ← Create database**.
2. المكان (Location): اختار الأقرب لك، مثل `me-central2 (Dammam)` ← Next.
3. اختار **Production mode** ← Create.
4. افتح تبويب **Rules**، امسح اللي فيه، والصق محتوى ملف `firestore.rules` (موجود في مجلد المشروع) ← **Publish**.

## ٤. انسخ الإعدادات وأرسلها لي
1. اضغط ⚙️ بجانب **Project Overview ← Project settings**.
2. تحت **Your apps** اضغط أيقونة الويب `</>`.
3. الاسم: `nujoom` ← **Register app** (لا تفعّل Hosting).
4. بيطلع لك كود فيه `const firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ... }`
5. انسخ الجزء اللي بين القوسين `{ }` وأرسله لي في المحادثة.

> هذي الإعدادات مو سرية (كل موقع يستخدم Firebase يعرضها)، والحماية الحقيقية في القواعد اللي لصقتها بالخطوة ٣.
