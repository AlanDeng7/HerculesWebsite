// Recently viewed products, on the home page, so a customer can get back to a
// design in one click. Kept in the browser only (localStorage); nothing is sent.

FabShop.recent = (function () {
  const $ = (id) => document.getElementById(id);
  const language = FabShop.language;
  const KEY = "fabshop-recent";
  const MOST = 4;

  function element(tag, properties = {}, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }

  function read() {
    try {
      const list = JSON.parse(localStorage.getItem(KEY));
      // "Something else" isn't a product to come back to
      return Array.isArray(list) ? list.filter((item) => item && item.key !== "other" && FabShop.catalog.byKey(item.key)) : [];
    } catch {
      return [];
    }
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage is off */ }
  }

  // key: the product (app/catalog.js). code: its design (app/design-code.js), if it has one.
  function remember(key, code) {
    if (key === "other") return;
    const list = read().filter((item) => item.key !== key);
    list.unshift({ key, code: code || "" });
    write(list.slice(0, MOST));
  }

  const codeFor = (key) => (read().find((item) => item.key === key) || {}).code || "";

  // What was written for a product without a 3D designer (kept by app/quote.js until the tab closes)
  function described(key) {
    try {
      const text = ((JSON.parse(sessionStorage.getItem("fabshop-request")) || {}).described || {})[key]?.text || "";
      return text.length > 40 ? `${text.slice(0, 38)}…` : text;
    } catch {
      return "";
    }
  }

  function show() {
    const items = read().map((item) => {
      const entry = FabShop.catalog.byKey(item.key);
      let name, line, href;
      if (entry.design) {
        const design = item.code && FabShop.designCode.decode(item.code);
        const template = FabShop.templates.find((one) => one.id === entry.design);
        name = language.pick(template.name);
        line = design ? FabShop.designCode.size(design.template, design.values) : "";
        href = `#design-${entry.design}`;
      } else {
        name = language.say(entry.one);
        line = described(entry.key);
        href = `#describe-${entry.key}`;
      }
      const link = element("a", { className: "recent-item", href },
        ...(entry.picture ? [element("img", { src: `assets/products/${entry.picture}`, alt: "" })] : []),
        element("span", {}, element("strong", { textContent: name }), ...(line ? [element("small", { textContent: line })] : [])));
      // Opens that exact design again
      if (item.code) link.addEventListener("click", () => FabShop.designer.load(item.code));
      return element("li", {}, link);
    });
    $("recent").hidden = items.length === 0;
    $("recent-list").replaceChildren(...items);
  }

  $("recent-clear").addEventListener("click", () => {
    write([]);
    show();
    $("product-search").focus();
  });
  document.addEventListener("fabshop:language", show);

  return { remember, codeFor, show };
})();
