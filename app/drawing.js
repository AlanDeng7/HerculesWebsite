// Shop drawings: turns a design into a printable 17" x 11" sheet with a top,
// front and left view, an isometric view, dimensions and a title block.
//
// Each view is drawn from the same 3D model as the designer (FabShop.makeShapes),
// so the drawing always matches what the customer saw. The views are traced
// as clean lines: wherever the surface turns a corner or one part sits in
// front of another, a line is drawn. Dimensions are added on top, in inches.

FabShop.drawing = (function () {
  const SHEET = { width: 17, height: 11 }; // inches of paper
  const DPI = 300;                          // detail of the traced views when printed
  const INK = [17, 24, 33];                 // line colour
  const ISO_FILL = [216, 222, 229];         // the isometric view is shaded light gray

  // ---- Tracing a view into lines ----

  let renderer = null;
  function getRenderer() {
    if (!renderer) renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    return renderer;
  }

  // Looks at "group" from "direction" (with "up" as up) through a flat, drawing-style lens.
  // Returns the traced picture, plus how model inches map onto it.
  function trace(group, direction, up, pixelsPerInch, fill) {
    const center = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
    const camera = new THREE.OrthographicCamera();
    camera.up.copy(up);
    camera.position.copy(center).addScaledVector(direction.clone().normalize(), 10000);
    camera.lookAt(center);
    camera.updateMatrixWorld();

    // The product's extent as seen from here (camera space).
    const box = new THREE.Box3();
    group.traverse((part) => {
      if (!part.isMesh) return;
      part.geometry.computeBoundingBox();
      const corners = part.geometry.boundingBox;
      for (const x of [corners.min.x, corners.max.x])
        for (const y of [corners.min.y, corners.max.y])
          for (const z of [corners.min.z, corners.max.z])
            box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(part.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
    });
    // Keep the picture within what any graphics card can draw.
    pixelsPerInch = Math.min(pixelsPerInch, 4000 / Math.max(box.max.x - box.min.x, box.max.y - box.min.y));
    const pad = 3 / pixelsPerInch; // room for the outline at the edges
    Object.assign(camera, {
      left: box.min.x - pad, right: box.max.x + pad, bottom: box.min.y - pad, top: box.max.y + pad,
      near: -box.max.z - 1, far: -box.min.z + 1,
    });
    camera.updateProjectionMatrix();

    const width = Math.max(8, Math.round((camera.right - camera.left) * pixelsPerInch));
    const height = Math.max(8, Math.round((camera.top - camera.bottom) * pixelsPerInch));
    const gl = getRenderer();
    const target = new THREE.WebGLRenderTarget(width, height);
    const scene = new THREE.Scene();
    scene.add(group);

    function read(material) {
      scene.overrideMaterial = material;
      gl.setRenderTarget(target);
      gl.setClearColor(0x000000, 0);
      gl.clear();
      gl.render(scene, camera);
      const pixels = new Uint8Array(width * height * 4);
      gl.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      return pixels;
    }
    const normals = read(new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }));
    const depths = read(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
    gl.setRenderTarget(null);
    target.dispose();
    scene.remove(group);

    // Depth is packed into four bytes; this unpacks it (0 = nearest, 1 = farthest).
    const depthAt = (i) =>
      (depths[i] / 16777216 + depths[i + 1] / 65536 + depths[i + 2] / 256 + depths[i + 3]) / 256;
    const depthStep = 0.25 / (camera.far - camera.near); // a quarter inch in front of something else
    const isPart = (i) => normals[i + 3] > 0;
    // A surface seen at a steep angle gets deeper from one pixel to the next; that's
    // not a step between two parts. How much deeper, per pixel, from which way it faces:
    const pixelDepth = 1 / pixelsPerInch / (camera.far - camera.near);
    const slope = (i) => {
      const [nx, ny, nz] = [0, 1, 2].map((k) => normals[i + k] / 127.5 - 1);
      return Math.hypot(nx, ny) / Math.max(0.05, Math.abs(nz));
    };
    function differs(a, b) {
      if (isPart(a) !== isPart(b)) return true;
      if (!isPart(a)) return false;
      let dot = 0;
      for (let k = 0; k < 3; k++) dot += (normals[a + k] / 127.5 - 1) * (normals[b + k] / 127.5 - 1);
      return dot < 0.9 || Math.abs(depthAt(a) - depthAt(b)) > depthStep + 1.5 * pixelDepth * slope(a);
    }

    // Lines two pixels wide, so they print clearly.
    const line = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const edge = (x + 1 < width && differs(i, i + 4)) || (y + 1 < height && differs(i, i + width * 4));
        if (!edge) continue;
        line[y * width + x] = 1;
        if (x + 1 < width) line[y * width + x + 1] = 1;
        if (y + 1 < height) line[(y + 1) * width + x] = 1;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext("2d");
    const image = pen.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = ((height - 1 - y) * width + x); // the picture comes back upside down
        const to = (y * width + x) * 4;
        const colour = line[from] ? INK : isPart(from * 4) ? fill : null;
        if (!colour) continue;
        image.data.set([...colour, 255], to);
      }
    }
    pen.putImageData(image, 0, 0);

    // Where a model point lands on the picture, in inches of model from its top-left corner.
    const toView = (point) => {
      const p = new THREE.Vector3(...point).applyMatrix4(camera.matrixWorldInverse);
      return [p.x - camera.left, camera.top - p.y];
    };
    return { url: canvas.toDataURL("image/png"), width: camera.right - camera.left, height: camera.top - camera.bottom, toView };
  }

  // ---- Building the sheet ----

  const SVG = "http://www.w3.org/2000/svg";
  function svg(tag, attributes = {}, text) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function html(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // A dimension: extension lines from the two points, a line with arrows
  // "offset" inches away (in the direction "side"), and the size written on it.
  function dimension(layer, a, b, side, offset, label) {
    const [sx, sy] = side;
    const gap = 0.06;
    const a2 = [a[0] + sx * offset, a[1] + sy * offset];
    const b2 = [b[0] + sx * offset, b[1] + sy * offset];
    for (const [from, to] of [[a, a2], [b, b2]]) {
      layer.append(svg("line", {
        x1: from[0] + sx * gap, y1: from[1] + sy * gap, x2: to[0] + sx * 0.08, y2: to[1] + sy * 0.08, class: "extension",
      }));
    }
    layer.append(svg("line", { x1: a2[0], y1: a2[1], x2: b2[0], y2: b2[1], class: "dimension" }));
    const mid = [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
    const vertical = Math.abs(a2[0] - b2[0]) < 1e-6;
    const text = svg("text", {
      x: mid[0], y: mid[1], class: "dimension-text",
      transform: vertical ? `rotate(-90 ${mid[0]} ${mid[1]})` : "",
    }, label);
    layer.append(text);
  }

  // Lays out one traced view on the sheet at "scale" (inches of paper per inch of model),
  // with its top-left corner at "at". Returns a function mapping model points to the sheet.
  function placeView(layer, view, at, scale, title) {
    const width = view.width * scale, height = view.height * scale;
    layer.append(svg("image", { href: view.url, x: at[0], y: at[1], width, height, preserveAspectRatio: "none" }));
    if (title) layer.append(svg("text", { x: at[0] + width / 2, y: at[1] - 0.42, class: "view-title" }, title));
    return (point) => {
      const [u, v] = view.toView(point);
      return [at[0] + u * scale, at[1] + v * scale];
    };
  }

  // template, values: the design. Returns the sheet as a page element.
  // extra: { qty }, the quantity from the customer's request
  function make(template, values, extra = {}) {
    const inches = FabShop.formatInches;
    const group = new THREE.Group();
    template.build(values, template.settings, FabShop.makeShapes(group, new THREE.MeshBasicMaterial(), null));
    group.updateMatrixWorld(true);

    const size = template.measure ? template.measure(values, template.settings) : null;
    const bounds = new THREE.Box3().setFromObject(group);
    const x = size ? size.x : [bounds.min.x, bounds.max.x];
    const y = size ? size.y : [bounds.min.y, bounds.max.y];
    const z = size ? size.z : [bounds.min.z, bounds.max.z];
    const above = [...((size && size.above) || [])];
    // Anything standing above the measured height, such as a sink's backsplash, gets its own height.
    const highest = Math.max(y[1], ...above.map((part) => part.y[1]));
    if (bounds.max.y - highest > 0.5) above.push({ y: [highest, bounds.max.y] });
    const overall = above.length ? above[above.length - 1].y[1] : y[1];
    const [length, width, height] = [x[1] - x[0], z[1] - z[0], y[1] - y[0]];

    // Every view uses the same scale, so they line up and compare at a glance.
    const modelWidth = bounds.max.x - bounds.min.x, modelDepth = bounds.max.z - bounds.min.z;
    const modelHeight = bounds.max.y - bounds.min.y;
    const scale = Math.min(
      8.6 / modelWidth,                          // top and front views: the left part of the sheet
      5.9 / (modelDepth + modelHeight),          // top view above the front view
      4.2 / modelDepth,                          // left view: the lower right
      3.0 / modelHeight
    );
    const dpi = DPI * scale;

    const top = trace(group, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), dpi, null);
    const front = trace(group, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), dpi, null);
    const left = trace(group, new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), dpi, null);
    // ---- The drawing ----
    const sheet = html("div", "sheet");
    const drawing = svg("svg", {
      class: "sheet-drawing", viewBox: `0 0 ${SHEET.width} ${SHEET.height}`,
      width: `${SHEET.width}in`, height: `${SHEET.height}in`,
    });
    drawing.append(svg("defs", {}),
      svg("rect", { x: 0.3, y: 0.3, width: SHEET.width - 0.6, height: SHEET.height - 0.6, class: "frame" }));
    drawing.firstChild.innerHTML =
      '<marker id="tip" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1.5L10 5L0 8.5z"/></marker>';
    const layer = svg("g");
    drawing.append(layer);

    // Left part: top view above the front view, lined up left to right.
    const columnLeft = 0.75, columnWidth = 9.6;
    const topSize = [top.width * scale, top.height * scale];
    const frontSize = [front.width * scale, front.height * scale];
    const spare = 8.75 - 0.75 - topSize[1] - frontSize[1] - 2 * 1.05;
    const gapY = Math.max(0, spare / 3);
    const viewX = columnLeft + (columnWidth - topSize[0]) / 2;
    const topAt = [viewX, 0.75 + gapY + 0.45];
    const frontAt = [viewX + (top.width - front.width) * scale / 2, topAt[1] + topSize[1] + 0.6 + gapY + 0.45];

    const onTop = placeView(layer, top, topAt, scale, "TOP VIEW");
    const onFront = placeView(layer, front, frontAt, scale, "FRONT VIEW");

    // Right part: the isometric view above the left view. The left view's
    // floor lines up with the front view's floor.
    const leftSize = [left.width * scale, left.height * scale];
    const floorY = frontAt[1] + frontSize[1];
    const leftAt = [11.05 + (5.4 - leftSize[0]) / 2, floorY - leftSize[1]];
    const onLeft = placeView(layer, left, leftAt, scale, "LEFT SIDE VIEW");
    // The isometric view fills the space above the left view's title.
    const isoRoom = { top: 0.95, bottom: leftAt[1] - 0.75, width: 5.6 };
    const isoProbe = trace(group, new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 1, 0), 10, null);
    const isoScale = Math.min(isoRoom.width / isoProbe.width, 3.8 / isoProbe.height, (isoRoom.bottom - isoRoom.top) / isoProbe.height);
    const iso = trace(group, new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 1, 0), DPI * isoScale, ISO_FILL);
    const isoSize = [iso.width * isoScale, iso.height * isoScale];
    const isoAt = [10.9 + (5.7 - isoSize[0]) / 2, isoRoom.top + (isoRoom.bottom - isoRoom.top - isoSize[1]) / 2];
    placeView(layer, iso, isoAt, isoScale, "ISOMETRIC VIEW");

    // Dimensions. Top view: length along the front, width down the right side.
    const frontZ = z[1], backZ = z[0];
    dimension(layer, onTop([x[0], 0, frontZ]), onTop([x[1], 0, frontZ]), [0, 1], 0.3 + (onTop([0, 0, bounds.max.z])[1] - onTop([0, 0, frontZ])[1]), inches(length));
    dimension(layer, onTop([bounds.max.x, 0, backZ]), onTop([bounds.max.x, 0, frontZ]), [1, 0], 0.3, inches(width));
    // Front view: length along the floor, heights up the left side.
    // Parts measured left to right, such as a sink's drainboards, sit next to the floor;
    // the overall length moves out below them.
    const spans = (size && size.spans) || [];
    spans.forEach((span) => dimension(layer, onFront([span.x[0], y[0], 0]), onFront([span.x[1], y[0], 0]), [0, 1], 0.3, inches(span.x[1] - span.x[0])));
    dimension(layer, onFront([x[0], y[0], 0]), onFront([x[1], y[0], 0]), [0, 1], spans.length ? 0.6 : 0.3, inches(length));
    const leftEdge = onFront([bounds.min.x, 0, 0])[0];
    const heightAt = (point) => [leftEdge, onFront(point)[1]];
    dimension(layer, heightAt([0, y[0], 0]), heightAt([0, y[1], 0]), [-1, 0], 0.3, inches(height));
    above.forEach((part) => {
      dimension(layer, heightAt([0, part.y[0], 0]), heightAt([0, part.y[1], 0]), [-1, 0], 0.3, inches(part.y[1] - part.y[0]));
    });
    if (above.length) dimension(layer, heightAt([0, y[0], 0]), heightAt([0, overall, 0]), [-1, 0], 0.6, inches(overall - y[0]));
    // Left view: width along the floor, heights up the back (left) side.
    dimension(layer, onLeft([0, y[0], backZ]), onLeft([0, y[0], frontZ]), [0, 1], 0.3, inches(width));
    const backEdge = onLeft([0, 0, bounds.min.z])[0];
    const sideAt = (point) => [backEdge, onLeft(point)[1]];
    dimension(layer, sideAt([0, y[0], 0]), sideAt([0, y[1], 0]), [-1, 0], 0.3, inches(height));
    above.forEach((part) => {
      dimension(layer, sideAt([0, part.y[0], 0]), sideAt([0, part.y[1], 0]), [-1, 0], 0.3, inches(part.y[1] - part.y[0]));
    });
    if (above.length) dimension(layer, sideAt([0, y[0], 0]), sideAt([0, overall, 0]), [-1, 0], 0.6, inches(overall - y[0]));

    sheet.append(drawing);

    // ---- Title block, notes and approval box. The boxes can be typed in before printing. ----
    const field = (label, value, wide) => {
      const box = html("label", wide ? "cell wide" : "cell");
      const input = html("input");
      input.value = value;
      input.setAttribute("aria-label", label);
      box.append(html("span", "cell-label", label), input);
      return box;
    };
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const title = `${template.name.en.toUpperCase()} - ${inches(length)} x ${inches(width)} x ${inches(height)}`;

    // Notes are left blank for the shop to type in.
    const notes = html("div", "sheet-notes");
    const noteText = html("div", "note-text");
    try {
      noteText.contentEditable = "plaintext-only"; // typing and pasting stay plain text
    } catch {
      noteText.contentEditable = "true"; // older browsers
    }
    noteText.setAttribute("role", "textbox");
    noteText.setAttribute("aria-multiline", "true");
    noteText.setAttribute("aria-label", "Notes");
    notes.append(html("strong", "", "NOTES:"), noteText);

    const approval = html("div", "block approval");
    approval.append(html("strong", "", "CLIENT APPROVAL"),
      html("span", "sign", "NAME:"), html("span", "sign", "SIGNATURE:"), html("span", "sign", "DATE:"));

    const details = html("div", "block details");
    const titleInput = html("input", "sheet-title");
    titleInput.value = title;
    titleInput.setAttribute("aria-label", "Drawing title");
    const grid = html("div", "cells");
    grid.append(
      field("CLIENT:", ""), field("MATERIAL:", "SS 304"), field("QTY:", String(extra.qty || 1)),
      field("DATE:", date), field("REV:", "A - FOR CLIENT APPROVAL"), field("SHEET:", "1 OF 1"),
    );
    details.append(titleInput, grid);

    const brand = html("div", "block sheet-brand");
    brand.innerHTML = `<svg viewBox="23 15 111 168" aria-hidden="true"><g fill="none" stroke="#0a4d94" stroke-width="4.4" stroke-linejoin="round"><rect x="25.47" y="17.45" width="8.55" height="161.75"/><rect x="121.09" y="17.45" width="8.82" height="161.75"/></g><path fill="#0a4d94" d="M42.07 15.25H113.15V103.46L77.61 80.5L42.07 103.46ZM42.07 108.94L77.61 85.98L113.15 108.94V114.39L77.61 91.43L42.07 114.39ZM42.07 119.87L77.61 96.91L113.15 119.87V181.4H42.07Z"/></svg><div><strong>Hercules Stainless Steel</strong><span lang="zh-CN">鑽石不銹鋼</span></div>`;

    const titleBlock = html("div", "title-block");
    titleBlock.append(approval, details, brand);
    sheet.append(notes, titleBlock);
    return sheet;
  }

  return { make };
})();
