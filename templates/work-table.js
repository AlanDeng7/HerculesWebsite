// PRODUCT TEMPLATE: Stainless steel work table
// To make a new product, copy this file and change the parts below.

FabShop.addTemplate({
  id: "work-table",
  name: { en: "Work table", zh: "工作台" },

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    // The top's edge is bent three times: down, then in under the top, then up.
    topFolds: [1.5, 1, 0.5],
    legInset: 2.5,           // table edge to center of leg, clear of the folded edge
    maxLegSpacing: 72,       // add a middle pair of legs when the gap is bigger
    footHeight: 1,
    shelfHeight: 10,         // floor to top of the lowest shelf
    shelfEdge: 1.5,
  },

  // COMMON SIZES: one tap fills in these sizes (length x width, 36" high), from standard
  // catalogue sizes for commercial kitchens. The customer can change them after.
  presets: [
    { label: "48 × 24", values: { length: 48, width: 24, height: 36 } },
    { label: "48 × 30", values: { length: 48, width: 30, height: 36 } },
    { label: "60 × 30", values: { length: 60, width: 30, height: 36 } },
    { label: "72 × 30", values: { length: 72, width: 30, height: 36 } },
    { label: "96 × 30", values: { length: 96, width: 30, height: 36 } },
  ],

  // 2. INPUT FIELDS: the numbers you type in. "start" is the opening value.
  fields: [
    { id: "length", label: { en: "Length", zh: "长度" }, start: 60, min: 18, max: 160 },
    { id: "width",  label: { en: "Width", zh: "宽度" },  start: 30, min: 18, max: 52 },
    { id: "height", label: { en: "Height", zh: "高度" }, start: 36, min: 18, max: 60 },
    // "under": shown with a slider below that checkbox, only while it's checked.
    // "fullLabel" is how it reads in the quote request.
    // "more": only on the "Design in 3D" page. The front page keeps the opening value.
    {
      id: "backsplashHeight", under: "backsplash", more: true, label: { en: "Height", zh: "高度" },
      fullLabel: { en: "Backsplash height", zh: "后挡板高度" }, start: 4, min: 1, max: 7,
    },
    {
      id: "shelfBacksplashHeight", under: "shelfBacksplash", more: true, label: { en: "Height", zh: "高度" },
      fullLabel: { en: "Shelf backsplash height", zh: "层板挡板高度" }, start: 4, min: 1, max: 7,
    },
  ],

  // CHOICES: pick one button from each row. A list can depend on other answers.
  choices: [
    {
      id: "legStyle", label: { en: "Legs", zh: "桌腿" }, start: "round",
      list: [
        { value: "round", label: { en: "Round tube", zh: "圆管" } },
        { value: "square", label: { en: "Square tube", zh: "方管" } },
      ],
    },
    {
      id: "legSize", under: "legStyle", more: true, label: { en: "Leg size", zh: "尺寸" },
      fullLabel: { en: "Leg size", zh: "桌腿尺寸" }, start: 1.625,
      list: (values) => (values.legStyle === "square" ? [1.25, 1.5] : [1.625])
        .map((inches) => ({ value: inches, inches: true })),
    },
    {
      // "under" shows this choice below the Under shelf checkbox, only while it's checked.
      // Three-tier = the work top plus two shelves below it.
      id: "shelfStyle", under: "underShelf", more: true, label: { en: "Shelves", zh: "层数" }, start: "single",
      list: [
        { value: "single", label: { en: "Single shelf", zh: "单层" } },
        { value: "three", label: { en: "Three-tier", zh: "三层" } },
      ],
    },
    {
      // "under" shows this choice below the Backsplash checkbox, only while it's checked.
      id: "backsplashSides", under: "backsplash", more: true, label: { en: "Sides", zh: "位置" },
      fullLabel: { en: "Backsplash on", zh: "挡板位置" }, start: "back",
      list: [
        { value: "back", label: { en: "Back only", zh: "仅后侧" } },
        { value: "three", label: { en: "Left, back, right", zh: "左、后、右三侧" } },
      ],
    },
    {
      id: "shelfBacksplashSides", under: "shelfBacksplash", more: true, label: { en: "Sides", zh: "位置" },
      fullLabel: { en: "Shelf backsplash on", zh: "层板挡板位置" }, start: "back",
      list: [
        { value: "back", label: { en: "Back only", zh: "仅后侧" } },
        { value: "three", label: { en: "Left, back, right", zh: "左、后、右三侧" } },
      ],
    },
  ],

  // 3. OPTIONS: checkboxes. "start" is whether it opens checked.
  options: [
    { id: "underShelf", label: { en: "Under shelf", zh: "下层板" }, start: true },
    { id: "backsplash", label: { en: "Backsplash", zh: "后挡板" },  start: true },
    // "needs": only shown while there's an under shelf.
    { id: "shelfBacksplash", needs: "underShelf", more: true, label: { en: "Backsplash on shelves", zh: "层板加后挡板" }, start: false },
  ],

  // Left-to-right positions of each pair of legs. Used by parts 4 and 5.
  legPositions(values, settings) {
    const span = values.length - 2 * settings.legInset;
    const gaps = Math.ceil(span / settings.maxLegSpacing);
    return Array.from({ length: gaps + 1 }, (_, i) => -span / 2 + (span * i) / gaps);
  },

  // Heights of the shelves under the top (the top of each shelf, from the floor).
  // A middle shelf sits halfway between the lowest shelf and the bottom of the top's edge.
  shelfHeights(values, settings) {
    if (!values.underShelf) return [];
    const low = settings.shelfHeight;
    if (values.shelfStyle !== "three") return [low];
    const middle = low + (values.height - settings.topFolds[0] - low) / 2;
    return [low, Math.round(middle * 4) / 4];
  },

  // 4. BUILD: draws the 3D model. The shapes are explained in app/viewer.js.
  build(values, settings, shapes) {
    const { length, width, height, legSize } = values;
    const t = settings.metalThickness;
    const legZ = width / 2 - settings.legInset;
    const x = length / 2, z = width / 2;

    // Top sheet
    shapes.box({ x: [-x, x], y: [height - t, height], z: [-z, z] });

    // Folded edge on each side: down, in under the top, then up.
    // With a backsplash, the back is bent up instead.
    const [down, under, up] = settings.topFolds;
    const bottom = height - down;
    const backStop = values.backsplash ? -z + t : -z + under;
    const folds = [
      // across the front and back, full length
      (side) => [
        { x: [-x, x], y: [bottom, height - t], z: side > 0 ? [z - t, z] : [-z, -z + t] },
        { x: [-x + t, x - t], y: [bottom, bottom + t], z: side > 0 ? [z - under, z - t] : [-z + t, -z + under] },
        { x: [-x + under, x - under], y: [bottom + t, bottom + up], z: side > 0 ? [z - under, z - under + t] : [-z + under - t, -z + under] },
      ],
      // down the left and right ends, fitting between the front and back folds
      // (or reaching the backsplash, when there is one)
      (side) => [
        { x: side > 0 ? [x - t, x] : [-x, -x + t], y: [bottom, height - t], z: [-z + t, z - t] },
        { x: side > 0 ? [x - under, x - t] : [-x + t, -x + under], y: [bottom, bottom + t], z: [backStop, z - under] },
        { x: side > 0 ? [x - under, x - under + t] : [-x + under - t, -x + under], y: [bottom + t, bottom + up], z: [backStop, z - under] },
      ],
    ];
    // Folds go on every side that has no backsplash.
    const splashBack = values.backsplash;
    const splashEnds = values.backsplash && values.backsplashSides === "three";
    const sides = [[folds[0], 1]];
    if (!splashBack) sides.push([folds[0], -1]);
    if (!splashEnds) sides.push([folds[1], -1], [folds[1], 1]);
    for (const [fold, side] of sides) fold(side).forEach(shapes.box);

    const splashTop = height + values.backsplashHeight;
    if (splashBack) shapes.box({ x: [-x, x], y: [height - t, splashTop], z: [-z, -z + t] });
    if (splashEnds) {
      shapes.box({ x: [-x, -x + t], y: [height - t, splashTop], z: [-z + t, z] });
      shapes.box({ x: [x - t, x], y: [height - t, splashTop], z: [-z + t, z] });
    }

    // Legs and feet. Feet are a little narrower than the leg.
    const foot = legSize * 0.8;
    for (const legX of this.legPositions(values, settings)) {
      for (const legZz of [-legZ, legZ]) {
        shapes.tube({ from: [legX, 0, legZz], to: [legX, settings.footHeight, legZz], diameter: foot });
        if (values.legStyle === "square") {
          const half = legSize / 2;
          shapes.box({
            x: [legX - half, legX + half], y: [settings.footHeight, height - t], z: [legZz - half, legZz + half],
          });
        } else {
          shapes.tube({ from: [legX, settings.footHeight, legZz], to: [legX, height - t, legZz], diameter: legSize });
        }
      }
    }

    // Shelves fit between the legs. A shelf backsplash stands along each shelf's back edge.
    const shelfX = length / 2 - settings.legInset, shelfZ = width / 2 - settings.legInset;
    for (const top of this.shelfHeights(values, settings)) {
      shapes.pan({ length: 2 * shelfX, width: 2 * shelfZ, top, edge: settings.shelfEdge, thickness: t });
      if (values.shelfBacksplash) {
        const splashY = [top - t, top + values.shelfBacksplashHeight];
        shapes.box({ x: [-shelfX, shelfX], y: splashY, z: [-shelfZ, -shelfZ + t] });
        if (values.shelfBacksplashSides === "three") {
          shapes.box({ x: [-shelfX, -shelfX + t], y: splashY, z: [-shelfZ + t, shelfZ] });
          shapes.box({ x: [shelfX - t, shelfX], y: splashY, z: [-shelfZ + t, shelfZ] });
        }
      }
    }
  },

  // MEASURE: the space that the length (x), height (y) and width (z) lines show
  // when "Show dimensions" is checked.
  measure(values, settings) {
    const backZ = -values.width / 2;
    return {
      x: [-values.length / 2, values.length / 2],
      y: [0, values.height],
      z: [-values.width / 2, values.width / 2],
      above: values.backsplash ? [{
        label: { en: "Backsplash", zh: "后挡板" },
        y: [values.height, values.height + values.backsplashHeight],
        z: backZ,
      }] : [],
    };
  },
});
