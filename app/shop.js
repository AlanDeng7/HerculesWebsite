// The shop's design page (shop.html): opens the design in the web address,
// shows it in 3D with its sizes, and makes a printable drawing of it.

(function () {
  const $ = (id) => document.getElementById(id);
  const inches = FabShop.formatInches;

  const design = FabShop.designCode.decode(location.search.slice(1));
  // How many the customer asked for (1 if the link doesn't say), for the drawing's QTY box
  const asked = parseInt(new URLSearchParams(location.search).get("qty"), 10);
  const qty = asked >= 1 && asked <= 999 ? asked : 1;
  if (!design) {
    $("problem").textContent = "This link has no design in it. Open it again from the quote-requests sheet; if it still fails, the link may have been cut short when it was copied.";
    $("problem").hidden = false;
    $("model-panel").hidden = true;
    document.querySelector(".shop-tabs").hidden = true;
    return;
  }
  const { template } = design;
  let values = design.values; // the design as last drawn; the boxes may hold changes not yet drawn
  const name = template.name.en;
  document.title = `${name} | Customer design | Hercules Stainless Steel`;
  $("product-name").textContent = name;

  // ---- The settings, one per row, to change ----

  const allItems = [...template.fields, ...(template.choices || []), ...template.options];
  const listOf = (choice, current) => (typeof choice.list === "function" ? choice.list(current) : choice.list);
  const entryText = (entry) => (entry.inches ? inches(entry.value) : entry.label.en);

  // Every setting, each followed by the ones that belong to it (such as a backsplash's height).
  function ordered(items = allItems.filter((item) => !item.under)) {
    return items.flatMap((item) => [item, ...ordered(allItems.filter((other) => other.under === item.id))]);
  }
  // A setting that does nothing right now, such as a backsplash height with no backsplash.
  function unused(item, current) {
    if (item.needs && !current[item.needs]) return true;
    const parent = allItems.find((other) => other.id === item.under);
    if (!parent) return false;
    return ("min" in parent || "list" in parent ? false : !current[parent.id]) || unused(parent, current);
  }

  // Sizes can be typed as 36, 36.5, 36 1/2 or 1/2, with or without the " mark.
  function readNumber(text) {
    const match = /^\s*(\d+(?:\.\d*)?|\.\d+)?\s*(?:(\d+)\s*\/\s*(\d+))?\s*(?:"|in)?\s*$/i.exec(text);
    if (!match || (!match[1] && !match[2]) || match[3] === "0") return NaN;
    return (match[1] ? parseFloat(match[1]) : 0) + (match[2] ? match[2] / match[3] : 0);
  }

  function makeRow(item) {
    const row = document.createElement("li");
    const id = `set-${item.id}`;
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = (item.fullLabel || item.label).en;
    let control;
    if ("min" in item) {
      control = document.createElement("input");
      control.type = "text";
      control.inputMode = "decimal";
      control.autocomplete = "off";
      control.value = item.count ? values[item.id] : inches(values[item.id]).replace(/"$/, "");
      const box = document.createElement("span");
      box.className = "shop-number";
      box.append(control);
      if (!item.count) box.append(Object.assign(document.createElement("span"), { textContent: '"', ariaHidden: "true" }));
      row.append(label, box);
    } else {
      control = document.createElement("select");
      if ("list" in item) fillList(control, item, values);
      else control.append(new Option("Yes", "1"), new Option("No", "0"));
      control.value = "list" in item ? String(values[item.id]) : values[item.id] ? "1" : "0";
      row.append(label, control);
    }
    control.id = id;
    control.dataset.item = item.id;
    row.classList.toggle("unused", unused(item, values));
    return row;
  }
  function fillList(select, choice, current) {
    const keep = select.value;
    select.replaceChildren(...listOf(choice, current).map((entry) => new Option(entryText(entry), String(entry.value))));
    if ([...select.options].some((option) => option.value === keep)) select.value = keep;
  }
  function showSettings() {
    $("details").replaceChildren(...ordered().map(makeRow));
  }
  showSettings();

  // What the boxes say now, as a design code; or a list of problems.
  function readForm() {
    const code = new URLSearchParams({ p: template.id });
    const problems = [];
    for (const item of allItems) {
      const control = $(`set-${item.id}`);
      let bad = false;
      if ("min" in item) {
        const number = readNumber(control.value);
        const unit = item.count ? "" : '"';
        if (!Number.isFinite(number) || number < item.min || number > item.max || (item.count && number % 1)) {
          bad = true;
          problems.push(`${(item.fullLabel || item.label).en} must be ${item.count ? "a whole number " : ""}from ${item.min}${unit} to ${item.max}${unit}.`);
        } else code.set(item.id, number);
      } else code.set(item.id, control.value);
      control.setAttribute("aria-invalid", bad);
    }
    return { code: code.toString(), problems };
  }

  // Choosing square legs changes the leg sizes on offer, so lists are refreshed as you pick.
  $("details").addEventListener("change", () => {
    const current = { ...values };
    for (const item of allItems) {
      const control = $(`set-${item.id}`);
      if (!("min" in item)) current[item.id] = "list" in item ? control.value : control.value === "1";
    }
    for (const choice of template.choices || []) {
      // List values can be numbers (leg sizes): match the form's text to them.
      const match = listOf(choice, current).find((entry) => String(entry.value) === current[choice.id]);
      if (match) current[choice.id] = match.value;
    }
    for (const choice of template.choices || []) {
      if (typeof choice.list === "function") fillList($(`set-${choice.id}`), choice, current);
    }
    allItems.forEach((item) => $(`set-${item.id}`).closest("li").classList.toggle("unused", unused(item, current)));
  });

  // Draws the boxes' design. Returns false if a box needs fixing first.
  function applyForm() {
    const { code, problems } = readForm();
    $("form-problem").hidden = !problems.length;
    $("form-problem").textContent = problems.join(" ");
    if (problems.length) {
      document.querySelector('#details [aria-invalid="true"]').focus();
      return false;
    }
    const changed = FabShop.designCode.decode(code).values;
    if (FabShop.designCode.encode(template, changed) === FabShop.designCode.encode(template, values)) return true;
    values = changed;
    // The address now holds the changed design, so it can be copied or bookmarked.
    history.replaceState(null, "", `?${FabShop.designCode.encode(template, values)}&qty=${qty}`);
    showSettings();
    show(false);
    if (sheet) remakeSheet();
    return true;
  }
  $("design-form").addEventListener("submit", (event) => {
    event.preventDefault();
    applyForm();
  });

  // ---- 3D model ----

  const viewer = FabShop.createViewer($("viewer"));
  function measurements() {
    if (!$("show-dimensions").checked || !template.measure) return null;
    const { x, y, z, labels = {}, above = [] } = template.measure(values, template.settings);
    const text = (label, fallback, [from, to]) => `${(label || { en: fallback }).en} ${inches(to - from)}`;
    return {
      x, y, z,
      labels: { length: text(labels.length, "Length", x), width: text(labels.width, "Width", z), height: text(labels.height, "Height", y) },
      above: above.map((part) => ({ ...part, label: `${part.label.en} ${inches(part.y[1] - part.y[0])}` })),
    };
  }
  const show = (newProduct) =>
    viewer.show((shapes) => template.build(values, template.settings, shapes), newProduct, template.view, measurements());
  show(true);
  $("show-dimensions").addEventListener("change", () => show(false));
  $("reset-view").addEventListener("click", () => viewer.resetView());
  document.querySelectorAll("[data-view]").forEach((button) =>
    button.addEventListener("click", () => viewer.lookFrom(button.dataset.view)));

  // ---- Drawing ----

  let sheet = null;
  function makeSheet() {
    sheet = FabShop.drawing.make(template, values, { qty });
    $("sheet-frame").append(sheet);
  }
  // A changed design gets a new drawing. What was typed in the title block is kept,
  // except the title, which carries the new sizes.
  function remakeSheet() {
    const typed = new Map([...sheet.querySelectorAll("input")].map((box) => [box.getAttribute("aria-label"), box.value]));
    const notes = sheet.querySelector(".note-text").innerText.replace(/\n$/, "");
    sheet.remove();
    makeSheet();
    sheet.querySelector(".note-text").innerText = notes;
    sheet.querySelectorAll("input").forEach((box) => {
      const label = box.getAttribute("aria-label");
      if (label !== "Drawing title" && typed.has(label)) box.value = typed.get(label);
    });
    fitSheet();
  }
  function fitSheet() {
    if (!sheet) return;
    const frame = $("sheet-frame");
    const scale = Math.min(1, frame.clientWidth / sheet.offsetWidth);
    sheet.style.transform = `scale(${scale})`;
    frame.style.height = `${sheet.offsetHeight * scale}px`;
  }
  window.addEventListener("resize", fitSheet);

  // ---- Tabs ----

  const tabs = [$("tab-model"), $("tab-drawing")];
  function choose(tab) {
    tabs.forEach((one) => {
      const chosen = one === tab;
      one.setAttribute("aria-selected", chosen);
      one.tabIndex = chosen ? 0 : -1;
      $(one.getAttribute("aria-controls")).hidden = !chosen;
    });
    if (tab === tabs[1]) {
      if (!sheet) makeSheet();
      fitSheet();
    }
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => choose(tab));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      next.focus();
      choose(next);
    });
  });
  $("open-drawing").addEventListener("click", () => {
    if (!applyForm()) return; // changes in the boxes go into the drawing too
    choose(tabs[1]);
    tabs[1].focus();
  });
  $("print").addEventListener("click", () => window.print());
  // Printing from the browser's menu while looking at the 3D model still prints the drawing.
  window.addEventListener("beforeprint", () => {
    if (!sheet) makeSheet();
  });
})();
