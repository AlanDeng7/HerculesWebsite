// The 3D designer (step 2 of a quote): makes the boxes, buttons and checkboxes
// for the chosen product, and redraws the 3D model on every change.
// app/flow.js decides when it shows. Also switches the page's language.

(function () {
  const $ = (id) => document.getElementById(id);
  const language = FabShop.language;
  const formatInches = FabShop.formatInches; // 35.5 becomes 35 1/2"

  // Small helper for creating page elements.
  function element(tag, properties = {}, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }

  // In a scrolling page the 3D view only turns (index.html marks it "data-embedded").
  const embedded = $("viewer").hasAttribute("data-embedded");

  // Shows a message from app/language.js over the 3D view. No key hides it.
  let message = {};
  function showMessage(key, blanks) {
    message = { key, blanks };
    $("message").textContent = key ? language.say(key, blanks) : "";
    $("message").hidden = !key;
  }

  const choicesOf = (item) => item.choices || [];
  const allItems = (item) => [...item.fields, ...choicesOf(item), ...item.options];
  const startValues = (item) => Object.fromEntries(allItems(item).map((one) => [one.id, one.start]));

  let viewer = null;   // made the first time the designer opens
  let template = null;
  const savedValues = {}; // what's been entered, kept for each product

  function currentValues() {
    if (!savedValues[template.id]) savedValues[template.id] = startValues(template);
    return savedValues[template.id];
  }

  // Others that want to know when the design changes (the summary, recently viewed).
  const listeners = [];
  function changed() {
    listeners.forEach((listener) => listener());
  }

  // ---- Redraw the model ----

  // The 3D view shows the design being changed, or one from the quote list (preview).
  let previewing = null; // { template, values, code } while a design from the list is showing

  function draw(item, values, newProduct) {
    try {
      if (!viewer) return;
      viewer.show((shapes) => item.build(values, item.settings, shapes), newProduct, item.view, measurements(values, item));
      showMessage();
    } catch (error) {
      console.error(error);
      showMessage("templateError", { name: language.pick(item.name), error: error.message });
    }
  }

  function update(newProduct) {
    if (previewing) newProduct = true; // the view was showing something else
    previewing = null;
    draw(template, currentValues(), newProduct);
  }

  function makeViewer() {
    if (viewer) return;
    try {
      viewer = FabShop.createViewer($("viewer"), embedded);
    } catch (error) {
      console.error(error);
      showMessage("viewerError");
    }
  }

  // ---- Dimensions on the 3D model ----

  let showDimensions = true; // the switch, shared by all products

  function measurements(values, item = template) {
    if (!showDimensions || !item.measure) return null;
    const { x, y, z, labels = {}, above = [], spans = [] } = item.measure(values, item.settings);
    const text = (name, [from, to]) =>
      `${language.pick(labels[name] || language.words[name])} ${formatInches(to - from)}`;
    return {
      x, y, z,
      labels: { length: text("length", x), width: text("width", z), height: text("height", y) },
      // Extra heights stacked on top of the height line, such as a backsplash.
      above: above.map((part) => ({ ...part, label: `${language.pick(part.label)} ${formatInches(part.y[1] - part.y[0])}` })),
      // Parts measured left to right, such as a sink's drainboards
      spans: spans.map((span) => ({ ...span, label: `${language.pick(span.label)} ${formatInches(span.x[1] - span.x[0])}` })),
    };
  }

  // ---- Sizes: a label above, then a slider and a box ----
  // A size is checked when the customer finishes it (leaves the box), not while
  // typing. Good sizes redraw the model straight away.

  const sizeBoxes = []; // { input, field, check, showError } for each size on screen

  function rangeText(field) {
    return language.say(field.count ? "rangeCount" : "rangeInches", field);
  }

  function makeField(field) {
    const id = `field-${field.id}`;
    const values = currentValues();
    const label = language.pick(field.fullLabel || field.label);
    const input = element("input", {
      id, type: "number", min: field.min, max: field.max, step: "any", value: values[field.id],
      inputMode: field.count ? "numeric" : "decimal",
    });
    const slider = element("input", { type: "range", min: field.min, max: field.max, step: 1, value: values[field.id] });
    slider.setAttribute("aria-label", label);
    // Rows set in under a checkbox share short names ("Height"), so give the full one.
    if (field.fullLabel) input.setAttribute("aria-label", label);
    const range = element("span", { id: `${id}-range`, className: "field-range", textContent: rangeText(field) });
    const error = element("p", { id: `${id}-error`, className: "field-error", hidden: true });
    input.setAttribute("aria-describedby", `${id}-range ${id}-error`);

    const check = () => {
      const value = input.valueAsNumber;
      return value >= field.min && value <= field.max && (!field.count || Number.isInteger(value));
    };
    const showError = (show) => {
      input.setAttribute("aria-invalid", String(show));
      error.hidden = !show;
      error.textContent = show ? language.say(field.count ? "countError" : "sizeError", field) : "";
    };
    sizeBoxes.push({ input, field, check, showError });

    slider.addEventListener("input", () => {
      input.value = slider.value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    input.addEventListener("input", () => {
      if (!check()) return; // keep showing the last good size until they finish
      showError(false);
      slider.value = input.valueAsNumber;
      values[field.id] = input.valueAsNumber;
      if (template.presets) showPresets(); // a typed size may match, or no longer match, a common size
      designChanged();
    });
    input.addEventListener("change", () => showError(!check())); // finished: left the box, or pressed Enter

    return element("div", { className: "field" },
      element("div", { className: "field-head" },
        element("label", { htmlFor: id, textContent: language.pick(field.label) }), range),
      element("div", { className: "field-row" },
        slider,
        element("span", { className: "number-box" }, input,
          element("span", { className: "unit", textContent: field.count ? "" : language.say("inches") }))),
      error
    );
  }

  function makeCheckbox(label, checked, whenChanged) {
    const input = element("input", { type: "checkbox", checked });
    input.addEventListener("change", () => {
      whenChanged(input.checked);
      designChanged();
    });
    return element("label", { className: "option" }, input, label);
  }

  function makeOption(option) {
    const node = makeCheckbox(language.pick(option.label), currentValues()[option.id], (checked) => {
      currentValues()[option.id] = checked;
      showOptions(); // show or hide what belongs to it, such as which sides get a backsplash
    });
    node.firstChild.dataset.id = option.id;
    return node;
  }

  // ---- What belongs to what ----

  // A choice or checkbox can belong to another one ("under": its id). It's shown
  // right below it, set in, and only while that checkbox is checked.
  // A checkbox with "needs" is shown only while that other checkbox is checked.
  const isChoice = (item) => "list" in item;
  const isField = (item) => "min" in item; // a number with a slider, such as a backsplash height
  const belongingTo = (item) => allItems(template).filter((other) => other.under === item.id);

  // Calls visit(item, depth) for each item that should show, in order.
  function walk(items, visit, depth = 0) {
    const values = currentValues();
    for (const item of items) {
      if (item.needs && !values[item.needs]) continue;
      visit(item, depth);
      if (isChoice(item) || values[item.id] === true) walk(belongingTo(item), visit, depth + 1);
    }
  }

  function makeItems(items) {
    const nodes = [];
    walk(items, (item, depth) => {
      const node = isField(item) ? makeField(item) : isChoice(item) ? makeChoice(item) : makeOption(item);
      if (depth) node.classList.add("sub");
      nodes.push(node);
    });
    return nodes;
  }

  // Sizes that went off screen no longer count.
  function forgetHiddenSizes() {
    for (let i = sizeBoxes.length - 1; i >= 0; i--) if (!sizeBoxes[i].input.isConnected) sizeBoxes.splice(i, 1);
  }

  // The checkboxes, each followed by what belongs to it.
  function showOptions() {
    const focused = $("options").contains(document.activeElement) && document.activeElement.dataset.id;
    $("options").replaceChildren(...makeItems(template.options.filter((option) => !option.under)));
    forgetHiddenSizes();
    if (focused) $("options").querySelector(`[data-id="${focused}"]`).focus();
  }

  // ---- Common sizes: one tap fills in standard sizes, which can be changed after ----

  function showPresets() {
    const presets = template.presets || [];
    $("presets").hidden = presets.length === 0;
    const values = currentValues();
    const buttons = presets.map((preset) => {
      const label = typeof preset.label === "string" ? preset.label : language.pick(preset.label);
      const button = element("button", { type: "button", className: "pill", textContent: label });
      const picked = Object.entries(preset.values).every(([id, value]) => values[id] === value);
      button.setAttribute("aria-pressed", String(picked));
      button.addEventListener("click", () => {
        Object.assign(values, preset.values);
        fixChoices(values);
        FabShop.track("size_preset", { product: template.id, size: label });
        showTemplate();
        $("presets").querySelectorAll(".pill")[presets.indexOf(preset)].focus();
        designChanged();
      });
      return button;
    });
    const group = element("div", { className: "pills", role: "group" }, ...buttons);
    group.setAttribute("aria-labelledby", "presets-label");
    $("presets").replaceChildren(
      element("span", { id: "presets-label", className: "presets-label", textContent: language.say("commonSizes") }),
      group
    );
  }

  // ---- Choices: pick one of a few buttons, such as the leg style ----

  // A choice's list can depend on other answers (round legs come in more sizes).
  const listOf = (choice, values) => (typeof choice.list === "function" ? choice.list(values) : choice.list);
  const choiceText = (entry, code) => ("inches" in entry ? formatInches(entry.value) : language.pick(entry.label, code));

  // If an answer is no longer on its list, take the closest one that is.
  function fixChoices(values) {
    for (const choice of choicesOf(template)) {
      const list = listOf(choice, values);
      if (list.some((entry) => entry.value === values[choice.id])) continue;
      const distance = (entry) => (typeof entry.value === "number" ? Math.abs(entry.value - values[choice.id]) : 0);
      values[choice.id] = list.reduce((best, entry) => (distance(entry) < distance(best) ? entry : best)).value;
    }
  }

  function makeChoice(choice) {
    const values = currentValues();
    const labelId = `choice-${choice.id}`;
    const buttons = listOf(choice, values).map((entry) => {
      const button = element("button", { type: "button", className: "pill", textContent: choiceText(entry) });
      button.setAttribute("aria-pressed", String(entry.value === values[choice.id]));
      button.addEventListener("click", () => {
        values[choice.id] = entry.value;
        fixChoices(values);
        showPresets();
        showChoices();
        showOptions();
        document.querySelector(`[data-choice="${choice.id}"] [aria-pressed="true"]`).focus();
        designChanged();
      });
      return button;
    });
    const group = element("div", { className: "pills", role: "group" }, ...buttons);
    group.dataset.choice = choice.id;
    // A short label such as "Sides" is read out in full ("Backsplash on").
    if (choice.fullLabel) group.setAttribute("aria-label", language.pick(choice.fullLabel));
    else group.setAttribute("aria-labelledby", labelId);
    return element("div", { className: "choice" },
      element("span", { id: labelId, className: "choice-label", textContent: language.pick(choice.label) }),
      group
    );
  }

  // Choices that belong to a checkbox are shown with the checkboxes instead.
  function showChoices() {
    $("choices").replaceChildren(...makeItems(choicesOf(template).filter((choice) => !choice.under)));
    forgetHiddenSizes();
  }

  // Looks like a light switch, because it changes the view and not the product.
  function makeDimensionSwitch() {
    const node = makeCheckbox(language.say("showDimensions"), showDimensions, (on) => (showDimensions = on));
    node.className = "switch";
    node.firstChild.setAttribute("role", "switch");
    return node;
  }

  // Fills the step with the chosen product, in the current language.
  function showTemplate() {
    $("product-name-text").textContent = language.pick(template.name);
    sizeBoxes.length = 0;
    showPresets();
    $("fields").replaceChildren(...template.fields.filter((field) => !field.under).map(makeField));
    showChoices();
    showOptions();
    $("options-section").hidden = template.options.length === 0;
    $("dimension-switch").replaceChildren(...(template.measure ? [makeDimensionSwitch()] : []));
  }

  // ---- Start over, with a way back ----

  let stale = false; // the design on screen was replaced by load()
  let undo = null; // { id, values } from before "Start over"

  function showStartOver(text) {
    $("start-over-text").textContent = text ? language.say(text) : "";
    $("start-over-undo").hidden = !undo;
  }
  $("start-over").addEventListener("click", () => {
    undo = { id: template.id, values: { ...currentValues() } };
    savedValues[template.id] = startValues(template);
    showTemplate();
    update();
    changed();
    showStartOver("startedOver");
  });
  $("start-over-undo").addEventListener("click", () => {
    if (!undo || undo.id !== template.id) return;
    savedValues[template.id] = undo.values;
    undo = null;
    showTemplate();
    update();
    changed();
    showStartOver("undone");
    $("start-over").focus();
  });

  // Any change by the customer: redraw, tell the others, and Undo no longer applies.
  function designChanged() {
    if (undo) {
      undo = null;
      showStartOver("");
    }
    update();
    changed();
  }

  // ---- Language ----

  function showLanguage() {
    document.documentElement.lang = language.current === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-say]").forEach((node) => (node.textContent = language.say(node.dataset.say)));
    document.querySelectorAll("[data-say-alt]").forEach((node) => (node.alt = language.say(node.dataset.sayAlt)));
    document.querySelectorAll("[data-say-label]").forEach((node) => node.setAttribute("aria-label", language.say(node.dataset.sayLabel)));
    document.querySelectorAll("[data-say-title]").forEach((node) => (node.title = language.say(node.dataset.sayTitle)));
    document.querySelectorAll("[data-say-placeholder]").forEach((node) => (node.placeholder = language.say(node.dataset.sayPlaceholder)));
    $("languages").setAttribute("aria-label", language.say("chooseLanguage"));
    document.querySelectorAll("[data-language]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.language === language.current))
    );
  }

  function changeLanguage(code) {
    language.set(code);
    showLanguage();
    if (template) showTemplate();
    // Sizes and viewing angle stay as they are; the labels on the model change language.
    if (previewing) draw(previewing.template, previewing.values, false);
    else if (template) update();
    showMessage(message.key, message.blanks);
    if (undo) showStartOver("startedOver");
    // The other parts of the page redo their own wording.
    document.dispatchEvent(new CustomEvent("fabshop:language"));
  }

  // ---- The design in words, for the quote ----

  function sized(field, code) {
    const value = currentValues()[field.id];
    return `${language.pick(field.fullLabel || field.label, code)}: ${field.count ? value : formatInches(value)}`;
  }

  function yesNo(option, code) {
    return `${language.pick(option.label, code)}: ${language.say(currentValues()[option.id] ? "yes" : "no", {}, code)}`;
  }

  function chosen(choice, code) {
    const values = currentValues();
    const entry = listOf(choice, values).find((one) => one.value === values[choice.id]);
    // "fullLabel" is for the quote, where the rows aren't nested to show what they belong to.
    return `${language.pick(choice.fullLabel || choice.label, code)}: ${choiceText(entry, code)}`;
  }

  FabShop.designer = {
    id: () => template && template.id,
    // The design as a short code, for the shop's 3D link (see app/design-code.js).
    code: () => FabShop.designCode.encode(template, currentValues()),
    // Its overall size, such as 60" × 30" × 36"
    size: () => FabShop.designCode.size(template, currentValues()),
    // Every setting, one per line, in the current language or in "en".
    details(code) {
      return [
        ...template.fields.filter((field) => !field.under).map((field) => sized(field, code)),
        ...[...choicesOf(template), ...template.options].filter((item) => !item.under).flatMap((top) => {
          const lines = [];
          walk([top], (item) => lines.push(isField(item) ? sized(item, code) : isChoice(item) ? chosen(item, code) : yesNo(item, code)));
          return lines;
        }),
      ];
    },
    // Whether a design for this product was started on this visit.
    has: (id) => !!savedValues[id],
    // Brings back a design from its code (recently viewed products).
    load(code) {
      const design = FabShop.designCode.decode(code);
      if (!design) return;
      savedValues[design.template.id] = design.values;
      if (design.template === template) stale = true; // on screen already: show it again when it opens
    },
    // A size that needs fixing before the next step: { input, text }, or null.
    problem() {
      const bad = sizeBoxes.find((box) => box.input.isConnected && !box.check());
      if (!bad) return null;
      const label = language.pick(bad.field.fullLabel || bad.field.label);
      return {
        text: language.say("reasonSize", { label: language.current === "en" ? label.toLowerCase() : label, min: bad.field.min, max: bad.field.max }),
        show() {
          bad.showError(true);
          bad.input.focus();
        },
      };
    },
    // Shows the product's designer. Makes the 3D view the first time.
    open(item) {
      if (!viewer) {
        makeViewer();
        if (template === item) template = null; // draw it now that there's a view
      }
      if (item === template && !stale && !previewing) return;
      stale = false;
      template = item;
      undo = null;
      showStartOver("");
      showTemplate();
      update(true);
    },
    // Shows a design from the quote list on the 3D view, without changing the design
    // being worked on (steps 3 and 4).
    preview(code) {
      const design = FabShop.designCode.decode(code);
      if (!design) return;
      makeViewer();
      if (previewing && previewing.code === code) return;
      previewing = { ...design, code };
      draw(design.template, design.values, true);
    },
    onChange: (listener) => listeners.push(listener),
  };

  // ---- Start ----

  $("form").addEventListener("submit", (event) => event.preventDefault());
  $("reset-view").addEventListener("click", () => viewer && viewer.resetView());
  // On phones the views are folded into one "Views" button.
  const viewsToggle = $("views-toggle");
  const showViews = (open) => {
    viewsToggle.setAttribute("aria-expanded", String(open));
    $("view-list").classList.toggle("open", open);
  };
  viewsToggle.addEventListener("click", () => showViews(viewsToggle.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".view-buttons")) showViews(false);
  });
  document.querySelectorAll("[data-view]").forEach((button) =>
    button.addEventListener("click", () => {
      showViews(false);
      if (viewer) viewer.lookFrom(button.dataset.view);
    })
  );

  document.querySelectorAll("[data-language]").forEach((button) =>
    button.addEventListener("click", () => changeLanguage(button.dataset.language))
  );

  language.restore();
  showLanguage();
})();
