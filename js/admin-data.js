// بيانات صفحة الإدارة. جلسة الإدارة محفوظة باسم مستقل، فتسجيل الدخول هنا
// لا يغيّر جلسة الزائر المجهولة في المتصفح نفسه.
import { makeClient, run, toItem, COLUMNS } from "./backend.js";
import { adminEmail } from "./config.js";

let db;
export async function connect() {
  db ??= await makeClient({ storageKey: "athar-admin", detectSessionInUrl: false });
}
const items = () => db.from("items").select(COLUMNS);

// setTimeout: لا يجوز استدعاء قاعدة البيانات من داخل إشعار الجلسة مباشرة
export const onUser = callback => db.auth.onAuthStateChange((event, session) =>
  setTimeout(() => callback(session?.user ?? null), 0));
export const signIn = password => run(db.auth.signInWithPassword({ email: adminEmail, password }));
export const leave = () => db.auth.signOut({ scope: "local" });
export const isAdmin = () => run(db.rpc("is_admin"));

export async function fetchUpcoming(today) {
  return (await run(items().gte("start_date", today).order("start_date").order("id").limit(200))).map(toItem);
}

export async function fetchEarlier(today, offset, size) {
  const rows = await run(items().lt("start_date", today)
    .order("start_date", { ascending: false }).order("id", { ascending: false }).range(offset, offset + size));
  return { items: rows.slice(0, size).map(toItem), more: rows.length > size };
}

export async function fetchOne(id) {
  return toItem(await run(items().eq("id", id).single()));
}

// الأرقام من c001 إلى c006 محجوزة للتحديات الأولى
export async function nextChallengeId() {
  const rows = await run(db.from("items").select("id").eq("type", "challenge")
    .order("id", { ascending: false }).limit(1));
  const last = Math.max(6, Number(rows[0]?.id.slice(1)) || 0);
  return `c${String(last + 1).padStart(3, "0")}`;
}

const toRow = item => ({
  title: item.title, details: item.details, body: item.text, link: item.link, source: item.source,
  video: item.video || "", files: item.files || [],
  start_date: item.startDate, end_date: item.endDate, hidden: item.hidden
});

// إضافة فقط: قاعدة البيانات ترفض استبدال عنصر موجود
export const createItem = item => run(db.from("items").insert({ id: item.id, type: item.type, ...toRow(item) }));

// single() يجعل التعديل المرفوض خطأً واضحًا بدل نجاح صامت. والعدّاد في جدول منفصل لا يتأثر.
export const updateItem = item => run(db.from("items").update(toRow(item)).eq("id", item.id).select("id").single());
export const setHidden = (id, hidden) => run(db.from("items").update({ hidden }).eq("id", id).select("id").single());

// يرفع مستندًا ويعيد { name, path }. المسار عشوائي، فلا يمكن تخمين رابط مستند لم يُنشر بعد.
export async function uploadFile(file) {
  const path = `${crypto.randomUUID()}.${file.name.split(".").pop().toLowerCase()}`;
  await run(db.storage.from("attachments").upload(path, file, { cacheControl: "31536000", contentType: file.type }));
  return { name: file.name.slice(-200), path };
}
