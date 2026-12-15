// SETUP ONLY. Draws each product card's picture from a 3D model (see product-pictures.html).
// Products with a designer use their template. Cabinets, kitchen hoods and handrails
// don't have one yet, so they're modelled here, just for their pictures.
// All sizes in inches: x = left to right, y = up, z = back to front.

(function () {
  const template = (id) => FabShop.templates.find((item) => item.id === id);
  const startValues = (product, changes = {}) => {
    const values = {};
    [...product.fields, ...(product.choices || []), ...product.options].forEach((item) => (values[item.id] = item.start));
    return Object.assign(values, changes);
  };
  const fromTemplate = (id, changes) => (shapes) => {
    const product = template(id);
    product.build(startValues(product, changes), product.settings, shapes);
  };
  const t = 0.0625; // sheet thickness

  // ---- Sink: two bowls and a backsplash, like the old photo, plus a wall faucet ----
  function sink(shapes) {
    const product = template("sink");
    const values = startValues(product, { bowls: 2, backsplash: true });
    product.build(values, product.settings, shapes);
    const { width } = product.layout(values, product.settings);
    const wall = -width / 2 + t;                  // front face of the backsplash
    const y = values.height + 4.5;               // faucet height
    shapes.tube({ from: [-4, y, wall + 1], to: [4, y, wall + 1], diameter: 1 });   // body
    for (const x of [-4, 4]) {
      shapes.tube({ from: [x, y, wall], to: [x, y, wall + 1.5], diameter: 0.9 });  // into the backsplash
      shapes.tube({ from: [x, y, wall + 1], to: [x, y + 1.8, wall + 1], diameter: 0.55 }); // handle stem
      shapes.tube({ from: [x - 1.3, y + 1.8, wall + 1], to: [x + 1.3, y + 1.8, wall + 1], diameter: 0.45 }); // lever
    }
    shapes.pipe({ points: [[0, y, wall + 1], [0, y + 5, wall + 1], [0, y + 5, wall + 9], [0, y + 1, wall + 9]], diameter: 0.75, bend: 2 });
  }

  // ---- Cabinet: tall, two doors standing open, four shelves inside ----
  function cabinet(shapes) {
    const w = 36, d = 18, h = 72, base = 3, x = w / 2, z = d / 2;
    shapes.box({ x: [-x, -x + t], y: [base, h], z: [-z, z] });   // sides
    shapes.box({ x: [x - t, x], y: [base, h], z: [-z, z] });
    shapes.box({ x: [-x, x], y: [h - t, h], z: [-z, z] });       // top
    shapes.box({ x: [-x, x], y: [base, base + t], z: [-z, z] }); // bottom
    shapes.box({ x: [-x, x], y: [base, h], z: [-z, -z + t] });   // back
    shapes.box({ x: [-x + 1, x - 1], y: [0, base], z: [-z + 1, z - 1] }); // base
    shapes.box({ x: [-x, x], y: [h - 2, h], z: [z - 1, z] });    // frame above the doors
    shapes.box({ x: [-x, x], y: [base, base + 2], z: [z - 1, z] }); // frame below the doors
    for (let i = 1; i <= 4; i++) {
      const top = base + (i * (h - base)) / 5;
      shapes.box({ x: [-x + t, x - t], y: [top - t, top], z: [-z + t, z - 1.5] });
      shapes.box({ x: [-x + t, x - t], y: [top - 1.25, top], z: [z - 1.5 - t, z - 1.5] }); // front lip
    }
    // Doors, opened all the way, each with a pull handle near its outer edge
    for (const side of [-1, 1]) {
      const inner = side * x, outer = inner + side * 0.9;
      const door = [Math.min(inner, outer), Math.max(inner, outer)];
      shapes.box({ x: door, y: [base + 2, h - 2], z: [z, z + x] });
      const pull = [Math.min(outer, outer + side * 0.6), Math.max(outer, outer + side * 0.6)];
      shapes.box({ x: pull, y: [h / 2 - 5, h / 2 + 5], z: [z + x - 3, z + x - 2] });
    }
  }

  // ---- Kitchen hood: wall-mounted canopy, sloped front, baffle filters inside ----
  // Seen from the side, x is the distance out from the wall and y the height.
  // It runs along z.
  function hood(shapes) {
    const lift = 50, length = 48, z = length / 2; // mounted high, so its shadow falls out of the picture
    const outline = [[0, 0], [0, 24], [22, 24], [30, 12], [30, 0]].map(([x, y]) => [x, y + lift]);
    // A bent sheet along the outline: one thin strip per straight piece
    const strip = (a, b, range) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], size = Math.hypot(dx, dy);
      const nx = (-dy / size) * t, ny = (dx / size) * t;
      shapes.profile({ points: [a, b, [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], z: range });
    };
    for (let i = 0; i < outline.length - 1; i++) strip(outline[i], outline[i + 1], [-z, z]);
    strip([30, lift], [26, lift], [-z, z]); // grease gutter lip along the bottom front
    shapes.profile({ points: outline, z: [-z, -z + t] });   // end panels
    shapes.profile({ points: outline, z: [z - t, z] });
    // Baffle filters: a sloped bank of panels, each with upright fins
    const low = [3, lift + 4], high = [16, lift + 20];
    const panels = 4, gap = 0.5, panel = (length - 2 - gap * (panels - 1)) / panels;
    for (let p = 0; p < panels; p++) {
      const from = -z + 1 + p * (panel + gap), to = from + panel;
      strip(low, high, [from, to]);                                // frame
      for (let f = 0.75; f < panel - 0.5; f += 1.5) {
        const fin = [[low[0] - 0.9, low[1] + 0.6], [high[0] - 0.9, high[1] + 0.6]];
        strip(fin[0], fin[1], [from + f, from + f + 0.6]);         // fins
      }
    }
  }

  // ---- Handrail: round rail with both ends returning to the wall, on two brackets ----
  function handrail(shapes) {
    const y = 300, wall = -3.2, end = 28, rail = 1.5; // mounted high, so its shadow falls out of the picture
    shapes.pipe({ points: [[-end, y, wall], [-end, y, 0], [end, y, 0], [end, y, wall]], diameter: rail, bend: 2.5 });
    const plate = (x, height) => shapes.tube({ from: [x, height, wall - 0.25], to: [x, height, wall + 0.05], diameter: 3 });
    plate(-end, y);
    plate(end, y);
    for (const x of [-12, 12]) {
      const low = y - 3.5;
      plate(x, low);
      shapes.pipe({ points: [[x, low, wall], [x, low, 0], [x, y - rail / 2 - 0.2, 0]], diameter: 0.6, bend: 1.2 });
      shapes.tube({ from: [x, y - rail / 2 - 0.4, 0], to: [x, y - rail / 2 + 0.1, 0], diameter: 1.1 }); // saddle
    }
  }

  // ---- Repairs and more: custom parts made to order ----
  // A perforated panel with a 1" return (like a shop drawing's hole panel),
  // a round tube with a welded flange, and a pair of angle brackets.
  function customWork(shapes) {
    // The panel runs from x = 0 to 46, which keeps the brushed finish from showing a seam.
    const w = 46, h = 27.25, back = 1, left = 0, right = w;
    const circle = (cx, cy, r) => Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    });
    const holes = [];
    for (const cy of [h * 0.3, h * 0.7]) for (let i = 0; i < 4; i++) holes.push(circle(w * (0.125 + i * 0.25), cy, 2.5));
    shapes.profile({ points: [[left, 0], [right, 0], [right, h], [left, h]], z: [-t, 0], holes });
    shapes.box({ x: [left, right], y: [h - t, h], z: [-back, -t] });   // returns, bent back
    shapes.box({ x: [left, right], y: [0, t], z: [-back, -t] });
    shapes.box({ x: [left, left + t], y: [t, h - t], z: [-back, -t] });
    shapes.box({ x: [right - t, right], y: [t, h - t], z: [-back, -t] });

    // Tube with a flange welded on one end, lying in front on the right
    const tubeY = 4.5, tubeZ = 13;
    shapes.tube({ from: [27, tubeY, tubeZ], to: [47, tubeY, tubeZ], diameter: 5 });
    shapes.tube({ from: [47, tubeY, tubeZ], to: [47.4, tubeY, tubeZ], diameter: 9 });

    // Two angle brackets, lying in front on the left
    const leg = 4, thick = 0.1875;
    for (const [start, z] of [[3, [8, 18]], [11, [11, 21]]]) {
      shapes.profile({
        points: [[start, 0], [start + leg, 0], [start + leg, thick], [start + thick, thick], [start + thick, leg], [start, leg]],
        z,
      });
    }
  }

  // file name, how to build it, and the angle to look from
  const pictures = [
    { file: "work-table.jpg", build: fromTemplate("work-table"), view: [0.55, 0.42, 1] },
    { file: "sink.jpg", build: sink, view: [0.5, 0.75, 1] },
    { file: "shelf.jpg", build: fromTemplate("shelf"), view: [0.55, 0.3, 1] },
    { file: "air-duct.jpg", build: fromTemplate("air-duct", { elbow: true }), view: [-0.9, 0.45, 1] },
    { file: "cabinet.jpg", build: cabinet, view: [0.45, 0.2, 1] },
    { file: "kitchen-hood.jpg", build: hood, view: [0.75, -0.8, 0.6] },
    { file: "handrail.jpg", build: handrail, view: [0.35, 0.35, 1] },
    { file: "custom-work.jpg", build: customWork, view: [0.45, 0.4, 1] },
  ];

  const stage = document.getElementById("stage");
  const viewer = FabShop.createViewer(stage); // not "embedded", so it can look from below
  window.pictures = pictures.map(({ file, build, view }) => {
    viewer.show(build, true, view, null);
    // Copy the drawing onto white, cut close around the product, and shrink to card size.
    const source = stage.querySelector("canvas");
    const flat = document.createElement("canvas");
    flat.width = source.width;
    flat.height = source.height;
    const pen = flat.getContext("2d");
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, flat.width, flat.height);
    pen.drawImage(source, 0, 0);
    const { data } = pen.getImageData(0, 0, flat.width, flat.height);
    let left = flat.width, right = 0, top = flat.height, bottom = 0;
    for (let y = 0; y < flat.height; y++) {
      for (let x = 0; x < flat.width; x++) {
        const i = (y * flat.width + x) * 4;
        if (Math.min(data[i], data[i + 1], data[i + 2]) > 246) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    const pad = 12, width = right - left + 1 + 2 * pad, height = bottom - top + 1 + 2 * pad;
    const scale = Math.min(1, 600 / height, 900 / width);
    const out = document.createElement("canvas");
    out.width = Math.round(width * scale);
    out.height = Math.round(height * scale);
    const outPen = out.getContext("2d");
    outPen.fillStyle = "#fff";
    outPen.fillRect(0, 0, out.width, out.height);
    outPen.imageSmoothingQuality = "high";
    outPen.drawImage(flat, left - pad, top - pad, width, height, 0, 0, out.width, out.height);
    const url = out.toDataURL("image/jpeg", 0.9);

    const figure = document.createElement("figure");
    const image = new Image();
    image.src = url;
    image.alt = file;
    const caption = document.createElement("figcaption");
    caption.textContent = file;
    figure.append(image, caption);
    document.getElementById("pictures").append(figure);
    return { file, url };
  });
})();
