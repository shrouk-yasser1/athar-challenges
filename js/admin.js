import { isConfigured } from "./config.js";
import { cairoDate, addDays, daysBetween, longDate, shortDate, weekdayName, periodText } from "./dates.js";
import { h, copyText, errorPanel, loading } from "./dom.js";
import { errorText } from "./errors.js";
import { createCard, itemUrl, totalText } from "./card.js";
import { suggestSeed } from "./seed.js";
import * as data from "./admin-data.js";

const app = document.getElementById("app");
const dialog = document.getElementById("dialog");
const signOutButton = document.getElementById("sign-out");
const MAX_DAYS = 180;
const BATCH = 20;
const MAX_FILES = 5;
const MAX_MB = 10;
const FILE_TYPES = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
};
const extension = name => name.split(".").pop().toLowerCase();
let state;   // { today, items: Map, earlier: عدد السابق المحمّل, more }

const button = (text, onclick, kind = "btn-quiet") =>
  h("button", { type: "button", className: `btn ${kind}`, onclick }, text);

function adminError(e) {
  if (e?.code === "23505") return "يوجد عنصر محفوظ بهذا التاريخ أو الرقم. يمكن تعديله من القائمة.";
  if (e?.code === "23514") return "قاعدة البيانات رفضت إحدى القيم. نرجو مراجعة العنوان والتواريخ والرابط.";
  if (e?.code === "42501") return "هذا الإجراء مسموح لحساب الإدارة فقط. نرجو التأكد من الحساب.";
  if (e?.code === "PGRST205" || e?.code === "PGRST202") return "قاعدة البيانات لم تُجهّز بعد. نرجو تشغيل ملف supabase.sql أولًا.";
  return errorText(e);
}

function ask(title, text, yes, no = "إلغاء") {
  return new Promise(resolve => {
    dialog.replaceChildren(
      h("h2", {}, title), h("p", {}, text),
      h("div", { className: "row" },
        button(yes, () => dialog.close("yes"), ""),
        no && button(no, () => dialog.close("no"))));
    dialog.returnValue = "";
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true });
    dialog.showModal();
  });
}

// ───────── الدخول ─────────
function showSignIn() {
  const status = h("p", { className: "message bad", role: "alert" });
  const password = h("input", { type: "password", dir: "ltr", autocomplete: "current-password", required: true });
  const show = h("button", {
    className: "link-btn", type: "button",
    onclick: () => {
      const hidden = password.type === "password";
      password.type = hidden ? "text" : "password";
      show.textContent = hidden ? "إخفاء كلمة المرور" : "إظهار كلمة المرور";
    }
  }, "إظهار كلمة المرور");
  const enter = h("button", { className: "btn", type: "submit" }, "دخول");
  const form = h("form", { className: "panel", noValidate: true },
    h("h1", {}, "دخول الأدمن"),
    h("p", {}, "هذه الصفحة للأدمن فقط، لإضافة الأوراد والتحديات."),
    field("كلمة المرور", password), show, status, enter);
  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (enter.disabled) return;
    if (!password.value) { status.textContent = "نرجو كتابة كلمة المرور."; return; }
    enter.disabled = true;
    status.textContent = "";
    try { await data.signIn(password.value); } catch (e) {
      status.textContent = e.code === "invalid_credentials" ? "كلمة المرور غير صحيحة." : adminError(e);
    }
    enter.disabled = false;
  });
  app.replaceChildren(form);
}

function showNotAdmin(user) {
  const status = h("p", { className: "message", role: "status" });
  const sql = `insert into private.admins (user_id) values ('${user.id}');`;
  app.replaceChildren(h("div", { className: "panel center" },
    h("h1", {}, "هذا الحساب ليس حساب الإدارة"),
    h("p", {}, "إن كنت من يدير الموقع، فهذا هو السطر المطلوب تشغيله مرة واحدة في Supabase داخل SQL Editor:"),
    h("code", { className: "uid", dir: "ltr" }, sql),
    button("نسخ السطر", async () => {
      status.textContent = await copyText(sql) ? "تم النسخ." : "تعذّر النسخ، ويمكن تحديده يدويًا.";
    }, ""), status,
    button("إعادة المحاولة بعد تشغيله", start)));
}

// ───────── القائمة ─────────
let currentUser;
async function start() {
  app.replaceChildren(loading());
  const today = cairoDate();
  try {
    if (!await data.isAdmin()) return showNotAdmin(currentUser);
    const [upcoming, earlier] = await Promise.all([data.fetchUpcoming(today), data.fetchEarlier(today, 0, BATCH)]);
    state = { today, items: new Map(), earlier: earlier.items.length, more: earlier.more };
    addToState([...upcoming, ...earlier.items]);
    showList();
  } catch (e) {
    console.error(e);
    app.replaceChildren(errorPanel(adminError(e), start));
  }
}

function addToState(items) {
  for (const item of items) state.items.set(item.id, item);
}

const firstFreeWirdDay = (from = state.today) => {
  let day = from;
  while (state.items.has(`wird-${day}`)) day = addDays(day, 1);
  return day;
};

function statusOf(item) {
  if (item.startDate > state.today) return "upcoming";
  return item.endDate < state.today ? "past" : "now";
}

function showList(note) {
  const all = [...state.items.values()];
  const group = (key, title, sort) => {
    const list = all.filter(i => statusOf(i) === key).sort(sort);
    return h("section", {},
      h("h2", {}, title),
      list.length ? h("ul", { className: "items" }, list.map(row)) : h("p", { className: "empty" }, "لا يوجد شيء هنا."),
      key === "past" && state.more && h("p", { className: "list-foot" }, button("عرض الأقدم", async ev => {
        ev.target.disabled = true;
        try {
          const page = await data.fetchEarlier(state.today, state.earlier, BATCH);
          state.earlier += page.items.length;
          state.more = page.more;
          addToState(page.items);
          showList();
        } catch (e) { ev.target.disabled = false; showList(adminError(e)); }
      })));
  };
  const asc = (a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id);
  const seedLeft = suggestSeed(state.today).items.some(i => !state.items.has(i.id));

  app.replaceChildren(...[
    note && h("p", { className: "flash", role: "status" }, note),
    h("section", {},
      h("h1", {}, "ورد الأيام القادمة"),
      h("p", { className: "lead" }, "الضغط على يوم فارغ يضيف ورده."),
      h("ul", { className: "week" }, Array.from({ length: 7 }, (_, n) => {
        const day = addDays(state.today, n);
        const wird = state.items.get(`wird-${day}`);
        const label = n === 0 ? "اليوم" : n === 1 ? "غدًا" : weekdayName(day);
        return h("li", {}, h("button", {
          type: "button", className: wird ? (wird.hidden ? "day is-hidden" : "day is-set") : "day",
          onclick: () => wird ? edit(wird) : showForm({ type: "wird", startDate: day })
        }, h("strong", {}, label), h("span", {}, shortDate(day)),
          h("span", { className: "day-title" }, wird ? (wird.hidden ? `مخفي: ${wird.title}` : wird.title) : "إضافة ورد")));
      }))),
    h("div", { className: "row" },
      button("إضافة ورد", () => showForm({ type: "wird", startDate: firstFreeWirdDay() }), ""),
      button("إضافة تحدٍّ", () => showForm({ type: "challenge", startDate: state.today, endDate: addDays(state.today, 6) }), ""),
      seedLeft && button("إضافة التحديات الأولى", showSeed)),
    group("now", "الظاهر اليوم", asc),
    group("upcoming", "القادم", asc),
    group("past", "السابق", (a, b) => asc(b, a))
  ].filter(Boolean));
  window.scrollTo(0, 0);
}

function row(item) {
  const { total } = item;
  return h("li", { className: item.hidden ? "is-hidden" : "" },
    h("p", { className: "period" },
      h("span", { className: "kind" }, item.type === "wird" ? "ورد" : "تحدٍّ"), periodText(item, state.today)),
    h("h3", {}, item.title, item.hidden && h("span", { className: "tag" }, "مخفي")),
    h("p", { className: "source" }, total ? totalText(total) : "لم يُتمّه أحد بعد"),
    h("div", { className: "row tight" },
      h("button", { className: "link-btn", type: "button", onclick: () => edit(item) }, "تعديل"),
      h("button", { className: "link-btn", type: "button", onclick: () => copy(item) }, "نسخ لتاريخ جديد"),
      h("button", { className: "link-btn", type: "button", onclick: () => toggleHidden(item) }, item.hidden ? "إظهار" : "إخفاء"),
      !item.hidden && item.startDate <= state.today &&
        h("a", { className: "link-btn", href: itemUrl(item.id), target: "_blank", rel: "noopener" }, "فتح في الموقع")));
}

async function edit(item) {
  try {
    const fresh = await data.fetchOne(item.id);
    const { total } = fresh;
    state.items.set(item.id, fresh);
    if (total > 0 && !await ask("تنبيه قبل التعديل",
      `${totalText(total)} بالفعل. التعديل سيغيّر ما يراه الجميع، لكنه لا يغيّر العدد. لو كان المحتوى مختلفًا تمامًا فالأفضل إضافة عنصر جديد.`,
      "متابعة التعديل")) return;
    showForm(fresh, { editing: true });
  } catch (e) { showList(adminError(e)); }
}

function copy(item) {
  const { type, title, details, text, link, source, video, files } = item;
  const length = daysBetween(item.startDate, item.endDate).length - 1;
  const startDate = type === "wird" ? firstFreeWirdDay() : state.today;
  showForm({ type, title, details, text, link, source, video, files, startDate, endDate: addDays(startDate, length) }, { copied: true });
}

async function toggleHidden(item) {
  const hide = !item.hidden;
  if (!await ask(hide ? "إخفاء من الموقع؟" : "إظهار في الموقع؟",
    hide ? `لن يرى الزوار «${item.title}». العدد يبقى محفوظًا، ويمكن إظهاره في أي وقت.`
         : `سيظهر «${item.title}» للزوار حسب تاريخه، بالعدد نفسه.`,
    hide ? "إخفاء" : "إظهار")) return;
  try {
    await data.setHidden(item.id, hide);
    item.hidden = hide;
    state.items.set(item.id, item);
    showList(hide ? "تم الإخفاء." : "تم الإظهار.");
  } catch (e) { showList(adminError(e)); }
}

// ───────── نموذج الإضافة والتعديل ─────────
function field(label, input, hint) {
  return h("label", { className: "field" }, h("span", {}, label), input, hint && h("small", {}, hint));
}

function showForm(item, { editing, copied } = {}) {
  const total = item.total || 0;
  const wird = item.type === "wird";
  const value = key => item[key] || "";
  const title = h("input", { value: value("title"), required: true, maxLength: 200, placeholder: wird ? "مثال: ورد القرآن" : "" });
  const details = h("textarea", { value: value("details"), rows: 3, maxLength: 3000, placeholder: wird ? "مثال: اسم السورة ومن آية كذا إلى آية كذا، أو الذكر وعدده" : "" });
  const text = h("textarea", { value: value("text"), rows: 4, maxLength: 10000, className: "sacred-input" });
  const link = h("input", { value: value("link"), type: "url", dir: "ltr", placeholder: "https://" });
  const source = h("input", { value: value("source"), maxLength: 500 });
  const video = h("input", { value: value("video"), type: "url", dir: "ltr", placeholder: "https://" });
  // المرفوع سابقًا: { name, path }، والجديد: { name, file } ويُرفع عند الحفظ
  let files = [...(item.files || [])];
  const fileList = h("ul", { className: "files" });
  const fileInput = h("input", { type: "file", multiple: true, accept: Object.keys(FILE_TYPES).map(x => `.${x}`).join(",") });
  const showFiles = () => fileList.replaceChildren(...files.map(f => h("li", {}, f.name, " ",
    h("button", { className: "link-btn", type: "button", onclick: () => { files = files.filter(x => x !== f); showFiles(); } }, "إزالة"))));
  showFiles();
  fileInput.addEventListener("change", () => {
    status.textContent = "";
    for (const file of fileInput.files) {
      if (!FILE_TYPES[extension(file.name)]) status.textContent = `نوع الملف «${file.name}» غير مدعوم. المتاح: PDF وWord وPowerPoint وExcel والصور.`;
      else if (file.size > MAX_MB * 1024 * 1024) status.textContent = `الملف «${file.name}» أكبر من ${MAX_MB} ميجابايت.`;
      else if (files.length >= MAX_FILES) status.textContent = `أقصى عدد هو ${MAX_FILES} ملفات.`;
      else files.push({ name: file.name, file: new File([file], file.name, { type: FILE_TYPES[extension(file.name)] }) });
    }
    fileInput.value = "";
    showFiles();
  });
  const startDate = h("input", { value: value("startDate"), type: "date", required: true, disabled: editing && wird });
  const endDate = h("input", { value: value("endDate"), type: "date", required: true });
  const status = h("p", { className: "message bad", role: "alert" });
  const previewBox = h("div", { className: "preview" });
  const save = h("button", { className: "btn", type: "submit" }, editing ? "حفظ التعديل" : "حفظ");

  const read = () => ({
    ...item, title: title.value.trim(), details: details.value.trim(), text: text.value.trim(),
    link: link.value.trim(), source: source.value.trim(),
    video: video.value.trim(), files, hidden: item.hidden || false,
    startDate: startDate.value, endDate: wird ? startDate.value : endDate.value
  });
  const problem = d => {
    if (!d.title) return "العنوان مطلوب.";
    if (!d.startDate || !d.endDate) return "التاريخ مطلوب.";
    if (d.endDate < d.startDate) return "تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو في اليوم نفسه.";
    if (daysBetween(d.startDate, d.endDate).length > MAX_DAYS) return `أطول مدة للتحدي هي ${MAX_DAYS} يومًا.`;
    for (const [name, url] of [["الرابط", d.link], ["رابط الفيديو", d.video]])
      if (url && !/^https:\/\/[^\s]+\.[^\s]+$/.test(url)) return `${name} يجب أن يبدأ بـ https://`;
    return "";
  };

  const form = h("form", { noValidate: true, className: "panel" },
    h("h1", {}, editing ? "تعديل" : wird ? "ورد جديد" : "تحدٍّ جديد"),
    copied && h("p", { className: "source" }, "نسخة جديدة بعدّاد جديد يبدأ من الصفر."),
    editing && total > 0 && h("p", { className: "source" }, `${totalText(total)}. العدد لن يتغير بالتعديل.`),
    wird
      ? field("تاريخ الورد", startDate, editing ? "تاريخ الورد ثابت. لتاريخ آخر نستخدم «نسخ لتاريخ جديد»." : "يظهر تلقائيًا في هذا اليوم بتوقيت القاهرة.")
      : h("div", { className: "two" }, field("أول يوم", startDate), field("آخر يوم (محسوب كاملًا)", endDate)),
    field("العنوان", title),
    field("التفاصيل", details),
    field("نص (اختياري)", text, "يظهر بخط Amiri. نرجو نسخه من مصدر موثوق ومراجعته."),
    field("رابط (اختياري)", link),
    field("لينك فيديو (اختياري)", video, "فيديو YouTube يعمل داخل الموقع، وأي فيديو آخر يُفتح في موقعه."),
    field("مستندات (اختياري)", fileInput, `PDF أو Word أو PowerPoint أو Excel أو صور. حتى ${MAX_FILES} ملفات، وكل ملف حتى ${MAX_MB} ميجابايت.`),
    fileList,
    field("المصدر (اختياري)", source),
    status,
    h("div", { className: "row" }, save,
      button("معاينة", () => {
        const d = read();
        status.textContent = problem(d);
        if (status.textContent) return;
        previewBox.replaceChildren(h("h2", {}, "هكذا سيظهر للزوار"),
          createCard(d, { preview: true, total }));
        previewBox.scrollIntoView({ behavior: "smooth" });
      }),
      button("إلغاء", () => showList())),
    previewBox);

  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    const d = read();
    status.textContent = problem(d);
    if (status.textContent || save.disabled) return;
    save.disabled = true;
    save.textContent = files.some(f => f.file) ? "جارٍ رفع الملفات…" : "جارٍ الحفظ…";
    try {
      // كل ملف يُرفع يأخذ مساره فورًا، فلا يُرفع مرتين لو أُعيدت المحاولة
      for (const [i, f] of files.entries()) if (f.file) files[i] = await data.uploadFile(f.file);
      d.files = files;
      if (editing) {
        // ربما أتمّه أحد أثناء الكتابة
        const now = (await data.fetchOne(d.id)).total;
        if (now > 0 && !total && !await ask("تنبيه قبل الحفظ",
          `${totalText(now)} أثناء التعديل. الحفظ سيغيّر ما يراه الجميع، والعدد لن يتغير.`, "حفظ")) return;
        await data.updateItem(d);
        d.total = now;
      } else {
        d.id = wird ? `wird-${d.startDate}` : await data.nextChallengeId();
        await data.createItem(d);
        d.total = 0;
      }
      state.items.set(d.id, d);
      showList(d.startDate > state.today ? `تم الحفظ. يظهر تلقائيًا ${longDate(d.startDate)}.` : "تم الحفظ.");
    } catch (e) {
      console.error(e);
      status.textContent = adminError(e);
    } finally {
      save.disabled = false;
      save.textContent = editing ? "حفظ التعديل" : "حفظ";
    }
  });
  app.replaceChildren(form);
  window.scrollTo(0, 0);
  title.focus({ preventScroll: true });
}

// ───────── التحديات الأولى ─────────
function showSeed() {
  const { moved, items } = suggestSeed(state.today);
  const left = items.filter(i => !state.items.has(i.id));
  const status = h("p", { className: "message bad", role: "alert" });
  const rows = left.map(item => ({
    item,
    start: h("input", { type: "date", value: item.startDate, required: true }),
    end: h("input", { type: "date", value: item.endDate, required: true }),
    link: h("input", { type: "url", dir: "ltr", value: item.link, placeholder: "https://" })
  }));
  const add = button("إضافة الكل", async () => {
    const ready = rows.map(r => ({ ...r.item, startDate: r.start.value, endDate: r.end.value, link: r.link.value.trim() }));
    const bad = ready.find(d => !d.startDate || !d.endDate || d.endDate < d.startDate ||
      daysBetween(d.startDate, d.endDate).length > MAX_DAYS || (d.link && !d.link.startsWith("https://")));
    if (bad) { status.textContent = `نرجو مراجعة التاريخ والرابط في «${bad.title}».`; return; }
    add.disabled = true;
    status.textContent = "";
    try {
      for (const d of ready) {
        if (state.items.has(d.id)) continue;
        try { await data.createItem(d); } catch (e) { if (e.code !== "23505") throw e; }
        state.items.set(d.id, { ...d, total: 0 });
      }
      showList("تمت إضافة التحديات الأولى.");
    } catch (e) {
      console.error(e);
      status.textContent = adminError(e);
      add.disabled = false;
    }
  }, "");
  app.replaceChildren(h("div", { className: "panel" },
    h("h1", {}, "التحديات الأولى"),
    h("p", {}, moved
      ? "مرّ موعد 27 ديسمبر 2026، فهذه تواريخ مقترحة تبدأ من اليوم، وسورة الكهف يوم الجمعة. يمكن تغييرها قبل الإضافة."
      : "هذه التواريخ كما في الخطة الأصلية. يمكن تغييرها قبل الإضافة."),
    rows.map(r => h("fieldset", {}, h("legend", {}, r.item.title),
      h("p", { className: "source" }, r.item.details),
      h("div", { className: "two" }, field("أول يوم", r.start), field("آخر يوم", r.end)),
      field("رابط (اختياري)", r.link))),
    status,
    h("div", { className: "row" }, add, button("إلغاء", () => showList()))));
  window.scrollTo(0, 0);
}

// ───────── البداية ─────────
async function boot() {
  if (!isConfigured) {
    app.replaceChildren(h("p", { className: "empty" }, "لم تُضف إعدادات Supabase بعد في الملف js/config.js"));
    return;
  }
  app.replaceChildren(loading());
  try {
    await data.connect();
  } catch (e) {
    app.replaceChildren(errorPanel(errorText(e), boot));
    return;
  }
  signOutButton.addEventListener("click", () => data.leave());
  data.onUser(user => {
    if (currentUser !== undefined && currentUser?.id === user?.id) return;   // تجديد الجلسة فقط
    currentUser = user;
    signOutButton.hidden = !user;
    if (user) start(); else showSignIn();
  });
}
boot();
