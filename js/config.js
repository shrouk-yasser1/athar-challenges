// إعدادات مشروع Supabase الخاص بالموقع.
// القيمتان كما تظهران في Supabase: زر Connect، أو Settings ← API Keys
// المفتاح المطلوب هو publishable (يبدأ بـ sb_publishable_). هذا المفتاح ليس سريًا.
// تنبيه: لا يوضع هنا أبدًا المفتاح السري الذي يبدأ بـ sb_secret_
export const supabaseUrl = "https://ciwspgondfjikfjsbcoe.supabase.co";
export const supabaseKey = "sb_publishable_dDg4Io0TWfYkF5v0UDxQrw_dIP2lMnO";

// البريد الداخلي لحساب الأدمن. ليس بريدًا حقيقيًا، وكلمة المرور لا تُكتب في أي ملف.
export const adminEmail = "athar-admin@example.com";

export const isConfigured = supabaseUrl.startsWith("https://");
