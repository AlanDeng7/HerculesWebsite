// Connects everything: reads the chosen template, creates its inputs and
// checkboxes, and updates the 3D model on every change.

(function () {
  const $ = (id) => document.getElementById(id);

  const language = FabShop.language;

  // Small helper for creating page elements.
  function element(tag, properties = {}, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }

  // Extras switched on in index.html. Without them, the 3D view can zoom and
  // move, and there are no sliders.
  const embedded = $("viewer").hasAttribute("data-embedded");   // 3D view inside a scrolling page
  const sliders = $("fields").hasAttribute("data-sliders");     // sliders beside the numbers
  const readyOnly = $("products").hasAttribute("data-ready-only"); // hide "coming soon" products

  const formatInches = FabShop.formatInches; // 35.5 becomes 35 1/2"

  // Shows a message from app/language.js over the 3D view. No key hides it.
  let message = {};
  function showMessage(key, blanks) {
    message = { key, blanks };
    $("message").textContent = key ? language.say(key, blanks) : "";
    $("message").hidden = !key;
  }

  const choicesOf = (item) => item.choices || [];

  let viewer = null;
  let template = null;
  const savedValues = {}; // what's been entered, kept for each product

  function currentValues() {
    if (!savedValues[template.id]) {
      const values = (savedValues[template.id] = {});
      [...template.fields, ...choicesOf(template), ...template.options].forEach((item) => (values[item.id] = item.start));
    }
    return savedValues[template.id];
  }

  // ---- Redraw the model ----

  function update(newProduct) {
    try {
      const values = currentValues();
      if (!viewer) return;
      viewer.show((shapes) => template.build(values, template.settings, shapes), newProduct, template.view, measurements(values));
      showMessage();
    } catch (error) {
      console.error(error);
      showMessage("templateError", { name: language.pick(template.name), error: error.message });
    }
  }

  // ---- Dimensions on the 3D model ----

  let showDimensions = false; // the switch, shared by all products

  function measurements(values) {
    if (!showDimensions || !template.measure) return null;
    const { x, y, z, labels = {}, above = [] } = template.measure(values, template.settings);
    const text = (name, [from, to]) =>
      `${language.pick(labels[name] || language.words[name])} ${formatInches(to - from)}`;
    return {
      x, y, z,
      labels: { length: text("length", x), width: text("width", z), height: text("height", y) },
      // Extra heights stacked on top of the height line, such as a backsplash.
      above: above.map((part) => ({ ...part, label: `${language.pick(part.label)} ${formatInches(part.y[1] - part.y[0])}` })),
    };
  }

  // ---- Create the inputs ----

  function makeField(field) {
    const id = `field-${field.id}`;
    const input = element("input", {
      id, type: "number", min: field.min, max: field.max, step: "any", value: currentValues()[field.id],
    });
    const slider = element("input", {
      type: "range", min: field.min, max: field.max, step: 1, value: input.value,
      ariaLabel: language.pick(field.fullLabel || field.label),
    });
    // Rows set in under a checkbox share short names ("Height"), so give the full one.
    if (field.fullLabel) input.setAttribute("aria-label", language.pick(field.fullLabel));
    slider.addEventListener("input", () => {
      input.value = slider.value;
      input.dispatchEvent(new Event("input"));
    });
    const error = element("p", { id: `${id}-error`, className: "field-error", hidden: true });
    input.setAttribute("aria-describedby", error.id);

    input.addEventListener("input", () => {
      const value = input.valueAsNumber;
      const valid = value >= field.min && value <= field.max && (!field.count || Number.isInteger(value));
      input.setAttribute("aria-invalid", String(!valid));
      error.hidden = valid;
      error.textContent = valid ? "" : language.say(field.count ? "countError" : "sizeError", field);
      if (!valid) return; // keep showing the last good size
      slider.value = value;
      currentValues()[field.id] = value;
      update();
    });

    return element("div", { className: "field" },
      element("div", { className: "field-row" },
        element("label", { htmlFor: id, textContent: language.pick(field.label) }), ...(sliders ? [slider] : []), input, element("span", { className: "unit", textContent: field.count ? "" : language.say("inches") })
      ),
      error
    );
  }

  function makeCheckbox(label, checked, whenChanged) {
    const input = element("input", { type: "checkbox", checked });
    input.addEventListener("change", () => {
      whenChanged(input.checked);
      update();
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
  const belongingTo = (item) =>
    [...template.fields, ...choicesOf(template), ...template.options].filter((other) => other.under === item.id);

  // The front page shows only the main settings. Items marked "more" (such as
  // the backsplash height) show on the "Design in 3D" page, and keep their
  // opening value until the customer changes them there.
  let simple = embedded;

  // Calls visit(item, depth) for each item that should show, in order.
  // With "everything", items marked "more" are included even on the front page.
  function walk(items, visit, depth = 0, everything = false) {
    const values = currentValues();
    for (const item of items) {
      if (item.needs && !values[item.needs]) continue;
      if (item.more && simple && !everything) continue;
      visit(item, depth);
      if (isChoice(item) || values[item.id] === true) walk(belongingTo(item), visit, depth + 1, everything);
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

  // The checkboxes, each followed by what belongs to it.
  function showOptions() {
    const focused = $("options").contains(document.activeElement) && document.activeElement.dataset.id;
    $("options").replaceChildren(...makeItems(template.options.filter((option) => !option.under)));
    if (focused) $("options").querySelector(`[data-id="${focused}"]`).focus();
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
      const button = element("button", {
        type: "button", className: "pill", textContent: choiceText(entry),
      });
      button.setAttribute("aria-pressed", String(entry.value === values[choice.id]));
      button.addEventListener("click", () => {
        values[choice.id] = entry.value;
        fixChoices(values);
        touched.add(template.id);
        showChoices();
        showOptions();
        document.querySelector(`[data-choice="${choice.id}"] [aria-pressed="true"]`).focus();
        update();
      });
      return button;
    });
    const group = element("div", { className: "pills", role: "group" }, ...buttons);
    group.dataset.choice = choice.id;
    // A short label such as "Sides" is read out in full ("Backsplash on").
    if (choice.fullLabel) group.setAttribute("aria-label", language.pick(choice.fullLabel));
    else group.setAttribute("aria-labelledby", labelId);
    return element("div", { className: "field-row choice" },
      element("span", { id: labelId, className: "choice-label", textContent: language.pick(choice.label) }),
      group
    );
  }

  // Choices that belong to a checkbox are shown with the checkboxes instead.
  function showChoices() {
    $("choices").replaceChildren(...makeItems(choicesOf(template).filter((choice) => !choice.under)));
  }

  // Looks like a light switch, because it changes the view and not the product.
  function makeDimensionSwitch() {
    const node = makeCheckbox(language.say("showDimensions"), showDimensions, (on) => (showDimensions = on));
    node.className = "switch";
    node.firstChild.setAttribute("role", "switch");
    return node;
  }

  function showProducts() {
    const list = FabShop.templates.filter((item) => !(readyOnly && item.comingSoon));
    $("products").hidden = list.length < 2;
    $("products").replaceChildren(
      ...list.map((item) => {
        const button = element("button", { type: "button", className: "product", disabled: !!item.comingSoon },
          element("span", { textContent: language.pick(item.name) })
        );
        if (item.comingSoon) button.append(element("small", { textContent: language.say("comingSoon") }));
        button.dataset.id = item.id;
        button.addEventListener("click", () => {
          if (embedded) location.hash = `design-${item.id}`; // app/pages.js takes it from there
          else choose(item);
        });
        return button;
      })
    );
  }

  // Fills the page with the chosen product, in the current language.
  function showTemplate() {
    const item = template;
    document.querySelectorAll(".product").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.id === item.id))
    );
    $("product-name").textContent = language.pick(item.name);
    $("fields").replaceChildren(...item.fields.filter((field) => !field.under).map(makeField));
    showChoices();
    showOptions();
    $("options-section").hidden = item.options.length === 0;
    $("dimension-switch").replaceChildren(...(item.measure ? [makeDimensionSwitch()] : []));
  }

  function choose(item) {
    template = item;
    showTemplate();
    update(true);
  }

  // ---- Language ----

  function showLanguage() {
    document.documentElement.lang = language.current === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-say]").forEach((node) => (node.textContent = language.say(node.dataset.say)));
    document.querySelectorAll("[data-say-alt]").forEach((node) => (node.alt = language.say(node.dataset.sayAlt)));
    document.querySelectorAll("[data-say-label]").forEach((node) => node.setAttribute("aria-label", language.say(node.dataset.sayLabel)));
    document.querySelectorAll("[data-say-title]").forEach((node) => (node.title = language.say(node.dataset.sayTitle)));
    $("languages").setAttribute("aria-label", language.say("chooseLanguage"));
    document.querySelectorAll("[data-language]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.language === language.current))
    );
    showProducts();
  }

  function changeLanguage(code) {
    language.set(code);
    showLanguage();
    showTemplate();
    showMessage(message.key, message.blanks);
    update(); // sizes and viewing angle stay as they are
  }

  // ---- What the quote form needs to know ----

  const touched = new Set(); // products the customer has changed
  $("form").addEventListener("input", (event) => {
    if (!event.target.closest("#dimension-switch")) touched.add(template.id);
  });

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
    touched: () => touched.has(template.id),
    id: () => template.id,
    // The design as a short code, for the shop's 3D link (see app/design-code.js).
    code: () => FabShop.designCode.encode(template, currentValues()),
    details(code) {
      const values = currentValues();
      return [
        ...template.fields.filter((field) => !field.under).map((field) => sized(field, code)),
        ...[...choicesOf(template), ...template.options].filter((item) => !item.under).flatMap((top) => {
          const lines = [];
          // Every setting, including ones the front page doesn't show
          walk([top], (item) => lines.push(isField(item) ? sized(item, code) : isChoice(item) ? chosen(item, code) : yesNo(item, code)), 0, true);
          return lines;
        }),
      ];
    },
    // If a size is out of range, goes to it and returns true.
    focusBadSize() {
      const bad = $("form").querySelector('[aria-invalid="true"]');
      if (bad) bad.focus();
      return !!bad;
    },
    // full: the "Design in 3D" page, with every setting. Otherwise the front page's short list.
    open(item, full = false) {
      const modeChanged = simple === full;
      simple = !full;
      if (item !== template) choose(item);
      else if (modeChanged) showTemplate();
    },
  };

  // ---- Start ----

  $("form").addEventListener("submit", (event) => event.preventDefault());
  $("reset-view").addEventListener("click", () => viewer && viewer.resetView());
  document.querySelectorAll("[data-view]").forEach((button) =>
    button.addEventListener("click", () => viewer && viewer.lookFrom(button.dataset.view))
  );

  document.querySelectorAll("[data-language]").forEach((button) =>
    button.addEventListener("click", () => changeLanguage(button.dataset.language))
  );

  language.restore();
  showLanguage();
  try {
    viewer = FabShop.createViewer($("viewer"), embedded);
  } catch (error) {
    console.error(error);
    showMessage("viewerError");
  }
  choose(FabShop.templates.find((item) => !item.comingSoon));
})();
