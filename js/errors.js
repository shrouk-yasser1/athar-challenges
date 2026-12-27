// رسائل واضحة بالعربية بدل الرسائل التقنية
export function errorText(e) {
  const { code = "", status, message = "" } = e || {};
  if (/exceeded the maximum allowed size/i.test(message)) return "الملف أكبر من الحد المسموح.";
  if (status === 402 || /quota|exceed.*(limit|usage)/i.test(message))
    return "وصل الموقع إلى حد الاستخدام المجاني. نرجو المحاولة لاحقًا.";
  if (status === 429 || /rate_limit/.test(code))
    return "المحاولات كثيرة الآن من هذه الشبكة. نرجو المحاولة بعد قليل.";
  if (code === "app/timeout")
    return "الاتصال بطيء ولم نتأكد من الحفظ. يمكن الضغط مرة أخرى بأمان، فلن يُحسب الإتمام مرتين.";
  if (navigator.onLine === false || e instanceof TypeError || status === 0 ||
      /failed to fetch|networkerror|load failed|fetch/i.test(message))
    return "تعذّر الاتصال بالموقع. نرجو التأكد من الإنترنت ثم المحاولة مرة أخرى.";
  if (/item_not_open/.test(message) || code === "42501")
    return "هذا العنصر غير متاح الآن. نرجو تحديث الصفحة.";
  return "حدث خطأ غير متوقع. نرجو المحاولة مرة أخرى.";
}
