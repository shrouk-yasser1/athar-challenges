// إنشاء عناصر الصفحة. النصوص تُضاف كنص عادي دائمًا، فلا يُنفَّذ أي كود داخلها.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key in el && key !== "list" && key !== "form") el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter(c => c != null && c !== false));
  return el;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = h("textarea", { value: text, className: "sr-only" });
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function errorPanel(text, retry) {
  return h("div", { className: "notice", role: "alert" },
    h("p", {}, text),
    h("button", { className: "btn btn-quiet", type: "button", onclick: retry }, "إعادة المحاولة"));
}

export const loading = () => h("p", { className: "loading", role: "status" }, "جارٍ التحميل…");
