import { isConfigured } from "./config.js";
import { cairoDate, longDate } from "./dates.js";
import { h, errorPanel, loading } from "./dom.js";
import { errorText } from "./errors.js";
import { createCard } from "./card.js";
import * as data from "./data.js";

const wirdBox = document.getElementById("wird");
const listBox = document.getElementById("challenges");
let shownDay;
let lastLoad = 0;

async function load() {
  const today = cairoDate();
  shownDay = today;
  lastLoad = Date.now();
  document.getElementById("today").textContent = longDate(today);
  if (!isConfigured) {
    wirdBox.replaceChildren(h("p", { className: "empty" }, "الموقع قيد التجهيز، ونلقاكم قريبًا."));
    listBox.replaceChildren();
    return;
  }
  wirdBox.replaceChildren(loading());
  listBox.replaceChildren();
  try {
    await data.connect();
    const items = await data.fetchActive(today);
    const card = item => createCard(item, {
      total: item.total, done: data.isDone(item.id), onComplete: data.complete
    });
    const wird = items.find(i => i.type === "wird");
    const challenges = items.filter(i => i.type === "challenge")
      .sort((a, b) => a.endDate.localeCompare(b.endDate) || a.id.localeCompare(b.id));
    wirdBox.replaceChildren(wird ? card(wird) : h("p", { className: "empty" }, "لم يُضف ورد اليوم بعد"));
    listBox.replaceChildren(...(challenges.length ? challenges.map(card)
      : [h("p", { className: "empty" }, "لا توجد تحديات أخرى الآن.")]));
  } catch (e) {
    console.error(e);
    wirdBox.replaceChildren(errorPanel(errorText(e), load));
  }
}

// عند العودة للصفحة: يوم جديد، أو مرّ وقت كافٍ لتحديث الأعداد
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (cairoDate() !== shownDay || Date.now() - lastLoad > 10 * 60e3) load();
});
load();
