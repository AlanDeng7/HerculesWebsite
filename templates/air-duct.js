// PRODUCT TEMPLATE: Rectangular air duct, with an optional 90-degree elbow.

FabShop.addTemplate({
  id: "air-duct",
  name: { en: "Air duct", zh: "风管" },
  view: [-0.9, 0.5, 1], // opening camera angle: from the open end

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    flangeSize: 1.25,        // how far the end flanges stick out
    flangeThickness: 0.25,
    elbowRadius: 6,          // inside curve of the elbow
  },

  // 2. INPUT FIELDS
  fields: [
    { id: "length", label: { en: "Length", zh: "长度" }, start: 48, min: 12, max: 120 },
    { id: "width",  label: { en: "Width", zh: "宽度" },  start: 18, min: 4,  max: 60 },
    { id: "height", label: { en: "Height", zh: "高度" }, start: 12, min: 4,  max: 60 },
  ],

  // 3. OPTIONS
  options: [
    { id: "flanges", label: { en: "End flanges", zh: "法兰" },    start: true },
    { id: "elbow",   label: { en: "90° elbow", zh: "90° 弯头" }, start: false },
  ],

  // 4. BUILD
  build(values, settings, shapes) {
    const t = settings.metalThickness;
    const endX = values.length / 2, endZ = values.width / 2;
    const size = settings.flangeSize, thick = settings.flangeThickness;
    const bottom = values.flanges ? size : 0; // flanges hold the duct off the floor
    const top = bottom + values.height;

    // Straight section
    shapes.box({ x: [-endX, endX], y: [bottom, bottom + t], z: [-endZ, endZ] });
    shapes.box({ x: [-endX, endX], y: [top - t, top], z: [-endZ, endZ] });
    shapes.box({ x: [-endX, endX], y: [bottom + t, top - t], z: [endZ - t, endZ] });
    shapes.box({ x: [-endX, endX], y: [bottom + t, top - t], z: [-endZ, -endZ + t] });

    // Elbow, turning up at the right-hand end
    const inner = settings.elbowRadius;
    const outer = inner + values.height;
    if (values.elbow) {
      // A curved band between two radii, from side to side (z)
      const band = (from, to, z) => {
        const arc = (radius) => Array.from({ length: 25 }, (_, i) => {
          const angle = -Math.PI / 2 + (Math.PI / 2) * (i / 24);
          return [endX + radius * Math.cos(angle), top + inner + radius * Math.sin(angle)];
        });
        shapes.profile({ points: [...arc(from), ...arc(to).reverse()], z });
      };
      band(inner, inner + t, [-endZ, endZ]);
      band(outer - t, outer, [-endZ, endZ]);
      band(inner + t, outer - t, [endZ - t, endZ]);
      band(inner + t, outer - t, [-endZ, -endZ + t]);
    }

    if (values.flanges) {
      // A frame around the duct. Upright ones stand at the ends of the straight section.
      const upright = (x) => {
        const y = [bottom - size, top + size], z = endZ + size;
        shapes.box({ x, y: [top, y[1]], z: [-z, z] });
        shapes.box({ x, y: [y[0], bottom], z: [-z, z] });
        shapes.box({ x, y: [bottom, top], z: [endZ, z] });
        shapes.box({ x, y: [bottom, top], z: [-z, -endZ] });
      };
      upright([-endX, -endX + thick]);
      upright([endX - thick, endX]);

      if (values.elbow) {
        // Flat one around the elbow's top opening
        const x1 = endX + inner, x2 = endX + outer, z = endZ + size;
        const y = [top + inner - thick, top + inner];
        shapes.box({ x: [x1 - size, x1], y, z: [-z, z] });
        shapes.box({ x: [x2, x2 + size], y, z: [-z, z] });
        shapes.box({ x: [x1, x2], y, z: [endZ, z] });
        shapes.box({ x: [x1, x2], y, z: [-z, -endZ] });
      }
    }
  },

  // MEASURE: the space that the length (x), height (y) and width (z) lines show
  // when "Show dimensions" is checked.
  measure(values, settings) {
    const bottom = values.flanges ? settings.flangeSize : 0;
    return {
      x: [-values.length / 2, values.length / 2],
      y: [bottom, bottom + values.height],
      z: [-values.width / 2, values.width / 2],
    };
  },
});
