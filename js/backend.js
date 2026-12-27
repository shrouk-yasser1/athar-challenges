// الاتصال بقاعدة بيانات Supabase، مشترك بين صفحات الزوار والإدارة
import { supabaseUrl, supabaseKey } from "./config.js";

let library;
export function loadLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("./vendor/supabase-2.121.0.js", import.meta.url).href;
    script.onload = () => resolve(window.supabase);
    script.onerror = () => { library = null; reject(new TypeError("library")); };
    document.head.append(script);
  });
  return library;
}

export async function makeClient(auth) {
  const { createClient } = await loadLibrary();
  return createClient(supabaseUrl, supabaseKey, { auth });
}

export async function run(request) {
  const { data, error, status } = await request;
  if (error) throw Object.assign(new Error(error.message), { code: error.code, status: error.status ?? status });
  return data;
}

export const COLUMNS = "id,type,title,details,body,link,source,video,files,start_date,end_date,hidden,counters(total)";

export const toItem = r => ({
  id: r.id, type: r.type, title: r.title, details: r.details, text: r.body, link: r.link,
  source: r.source, video: r.video, files: r.files, startDate: r.start_date, endDate: r.end_date, hidden: r.hidden,
  total: r.counters?.total ?? 0
});

export const fileUrl = path => `${supabaseUrl}/storage/v1/object/public/attachments/${path}`;
