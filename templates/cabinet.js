// PRODUCT TEMPLATE: Stainless steel cabinet, sitting on its bottom, with hinged doors
// (built as pans, with a recessed paddle latch or a bar handle) and shelves inside.
// The doors can be shown open (to see the shelves) or closed.

FabShop.addTemplate({
  id: "cabinet",
  name: { en: "Cabinet", zh: "柜子" },
  view: [0.6, 0.35, 1], // opening camera angle: from the front, a little to the right

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    topEdge: 1.5,            // the top's edges bend down this far
    shelfEdge: 1.5,          // the shelves' edges bend down this far
    shelfGap: 0.5,           // room between the shelves and the sides, back and doors
    doorThickness: 1,        // each door is a pan: the face sheet with its edges bent back this far
    crossBreak: true,        // creases corner to corner inside each door, to keep it flat
    gussetSize: 3,           // triangle brackets in the inside corners of each door
    latchFromEdge: 2.75,     // door's free edge to the middle of the paddle latch
    doorGap: 0.125,          // clearance around the doors
    oneDoorUpTo: 30,         // this long or shorter: one door; longer: two
    handleLength: 12,
    handleDiameter: 0.5,
    handleStandoff: 1.25,    // door to the middle of the handle
    doorsOpen: 115,          // how far the doors swing when shown open, in degrees
  },

  // COMMON SIZES: length x depth x height
  presets: [
    { label: "36 × 24 × 72", values: { length: 36, depth: 24, height: 72 } },
    { label: "48 × 24 × 72", values: { length: 48, depth: 24, height: 72 } },
    { label: "60 × 24 × 72", values: { length: 60, depth: 24, height: 72 } },
  ],

  // 2. INPUT FIELDS. "count: true" means a whole number instead of inches.
  fields: [
    { id: "length",  label: { en: "Length", zh: "长度" },       start: 36, min: 18, max: 72 },
    { id: "depth",   label: { en: "Depth", zh: "深度" },        start: 24, min: 12, max: 30 },
    { id: "height",  label: { en: "Height", zh: "高度" },       start: 72, min: 30, max: 84 },
    { id: "shelves", label: { en: "Shelves inside", zh: "内部层板数" }, start: 3, min: 0, max: 8, count: true },
  ],

  // CHOICES: pick one button.
  choices: [
    {
      id: "handle", label: { en: "Door handle", zh: "门把手" }, start: "latch",
      list: [
        { value: "latch", label: { en: "Recessed paddle latch", zh: "嵌入式扣手锁" } },
        { value: "bar", label: { en: "Bar handle", zh: "立式拉手" } },
      ],
    },
    {
      id: "doors", label: { en: "Doors", zh: "柜门" }, start: "open",
      list: [
        { value: "open", label: { en: "Open", zh: "打开" } },
        { value: "closed", label: { en: "Closed", zh: "关闭" } },
      ],
    },
  ],

  options: [],

  // Heights of the shelves (the top of each), evenly spaced inside the cabinet.
  shelfHeights(values, settings) {
    const bottom = 0, inside = values.height - settings.topEdge - bottom;
    const count = values.shelves;
    return Array.from({ length: count }, (_, i) => Math.round((bottom + (inside * (i + 1)) / (count + 1)) * 4) / 4);
  },

  // 3. BUILD
  build(values, settings, shapes) {
    const { length, depth, height } = values;
    const { metalThickness: t } = settings;
    const low = 0; // the cabinet sits on its bottom, no legs
    const x = length / 2, z = depth / 2;

    // Body: two sides, back and bottom, with a top whose edges bend down
    shapes.box({ x: [-x, -x + t], y: [low, height - t], z: [-z, z] });
    shapes.box({ x: [x - t, x], y: [low, height - t], z: [-z, z] });
    shapes.box({ x: [-x + t, x - t], y: [low, height - t], z: [-z, -z + t] });
    shapes.pan({ length, width: depth, top: low + settings.shelfEdge, edge: settings.shelfEdge, thickness: t });
    shapes.pan({ length, width: depth, top: height, edge: settings.topEdge, thickness: t });

    // Shelves inside, edges bent down
    const gap = settings.shelfGap;
    const shelfLength = length - 2 * t - 2 * gap;
    const shelfDepth = depth - t - 2 * gap - settings.doorThickness;
    const shelfZ = -z + t + gap + shelfDepth / 2;
    for (const top of this.shelfHeights(values, settings)) {
      // A shelf with its front and back edges bent down, set back clear of the doors
      shapes.box({ x: [-shelfLength / 2, shelfLength / 2], y: [top - t, top], z: [shelfZ - shelfDepth / 2, shelfZ + shelfDepth / 2] });
      shapes.box({ x: [-shelfLength / 2, shelfLength / 2], y: [top - settings.shelfEdge, top - t], z: [shelfZ + shelfDepth / 2 - t, shelfZ + shelfDepth / 2] });
      shapes.box({ x: [-shelfLength / 2, shelfLength / 2], y: [top - settings.shelfEdge, top - t], z: [shelfZ - shelfDepth / 2, shelfZ - shelfDepth / 2 + t] });
    }

    // Doors, open or closed. Each door is a pan: a face sheet with its four edges bent back,
    // creased corner to corner inside, with a triangle bracket in each inside corner.
    // The handle is a recessed paddle latch (its lock body shows inside the door) or a bar.
    const doors = length <= settings.oneDoorUpTo ? 1 : 2;
    const thick = settings.doorThickness, dg = settings.doorGap;
    const doorWidth = length / doors - dg * (doors + 1) / doors;
    const [y0, y1] = [low + dg, height - settings.topEdge - dg];
    const middle = (y0 + y1) / 2;
    const angle = values.doors === "closed" ? 0 : (settings.doorsOpen * Math.PI) / 180;
    for (const side of doors === 1 ? [-1] : [-1, 1]) { // the left door, and a right one when there are two
      // Seen from above: from the hinge, along the door (d) and out from its outside face (n).
      // "along" runs from the hinge (0) to the free edge (doorWidth); "out" from the back
      // of the door (0) to its outside face (thick).
      const hinge = [side * x, z];
      const d = [-side * Math.cos(angle), Math.sin(angle)];
      const n = [side * Math.sin(angle), Math.cos(angle)];
      const at = (along, out) => [hinge[0] + along * d[0] + out * n[0], hinge[1] + along * d[1] + out * n[1]];
      const point = (along, out, y) => { const [px, pz] = at(along, out); return [px, y, pz]; };
      const slab = ([a0, a1], [o0, o1], y) => shapes.plate({ points: [at(a0, o0), at(a1, o0), at(a1, o1), at(a0, o1)], y });

      // Face sheet, with an opening for the latch's pocket
      const face = [thick - t, thick];
      const latch = values.handle === "latch";
      const latchAt = doorWidth - settings.latchFromEdge;
      const pocket = { along: [latchAt - 1.625, latchAt + 1.625], y: [middle - 1.375, middle + 1.375] };
      if (latch) {
        slab([0, pocket.along[0]], face, [y0, y1]);
        slab([pocket.along[1], doorWidth], face, [y0, y1]);
        slab(pocket.along, face, [y0, pocket.y[0]]);
        slab(pocket.along, face, [pocket.y[1], y1]);
      } else {
        slab([0, doorWidth], face, [y0, y1]);
      }
      // The four edges, bent back
      const back = [0, thick - t];
      slab([0, t], back, [y0, y1]);
      slab([doorWidth - t, doorWidth], back, [y0, y1]);
      slab([t, doorWidth - t], back, [y1 - t, y1]);
      slab([t, doorWidth - t], back, [y0, y0 + t]);
      // Creases corner to corner, just inside the face
      if (settings.crossBreak) {
        const o = thick - t - 0.03;
        shapes.tube({ from: point(t, o, y0 + t), to: point(doorWidth - t, o, y1 - t), diameter: 0.08 });
        shapes.tube({ from: point(t, o, y1 - t), to: point(doorWidth - t, o, y0 + t), diameter: 0.08 });
      }
      // Triangle brackets in the four inside corners, joining the bent edges
      const g = settings.gussetSize, o = 0.15;
      for (const [a, ay] of [[t, 1], [doorWidth - t, -1]]) {
        for (const [y, sy] of [[y0 + t, 1], [y1 - t, -1]]) {
          shapes.flat({ points: [point(a, o, y), point(a + ay * g, o, y), point(a, o, y + sy * g)] });
        }
      }

      if (latch) {
        // Pocket pressed into the face, a frame around it, and the paddle inside
        const deep = thick - 0.75;
        slab(pocket.along, [deep - t, deep], pocket.y);
        slab([pocket.along[0], pocket.along[0] + t], [deep, thick], pocket.y);
        slab([pocket.along[1] - t, pocket.along[1]], [deep, thick], pocket.y);
        slab(pocket.along, [deep, thick], [pocket.y[0], pocket.y[0] + t]);
        slab(pocket.along, [deep, thick], [pocket.y[1] - t, pocket.y[1]]);
        const frame = { along: [latchAt - 2.125, latchAt + 2.125], y: [middle - 2.25, middle + 2.25] };
        const rim = [thick, thick + 0.06];
        slab([frame.along[0], pocket.along[0]], rim, frame.y);
        slab([pocket.along[1], frame.along[1]], rim, frame.y);
        slab(pocket.along, rim, [frame.y[0], pocket.y[0]]);
        slab(pocket.along, rim, [pocket.y[1], frame.y[1]]);
        slab([latchAt - 1.2, latchAt + 1.2], [deep + 0.2, deep + 0.35], [middle - 0.95, middle + 0.95]);
        // The lock body behind the pocket, inside the door
        slab([latchAt - 2, latchAt + 2], [-0.6, deep - t], [middle - 1.5, middle + 1.5]);
      } else {
        // Upright bar handle near the free edge, standing off the face
        const handleY = [middle - settings.handleLength / 2, middle + settings.handleLength / 2];
        const grip = point(doorWidth - 2, thick + settings.handleStandoff, 0), base = point(doorWidth - 2, thick, 0);
        shapes.tube({ from: [grip[0], handleY[0], grip[2]], to: [grip[0], handleY[1], grip[2]], diameter: settings.handleDiameter });
        for (const y of handleY) {
          shapes.tube({ from: [base[0], y, base[2]], to: [grip[0], y, grip[2]], diameter: settings.handleDiameter * 0.8 });
        }
      }
      for (const y of [y0 + 6, y1 - 6]) {
        shapes.tube({ from: [hinge[0], y - 2, hinge[1]], to: [hinge[0], y + 2, hinge[1]], diameter: 0.4 });
      }
    }
  },

  // MEASURE: the space that the length (x), height (y) and width (z) lines show
  // when "Show dimensions" is checked. The open doors aren't counted.
  measure(values) {
    return {
      x: [-values.length / 2, values.length / 2], y: [0, values.height], z: [-values.depth / 2, values.depth / 2],
      labels: { width: { en: "Depth", zh: "深度" } },
    };
  },
});
