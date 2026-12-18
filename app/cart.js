// The quote list: every product a customer adds before sending one request,
// like a shopping cart. Kept in the browser (localStorage) until the request is
// sent, so a reload or coming back later loses nothing. Nothing is sent from here.
//   A product designed in 3D: { id, key, code, qty }   code: the design (app/design-code.js)
//   A product described:      { id, key, text, rough: { length, width, height }, qty }
//   key: the product in app/catalog.js

FabShop.cart = (function () {
  const KEY = "fabshop-cart";
  const MOST = 10; // products in one request
  const listeners = [];

  // Only what still makes sense is kept (a product could be taken off the site).
  function usable(item) {
    if (!item || typeof item.id !== "string" || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 999) return false;
    const entry = FabShop.catalog.byKey(item.key);
    if (!entry) return false;
    if (item.code) {
      const design = FabShop.designCode.decode(item.code);
      return !!design && design.template.id === entry.design && !design.template.comingSoon;
    }
    return typeof item.text === "string"; // described in words
  }

  function read() {
    try {
      const list = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(list) ? list.filter(usable).slice(0, MOST) : [];
    } catch {
      return [];
    }
  }

  let items = read();

  function changed() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage is off: kept until the page closes */ }
    listeners.forEach((listener) => listener());
  }

  // Changed in another tab: show the same list here.
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    items = read();
    listeners.forEach((listener) => listener());
  });

  const get = (id) => items.find((item) => item.id === id) || null;

  return {
    MOST,
    list: () => items.slice(),
    get,
    count: () => items.length,
    pieces: () => items.reduce((sum, item) => sum + item.qty, 0),
    // Whether one more can go on: an identical design only adds to its quantity.
    canAdd: (code) => items.length < MOST || (!!code && items.some((item) => item.code === code)),

    // Adds a product. Returns { id, more }: more is true when an identical design was
    // already on the list, and its quantity went up by one instead.
    add(item) {
      const same = item.code && items.find((one) => one.code === item.code);
      if (same) {
        same.qty = Math.min(999, same.qty + 1);
        changed();
        return { id: same.id, more: true };
      }
      if (items.length >= MOST) return null;
      const added = { ...item, id: Math.random().toString(36).slice(2, 8), qty: 1 };
      items.push(added);
      changed();
      return { id: added.id, more: false };
    },
    update(id, changes) {
      const item = get(id);
      if (!item) return;
      Object.assign(item, changes);
      changed();
    },
    // Returns what's needed to put it back (Undo), or null.
    remove(id) {
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) return null;
      const [item] = items.splice(index, 1);
      changed();
      return { item, index };
    },
    restore({ item, index }) {
      if (get(item.id) || items.length >= MOST) return;
      items.splice(Math.min(index, items.length), 0, item);
      changed();
    },
    clear() {
      items = [];
      changed();
    },
    onChange: (listener) => listeners.push(listener),
  };
})();
