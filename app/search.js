// The product search on the home page. It forgives spelling mistakes:
// "tabel", "snik" and "shelfs" still find work tables, sinks and shelves.
// Products that don't match are hidden; the best match comes first.

(function () {
  const $ = (id) => document.getElementById(id);
  const language = FabShop.language;
  const box = $("product-search");
  const tiles = [...document.querySelectorAll("#tiles > li")];

  // Words that say nothing about which product it is
  const skip = new Set(["a", "an", "the", "for", "of", "and", "or", "with", "to", "in", "my", "i", "need", "want",
    "custom", "made", "make", "stainless", "steel", "ss", "metal", "commercial", "restaurant"]);
  const isChinese = /[㐀-鿿]/;

  // Lower case, without accents, split into words. Chinese is kept as it is.
  function words(text) {
    return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .split(/[^a-z0-9㐀-鿿]+/).filter(Boolean);
  }

  // How many letters must change to turn one word into the other. Swapping two
  // letters next to each other counts as one ("tabel" -> "table").
  function distance(a, b) {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) rows[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
    return rows[a.length][b.length];
  }

  // "shelves" and "shelf", "sinks" and "sink" are the same word
  const stem = (word) => word.replace(/(ves|ies|es|s)$/, (end) => (end === "ves" ? "f" : end === "ies" ? "y" : ""));

  // How well one typed word matches one of a product's words: 3 exactly, 2 as the
  // start of it (still typing), 1 with a spelling mistake, 0 not at all.
  function match(typed, word) {
    if (typed === word || stem(typed) === stem(word)) return 3;
    if (typed.length >= 2 && word.startsWith(typed)) return 2;
    const allowed = typed.length >= 7 ? 2 : typed.length >= 4 ? 1 : typed.length === 3 && typed[0] === word[0] ? 1 : 0;
    if (!allowed) return 0;
    if (distance(typed, word) <= allowed || distance(stem(typed), stem(word)) <= allowed) return 1;
    // A mistake in a word that's still being typed: "tabl" is fine, and so is "tabe"
    if (typed.length >= 4 && word.length > typed.length && distance(typed, word.slice(0, typed.length)) <= 1) return 1;
    return 0;
  }

  // Each product's words: its names in both languages, and the extra words in app/catalog.js.
  // (Not its description: words like "dust" would bring up cabinets for "duct".)
  function productWords(entry) {
    const names = [entry.key, ...(entry.one ? [entry.one] : [])].flatMap((key) =>
      ["en", "zh"].map((code) => language.say(key, {}, code)));
    const all = [...names, entry.words].join(" ");
    return {
      latin: [...new Set(words(all).filter((word) => !isChinese.test(word) && !skip.has(word)))],
      chinese: [...new Set(words(all).filter((word) => isChinese.test(word)))],
    };
  }
  const index = new Map(tiles.map((tile) => [tile, productWords(FabShop.catalog.byKey(tile.dataset.product))]));

  function score(tile, typed) {
    const { latin, chinese } = index.get(tile);
    let total = 0;
    for (const word of typed) {
      if (isChinese.test(word)) {
        // Chinese has no spaces: "不锈钢水槽" contains "水槽"
        total += chinese.some((name) => word.includes(name) || name.includes(word)) ? 3 : 0;
      } else if (!skip.has(word)) {
        total += Math.max(0, ...latin.map((name) => match(word, name)));
      }
    }
    return total;
  }

  let lastText = "";
  function search() {
    const text = box.value.trim();
    lastText = text;
    const typed = words(text);
    const searching = typed.length > 0;
    let shown = 0;
    tiles.forEach((tile, i) => {
      const points = searching ? score(tile, typed) : 1;
      tile.hidden = points === 0;
      // Best matches first, in the usual order otherwise
      tile.style.order = searching ? String(100 - points * 10 + i / 10) : "";
      if (points) shown++;
    });
    $("search-empty").hidden = !searching || shown > 0;
    $("something-else").hidden = searching && shown === 0;
    if (searching && shown === 0) {
      $("search-empty-title").textContent = language.say("searchNone", { text });
    }
    $("search-status").textContent = !searching ? "" : shown === 0 ? "" :
      language.say(shown === 1 ? "searchOne" : "searchMany", { n: shown });
  }

  let counting = 0;
  box.addEventListener("input", () => {
    search();
    // Visitor stats: what people look for, once they stop typing
    clearTimeout(counting);
    if (lastText) counting = setTimeout(() => FabShop.track("search", { search_term: lastText }), 1500);
  });
  // Enter opens the best match
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const best = tiles.filter((tile) => !tile.hidden).sort((a, b) => a.style.order - b.style.order)[0];
    if (best && box.value.trim()) {
      event.preventDefault();
      best.querySelector("a").click();
    }
  });
  // What they searched for is the start of their description
  $("search-describe").addEventListener("click", () => FabShop.quote.prefill("other", lastText));
  document.addEventListener("fabshop:language", search);
  search();
})();
