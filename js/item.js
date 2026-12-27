import { isConfigured } from "./config.js";
import { cairoDate } from "./dates.js";
import { h, errorPanel, loading } from "./dom.js";
import { errorText } from "./errors.js";
import { createCard } from "./card.js";
import * as data from "./data.js";

const box = document.getElementById("item");
const id = new URLSearchParams(location.search).get("id") || "";

async function load() {
  if (!isConfigured) return box.replaceChildren(h("p", { className: "empty" }, "الموقع قيد التجهيز، ونلقاكم قريبًا."));
  box.replaceChildren(loading());
  try {
    await data.connect();
    const today = cairoDate();
    const item = /^(c\d{3,}|wird-\d{4}-\d{2}-\d{2})$/.test(id) ? await data.fetchItem(id) : null;
    if (!item || item.startDate > today)
      return box.replaceChildren(h("p", { className: "empty" }, "هذا التحدي غير متاح، أو لم يبدأ موعده بعد."));
    document.title = `${item.title} | أثر`;
    box.replaceChildren(createCard(item, {
      single: true, past: item.endDate < today,
      total: item.total, done: data.isDone(id), onComplete: data.complete
    }));
  } catch (e) {
    console.error(e);
    box.replaceChildren(errorPanel(errorText(e), load));
  }
}
load();
