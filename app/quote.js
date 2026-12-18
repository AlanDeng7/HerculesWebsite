// The quote steps after the design: describing a product that has no 3D designer,
// the quote list (a quantity for each product, pickup or delivery, photos, notes),
// who to send the quote to, and sending it. app/flow.js decides which step shows;
// app/cart.js keeps the list.

FabShop.quoteService = {
  // Where requests go: the Google Apps Script that adds each one to the
  // "Hercules Quote Requests" sheet (see setup/google-sheet-script.js).
  // Paste its web app address between the quotes; it ends in /exec.
  // While this is blank, customers are asked to call or email instead.
  url: "https://script.google.com/macros/s/AKfycbwvroUN4JBFw_Yz4fkyAIayKCFKIq7fnAUGVrZdnm7qbOUfNrTftmnBK4iCQ0cvdwzD/exec",

  // Some services also want a key, for example { access_key: "..." }.
  extraFields: {},
};

(function () {
  const $ = (id) => document.getElementById(id);
  const language = FabShop.language;
  const say = (key, blanks) => language.say(key, blanks);
  const service = FabShop.quoteService;
  const inches = FabShop.formatInches;
  const cart = FabShop.cart;
  const catalog = FabShop.catalog;
  const codes = FabShop.designCode;

  function element(tag, properties = {}, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }

  // The product on step 2, set by app/flow.js: its entry in app/catalog.js and
  // whether it's designed in 3D. editing: which product on the list it is, or null
  // for one that isn't on the list yet.
  let product = null;
  let editing = null;
  const value = (id) => $(id).value.trim();

  // ---- What's typed is kept until the tab is closed, so a reload loses nothing ----

  const KEEP = "fabshop-request";
  let kept = {};
  try { kept = JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch { /* storage is off */ }
  kept.described = kept.described || {}; // what was written for a product without a 3D designer, before adding it
  function keep() {
    try { sessionStorage.setItem(KEEP, JSON.stringify(kept)); } catch { /* storage is off */ }
  }
  const remembered = ["street", "unit", "city", "province", "postal", "country", "notes", "name", "phone", "email"];
  remembered.forEach((name) => {
    const box = $(`quote-${name}`);
    if (typeof kept[name] === "string") box.value = kept[name];
    box.addEventListener("input", () => {
      kept[name] = box.value;
      keep();
    });
  });

  // ---- Checking each box when the customer finishes it ----
  // Each rule returns what's wrong (a key in app/language.js), or "" when it's fine.
  // An error shows when the customer leaves a box they typed in, and goes away as
  // soon as it's fixed. Untouched boxes are only flagged when they press Next.

  const POSTAL = /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i;
  const delivering = () => document.querySelector('[name="get-it"]:checked').value === "delivery";
  const inCanada = () => /^(canada|ca)$/i.test(value("quote-country"));
  // We deliver and install in Ontario only. Ontario postal codes start with K, L, M, N or P.
  const inOntario = () => /^(on|ont|ontario)$/i.test(value("quote-province"));
  const ONTARIO_POSTAL = /^[KLMNP]/i;

  // Inches typed as 36, 36.5, 36 1/2 or 1/2, with or without the " mark.
  function readInches(text) {
    const match = /^\s*(\d+(?:\.\d*)?|\.\d+)?\s*(?:(\d+)\s*\/\s*(\d+))?\s*(?:"|”|in|inches)?\s*$/i.exec(text);
    if (!match || (!match[1] && !match[2]) || match[3] === "0") return NaN;
    return (match[1] ? parseFloat(match[1]) : 0) + (match[2] ? match[2] / match[3] : 0);
  }
  const roughRule = (id) => () => {
    const text = value(id);
    const size = readInches(text);
    return !text || (size > 0 && size <= 1200) ? "" : "roughError";
  };
  const goodCount = (text) => /^\d{1,3}$/.test(text) && Number(text) >= 1;
  const qtyRule = (id) => () => (goodCount(value(id)) ? "" : "qtyError");

  const rules = {
    "describe-text": () => (value("describe-text").length >= 3 ? "" : "describeError"),
    "rough-length": roughRule("rough-length"),
    "rough-width": roughRule("rough-width"),
    "rough-height": roughRule("rough-height"),
    "quote-street": () => (delivering() && value("quote-street").length < 3 ? "streetError" : ""),
    "quote-city": () => (delivering() && !value("quote-city") ? "cityError" : ""),
    "quote-province": () => {
      if (!delivering()) return "";
      if (!value("quote-province")) return "provinceError";
      return inOntario() ? "" : "ontarioError";
    },
    "quote-postal": () => {
      if (!delivering()) return "";
      const postal = value("quote-postal");
      if (!postal || !POSTAL.test(postal)) return "postalError";
      return ONTARIO_POSTAL.test(postal) ? "" : "ontarioPostalError";
    },
    "quote-country": () => {
      if (!delivering()) return "";
      if (!value("quote-country")) return "countryError";
      return inCanada() ? "" : "ontarioError";
    },
    "quote-name": () => (value("quote-name") ? "" : "nameError"),
    // A phone number or an email is enough, but whatever they enter has to work.
    "quote-phone": () => {
      const phone = value("quote-phone");
      if (phone) return /^[2-9]\d{9}$/.test(phone.replace(/\D/g, "")) ? "" : "phoneError";
      return value("quote-email") ? "" : "reachError";
    },
    "quote-email": () => {
      const email = value("quote-email");
      return !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "emailError";
    },
    // Plus a quantity box for each product on the list: qty-<id>, added by showCart()
  };
  // What the Next button says is missing, for each kind of problem.
  const reasons = {
    describeError: "reasonDescribe", roughError: "reasonRough", qtyError: "reasonQty",
    streetError: "reasonAddress", cityError: "reasonAddress", provinceError: "reasonAddress", countryError: "reasonAddress",
    postalError: "reasonPostal", ontarioError: "reasonOntario", ontarioPostalError: "reasonOntario", nameError: "reasonName", reachError: "reasonReach", phoneError: "reasonPhone", emailError: "reasonEmail",
  };
  const addressBoxes = ["quote-street", "quote-city", "quote-province", "quote-postal", "quote-country"];
  let quantityBoxes = []; // the ids of the quantity boxes on the list
  const stepBoxes = (step) => ({
    describe: ["describe-text", "rough-length", "rough-width", "rough-height"],
    details: [...quantityBoxes, ...addressBoxes],
    send: ["quote-name", "quote-phone", "quote-email"],
  })[step] || [];

  // Shows or hides the box's error. Returns true when it's fine.
  function check(id) {
    const key = rules[id]();
    const error = $(`${id}-error`);
    error.hidden = !key;
    error.textContent = key ? say(key) : "";
    $(id).setAttribute("aria-invalid", String(!!key));
    return !key;
  }
  const showing = (id) => !$(`${id}-error`).hidden;
  function clearError(id) {
    $(`${id}-error`).hidden = true;
    $(id).setAttribute("aria-invalid", "false");
    typedIn.delete(id);
  }

  const typedIn = new Set();
  function watch(id) {
    $(id).addEventListener("input", () => {
      typedIn.add(id);
      if (showing(id)) check(id);
    });
    $(id).addEventListener("blur", () => {
      if (typedIn.has(id)) check(id);
    });
  }
  Object.keys(rules).forEach(watch);
  // Typing an email can fix "enter a phone number or an email", and the other way round.
  $("quote-email").addEventListener("input", () => showing("quote-phone") && check("quote-phone"));

  // The first problem in a step: { text, show() }, or null. show() points it out.
  function problem(step) {
    if ((step === "details" || step === "send") && cart.count() === 0) {
      return { text: say("reasonEmpty"), show: () => (step === "send" ? (location.hash = "#quote") : $("cart-add-more").focus()) };
    }
    for (const id of stepBoxes(step)) {
      const key = rules[id]();
      if (key) {
        return {
          text: say(reasons[key]),
          show() {
            check(id);
            $(id).focus();
          },
        };
      }
    }
    // A described product whose description was cleared while changing it
    const blank = (step === "details" || step === "send") && cart.list().find((item) => !item.code && item.text.trim().length < 3);
    if (blank) return { text: say("reasonDescribe"), show: () => (location.hash = `#edit-${blank.id}`) };
    return null;
  }

  // ---- Names and short descriptions of the products on the list ----

  // Its name, in the page's language or in "en"
  function itemName(item, code = language.current) {
    if (item.code) return language.pick(codes.decode(item.code).template.name, code);
    return language.say(catalog.byKey(item.key).one, {}, code);
  }
  // The rough size, such as 36" × 24" × ?, or "" if none was given.
  function roughSize(rough = {}) {
    const sizes = ["length", "width", "height"].map((name) => readInches(rough[name] || ""));
    if (!sizes.some((size) => size > 0)) return "";
    return sizes.map((size) => (size > 0 ? inches(size) : "?")).join(" × ");
  }
  const snippet = (text) => (text.length > 60 ? `${text.slice(0, 57)}…` : text);
  // A short description: the overall size, or the start of what they wrote.
  function itemLine(item) {
    if (item.code) {
      const design = codes.decode(item.code);
      return codes.size(design.template, design.values);
    }
    return roughSize(item.rough) || snippet(item.text.trim());
  }
  const picture = (item) => {
    const entry = catalog.byKey(item.key);
    return entry.picture ? `assets/products/${entry.picture}` : "assets/logo.svg";
  };

  // ---- Step 2 for products without a 3D designer: what they need, in words ----

  const roughBoxes = ["length", "width", "height"];
  // What's in the boxes, saved on the product being changed, or as a draft of a new one
  function saveDescribed() {
    if (!editing && !product) return; // not on the describe step
    const text = $("describe-text").value;
    const rough = Object.fromEntries(roughBoxes.map((name) => [name, $(`rough-${name}`).value]));
    if (editing) cart.update(editing, { text, rough });
    else {
      kept.described[product.entry.key] = { text, ...rough };
      keep();
    }
  }
  $("describe-text").addEventListener("input", saveDescribed);
  roughBoxes.forEach((name) => $(`rough-${name}`).addEventListener("input", saveDescribed));

  function showDescribe() {
    const entry = product.entry;
    const item = editing && cart.get(editing);
    const saved = item ? { text: item.text, ...item.rough } : kept.described[entry.key] || {};
    $("describe-title").textContent = say(entry.one);
    $("describe-text").placeholder = say(`describe${entry.key[0].toUpperCase()}${entry.key.slice(1)}`);
    if (document.activeElement !== $("describe-text")) $("describe-text").value = saved.text || "";
    roughBoxes.forEach((name) => {
      if (document.activeElement !== $(`rough-${name}`)) $(`rough-${name}`).value = saved[name] || "";
    });
    $("describe-editing").hidden = !item;
  }

  // ---- Adding the product on step 2 to the list (app/flow.js calls this) ----

  let status = null;  // { key, blanks }: what just happened, said above the list
  let undoing = null; // the product just removed, for Undo

  // Returns { id, more }, or null if the list is full.
  function addToCart() {
    const entry = product.entry;
    let added;
    if (product.designed) added = cart.add({ key: entry.key, code: FabShop.designer.code() });
    else {
      const rough = Object.fromEntries(roughBoxes.map((name) => [name, value(`rough-${name}`)]));
      added = cart.add({ key: entry.key, text: value("describe-text"), rough });
      if (added) {
        delete kept.described[entry.key]; // it's on the list now
        keep();
      }
    }
    if (added) {
      const item = cart.get(added.id);
      status = added.more
        ? { key: "cartAddedMore", blanks: { item, n: item.qty } }
        : { key: "cartAdded", blanks: { item } };
      undoing = null;
    }
    return added;
  }

  // ---- Step 3: the list, each product with its quantity ----

  function showStatus() {
    const blanks = status ? { ...status.blanks, name: status.blanks.item ? itemName(status.blanks.item) : "" } : {};
    $("cart-status-text").textContent = status ? say(status.key, blanks) : "";
    $("cart-undo").hidden = !undoing;
  }

  let shownIds = "";
  function showCart() {
    const items = cart.list();
    shownIds = items.map((item) => item.id).join(",");
    quantityBoxes.forEach((id) => delete rules[id]);
    quantityBoxes = [];
    $("cart-list").replaceChildren(...items.map(makeCartItem));
    $("cart-list").hidden = items.length === 0;
    $("cart-empty").hidden = items.length > 0;
    $("cart-add-more").textContent = say(items.length ? "addAnother" : "chooseProduct");
    showStatus();
  }

  function makeCartItem(item) {
    const name = itemName(item);
    const id = `qty-${item.id}`;
    const line = itemLine(item);

    const box = element("input", { id, type: "number", inputMode: "numeric", min: 1, max: 999, step: 1, value: item.qty });
    box.setAttribute("aria-describedby", `${id}-error`);
    const error = element("p", { id: `${id}-error`, className: "field-error", hidden: true });
    rules[id] = qtyRule(id);
    quantityBoxes.push(id);
    box.addEventListener("input", () => {
      if (goodCount(box.value.trim())) cart.update(item.id, { qty: Number(box.value) });
    });

    const edit = element("a", { className: "text-link", href: `#edit-${item.id}`, textContent: say("edit") });
    edit.setAttribute("aria-label", say("editThe", { name }));

    // Kept away from the quantity and Next, with its word under the ×; it can be undone.
    const remove = element("button", { type: "button", className: "item-remove" },
      element("span", { textContent: "×" }), element("span", { textContent: say("remove") }));
    remove.firstChild.setAttribute("aria-hidden", "true");
    remove.setAttribute("aria-label", say("removeThe", { name }));
    remove.addEventListener("click", () => {
      undoing = cart.remove(item.id);
      status = { key: "cartRemoved", blanks: { item } };
      showCart();
      $("cart-undo").focus();
      FabShop.track("remove_from_quote", { product: item.key });
    });

    const node = element("li", { className: "cart-item" },
      element("img", { className: "cart-picture", src: picture(item), alt: "" }),
      element("div", { className: "cart-main" },
        element("p", { className: "cart-name" }, element("strong", { textContent: name }), " ", edit),
        ...(line ? [element("p", { className: "cart-line", textContent: line })] : []),
        element("div", { className: "cart-qty" },
          element("label", { htmlFor: id }, say("quantity"), element("span", { className: "visually-hidden", textContent: `, ${name}` })),
          box),
        error),
      remove);
    // Watched once it's on the page
    queueMicrotask(() => box.isConnected && watch(id));
    return node;
  }

  $("cart-undo").addEventListener("click", () => {
    if (!undoing) return;
    cart.restore(undoing);
    const { item } = undoing;
    undoing = null;
    status = { key: "cartRestored", blanks: { item } };
    showCart();
    const box = $(`qty-${item.id}`);
    if (box) box.focus();
  });

  // The list changed (here, or in another tab)
  cart.onChange(() => {
    const ids = cart.list().map((item) => item.id).join(",");
    if (ids !== shownIds && !$("step-details").hidden) showCart();
    showGetIt();
    showSummaries();
  });

  // ---- Step 3: pickup or delivery ----

  const getIt = [...document.querySelectorAll('[name="get-it"]')];

  // Delivery comes with installation, and only for water tanks: offered while one is on
  // the list. A list of only water tanks needs no photos (they come in set sizes).
  const hasTank = () => cart.list().some((item) => item.key === "tanks");
  function showGetIt() {
    const tank = hasTank();
    const items = cart.list();
    $("get-it-delivery").disabled = !tank;
    $("delivery-name").dataset.say = tank ? "deliveryInstall" : "delivery";
    $("delivery-text").dataset.say = tank ? "deliveryInstallText" : "deliveryOff";
    $("delivery-name").textContent = say($("delivery-name").dataset.say);
    $("delivery-text").textContent = say($("delivery-text").dataset.say);
    $("quote-photos-block").hidden = items.length > 0 && items.every((item) => item.key === "tanks");
    if (!tank && delivering()) {
      getIt.find((radio) => radio.value === "pickup").checked = true;
      showAddress();
      showSummaries();
    }
  }
  showGetIt();
  // Only a choice that's offered
  if (getIt.some((radio) => radio.value === kept.getIt && !radio.disabled)) {
    getIt.forEach((radio) => (radio.checked = radio.value === kept.getIt));
  }
  function showAddress() {
    $("address").hidden = !delivering();
    // Pickup needs no address, so its errors go away.
    if (!delivering()) addressBoxes.forEach((id) => showing(id) && check(id));
  }
  getIt.forEach((radio) => radio.addEventListener("change", () => {
    kept.getIt = radio.value;
    keep();
    showAddress();
    showSummaries();
    FabShop.flow.refresh();
  }));
  showAddress();

  // Postal codes are written the usual way: M1S 3A9
  $("quote-postal").addEventListener("change", () => {
    const plain = value("quote-postal").replace(/\s+/g, "").toUpperCase();
    if (/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(plain)) $("quote-postal").value = kept.postal = `${plain.slice(0, 3)} ${plain.slice(3)}`;
    keep();
  });

  // ---- Delivery address: type the street, pick it, and the rest fills in ----
  // Suggestions come from Photon (photon.komoot.io), a free address search that uses
  // OpenStreetMap. Only what's typed in the street box is sent. If the search can't
  // be reached, nothing pops up and the boxes are filled in by hand.

  const PROVINCES = {
    Alberta: "AB", "British Columbia": "BC", Manitoba: "MB", "New Brunswick": "NB", "Newfoundland and Labrador": "NL",
    "Nova Scotia": "NS", Ontario: "ON", "Prince Edward Island": "PE", Quebec: "QC", "Québec": "QC", Saskatchewan: "SK",
    "Northwest Territories": "NT", Nunavut: "NU", Yukon: "YT",
  };
  const street = $("quote-street");
  const suggestions = $("street-list");
  let found = [];   // the addresses in the list
  let active = -1;  // the one picked with the arrow keys
  let waiting = 0;
  let asking = null;
  const asked = new Map(); // what was typed -> the addresses found, so nothing is asked twice

  function toAddress(feature) {
    const about = feature.properties || {};
    if (String(about.countrycode).toUpperCase() !== "CA") return null;
    const road = about.street || (about.type === "street" ? about.name : "");
    const line = about.housenumber && road ? `${about.housenumber} ${road}` : road || about.name;
    if (!line) return null;
    const postal = String(about.postcode || "").toUpperCase();
    return {
      line,
      city: about.city || about.town || about.village || about.locality || about.district || "",
      province: PROVINCES[about.state] || about.state || "",
      postal: POSTAL.test(postal) ? `${postal.replace(/\s/g, "").slice(0, 3)} ${postal.replace(/\s/g, "").slice(3)}` : "",
    };
  }
  const place = (address) => [address.city, [address.province, address.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  async function lookUp(text) {
    if (asked.has(text)) return showFound(asked.get(text));
    if (asking) asking.abort();
    asking = new AbortController();
    const query = new URLSearchParams({ q: text, limit: "10", lang: "en", lat: "43.7928", lon: "-79.2628", bbox: "-141.1,41.6,-52.6,83.2" });
    query.append("layer", "house");
    query.append("layer", "street");
    try {
      const reply = await fetch(`https://photon.komoot.io/api/?${query}`, { signal: asking.signal });
      if (!reply.ok) throw new Error(`The address search answered ${reply.status}`);
      const answer = await reply.json();
      const seen = new Set();
      const addresses = (answer.features || []).map(toAddress).filter((address) => {
        const key = address && `${address.line}|${address.city}`;
        if (!address || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 5);
      asked.set(text, addresses);
      if (value("quote-street") === text && document.activeElement === street) showFound(addresses);
    } catch (error) {
      if (error.name !== "AbortError") closeList();
    }
  }

  function showFound(addresses) {
    found = addresses;
    active = -1;
    suggestions.replaceChildren(...found.map((address, i) => {
      const option = element("li", { id: `street-option-${i}` },
        element("strong", { textContent: address.line }), element("span", { textContent: place(address) }));
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      // Picked without taking the cursor out of the box
      option.addEventListener("mousedown", (event) => {
        event.preventDefault();
        pick(i);
      });
      return option;
    }));
    $("street-box").hidden = !found.length;
    street.setAttribute("aria-expanded", String(found.length > 0));
    street.removeAttribute("aria-activedescendant");
  }

  function closeList() {
    found = [];
    active = -1;
    $("street-box").hidden = true;
    street.setAttribute("aria-expanded", "false");
    street.removeAttribute("aria-activedescendant");
  }

  function pick(i) {
    const address = found[i];
    street.value = address.line;
    if (address.city) $("quote-city").value = address.city;
    if (address.province) $("quote-province").value = address.province;
    if (address.postal) $("quote-postal").value = address.postal;
    $("quote-country").value = "Canada";
    ["street", "city", "province", "postal", "country"].forEach((name) => (kept[name] = $(`quote-${name}`).value));
    keep();
    closeList();
    // The filled-in boxes are checked now; an empty postal code is where to go next.
    ["quote-street", "quote-city", "quote-province", "quote-postal", "quote-country"].forEach((id) => value(id) && check(id));
    const postalMissing = !value("quote-postal");
    $("address-status").textContent = say(postalMissing ? "addressFilledPostal" : "addressFilled");
    if (postalMissing) $("quote-postal").focus();
    showSummaries();
    FabShop.flow.refresh();
  }

  street.addEventListener("input", () => {
    clearTimeout(waiting);
    const text = value("quote-street");
    if (text.length < 4) return closeList();
    waiting = setTimeout(() => lookUp(text), 250);
  });
  street.addEventListener("keydown", (event) => {
    if (!found.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      active = (active + (event.key === "ArrowDown" ? 1 : -1) + found.length) % found.length;
      [...suggestions.children].forEach((option, i) => option.setAttribute("aria-selected", String(i === active)));
      street.setAttribute("aria-activedescendant", `street-option-${active}`);
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      pick(active);
    } else if (event.key === "Escape") {
      closeList();
    }
  });
  street.addEventListener("blur", closeList);

  // ---- Photos ----
  // Each photo is shrunk in the browser (longest side 1600 px, JPEG) so it sends
  // quickly on a phone. They go with the request, and the shop's Google Apps
  // Script saves them in Google Drive (see setup/google-sheet-script.js).

  const MAX_PHOTOS = 5, PHOTO_SIZE = 1600;
  let photos = []; // { data: "data:image/jpeg;base64,..." }

  async function shrink(file) {
    let picture;
    try {
      picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Older browsers: load it as an image instead
      picture = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = URL.createObjectURL(file);
      });
    }
    const scale = Math.min(1, PHOTO_SIZE / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#fff"; // see-through parts of a PNG become white, not black
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL("image/jpeg", 0.8) };
  }

  function showPhotos() {
    $("quote-photo-list").replaceChildren(...photos.map((photo, i) => {
      // An × with the word "Remove" under it
      const remove = element("button", { type: "button", className: "photo-remove" },
        element("span", { textContent: "×" }), element("span", { textContent: say("remove") }));
      remove.firstChild.setAttribute("aria-hidden", "true");
      remove.setAttribute("aria-label", say("removePhoto", { n: i + 1 }));
      remove.addEventListener("click", () => {
        photos.splice(i, 1);
        setPhotoProblem("");
        showPhotos();
        $("quote-photo-add").focus();
      });
      return element("li", {}, element("img", { src: photo.data, alt: say("photoNumber", { n: i + 1 }) }), remove);
    }));
    $("quote-photos-empty").hidden = photos.length > 0;
    $("quote-photo-add").hidden = photos.length >= MAX_PHOTOS;
  }

  function setPhotoProblem(key) {
    $("quote-photos-error").hidden = !key;
    $("quote-photos-error").textContent = key ? say(key) : "";
    $("quote-photos-error").dataset.key = key;
  }

  $("quote-photo-add").addEventListener("click", () => $("quote-photos").click());
  $("quote-photos").addEventListener("change", async () => {
    const files = [...$("quote-photos").files];
    $("quote-photos").value = ""; // so the same photo can be picked again after removing it
    let trouble = "";
    for (const file of files) {
      if (photos.length >= MAX_PHOTOS) { trouble = "photosFull"; break; }
      try {
        photos.push(await shrink(file));
      } catch (error) {
        console.error(error);
        trouble = "photosUnread";
      }
      showPhotos();
    }
    setPhotoProblem(trouble);
    FabShop.track("photos_added", { count: photos.length });
  });

  // ---- The request so far: in steps 3 and 4, and along the bottom ----

  const row = (term, detail, className = "") =>
    element("div", { className }, element("dt", { textContent: term }), element("dd", { textContent: detail }));
  function costRows() {
    const city = value("quote-city");
    return [
      delivering()
        ? row(city ? say("deliveryInstallTo", { place: city }) : say("deliveryInstall"), say("inQuote"))
        : row(say("pickup"), say("free")),
      row(say("priceTotal"), say("inWrittenQuote"), "total"),
    ];
  }

  // Step 3: the list is right above, so just the count and the costs
  function makeTotals() {
    return [
      element("h2", { textContent: say("summaryTitle") }),
      element("dl", {}, row(say("pieces"), String(cart.pieces())), ...costRows()),
      element("p", { className: "summary-note", textContent: say("noPayment") }),
    ];
  }

  // Step 4: every product, then the costs
  function makeSummary() {
    const edit = element("a", { className: "text-link summary-edit", href: "#quote", textContent: say("edit") });
    edit.setAttribute("aria-label", say("editThe", { name: say("detailsTitle") }));
    return [
      element("div", { className: "summary-head" }, element("h2", { textContent: say("yourRequest") }), edit),
      element("ul", { className: "summary-items" }, ...cart.list().map((item) => {
        const about = element("span", {}, element("strong", { textContent: itemName(item) }));
        const line = itemLine(item);
        if (line) about.append(element("small", { textContent: line }));
        return element("li", { className: "summary-item" },
          element("img", { src: picture(item), alt: "" }), about,
          element("span", { className: "summary-qty", textContent: `× ${item.qty}` }));
      })),
      element("dl", {}, ...costRows()),
      element("p", { className: "summary-note", textContent: say("noPayment") }),
    ];
  }

  function showSummaries() {
    const empty = cart.count() === 0;
    $("summary-details").hidden = empty;
    if (!empty && !$("step-details").hidden) $("summary-details").replaceChildren(...makeTotals());
    if (!$("step-send").hidden) $("summary-send").replaceChildren(...makeSummary());
  }
  $("quote-city").addEventListener("input", showSummaries);

  // The product on step 2, as it is now
  function productName() {
    const entry = product.entry;
    if (product.designed) return language.pick(FabShop.templates.find((item) => item.id === entry.design).name);
    return say(entry.one);
  }
  function productLine() {
    if (product.designed) return FabShop.designer.size();
    const rough = Object.fromEntries(roughBoxes.map((name) => [name, value(`rough-${name}`)]));
    return roughSize(rough) || snippet(value("describe-text"));
  }

  // One line for the bar at the bottom: { name, rest }
  function summaryLine(step) {
    if (step === "sent") return { name: say("sentTitle"), rest: "" };
    if ((step === "design" || step === "describe") && product) return { name: productName(), rest: productLine() };
    const items = cart.list();
    const list = items.length
      ? items.map((item) => (item.qty > 1 ? `${itemName(item)} × ${item.qty}` : itemName(item))).join(", ")
      : say("cartEmptyTitle");
    return { name: say("detailsTitle"), rest: `${list} · ${say(delivering() ? "deliveryInstall" : "pickup")}` };
  }

  // ---- Sending ----

  // Each product for the shop, in English: { product, quantity, details, design }
  function forShop(item) {
    let details;
    let design = "";
    if (item.code) {
      const { template, values } = codes.decode(item.code);
      details = codes.describe(template, values).join("\n");
      design = `${item.code}&qty=${item.qty}`; // opens it in 3D on shop.html, with the quantity on its drawing
    } else {
      details = `What they need: ${item.text.trim()}`;
      const size = roughSize(item.rough);
      if (size) details += `\nRough size (length × width × height): ${size}`;
    }
    return { product: itemName(item, "en"), quantity: item.qty, details, design };
  }

  function request() {
    const items = cart.list().map(forShop);
    const address = [value("quote-street"), value("quote-unit") && `Unit ${value("quote-unit")}`, value("quote-city"),
      [value("quote-province"), value("quote-postal")].filter(Boolean).join(" "), value("quote-country")].filter(Boolean).join(", ");
    const delivery = delivering() ? `Delivery and installation to ${address}` : "Pickup";
    const shopPage = new URL("shop.html", location.href).href;
    // Everything in words too: kept by an older copy of the sheet script, and used
    // when the request has to be emailed instead
    const blocks = items.map((item, i) => [
      `${i + 1}. ${item.product} × ${item.quantity}`,
      item.details,
      item.design ? `3D model and drawing: ${shopPage}?${item.design}` : "",
    ].filter(Boolean).join("\n"));
    return {
      name: value("quote-name"),
      phone: value("quote-phone"),
      email: value("quote-email"),
      product: items.map((item) => item.product).join(", "),
      quantity: String(items.reduce((sum, item) => sum + item.quantity, 0)),
      delivery,
      details: [delivery, ...blocks].join("\n\n"),
      design: (items.find((item) => item.design) || {}).design || "",
      items: JSON.stringify(items), // one by one, for the sheet script (setup/google-sheet-script.js)
      notes: value("quote-notes"),
      language: language.current === "zh" ? "Chinese" : "English",
    };
  }

  let sending = false;
  let sentTo = ""; // the name on the last request sent

  // Sends the request. Returns true once it's in.
  async function send() {
    if (sending) return false;
    const message = request();
    $("quote-problem").hidden = true;
    if (!service.url) {
      showProblem("notConnected", message);
      return false;
    }
    // Sent as a plain web form, which Google Apps Script reads directly.
    const body = new URLSearchParams();
    Object.entries({
      ...service.extraFields,
      ...message,
      _subject: `Quote request: ${message.product}`,
      _gotcha: $("quote-trap").value,
    }).forEach(([key, text]) => text && body.append(key, text)); // leave out blanks
    // Photos as photo1, photo2, ...: the picture data only, without "data:image/jpeg;base64,"
    // Photos only go with the request while they're asked for (not for a list of only water tanks)
    if (!$("quote-photos-block").hidden) photos.forEach((photo, i) => body.append(`photo${i + 1}`, photo.data.split(",")[1]));

    sending = true;
    FabShop.flow.refresh();
    try {
      const reply = await fetch(service.url, {
        method: "POST", body, headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(photos.length ? 90000 : 20000), // photos take longer on a slow phone
      });
      if (!reply.ok) throw new Error(`The form service answered ${reply.status}`);
      const answer = await reply.json().catch(() => ({}));
      if (answer.ok === false) throw new Error(`The form service said no: ${answer.error || "no reason given"}`);
      FabShop.track("generate_lead", { product: message.product, products: cart.count() });
      sentTo = message.name;
      afterSending();
      return true;
    } catch (error) {
      console.error(error);
      showProblem("notSent", message);
      return false;
    } finally {
      sending = false;
      FabShop.flow.refresh();
    }
  }

  // Ready for another request. Who they are and where they are stay filled in.
  function afterSending() {
    cart.clear();
    $("quote-notes").value = kept.notes = "";
    kept.described = {};
    keep();
    photos = [];
    showPhotos();
    setPhotoProblem("");
    typedIn.clear();
    status = null;
    undoing = null;
  }

  // Nothing was sent, so give the customer another way to reach the shop.
  function showProblem(title, message) {
    const text = [message.details, message.notes, "", message.name, message.phone, message.email]
      .filter((line, i) => line || i === 2).join("\n");
    $("quote-problem-title").textContent = say(title);
    $("quote-copy").textContent = text;
    $("quote-mail").href =
      `mailto:${FabShop.shopEmail}?subject=${encodeURIComponent("Quote request: " + message.product)}&body=${encodeURIComponent(text)}`;
    $("quote-problem").hidden = false;
    $("quote-problem").focus();
  }

  // ---- Phone number: shown as (647)-993-8132 while it's typed ----

  // Canadian numbers have 10 digits. A leading 1 (the country code) is dropped.
  function phoneDigits(text) {
    return text.replace(/\D/g, "").replace(/^1/, "").slice(0, 10);
  }

  function formatPhone(digits) {
    if (digits.length === 0) return "";
    if (digits.length <= 3) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 3)})-${digits.slice(3)}`;
    return `(${digits.slice(0, 3)})-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  const phoneBox = $("quote-phone");
  let lastPhone = phoneBox.value;
  phoneBox.addEventListener("input", (event) => {
    const text = phoneBox.value;
    let digits = phoneDigits(text);
    let before = phoneDigits(text.slice(0, phoneBox.selectionStart ?? text.length)).length; // digits before the cursor

    // Backspacing over a bracket or dash removes the digit before it instead.
    if (event.inputType === "deleteContentBackward" && digits === phoneDigits(lastPhone) && before > 0) {
      digits = digits.slice(0, before - 1) + digits.slice(before);
      before -= 1;
    }

    phoneBox.value = lastPhone = kept.phone = formatPhone(digits);
    keep();

    // Put the cursor back after the same number of digits.
    let caret = 0;
    for (let seen = 0; seen < before && caret < phoneBox.value.length; caret++) {
      if (/\d/.test(phoneBox.value[caret])) seen++;
    }
    if (document.activeElement === phoneBox) phoneBox.setSelectionRange(caret, caret);
  });

  // Enter in a box on step 4 is the same as pressing Send.
  $("quote-form").addEventListener("submit", (event) => {
    event.preventDefault();
    $("action-next").click();
  });

  // ---- Language ----

  document.addEventListener("fabshop:language", () => {
    Object.keys(rules).forEach((id) => $(id) && showing(id) && check(id));
    showPhotos();
    if (!$("quote-photos-error").hidden) setPhotoProblem($("quote-photos-error").dataset.key || "");
    if (product && !product.designed && !$("step-describe").hidden) showDescribe();
    if (!$("step-details").hidden) showCart();
    showSummaries();
  });

  showPhotos();

  // ---- For app/flow.js ----

  FabShop.quote = {
    // A step is showing. productNow: { entry, designed } on step 2; itemId: the
    // product on the list being changed, or null.
    enter(step, productNow, itemId) {
      product = productNow || null;
      editing = itemId || null;
      if (step === "describe") {
        // Errors from another product don't carry over
        stepBoxes("describe").forEach(clearError);
        showDescribe();
      }
      $("design-editing").hidden = !(step === "design" && editing);
      if (step === "details") showCart();
      else {
        status = null;
        undoing = null;
      }
      showSummaries();
    },
    problem,
    addToCart,
    send,
    // Starts a description with some words, unless one was already written (from the search)
    prefill(key, text) {
      const saved = kept.described[key] || (kept.described[key] = {});
      if (!saved.text && text) {
        saved.text = text;
        keep();
      }
    },
    summaryLine,
    sending: () => sending,
    sentTo: () => sentTo,
  };
})();
