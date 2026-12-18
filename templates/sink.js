// PRODUCT TEMPLATE: Stainless steel sink, free-standing, with 1 or 2 bowls.
// Built the way the shop makes it: the bowls are the body, with a rolled front
// and side edge, a tall backsplash with a sloped top, round legs on foot inserts
// in gusset brackets, joined by low bars.
// The overall length and width are worked out from the bowl sizes.

FabShop.addTemplate({
  id: "sink",
  name: { en: "Sink", zh: "水槽" },
  view: [0.45, 0.95, 1], // opening camera angle: higher up, to see into the bowls

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    rollDiameter: 1.5,       // the rolled edge along the front and sides
    bowlGap: 0.125,          // divider between two bowls: their two walls, back to back
    coveRadius: 1,           // rounded inside corners where the bowl walls meet the bottom
    backsplashHeight: 10,    // above the rolled edge
    backsplashSlope: 2,      // the sloped top turns back toward the wall, at 45°
    faucetHole: 1.125,       // round hole in the backsplash over each bowl, halfway up, for a faucet
    drainDiameter: 3.5,
    legDiameter: 1.625,
    legInset: 1.75,          // outside of the body to center of leg
    gussetSize: 3.5,         // square bracket plate under the body, at the top of each leg
    sleeveLength: 3.5,       // the bracket's round sleeve that the leg fits into
    railHeight: 8,           // floor to the bars between the legs
    railDiameter: 1,
    footHeight: 0.75,        // foot insert at the bottom of each leg
    flatEnd: 1.75,           // each bar is pressed flat this far at its ends, where it meets a leg
  },

  // COMMON SIZES: one tap fills in these. Bowl length (left to right) x width (front
  // to back), 12" deep.
  presets: [
    { label: { en: "1 bowl, 24 × 24", zh: "单槽 24 × 24" }, values: { bowls: 1, bowlLength: 24, bowlWidth: 24, bowlDepth: 12 } },
    { label: { en: "2 bowls, 18 × 18", zh: "双槽 18 × 18" }, values: { bowls: 2, bowlLength: 18, bowlWidth: 18, bowlDepth: 12 } },
  ],

  // 2. INPUT FIELDS. "count: true" means a whole number instead of inches.
  fields: [
    { id: "bowlLength", label: { en: "Bowl length", zh: "单槽长度" }, start: 24, min: 10, max: 36 },
    { id: "bowlWidth",  label: { en: "Bowl width", zh: "单槽宽度" },  start: 24, min: 10, max: 30 },
    { id: "bowlDepth",  label: { en: "Bowl depth", zh: "单槽深度" },  start: 12, min: 6,  max: 18 },
    { id: "height",     label: { en: "Height", zh: "高度" },          start: 36, min: 30, max: 42 },
    // "under": shown with a slider below that checkbox, only while it's checked.
    // Left to right; front to back, a drainboard always matches the bowls.
    {
      id: "leftBoardLength", under: "leftBoard", label: { en: "Length", zh: "长度" },
      fullLabel: { en: "Left drainboard length", zh: "左侧沥水板长度" }, start: 18, min: 12, max: 36,
    },
    {
      id: "rightBoardLength", under: "rightBoard", label: { en: "Length", zh: "长度" },
      fullLabel: { en: "Right drainboard length", zh: "右侧沥水板长度" }, start: 18, min: 12, max: 36,
    },
  ],

  // CHOICES: pick one button.
  choices: [
    {
      id: "bowls", label: { en: "Bowls", zh: "水槽数量" }, start: 1,
      list: [
        { value: 1, label: { en: "1 bowl", zh: "单槽" } },
        { value: 2, label: { en: "2 bowls", zh: "双槽" } },
      ],
    },
  ],

  // 3. OPTIONS. Every sink has the tall backsplash, so it isn't one of them.
  options: [
    { id: "leftBoard",  label: { en: "Left drainboard", zh: "左侧沥水板" },   start: false },
    { id: "rightBoard", label: { en: "Right drainboard", zh: "右侧沥水板" }, start: false },
  ],

  // Where everything goes, left to right (x) and back to front (z). Used by parts 4 and 5.
  // The back of the sink is the back face of the backsplash; the sloped top reaches
  // behind it, toward the wall.
  layout(values, settings) {
    const t = settings.metalThickness;
    const roll = settings.rollDiameter / 2;
    const out = 2 * roll - t;                                   // how far the rolled edge sticks out
    const left = values.leftBoard ? values.leftBoardLength : 0;
    const right = values.rightBoard ? values.rightBoardLength : 0;
    const bowls = Number(values.bowls);
    const body = bowls * values.bowlLength + (bowls - 1) * settings.bowlGap + 2 * t;
    const length = out + left + body + right + out;
    const width = t + values.bowlWidth + t + out;
    const back = -width / 2;
    const front = back + 2 * t + values.bowlWidth;              // outside of the front wall
    const bodyLeft = -length / 2 + out + left;                 // outside of the first bowl's left wall
    return { length, width, back, front, bodyLeft, bodyRight: bodyLeft + body, ends: [-length / 2 + out, length / 2 - out], roll };
  },

  // 4. BUILD
  build(values, settings, shapes) {
    const { bowlLength, bowlWidth, bowlDepth, height } = values;
    const bowls = Number(values.bowls);
    const { metalThickness: t, bowlGap, coveRadius: r } = settings;
    const { length, back, front, bodyLeft, bodyRight, ends, roll } = this.layout(values, settings);
    const top = height - roll;          // the bowl walls and flat tops meet the rolled edge here
    const floor = height - bowlDepth;   // inside bottom of the bowls
    const inBack = back + t, inFront = front - t;

    // Points around part of a circle, for bends and holes
    const arc = (cx, cy, radius, from, to, steps = 8) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const a = from + ((to - from) * i) / steps;
        return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
      });
    // A line of points made into sheet metal: thickness t, added on the right-hand side
    // as you walk along the points (side = -1 for the left).
    const sheet = (points, side = 1) => {
      const offset = points.map((p, i) => {
        const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
        return [p[0] + (side * t * dy) / d, p[1] - (side * t * dx) / d];
      });
      return [...points, ...offset.reverse()];
    };

    // Bowls: walls with rounded inside corners at the bottom
    const faucets = []; // where each bowl's faucet hole goes, left to right
    for (let i = 0; i < bowls; i++) {
      const left = bodyLeft + t + i * (bowlLength + bowlGap);
      const right = left + bowlLength;
      const middle = (left + right) / 2, center = (inBack + inFront) / 2;
      // Left and right walls, each rounding into the bottom (seen from the front)
      shapes.profile({ z: [inBack, inFront], points: sheet([[left, top], ...arc(left + r, floor + r, r, Math.PI, 1.5 * Math.PI)]) });
      shapes.profile({ z: [inBack, inFront], points: sheet([...arc(right - r, floor + r, r, 1.5 * Math.PI, 2 * Math.PI), [right, top]]) });
      // The rounded corners along the back and front of the bottom (seen from the side)
      shapes.side({ x: [left, right], points: sheet(arc(inBack + r, floor + r, r, Math.PI, 1.5 * Math.PI)) });
      shapes.side({ x: [left, right], points: sheet(arc(inFront - r, floor + r, r, 1.5 * Math.PI, 2 * Math.PI)) });
      // Bottom, with an open drain hole in the middle
      const drain = settings.drainDiameter;
      shapes.plate({ x: [left, right], y: [floor - t, floor], z: [inBack, inFront], holes: [[middle, center, drain]] });
      // Ridges pressed into the bottom, from each corner toward the drain, to guide the water
      for (const [cx, cz] of [[left + r, inBack + r], [right - r, inBack + r], [left + r, inFront - r], [right - r, inFront - r]]) {
        const dx = middle - cx, dz = center - cz, d = Math.hypot(dx, dz), stop = (d - drain / 2 - 0.4) / d;
        shapes.tube({ from: [cx, floor, cz], to: [cx + dx * stop, floor, cz + dz * stop], diameter: 0.15 });
      }
      // Front and back walls
      const wall = [[left - t, floor + r], [right + t, floor + r], [right + t, top], [left - t, top]];
      shapes.profile({ z: [inFront, front], points: wall });
      shapes.profile({ z: [back, inBack], points: wall });
      faucets.push(middle);
      // Flat top between two bowls, closed in at the front and back (only if they're apart)
      if (i < bowls - 1 && bowlGap > 2 * t + 0.01) {
        const gap = [right + t, right + bowlGap - t];
        shapes.box({ x: gap, y: [top - t, top], z: [inBack, inFront] });
        shapes.box({ x: gap, y: [floor - t, top], z: [inFront, front] });
        shapes.box({ x: gap, y: [floor - t, top], z: [back, inBack] });
      }
    }

    // Drainboards: flat at the top of the bowls, edged underneath
    const skirt = [top - 3, top];
    for (const [from, to, end] of [[ends[0], bodyLeft, ends[0]], [bodyRight, ends[1], ends[1] - t]]) {
      if (to - from < 1) continue;
      shapes.box({ x: [from, to], y: [top - t, top], z: [inBack, front] });
      shapes.box({ x: [from, to], y: skirt, z: [inFront, front] });
      shapes.box({ x: [end, end + t], y: skirt, z: [inBack, inFront] });
    }

    // Rolled edge along the front and both sides, ending at the back
    const rollX = [ends[0] - roll + t, ends[1] + roll - t];
    const rollZ = front + roll - t;
    shapes.pipe({ points: [[rollX[0], top, back], [rollX[0], top, rollZ], [rollX[1], top, rollZ], [rollX[1], top, back]], diameter: 2 * roll, bend: 2 });
    for (const x of rollX) shapes.tube({ from: [x, top, back], to: [x, top, back + 0.05], diameter: 2 * roll });

    // Tall backsplash with a faucet hole halfway up over each bowl,
    // its top sloping back toward the wall at 45°
    const rise = height + settings.backsplashHeight, slope = settings.backsplashSlope;
    const holeY = (top + rise) / 2;
    shapes.profile({
      z: [back, inBack],
      points: [[-length / 2, top], [length / 2, top], [length / 2, rise], [-length / 2, rise]],
      holes: faucets.map((x) => arc(x, holeY, settings.faucetHole / 2, 0, 2 * Math.PI, 32).slice(0, -1)),
    });
    shapes.side({
      x: [-length / 2, length / 2],
      // thickness on the underside, so the top is exactly at its height
      points: sheet([[back, rise], [back - slope, rise + slope]], -1).map(([z, y]) => [z + t, y]),
    });

    // Legs on foot inserts, in gusset brackets, joined by low bars.
    // Under the bowls at each corner, and at the outer end of each drainboard.
    const under = floor - t;
    const legs = [[bodyLeft + settings.legInset, under], [bodyRight - settings.legInset, under]];
    if (values.leftBoard) legs.unshift([ends[0] + settings.legInset, top - t]);
    if (values.rightBoard) legs.push([ends[1] - settings.legInset, top - t]);
    const legZ = [inBack + settings.legInset, front - settings.legInset];
    const leg = settings.legDiameter / 2, foot = settings.footHeight, rail = settings.railHeight;
    const g = settings.gussetSize / 2;
    // A bar between two legs: round in the middle, pressed flat at each end where it meets a leg.
    // along = "z" (front to back, at x = at) or "x" (left to right, at z = at)
    const bar = (along, at, from, to) => {
      const flat = settings.flatEnd, d = settings.railDiameter;
      const a = from + leg * 0.8, b = to - leg * 0.8;
      const point = (p) => (along === "z" ? [at, rail, p] : [p, rail, at]);
      shapes.tube({ from: point(a + flat), to: point(b - flat), diameter: d });
      for (const [p, q] of [[a, a + flat], [b - flat, b]]) {
        const span = [p, q], thin = [at - 0.12, at + 0.12], tall = [rail - 0.65 * d, rail + 0.65 * d];
        shapes.box(along === "z" ? { x: thin, y: tall, z: span } : { x: span, y: tall, z: thin });
      }
    };
    for (const [x, legTop] of legs) {
      for (const z of legZ) {
        shapes.round({ at: [x, z], points: [[0, 0], [leg - 0.06, 0], [leg, 0.06], [leg, 0.3], [leg - 0.2, 0.36], [leg - 0.2, foot], [0, foot]] });
        shapes.tube({ from: [x, foot, z], to: [x, legTop - t, z], diameter: settings.legDiameter });
        shapes.tube({ from: [x, legTop - t - settings.sleeveLength, z], to: [x, legTop - t, z], diameter: settings.legDiameter + 0.3 });
        shapes.box({ x: [x - g, x + g], y: [legTop - t, legTop], z: [z - g, z + g] });
      }
      bar("z", x, legZ[0], legZ[1]);
    }
    bar("x", legZ[0], legs[0][0], legs[legs.length - 1][0]);
  },

  // MEASURE: the space that the length (x), height (y) and width (z) lines show
  // when "Show dimensions" is checked.
  measure(values, settings) {
    const { length, width, front, bodyLeft, bodyRight, ends } = this.layout(values, settings);
    // Each drainboard's length, measured along its front
    const spans = [];
    const label = { en: "Drainboard", zh: "沥水板" };
    if (values.leftBoard) spans.push({ x: [ends[0], bodyLeft], y: values.height, z: front, label });
    if (values.rightBoard) spans.push({ x: [bodyRight, ends[1]], y: values.height, z: front, label });
    return { x: [-length / 2, length / 2], y: [0, values.height], z: [-width / 2, width / 2], spans };
  },
});
