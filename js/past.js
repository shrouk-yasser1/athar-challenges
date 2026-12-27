import { isConfigured } from "./config.js";
import { cairoDate } from "./dates.js";
import { h, errorPanel, loading } from "./dom.js";
import { errorText } from "./errors.js";
import { createCard } from "./card.js";
import * as data from "./data.js";

const BATCH = 10;
const list = document.getElementById("list");
const foot = document.getElementById("foot");
const search = document.getElementById("search");
let shown = 0;
let request = 0;

// توحيد الحروف وحذف التشكيل، بنفس طريقة قاعدة البيانات
const normalize = text => text.toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").trim();

async function load(reset) {
  const mine = ++request;   // تُهمل نتيجة أي بحث أقدم وصلت متأخرة
  const words = normalize(search.value);
  if (reset) shown = 0;
  foot.replaceChildren(loading());
  try {
    await data.connect();
    const page = await data.fetchPast(cairoDate(), words, shown, BATCH);
    if (mine !== request) return;
    if (reset) list.replaceChildren();
    shown += page.items.length;
    list.append(...page.items.map(item => createCard(item, {
      past: true, total: item.total, done: data.isDone(item.id), onComplete: data.complete
    })));
    if (!shown) list.append(h("p", { className: "empty" }, words ? "لا توجد نتيجة بهذا البحث." : "لا توجد تحديات سابقة بعد."));
    foot.replaceChildren(...(page.more
      ? [h("button", { className: "btn btn-quiet", type: "button", onclick: () => load(false) }, "عرض المزيد")] : []));
  } catch (e) {
    if (mine !== request) return;
    console.error(e);
    foot.replaceChildren(errorPanel(errorText(e), () => load(reset)));
  }
}

let typing;
search.addEventListener("input", () => {
  clearTimeout(typing);
  typing = setTimeout(() => load(true), 400);
});
if (isConfigured) load(true);
else list.replaceChildren(h("p", { className: "empty" }, "الموقع قيد التجهيز، ونلقاكم قريبًا."));
