// التحديات الأولى. تُضاف من صفحة الإدارة بعد مراجعة تواريخها.
import { addDays, weekday } from "./dates.js";

const LAUNCH = "2026-12-27";

// رابط أذكار الصباح يبقى فارغًا حتى يُعتمد مصدره
const SEED = [
  { id: "c001", title: "قراءة سورة الملك", details: "اقرأ سورة الملك كاملة", link: "https://quran.com/67", from: 0, to: 6 },
  { id: "c002", title: "100 استغفار", details: "استغفر الله 100 مرة", link: "", from: 0, to: 6 },
  { id: "c003", title: "أذكار الصباح", details: "اقرأ أذكار الصباح", link: "", from: 0, to: 6 },
  { id: "c004", title: "قراءة سورة الكهف", details: "اقرأ سورة الكهف كاملة", link: "https://quran.com/18", friday: true },
  { id: "c005", title: "الصلاة على النبي ﷺ", details: "صلِّ على النبي ﷺ 100 مرة", link: "", from: 7, to: 13 },
  { id: "c006", title: "صدقة ولو بسيطة", details: "تصدّق بأي شيء تقدر عليه", link: "", from: 7, to: 13 }
];

// حتى 27 ديسمبر 2026 تُستخدم التواريخ الأصلية، وبعده تُقترح تواريخ تبدأ من اليوم
export function suggestSeed(today) {
  const moved = today > LAUNCH;
  const base = moved ? today : LAUNCH;
  const friday = addDays(base, (5 - weekday(base) + 7) % 7);
  return {
    moved,
    items: SEED.map(({ id, title, details, link, from, to, friday: onFriday }) => ({
      id, type: "challenge", title, details, link, text: "", source: "", hidden: false,
      startDate: onFriday ? friday : addDays(base, from),
      endDate: onFriday ? friday : addDays(base, to)
    }))
  };
}
