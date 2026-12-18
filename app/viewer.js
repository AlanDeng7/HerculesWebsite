// The 3D view: camera, lights, steel material and mouse rotation.
// It knows nothing about tables or sinks. Templates tell it what to draw
// using the "shapes" below.
//
// All measurements are in inches.
//   x = left to right, 0 is the middle of the product
//   y = up, 0 is the floor
//   z = back to front, 0 is the middle, positive is toward the front

// When "embedded" in a scrolling page, the model only turns: scrolling over it
// scrolls the page, and the view always fits the whole product.

FabShop.createViewer = function (container, embedded = false) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 20000);

  // Gives the steel something to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(makeStudio(), 0.03).texture;

  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.1;
  scene.add(sun, sun.target);

  // An invisible floor that only shows the shadow. The shadow is tinted
  // dark navy, not black, so it sits naturally on the blue background.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.ShadowMaterial({
      color: new THREE.Color(0x041a33).convertSRGBToLinear(), opacity: 0.3, toneMapped: false,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const steel = new THREE.MeshStandardMaterial({
    color: 0xd3d8dd, metalness: 1, roughness: 0.3, map: makeBrushedGrain(),
  });
  // Thin see-through lines on the edges. Where two parts share an edge, the
  // stencil makes sure each spot is shaded once, so the lines fade as one
  // group instead of looking darker where they overlap.
  const edgeLine = new THREE.LineBasicMaterial({
    color: 0x3a4550, transparent: true, opacity: 0.45,
    stencilWrite: true, stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  });

  // The picture is redrawn only when something changes.
  const draw = () => {
    // Start drawing just in front of the product, which keeps thin metal from flickering.
    camera.near = Math.max(1, camera.position.distanceTo(sphere.center) - 2 * sphere.radius);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    drawMeasure();
  };
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.addEventListener("change", draw);
  if (embedded) {
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI / 2; // stay above the floor (the Bottom button lifts this)
    // On touch screens, swipe sideways to turn and up or down to scroll.
    renderer.domElement.style.touchAction = "pan-y";
  }

  // A gray room with light panels, seen only as reflections in the steel.
  function makeStudio() {
    const studio = new THREE.Scene();
    function panel(brightness, size, position, side = THREE.FrontSide) {
      const material = new THREE.MeshBasicMaterial({ side });
      material.color.setScalar(brightness);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.position.set(...position);
      studio.add(mesh);
    }
    panel(0.3, [40, 40, 40], [0, 0, 0], THREE.BackSide);      // walls
    panel(0.14, [39, 0.5, 39], [0, -14, 0]);                  // dark floor
    panel(2.6, [14, 0.5, 10], [3, 17, -4]);                   // ceiling lights
    panel(1.6, [5, 0.5, 30], [-13, 17, 0]);
    panel(1.5, [10, 14, 0.5], [-9, 5, -19]);                  // wall lights
    panel(1.0, [8, 18, 0.5], [12, 4, -19]);
    panel(1.5, [0.5, 14, 14], [-19, 3, 5]);
    panel(0.8, [0.5, 20, 10], [19, 3, -4]);
    panel(0.9, [16, 10, 0.5], [4, 4, 19]);
    return studio;
  }

  // Fine streaks, like a brushed finish.
  function makeBrushedGrain() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#f0f0f0";
    pen.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const shade = 205 + Math.floor(Math.random() * 50);
      pen.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.35)`;
      pen.fillRect(Math.random() * 512 - 150, Math.random() * 512, 100 + Math.random() * 300, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  // ---- Length, width and height lines ----

  // These are drawn flat, on top of the 3D picture, so they stay sharp and easy to read.
  let measure = null; // { x, y, z, labels } from the template, or null when turned off
  const overlay = document.createElement("div");
  overlay.className = "measure";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `<svg><defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9"
      markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z"/></marker>
    </defs><g class="ends"></g></svg>`;
  container.appendChild(overlay);

  // One dimension line: the arrow, two short lines to the product, and its label.
  // The short lines all go in one group, which is faded as a whole (see site.css).
  const measureParts = {};
  function makeMeasurePart(name) {
    const svg = overlay.firstChild;
    const line = (className) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", "line");
      node.setAttribute("class", className);
      (className === "end" ? svg.querySelector(".ends") : svg).append(node);
      return node;
    };
    const label = document.createElement("span");
    overlay.append(label);
    measureParts[name] = { main: line("arrow"), ends: [line("end"), line("end")], label };
  }
  ["length", "width", "height"].forEach(makeMeasurePart);

  function drawMeasure() {
    overlay.hidden = !measure;
    if (!measure) return;
    const { x, y, z, labels } = measure;
    const width = container.clientWidth, height = container.clientHeight;
    const gap = sphere.radius * 0.11; // space between the product and the lines

    // Keep the lines on the sides facing the customer as the model turns.
    const right = camera.position.x >= sphere.center.x;
    const front = camera.position.z >= sphere.center.z;
    const nearX = right ? x[1] : x[0], farX = right ? x[0] : x[1];
    const nearZ = front ? z[1] : z[0], farZ = front ? z[0] : z[1];
    const outX = right ? gap : -gap, outZ = front ? gap : -gap;

    const toScreen = ([px, py, pz]) => {
      const point = new THREE.Vector3(px, py, pz).project(camera);
      return { x: (point.x + 1) / 2 * width, y: (1 - point.y) / 2 * height, behind: point.z > 1 };
    };
    const place = (node, a, b) => {
      node.setAttribute("x1", a.x); node.setAttribute("y1", a.y);
      node.setAttribute("x2", b.x); node.setAttribute("y2", b.y);
    };
    const clamp = (value, space, total) => Math.max(space, Math.min(total - space, value));

    // Each line runs between two corners of the product, moved outward by "out".
    // It's left out when it points almost straight at the customer ("along").
    function dimension(name, along, corners, out, text = labels[name]) {
      if (!measureParts[name]) makeMeasurePart(name);
      const { main, ends, label } = measureParts[name];
      const base = corners.map(toScreen);
      const moved = corners.map((corner) => toScreen(corner.map((value, i) => value + out[i])));
      const hidden = Math.abs(along) > 0.96 || [...base, ...moved].some((point) => point.behind);
      [main, ...ends, label].forEach((node) => (node.style.display = hidden ? "none" : ""));
      if (hidden) return;
      place(main, ...moved);
      ends.forEach((node, i) => place(node, base[i], moved[i]));
      label.textContent = text;
      const left = clamp((moved[0].x + moved[1].x) / 2, label.offsetWidth / 2 + 6, width);
      const top = clamp((moved[0].y + moved[1].y) / 2, label.offsetHeight / 2 + 6, height);
      label.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
    }

    // Length and width run along the floor, in front of the product. Seen from
    // high up they move to its top, and seen from the side they drop just below it.
    const toCamera = camera.position.clone().sub(controls.target).normalize();
    const level = toCamera.y > 0.8 ? y[1] : y[0];
    const low = toCamera.y < 0.2 && toCamera.y > -0.8; // from below, they stay on the bottom edges
    dimension("length", toCamera.x, [[x[0], level, nearZ], [x[1], level, nearZ]], low ? [0, -gap, 0] : [0, 0, outZ]);
    dimension("width", toCamera.z, [[nearX, level, z[0]], [nearX, level, z[1]]], low ? [0, -gap, 0] : [outX, 0, 0]);

    // Height stands beside the product, on its outer edge.
    const facingSide = Math.abs(toCamera.x) > Math.abs(toCamera.z);
    const corner = facingSide ? [nearX, farZ] : [farX, nearZ];
    dimension("height", toCamera.y, y.map((value) => [corner[0], value, corner[1]]),
      facingSide ? [0, 0, -outZ] : [-outX, 0, 0]);

    // Extra heights, such as a backsplash, continue the height line upward,
    // drawn at the depth where that part stands.
    const above = measure.above || [];
    above.forEach((part, i) => {
      const at = facingSide ? [nearX, part.z] : [farX, part.z];
      const away = part.z < (z[0] + z[1]) / 2 ? -gap : gap;
      dimension(`above${i}`, toCamera.y, part.y.map((value) => [at[0], value, at[1]]),
        facingSide ? [0, 0, away] : [-outX, 0, 0], part.label);
    });
    // Parts measured left to right, such as a sink's drainboards: just above them.
    const spans = measure.spans || [];
    spans.forEach((span, i) => {
      dimension(`span${i}`, toCamera.x, span.x.map((value) => [value, span.y, span.z]), [0, gap * 0.5, 0], span.label);
    });
    // Hide lines left over from a product that had more of them.
    for (const [name, used] of [["above", above.length], ["span", spans.length]]) {
      for (let i = used; measureParts[`${name}${i}`]; i++) {
        const { main, ends, label } = measureParts[`${name}${i}`];
        [main, ...ends, label].forEach((node) => (node.style.display = "none"));
      }
    }
  }

  // ---- Camera ----

  let model = null;
  let view = [0.55, 0.42, 1]; // the angle to start from
  let sphere = new THREE.Sphere(new THREE.Vector3(), 50);

  // How far back the camera must be to see the whole product at any angle.
  function fitDistance() {
    const vertical = THREE.MathUtils.degToRad(camera.fov) / 2;
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    return (sphere.radius / Math.sin(Math.min(vertical, horizontal))) * 1.02;
  }

  function setDistance(distance) {
    const direction = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(direction, distance);
  }

  // A wide lens looks natural. A narrow one, from far away, looks flat like a shop drawing.
  const naturalLens = 35, flatLens = 5;

  function aimFrom(direction, lens) {
    camera.fov = lens;
    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).add(new THREE.Vector3(...direction));
    setDistance(fitDistance());
    controls.update();
    draw();
  }

  // On the front page the camera stays above the floor, except in the bottom view.
  const floorLimit = controls.maxPolarAngle;
  const allowBelow = (yes) => (controls.maxPolarAngle = yes ? Math.PI : floorLimit);

  const resetView = () => {
    allowBelow(false);
    aimFrom(view, naturalLens);
  };

  // Straight-on views, named for the side you're looking at when you stand in front.
  const sides = {
    top: [0, 1, 0.0001], // a hair forward, so the front edge is at the bottom
    bottom: [0, -1, 0.0001], // from underneath, with the front edge at the top
    front: [0, 0, 1],
    back: [0, 0, -1],
    left: [-1, 0, 0],
    right: [1, 0, 0],
  };
  const lookFrom = (side) => {
    allowBelow(side === "bottom");
    aimFrom(sides[side], flatLens);
  };

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    const oldFit = fitDistance();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    // Keep the product the same relative size as the window changes shape.
    setDistance(controls.getDistance() * (fitDistance() / oldFit));
    controls.update();
    draw();
  }

  // Swap in a new model. The viewing angle is kept, unless newProduct is true.
  // startView is the product's own opening angle, if it has one.
  // newMeasure is the length, width and height to show, or null for none.
  function show(buildModel, newProduct, startView = [0.55, 0.42, 1], newMeasure = null) {
    view = startView;
    const group = new THREE.Group();
    buildModel(FabShop.makeShapes(group, steel, edgeLine, true)); // if this fails, the old model stays up

    if (model) {
      scene.remove(model);
      model.traverse((part) => part.geometry && part.geometry.dispose());
    }
    model = group;
    measure = newMeasure;
    scene.add(model);

    const oldFit = fitDistance();
    const oldCenter = sphere.center.clone();
    new THREE.Box3().setFromObject(model).getBoundingSphere(sphere);
    if (measure) sphere.radius *= 1.15; // leave room for the lines

    const r = sphere.radius;
    sun.target.position.copy(sphere.center);
    sun.position.copy(sphere.center).add(new THREE.Vector3(0.5 * r, 2 * r, 0.8 * r));
    Object.assign(sun.shadow.camera, {
      left: -1.5 * r, right: 1.5 * r, top: 1.5 * r, bottom: -1.5 * r, near: 0.1, far: 5 * r,
    });
    sun.shadow.camera.updateProjectionMatrix();

    if (newProduct) {
      resetView();
      return;
    }
    const shift = sphere.center.clone().sub(oldCenter);
    controls.target.add(shift);
    camera.position.add(shift);
    // Back up if the product just outgrew the view, but respect a manual zoom-in.
    const distance = controls.getDistance();
    if (embedded || (distance >= oldFit * 0.99 && distance < fitDistance())) setDistance(fitDistance());
    controls.update();
    draw();
  }

  camera.position.set(0, 0, 100);
  resize();
  new ResizeObserver(resize).observe(container);

  return { show, resetView, lookFrom };
};

// ---- Shapes that templates can use ----
// Builds a template's model into "group", in the given surface and edge materials.
// The 3D view and the shop drawings (app/drawing.js) both use it, so they always match.

FabShop.makeShapes = function (group, surface, edges, shadows = false) {
  // Open tubes show their inside, so they need a finish on both faces. Made once and kept.
  function bothSides() {
    if (!surface.userData.bothSides) surface.userData.bothSides = Object.assign(surface.clone(), { side: THREE.DoubleSide });
    return surface.userData.bothSides;
  }

  function add(geometry, material = surface) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = shadows;
    group.add(mesh);
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), edges));
    return mesh;
  }

  const shapes = {
    // A block or flat sheet: box({ x: [from, to], y: [from, to], z: [from, to] })
    box({ x, y, z }) {
      const mesh = add(new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]));
      mesh.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
    },

    // A round tube between two points, at any angle:
    // tube({ from: [x, y, z], to: [x, y, z], diameter, open })   open: true = hollow, ends open
    tube({ from, to, diameter, open = false }) {
      const start = new THREE.Vector3(...from);
      const end = new THREE.Vector3(...to);
      const direction = end.clone().sub(start);
      const geometry = new THREE.CylinderGeometry(diameter / 2, diameter / 2, direction.length(), 32, 1, open);
      const mesh = add(geometry, open ? bothSides() : surface);
      mesh.position.copy(start).add(end).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    },

    // A round tube through several points, bent smoothly at each corner, like a handrail:
    // pipe({ points: [[x, y, z], [x, y, z], ...], diameter, bend })   bend = radius of each bend
    pipe({ points, diameter, bend }) {
      const corners = points.map((point) => new THREE.Vector3(...point));
      const path = new THREE.CurvePath();
      let start = corners[0];
      for (let i = 1; i < corners.length - 1; i++) {
        const before = corners[i].clone().sub(corners[i - 1]);
        const after = corners[i + 1].clone().sub(corners[i]);
        const radius = Math.min(bend, before.length() / 2, after.length() / 2);
        const into = corners[i].clone().addScaledVector(before.normalize(), -radius);
        const out = corners[i].clone().addScaledVector(after.normalize(), radius);
        path.add(new THREE.LineCurve3(start, into));
        path.add(new THREE.QuadraticBezierCurve3(into, corners[i], out));
        start = out;
      }
      path.add(new THREE.LineCurve3(start, corners[corners.length - 1]));
      add(new THREE.TubeGeometry(path, 40 * corners.length, diameter / 2, 32, false));
    },

    // Any outline, drawn in x and y, stretched from back to front:
    // profile({ points: [[x, y], [x, y], ...], z: [from, to], holes })
    // holes (optional) = outlines to cut out of it, drawn the same way.
    profile({ points, z, holes = [] }) {
      const toPath = (outline) => outline.map(([x, y]) => new THREE.Vector2(x, y));
      const outline = new THREE.Shape(toPath(points));
      holes.forEach((hole) => outline.holes.push(new THREE.Path(toPath(hole))));
      const geometry = new THREE.ExtrudeGeometry(outline, { depth: z[1] - z[0], bevelEnabled: false });
      const uv = geometry.attributes.uv; // scale the brushed finish to match the other shapes
      for (let i = 0; i < uv.array.length; i++) uv.array[i] /= 48;
      add(geometry).position.z = z[0];
    },

    // Any outline, drawn in z (back to front) and y, stretched from left to right:
    // side({ points: [[z, y], [z, y], ...], x: [from, to] })   for bends seen from the side,
    // such as a backsplash with a sloped top
    side({ points, x }) {
      const outline = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
      const geometry = new THREE.ExtrudeGeometry(outline, { depth: x[1] - x[0], bevelEnabled: false });
      geometry.rotateY(-Math.PI / 2); // the outline's first number becomes z, stretched toward -x
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.array.length; i++) uv.array[i] /= 48;
      add(geometry).position.x = x[1];
    },

    // A thin flat sheet through any corner points (all in one plane), at any angle,
    // such as a triangle bracket inside a door: flat({ points: [[x, y, z], [x, y, z], [x, y, z], ...] })
    flat({ points }) {
      const corners = points.map((point) => new THREE.Vector3(...point));
      const geometry = new THREE.BufferGeometry().setFromPoints(
        corners.slice(1, -1).flatMap((corner, i) => [corners[0], corner, corners[i + 2]]));
      geometry.computeVertexNormals();
      add(geometry, bothSides());
    },

    // A round part turned on an upright line, such as a foot insert:
    // round({ at: [x, z], points: [[radius, y], [radius, y], ...] })   from the bottom up
    round({ at, points }) {
      const geometry = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 32);
      add(geometry).position.set(at[0], 0, at[1]);
    },

    // A flat sheet lying level, with round holes cut through it:
    // plate({ x: [from, to], y: [from, to], z: [from, to], holes: [[x, z, diameter], ...] })
    // Or any outline seen from above, instead of x and z: plate({ points: [[x, z], ...], y }),
    // such as a door swung open at an angle.
    plate({ x, y, z, holes = [], points }) {
      // Drawn flat in x and z, then stood up the right way: the outline's second number becomes z.
      const corners = points || [[x[0], z[0]], [x[1], z[0]], [x[1], z[1]], [x[0], z[1]]];
      const outline = new THREE.Shape(corners.map(([a, b]) => new THREE.Vector2(a, b)));
      holes.forEach(([centerX, centerZ, diameter]) => {
        const hole = new THREE.Path();
        hole.absarc(centerX, centerZ, diameter / 2, 0, Math.PI * 2, true);
        outline.holes.push(hole);
      });
      const geometry = new THREE.ExtrudeGeometry(outline, { depth: y[1] - y[0], bevelEnabled: false, curveSegments: 32 });
      geometry.rotateX(Math.PI / 2); // extruded toward -y, outline in x and z
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.array.length; i++) uv.array[i] /= 48;
      add(geometry).position.y = y[1];
    },

    // A flat sheet with all four edges bent down, such as a table top or shelf:
    // pan({ length, width, top, edge, thickness })   top = height of its upper face
    pan({ length, width, top, edge, thickness }) {
      const x = length / 2, z = width / 2, t = thickness;
      const flange = [top - edge, top - t];
      shapes.box({ x: [-x, x], y: [top - t, top], z: [-z, z] });
      shapes.box({ x: [-x, x], y: flange, z: [z - t, z] });
      shapes.box({ x: [-x, x], y: flange, z: [-z, -z + t] });
      shapes.box({ x: [-x, -x + t], y: flange, z: [-z + t, z - t] });
      shapes.box({ x: [x - t, x], y: flange, z: [-z + t, z - t] });
    },
  };
  return shapes;
};
