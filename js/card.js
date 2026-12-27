// بطاقة الورد أو التحدي، مشتركة بين كل الصفحات والمعاينة
import { h, copyText } from "./dom.js";
import { periodText } from "./dates.js";
import { errorText } from "./errors.js";
import { fileUrl } from "./backend.js";

const CHEERS = [
  "أحسنت! خطوة صغيرة وأثر يبقى.",
  "تم التسجيل. بارك الله فيك.",
  "جميل! شكرًا لمشاركتك في هذا الأثر.",
  "أحسنت! نراك في التحدي القادم."
];

export function totalText(total) {
  if (total === 0) return "لم يُتمّه أحد بعد، والبداية معك";
  if (total === 1) return "شخص واحد أتمّ التحدي";
  if (total === 2) return "شخصان أتمّا التحدي";
  return `${total.toLocaleString("en-US")} أتمّوا التحدي`;
}

export const itemUrl = id => new URL(`item.html?id=${encodeURIComponent(id)}`, location.href).href;

function linkLabel(link) {
  try {
    const host = new URL(link).hostname.replace(/^www\./, "");
    return host === "quran.com" ? "القراءة على quran.com" : `فتح الرابط (${host})`;
  } catch { return "فتح الرابط"; }
}

const youtubeId = url =>
  url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/)?.[1];

// فيديو YouTube يُحمّل داخل الصفحة بعد الضغط فقط، وغيره يُفتح في موقعه
function videoBlock(url) {
  const id = youtubeId(url);
  if (!id) return h("a", { className: "source-link", href: url, target: "_blank", rel: "noopener" }, "مشاهدة الفيديو");
  const box = h("div", {}, h("button", {
    className: "btn btn-quiet btn-video", type: "button",
    onclick: () => box.replaceChildren(h("iframe", {
      className: "video", title: "فيديو", allowFullscreen: true,
      allow: "encrypted-media; picture-in-picture; fullscreen",
      referrerPolicy: "strict-origin-when-cross-origin",
      src: `https://www.youtube-nocookie.com/embed/${id}`
    }))
  }, "مشاهدة الفيديو"));
  return box;
}

// options: { total, done, past, preview, single, onComplete(id) }
export function createCard(item, options = {}) {
  const { past, preview, single } = options;
  let done = options.done;
  let busy = false;

  const counter = h("p", { className: "counter" });
  const message = h("p", { className: "message", role: "status" });
  const button = h("button", { className: "btn btn-done", type: "button" });

  const showTotal = total => { counter.textContent = totalText(total); };
  const showMessage = (text, kind) => {
    message.textContent = text;
    message.className = `message ${kind || ""}`;
  };
  const showButton = () => {
    button.disabled = busy;
    button.classList.toggle("is-done", Boolean(done) && !busy);
    button.textContent = busy ? "جارٍ الحفظ…" : done ? "أتممت هذا التحدي" : "تم";
  };

  button.addEventListener("click", async () => {
    if (busy) return;
    if (preview) return showMessage("هذه معاينة فقط، ولا يُسجَّل فيها شيء.");
    if (done) return showMessage("يمكنك تكراره لنفسك كما تحب. العدّاد يحسب كل شخص مرة واحدة فقط.");
    busy = true;
    showMessage("");
    showButton();
    try {
      const result = await options.onComplete(item.id);
      done = true;
      showTotal(result.total);
      showMessage(result.counted
        ? CHEERS[Math.floor(Math.random() * CHEERS.length)]
        : "سبق تسجيل إتمامك لهذا التحدي، والعدّاد يحسب كل شخص مرة واحدة فقط.", "ok");
    } catch (e) {
      showMessage(errorText(e), "bad");
    }
    busy = false;
    showButton();
  });

  const url = itemUrl(item.id || "");
  const copy = h("button", {
    className: "share", type: "button",
    onclick: async () => {
      if (preview) return showMessage("هذه معاينة فقط.");
      showMessage(await copyText(url) ? "تم نسخ الرابط." : `تعذّر النسخ. الرابط: ${url}`);
    }
  }, "نسخ الرابط");
  const whatsapp = h("a", {
    className: "share", target: "_blank", rel: "noopener",
    href: preview ? null : `https://wa.me/?text=${encodeURIComponent(`${item.title}\n${url}`)}`
  }, "مشاركة عبر واتساب");
  const heading = single ? "h1" : "h3";
  showTotal(options.total);
  showButton();

  return h("article", { className: `card ${item.type === "wird" ? "card-wird" : ""}` },
    h("p", { className: "period" },
      (single || past) && h("span", { className: "kind" }, item.type === "wird" ? "ورد" : "تحدٍّ"),
      periodText(item)),
    h(heading, { className: "card-title" },
      single || preview ? item.title : h("a", { href: url }, item.title)),
    item.details && h("p", { className: "details" }, item.details),
    item.text && h("p", { className: "sacred" }, item.text),
    item.link && h("a", { className: "source-link", href: item.link, target: "_blank", rel: "noopener" }, linkLabel(item.link)),
    item.video && videoBlock(item.video),
    item.files?.length > 0 && h("ul", { className: "files" }, item.files.map(f => h("li", {},
      f.path ? h("a", { href: fileUrl(f.path), target: "_blank", rel: "noopener" }, f.name) : f.name))),
    item.source && h("p", { className: "source" }, `المصدر: ${item.source}`),
    past && h("p", { className: "still-open" }, "انتهت مدته، وما زال بإمكانك إتمامه."),
    h("div", { className: "actions" }, button, counter),
    message,
    h("div", { className: "shares" }, whatsapp, copy));
}
