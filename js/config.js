// إعدادات مشروع Supabase الخاص بالموقع.
// القيمتان كما تظهران في Supabase: زر Connect، أو Settings ← API Keys
// المفتاح المطلوب هو publishable (يبدأ بـ sb_publishable_). هذا المفتاح ليس سريًا.
// تنبيه: لا يوضع هنا أبدًا المفتاح السري الذي يبدأ بـ sb_secret_
export const supabaseUrl = "https://ciwspgondfjikfjsbcoe.supabase.co";
export const supabaseKey = "sb_publishable_dDg4Io0TWfYkF5v0UDxQrw_dIP2lMnO";

export const isConfigured = supabaseUrl.startsWith("https://");
