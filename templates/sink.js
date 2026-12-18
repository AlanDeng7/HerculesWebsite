// PRODUCT TEMPLATE: Stainless steel sink, free-standing, with 1 to 3 bowls.
// The overall length and width are worked out from the bowl sizes.

FabShop.addTemplate({
  id: "sink",
  name: { en: "Sink", zh: "水槽" },
  view: [0.45, 0.95, 1], // opening camera angle: higher up, to see into the bowls

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    rim: 2.5,                // deck around the bowls
    bowlGap: 2,              // deck between two bowls
    frontEdge: 1.5,          // how far the deck's edges bend down
    drainboardLength: 18,
    backsplashHeight: 8,
    drainDiameter: 3.5,
    legDiameter: 1.625,
    legInset: 1.25,          // deck edge to center of leg
    maxLegSpacing: 72,
    railHeight: 8,           // floor to the bars between the legs
    railDiameter: 1,
    footDiameter: 1.25,
    footHeight: 1,
  },

  // COMMON SIZES: one tap fills in these. Bowl length (left to right) x width (front
  // to back), 12" deep: standard commercial compartment sinks.
  presets: [
    { label: { en: "1 bowl, 24 × 24", zh: "单槽 24 × 24" }, values: { bowls: 1, bowlLength: 24, bowlWidth: 24, bowlDepth: 12 } },
    { label: { en: "2 bowls, 18 × 18", zh: "双槽 18 × 18" }, values: { bowls: 2, bowlLength: 18, bowlWidth: 18, bowlDepth: 12 } },
    { label: { en: "3 bowls, 18 × 18", zh: "三槽 18 × 18" }, values: { bowls: 3, bowlLength: 18, bowlWidth: 18, bowlDepth: 12 } },
    { label: { en: "3 bowls, 16 × 20", zh: "三槽 16 × 20" }, values: { bowls: 3, bowlLength: 16, bowlWidth: 20, bowlDepth: 12 } },
  ],

  // 2. INPUT FIELDS. "count: true" means a whole number instead of inches.
  fields: [
    { id: "bowls",      label: { en: "Bowls", zh: "水槽数量" },       start: 2,  min: 1,  max: 3, count: true },
    { id: "bowlLength", label: { en: "Bowl length", zh: "单槽长度" }, start: 18, min: 10, max: 36 },
    { id: "bowlWidth",  label: { en: "Bowl width", zh: "单槽宽度" },  start: 18, min: 10, max: 30 },
    { id: "bowlDepth",  label: { en: "Bowl depth", zh: "单槽深度" },  start: 12, min: 6,  max: 18 },
    { id: "height",     label: { en: "Height", zh: "高度" },          start: 36, min: 30, max: 42 },
  ],

  // 3. OPTIONS
  options: [
    { id: "backsplash", label: { en: "Backsplash", zh: "后挡板" },            start: true },
    { id: "leftBoard",  label: { en: "Left drainboard", zh: "左侧沥水板" },   start: false },
    { id: "rightBoard", label: { en: "Right drainboard", zh: "右侧沥水板" }, start: false },
  ],

  // Overall size, and where the bowls start (x). Used by parts 4 and 5.
  layout(values, settings) {
    const { rim, bowlGap, drainboardLength } = settings;
    const left = values.leftBoard ? drainboardLength : 0;
    const right = values.rightBoard ? drainboardLength : 0;
    const bowls = values.bowls * values.bowlLength + (values.bowls - 1) * bowlGap;
    const length = left + rim + bowls + rim + right;
    return { length, width: values.bowlWidth + 2 * rim, firstBowl: -length / 2 + left + rim };
  },

  legPositions(length, settings) {
    const span = length - 2 * settings.legInset;
    const gaps = Math.ceil(span / settings.maxLegSpacing);
    return Array.from({ length: gaps + 1 }, (_, i) => -span / 2 + (span * i) / gaps);
  },

  // 4. BUILD
  build(values, settings, shapes) {
    const { bowls, bowlLength, bowlWidth, bowlDepth, height } = values;
    const { rim, bowlGap, metalThickness: t } = settings;
    const { length, width, firstBowl } = this.layout(values, settings);
    const endX = length / 2, endZ = width / 2, bowlZ = bowlWidth / 2;
    const deck = [height - t, height];
    const edge = [height - settings.frontEdge, height - t];

    // Deck in front of and behind the bowls, with the edges bent down
    shapes.box({ x: [-endX, endX], y: deck, z: [bowlZ, endZ] });
    shapes.box({ x: [-endX, endX], y: deck, z: [-endZ, -bowlZ] });
    shapes.box({ x: [-endX, endX], y: edge, z: [endZ - t, endZ] });
    shapes.box({ x: [-endX, endX], y: edge, z: [-endZ, -endZ + t] });
    shapes.box({ x: [-endX, -endX + t], y: edge, z: [-endZ + t, endZ - t] });
    shapes.box({ x: [endX - t, endX], y: edge, z: [-endZ + t, endZ - t] });

    // Bowls, filling in the deck to the left of each one as we go
    const floor = height - bowlDepth;
    const walls = [floor, height - t];
    let deckStart = -endX;
    for (let i = 0; i < bowls; i++) {
      const left = firstBowl + i * (bowlLength + bowlGap);
      const right = left + bowlLength;
      shapes.box({ x: [deckStart, left], y: deck, z: [-bowlZ, bowlZ] });
      shapes.box({ x: [left - t, left], y: walls, z: [-bowlZ, bowlZ] });
      shapes.box({ x: [right, right + t], y: walls, z: [-bowlZ, bowlZ] });
      shapes.box({ x: [left - t, right + t], y: walls, z: [bowlZ, bowlZ + t] });
      shapes.box({ x: [left - t, right + t], y: walls, z: [-bowlZ - t, -bowlZ] });
      shapes.box({ x: [left - t, right + t], y: [floor - t, floor], z: [-bowlZ - t, bowlZ + t] });
      const middle = (left + right) / 2;
      shapes.tube({ from: [middle, floor - 3, 0], to: [middle, floor + 0.15, 0], diameter: settings.drainDiameter });
      deckStart = right;
    }
    shapes.box({ x: [deckStart, endX], y: deck, z: [-bowlZ, bowlZ] });

    if (values.backsplash) {
      shapes.box({ x: [-endX, endX], y: [height, height + settings.backsplashHeight], z: [-endZ, -endZ + t] });
    }

    // Legs, feet and bars between the legs
    const legZ = endZ - settings.legInset;
    const legs = this.legPositions(length, settings);
    const rail = settings.railHeight;
    for (const x of legs) {
      for (const z of [-legZ, legZ]) {
        shapes.tube({ from: [x, 0, z], to: [x, settings.footHeight, z], diameter: settings.footDiameter });
        shapes.tube({ from: [x, settings.footHeight, z], to: [x, height - t, z], diameter: settings.legDiameter });
      }
      shapes.tube({ from: [x, rail, -legZ], to: [x, rail, legZ], diameter: settings.railDiameter });
    }
    shapes.tube({ from: [legs[0], rail, -legZ], to: [legs[legs.length - 1], rail, -legZ], diameter: settings.railDiameter });
  },

  // MEASURE: the space that the length (x), height (y) and width (z) lines show
  // when "Show dimensions" is checked.
  measure(values, settings) {
    const { length, width } = this.layout(values, settings);
    return { x: [-length / 2, length / 2], y: [0, values.height], z: [-width / 2, width / 2] };
  },
});
