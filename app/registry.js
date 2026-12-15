// The list of products. Each file in templates/ calls FabShop.addTemplate(...)
// to add itself, and the app builds its product menu from this list.

window.FabShop = {
  templates: [],

  addTemplate(template) {
    if (this.templates.some((other) => other.id === template.id)) {
      console.error(`Two templates share the id "${template.id}". Skipping the second one.`);
      return;
    }
    this.templates.push(template);
  },
};

// Inches as the shop writes them: 35.5 becomes 35 1/2". Anything not an even
// sixteenth stays a decimal. Used by the designer, the drawings and the quote.
FabShop.formatInches = function (value) {
  const sixteenths = Math.round(value * 16);
  if (Math.abs(value * 16 - sixteenths) > 0.001) return `${+value.toFixed(3)}"`;
  let whole = Math.floor(sixteenths / 16);
  let top = sixteenths % 16;
  let bottom = 16;
  if (top === 0) return `${whole}"`;
  while (top % 2 === 0) { top /= 2; bottom /= 2; }
  return `${whole ? whole + " " : ""}${top}/${bottom}"`;
};
