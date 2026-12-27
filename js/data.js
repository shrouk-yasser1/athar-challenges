// قراءة بيانات الموقع وتسجيل الإتمام (صفحات الزوار)
import { makeClient, run, toItem, COLUMNS } from "./backend.js";

let db;
export async function connect() {
  db ??= await makeClient({ storageKey: "athar-visitor", detectSessionInUrl: false });
}
const items = () => db.from("items").select(COLUMNS).eq("hidden", false);

export async function fetchActive(today) {
  return (await run(items().lte("start_date", today).gte("end_date", today).limit(50))).map(toItem);
}

// البحث يتم في قاعدة البيانات، فيشمل كل التحديات السابقة وليس المعروض منها فقط
export async function fetchPast(today, search, offset, size) {
  let q = items().lt("end_date", today);
  for (const word of search.split(/\s+/).filter(Boolean).slice(0, 6))
    q = q.like("search_text", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  const rows = await run(q.order("end_date", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + size));
  return { items: rows.slice(0, size).map(toItem), more: rows.length > size };
}

export async function fetchItem(id) {
  const row = await run(items().eq("id", id).maybeSingle());
  return row && toItem(row);
}

// ───────── ما أتمّه هذا المتصفح (للعرض فقط، والحماية الفعلية في قاعدة البيانات) ─────────
const KEY = "athar-done";
let memory = { uid: null, ids: [] };
function readDone() {
  try { return JSON.parse(localStorage.getItem(KEY)) || memory; } catch { return memory; }
}
export const isDone = id => readDone().ids.includes(id);

function rememberDone(uid, id) {
  const saved = readDone();
  const ids = saved.uid === uid ? saved.ids : [];
  if (!ids.includes(id)) ids.push(id);
  memory = { uid, ids };
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* التخزين مقفول */ }
}

// الجلسة المجهولة لا تُنشأ إلا عند أول ضغطة على «تم»
let signingIn;
async function visitor() {
  const { session } = await run(db.auth.getSession());
  if (session) return session.user;
  signingIn ??= run(db.auth.signInAnonymously()).finally(() => { signingIn = null; });
  return (await signingIn).user;
}

function timeout(ms) {
  return new Promise((_, reject) =>
    setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "app/timeout" })), ms));
}

// يعيد { counted, total }. لا يعود بنجاح إلا بعد تأكيد الحفظ من الخادم.
export async function complete(id) {
  const save = async () => {
    const user = await visitor();
    const result = await run(db.rpc("complete_item", { p_item_id: id }));
    rememberDone(user.id, id);
    return result;
  };
  return Promise.race([save(), timeout(20000)]);
}
