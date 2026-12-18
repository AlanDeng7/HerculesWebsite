// PRODUCT TEMPLATE: Steamer water tank. A closed box with a plain front, a slot in
// the back, a rim around the bottom, and round tubes standing in the bottom.
// The tubes open underneath and lead up into a channel that comes out at the slot.

FabShop.addTemplate({
  id: "water-tank",
  name: { en: "Water tank", zh: "水箱" },
  view: [0.75, 0.55, -1], // opening camera angle: from the back, to show the slot

  // 1. SETTINGS: shop standards, in inches. Change these to match how you build.
  settings: {
    metalThickness: 0.0625,
    rimSize: 1.5,            // the square rim around the bottom
    tubeDiameter: 2,
    tubeLength: 6,
    tubeRows: 4,             // rows of tubes each way (4 x 4 = 16)
    slotFromSides: 2,        // each end of the slot to the side of the tank
    slotHeight: 3,
    slotFromTop: 4.5,        // top of the tank to the top of the slot
    channelFromFront: 2,     // where the channel inside stops, short of the front
  },

  // 2. INPUT FIELDS: none. The tank comes in set sizes (see the choice below).
  fields: [],

  // 3. CHOICES: width x length x height
  choices: [
    {
      id: "size", label: { en: "Size", zh: "尺寸" }, start: "18x18x15",
      list: [
        { value: "18x18x15", label: { en: "18\" × 18\" × 15\"", zh: "18\" × 18\" × 15\"" } },
        { value: "24x24x15", label: { en: "24\" × 24\" × 15\"", zh: "24\" × 24\" × 15\"" } },
      ],
    },
  ],

  options: [],

  // Width (x), length (z) and height (y) from the chosen size, such as "18x18x15".
  sizes(values) {
    const [width, length, height] = values.size.split("x").map(Number);
    return { width, length, height };
  },

  // 4. BUILD
  build(values, settings, shapes) {
    const { width, length, height } = this.sizes(values);
    const { metalThickness: t, rimSize: rim, tubeDiameter, tubeLength, tubeRows } = settings;
    const x = width / 2, z = length / 2;

    // The slot in the back, and the channel behind it
    const slotX = x - settings.slotFromSides;
    const slotTop = height - settings.slotFromTop, slotBottom = slotTop - settings.slotHeight;
    const channelEnd = z - settings.channelFromFront;

    // Tubes: evenly spaced under the channel, centered on the tank
    const spacing = (2 * slotX) / tubeRows;
    const places = Array.from({ length: tubeRows }, (_, i) => (i - (tubeRows - 1) / 2) * spacing);
    const tubes = places.flatMap((tubeX) => places.map((tubeZ) => [tubeX, tubeZ, tubeDiameter]));

    // Front and sides, full height
    shapes.box({ x: [-x, x], y: [0, height], z: [z - t, z] });
    shapes.box({ x: [-x, -x + t], y: [0, height], z: [-z + t, z - t] });
    shapes.box({ x: [x - t, x], y: [0, height], z: [-z + t, z - t] });

    // Back, around the slot
    const back = [-z, -z + t];
    shapes.box({ x: [-x, x], y: [0, slotBottom], z: back });
    shapes.box({ x: [-x, x], y: [slotTop, height], z: back });
    shapes.box({ x: [-x, -slotX], y: [slotBottom, slotTop], z: back });
    shapes.box({ x: [slotX, x], y: [slotBottom, slotTop], z: back });

    // Top
    shapes.box({ x: [-x, x], y: [height - t, height], z: [-z, z] });

    // Rim around the bottom, inside the walls
    const inX = x - t, inZ = z - t;
    shapes.box({ x: [-inX, inX], y: [0, rim], z: [inZ - rim, inZ] });
    shapes.box({ x: [-inX, inX], y: [0, rim], z: [-inZ, -inZ + rim] });
    shapes.box({ x: [-inX, -inX + rim], y: [0, rim], z: [-inZ + rim, inZ - rim] });
    shapes.box({ x: [inX - rim, inX], y: [0, rim], z: [-inZ + rim, inZ - rim] });

    // Bottom of the tank, on top of the rim, with a hole for each tube
    shapes.plate({ x: [-inX, inX], y: [rim, rim + t], z: [-inZ, inZ], holes: tubes });

    // Tubes, open at both ends, from the bottom up to the channel
    const tubeTop = rim + tubeLength;
    tubes.forEach(([tubeX, tubeZ]) =>
      shapes.tube({ from: [tubeX, rim, tubeZ], to: [tubeX, tubeTop, tubeZ], diameter: tubeDiameter, open: true })
    );

    // Channel from the tube tops out to the slot: floor (with holes), roof, sides and closed end
    const channelZ = [-inZ, channelEnd];
    shapes.plate({ x: [-slotX, slotX], y: [tubeTop, tubeTop + t], z: channelZ, holes: tubes });
    shapes.box({ x: [-slotX, slotX], y: [slotTop - t, slotTop], z: channelZ });
    shapes.box({ x: [-slotX, -slotX + t], y: [tubeTop + t, slotTop - t], z: channelZ });
    shapes.box({ x: [slotX - t, slotX], y: [tubeTop + t, slotTop - t], z: channelZ });
    shapes.box({ x: [-slotX, slotX], y: [tubeTop + t, slotTop - t], z: [channelEnd - t, channelEnd] });
  },

  // MEASURE: the space that the width (x), height (y) and length (z) lines show
  // when "Show dimensions" is checked.
  measure(values) {
    const { width, length, height } = this.sizes(values);
    return {
      x: [-width / 2, width / 2],
      y: [0, height],
      z: [-length / 2, length / 2],
    };
  },
});
