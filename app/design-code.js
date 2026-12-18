// A design as a short code for a web address, and back again.
// The quote form sends the code; the shop page (shop.html) opens it.
//   encode: { length: 60, legStyle: "round", underShelf: true, ... } -> "p=work-table&length=60&legStyle=round&underShelf=1..."
//   decode: the code -> the product and its values, with anything odd fixed
//   describe: the design in words, one setting per line (in English, for the shop)
//   size: its overall length x width x height, such as 60" × 30" × 36"

FabShop.designCode = (function () {
  const choicesOf = (template) => template.choices || [];
  const listOf = (choice, values) => (typeof choice.list === "function" ? choice.list(values) : choice.list);
  const allItems = (template) => [...template.fields, ...choicesOf(template), ...template.options];

  function encode(template, values) {
    const code = new URLSearchParams({ p: template.id });
    for (const item of allItems(template)) {
      const value = values[item.id];
      code.set(item.id, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
    }
    return code.toString();
  }

  // Returns { template, values }, or null if the code names no product.
  function decode(text) {
    const code = new URLSearchParams(text);
    const template = FabShop.templates.find((item) => item.id === code.get("p"));
    if (!template) return null;
    const values = {};
    allItems(template).forEach((item) => (values[item.id] = item.start));
    for (const field of template.fields) {
      const number = parseFloat(code.get(field.id));
      if (Number.isFinite(number)) values[field.id] = Math.min(field.max, Math.max(field.min, number));
    }
    for (const option of template.options) {
      if (code.has(option.id)) values[option.id] = code.get(option.id) === "1";
    }
    // Choices last, because a choice's list can depend on the other answers.
    for (const choice of choicesOf(template)) {
      const list = listOf(choice, values);
      const asked = code.get(choice.id);
      const match = list.find((entry) => String(entry.value) === asked);
      if (match) values[choice.id] = match.value;
      const wanted = match ? values[choice.id] : Number.isFinite(parseFloat(asked)) ? parseFloat(asked) : values[choice.id];
      if (!list.some((entry) => entry.value === wanted)) {
        // Not on the list (such as an old link for 3 bowls): take the closest one that is.
        const distance = (entry) => (typeof entry.value === "number" ? Math.abs(entry.value - wanted) : 0);
        values[choice.id] = list.reduce((best, entry) => (distance(entry) < distance(best) ? entry : best)).value;
      }
    }
    return { template, values };
  }

  function describe(template, values) {
    const say = (words) => words.en;
    const belongingTo = (item) => allItems(template).filter((other) => other.under === item.id);
    const lines = [];
    function walk(items) {
      for (const item of items) {
        if (item.needs && !values[item.needs]) continue;
        const label = say(item.fullLabel || item.label);
        if ("min" in item) lines.push(`${label}: ${item.count ? values[item.id] : FabShop.formatInches(values[item.id])}`);
        else if ("list" in item) {
          const entry = listOf(item, values).find((one) => one.value === values[item.id]);
          lines.push(`${label}: ${entry.inches ? FabShop.formatInches(entry.value) : say(entry.label)}`);
        } else lines.push(`${label}: ${values[item.id] ? "Yes" : "No"}`);
        if ("list" in item || values[item.id] === true) walk(belongingTo(item));
      }
    }
    walk([...template.fields, ...choicesOf(template), ...template.options].filter((item) => !item.under));
    return lines;
  }

  // Overall size, from the product's dimension lines (template.measure).
  function size(template, values) {
    if (!template.measure) return "";
    const { x, y, z } = template.measure(values, template.settings);
    const inches = FabShop.formatInches;
    return `${inches(x[1] - x[0])} × ${inches(z[1] - z[0])} × ${inches(y[1] - y[0])}`;
  }

  return { encode, decode, describe, size };
})();
