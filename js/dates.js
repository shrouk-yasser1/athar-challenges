// كل التواريخ في الموقع بتوقيت القاهرة، وبصيغة YYYY-MM-DD
const cairo = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit"
});

export function cairoDate(date = new Date()) {
  const p = Object.fromEntries(cairo.formatToParts(date).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDays(day, n) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekday(day) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();   // 5 = الجمعة
}

export function daysBetween(start, end) {
  const days = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

// أول لحظة من اليوم في القاهرة، مع مراعاة التوقيت الصيفي (+3) والشتوي (+2)
export function cairoDayStart(day) {
  const midnightUtc = Date.parse(`${day}T00:00:00Z`);
  const summer = new Date(midnightUtc - 3 * 3600e3);
  return cairoDate(summer) === day ? summer : new Date(midnightUtc - 2 * 3600e3);
}

const format = options => {
  const f = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "UTC", ...options });
  return day => f.format(new Date(`${day}T12:00:00Z`));
};
export const longDate = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const shortDate = format({ day: "numeric", month: "long" });
export const weekdayName = format({ weekday: "long" });

export function periodText(item, today = cairoDate()) {
  if (item.type === "wird") return longDate(item.startDate);
  if (item.startDate === item.endDate) return `${longDate(item.startDate)} فقط`;
  const year = item.endDate.slice(0, 4) === today.slice(0, 4) ? "" : ` ${item.endDate.slice(0, 4)}`;
  return `من ${shortDate(item.startDate)} إلى ${shortDate(item.endDate)}${year}`;
}
