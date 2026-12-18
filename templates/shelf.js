// PRODUCT TEMPLATE: Stainless steel storage shelf, free-standing.

FabShop.addTemplate({
  id: "shelf",
  name: { en: "Shelf", zh: "货架" },

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    postSize: 1.5,           // square posts
    shelfEdge: 1.5,          // how far each shelf's edges bend down
    bottomShelf: 8,          // floor to top of bottom shelf
    maxPostSpacing: 72,      // add a middle pair of posts when the gap is bigger
    slatWidth: 2.5,
    slatGap: 1,              // smallest gap between slats
    wheelDiameter: 5,
    wheelWidth: 1.25,
    wheelHeight: 6,          // floor to bottom of post
  },

  // COMMON SIZES: one tap fills in these (length x width x height), from standard
  // commercial shelving: 18" or 24" deep, on 74" or 86" posts.
  presets: [
    { label: "36 × 18 × 74", values: { length: 36, width: 18, height: 74 } },
    { label: "48 × 18 × 74", values: { length: 48, width: 18, height: 74 } },
    { label: "60 × 18 × 74", values: { length: 60, width: 18, height: 74 } },
    { label: "72 × 24 × 74", values: { length: 72, width: 24, height: 74 } },
    { label: "48 × 24 × 86", values: { length: 48, width: 24, height: 86 } },
  ],

  // 2. INPUT FIELDS
  fields: [
    { id: "length",  label: { en: "Length", zh: "长度" },   start: 48, min: 18, max: 96 },
    { id: "width",   label: { en: "Width", zh: "宽度" },    start: 18, min: 12, max: 36 },
    { id: "height",  label: { en: "Height", zh: "高度" },   start: 74, min: 36, max: 96 },
    { id: "shelves", label: { en: "Shelves", zh: "层数" },  start: 4,  min: 2,  max: 6, count: true },
  ],

  // 3. OPTIONS
  options: [
    { id: "slatted", label: { en: "Slatted shelves", zh: "条形层板" }, start: false },
    { id: "wheels",  label: { en: "Wheels", zh: "脚轮" },              start: false },
  ],

  // Left-to-right positions of each pair of posts
  postPositions(values, settings) {
    const span = values.length - settings.postSize;
    const gaps = Math.ceil(span / settings.maxPostSpacing);
    return Array.from({ length: gaps + 1 }, (_, i) => -span / 2 + (span * i) / gaps);
  },

  // Distance from one shelf to the next
  spacing(values, settings) {
    return (values.height - settings.bottomShelf) / (values.shelves - 1);
  },

  // 4. BUILD
  build(values, settings, shapes) {
    const { length, width, height } = values;
    const { metalThickness: t, postSize, shelfEdge } = settings;
    const half = postSize / 2;
    const postZ = width / 2 - half;
    const postBottom = values.wheels ? settings.wheelHeight : 0;

    for (const x of this.postPositions(values, settings)) {
      for (const z of [-postZ, postZ]) {
        shapes.box({ x: [x - half, x + half], y: [postBottom, height], z: [z - half, z + half] });
        if (values.wheels) {
          const r = settings.wheelDiameter / 2, w = settings.wheelWidth / 2;
          shapes.tube({ from: [x, r, z - w], to: [x, r, z + w], diameter: settings.wheelDiameter });
          shapes.tube({ from: [x, r, z], to: [x, postBottom, z], diameter: 1 });
        }
      }
    }

    // Shelves sit just inside the posts' outer faces
    const shelfX = length / 2 - 0.1, shelfZ = width / 2 - 0.1;
    for (let i = 0; i < values.shelves; i++) {
      // The top shelf is a hair below the posts so the two surfaces don't flicker
      const top = settings.bottomShelf + i * this.spacing(values, settings) - 0.05;
      if (!values.slatted) {
        shapes.pan({ length: shelfX * 2, width: shelfZ * 2, top, edge: shelfEdge, thickness: t });
        continue;
      }
      // Frame
      const y = [top - shelfEdge, top];
      shapes.box({ x: [-shelfX, shelfX], y, z: [shelfZ - 1, shelfZ] });
      shapes.box({ x: [-shelfX, shelfX], y, z: [-shelfZ, -shelfZ + 1] });
      shapes.box({ x: [-shelfX, -shelfX + 1], y, z: [-shelfZ + 1, shelfZ - 1] });
      shapes.box({ x: [shelfX - 1, shelfX], y, z: [-shelfZ + 1, shelfZ - 1] });
      // Slats, evenly spread front to back
      const inside = 2 * (shelfZ - 1);
      const count = Math.floor((inside - settings.slatGap) / (settings.slatWidth + settings.slatGap));
      const gap = (inside - count * settings.slatWidth) / (count + 1);
      for (let s = 0; s < count; s++) {
        const z = -inside / 2 + gap + s * (settings.slatWidth + gap);
        shapes.box({ x: [-shelfX + 1, shelfX - 1], y: [top - t, top], z: [z, z + settings.slatWidth] });
      }
    }
  },

  // MEASURE: the space that the length (x), height (y) and width (z) lines show
  // when "Show dimensions" is checked.
  measure(values) {
    return {
      x: [-values.length / 2, values.length / 2],
      y: [0, values.height],
      z: [-values.width / 2, values.width / 2],
    };
  },
});
