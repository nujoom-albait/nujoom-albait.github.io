#!/usr/bin/env bash
# تشغيل الإشعارات: انسخ هالأمر في Cloud Shell واضغط Enter
set -e
PROJECT=nujoom-albait-5f152
cd "$(dirname "$0")"
echo "⭐ نجهز إشعارات نجوم البيت…"
gcloud config set project "$PROJECT" >/dev/null 2>&1 || true
LOC=$(gcloud firestore databases describe --database='(default)' --format='value(locationId)' 2>/dev/null || echo nam5)
case "$LOC" in
  nam5|"") REGION=us-central1 ;;
  eur3) REGION=europe-west1 ;;
  *) REGION="$LOC" ;;
esac
echo "📍 مكان قاعدة البيانات: $LOC ← المنطقة: $REGION"
echo "NJ_REGION=$REGION" > .env
npm install --no-audit --no-fund --loglevel=error
cd ..
FB="npx -y firebase-tools@latest"
if ! $FB projects:list --non-interactive >/dev/null 2>&1; then
  echo "🔑 سجّل دخول بحساب قوقل اللي فيه مشروع Firebase: افتح الرابط اللي بيطلع، وافق، وانسخ الكود وألصقه هنا"
  $FB login --no-localhost
fi
for i in 1 2 3; do
  if $FB deploy --only functions --project "$PROJECT" --force --non-interactive; then
    echo ""; echo "✅ تم! الإشعارات شغالة. ارجع لنجوم البيت وفعّلها من الإعدادات."; exit 0
  fi
  echo "⏳ أول مرة أحيانًا تحتاج دقيقة عشان تجهز الصلاحيات… نعيد المحاولة"; sleep 60
done
echo "❌ ما ضبط. صوّر الشاشة وأرسلها."; exit 1
