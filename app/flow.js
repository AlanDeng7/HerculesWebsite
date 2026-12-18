// Which part of the page shows. The web address decides, so the browser's
// Back button works and any step can be bookmarked:
//   (nothing), #products, #contact ...   the home page; choosing a product is step 1
//   #design-sink                          step 2: design a sink in 3D, then add it to the quote
//   #describe-hoods                       step 2, for products without a 3D designer: describe it
//   #edit-k3x9a2                          step 2 for a product already on the quote: changes are saved to it
//   #quote                                step 3: the quote list (app/cart.js), pickup, photos, notes
//   #send                                 step 4: who to send the quote to, then Send
//   #sent                                 the request went in
// Each page keeps its own scroll position, so going back lands where you were.

(function () {
  const $ = (id) => document.getElementById(id);
  const language = FabShop.language;
  const say = (key, blanks) => language.say(key, blanks);
  const designer = FabShop.designer;
  const quote = FabShop.quote;
  const catalog = FabShop.catalog;
  const cart = FabShop.cart;

  function element(tag, properties = {}, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }

  if ("scrollRestoration" in history) history.scrollRestoration = "manual"; // done here instead

  let last = null;     // what's showing: { home: true }, or { step, product, item }
  let stepTwo = null;  // the last product page (step 2): { hash, describe }, for the progress bar and Back
  let shownItem = null; // the product from the list shown beside steps 3 and 4

  const templateOf = (entry) => FabShop.templates.find((item) => item.id === entry.design && !item.comingSoon);

  // ---- Reading the address ----

  function parse(hash) {
    if (hash === "#sent") return quote.sentTo() ? { step: "sent" } : { home: true };
    // Older addresses ended in /details or /send
    if (hash === "#quote" || /^#(design|describe)-[a-z-]+\/details$/.test(hash)) return { step: "details" };
    if (hash === "#send" || /^#(design|describe)-[a-z-]+\/send$/.test(hash)) return { step: "send" };
    let match = /^#edit-([a-z0-9]+)$/.exec(hash);
    if (match) {
      const item = cart.get(match[1]);
      if (!item) return { step: "details" }; // no longer on the list
      return { step: item.code ? "design" : "describe", product: { entry: catalog.byKey(item.key), designed: !!item.code }, item: item.id };
    }
    match = /^#(design|describe)-([a-z-]+)$/.exec(hash);
    if (!match) return { home: true };
    const [, kind, name] = match;
    const entry = kind === "design" ? catalog.byDesign(name) : catalog.byKey(name);
    if (!entry) return { home: true };
    const designed = !!(entry.design && templateOf(entry));
    if (kind === "design" ? !designed : !!entry.design) return { home: true };
    return { step: designed ? "design" : "describe", product: { entry, designed }, item: null };
  }
  function keyOf(route) {
    if (route.home) return "home";
    if (route.item) return `edit-${route.item}`;
    return route.product ? `${route.step}-${route.product.entry.key}` : route.step;
  }
  const hashOf = (product) => (product.designed ? `#design-${product.entry.design}` : `#describe-${product.entry.key}`);

  // ---- Scroll positions, one for each page ----

  const scrollTops = {};
  let scrollKey = null;
  window.addEventListener("scroll", () => {
    if (scrollKey) scrollTops[scrollKey] = window.scrollY;
  }, { passive: true });
  const scrollTo = (top) => window.scrollTo({ top, behavior: "instant" });

  // ---- Showing a page ----

  const stepNames = { product: "stepProduct", design: "stepDesign", describe: "stepDescribe", details: "stepDetails", send: "stepSend" };
  const headings = { design: "product-name", describe: "describe-title", details: "details-title", send: "send-title", sent: "sent-title" };

  function show(route, { back = false, first = false } = {}) {
    const cameFromSteps = !first && last && !last.home;
    last = route;
    scrollKey = keyOf(route);
    const home = !!route.home;
    document.body.classList.toggle("in-flow", !home);
    $("home").hidden = !home;
    $("flow").hidden = home;
    $("action-bar").hidden = home;
    $("steps").hidden = home;
    showMenu(false);
    showCartLink();

    if (home) {
      document.title = say("siteTitle");
      FabShop.recent.show();
      const hash = location.hash;
      const anchor = hash.length > 1 && document.getElementById(hash.slice(1));
      // Coming back from the steps lands where they left the home page.
      if (cameFromSteps && (back || hash === "#products" || !anchor) && scrollTops.home !== undefined) scrollTo(scrollTops.home);
      else if (hash === "#top") scrollTo(0);
      else if (anchor) anchor.scrollIntoView({ behavior: "instant" });
      else scrollTo(0);
      return;
    }

    const { product, step, item } = route;
    $("flow").dataset.step = step;
    Object.keys(headings).forEach((name) => ($(`step-${name}`).hidden = name !== step));

    if (product) {
      stepTwo = { hash: item ? `#edit-${item}` : hashOf(product), describe: !product.designed };
      if (item) shownItem = item;
      showProduct(product, item);
    } else {
      showListed();
    }
    quote.enter(step, product, item);
    if (step === "sent") $("sent-text").textContent = say("sentText", { name: quote.sentTo() });
    showSteps();
    refresh();
    rememberProduct();
    setTitle();

    scrollTo(scrollTops[scrollKey] || 0);
    if (!first) $(headings[step]).focus({ preventScroll: true });
    FabShop.track("step_view", { step, product: product ? product.entry.key : "" });
  }

  // Step 2: the product's 3D designer, or for products without one, their picture
  function showProduct(product, item) {
    $("flow").classList.toggle("describing", !product.designed);
    $("stage-picture").hidden = product.designed;
    if (!product.designed) return showPicture(product.entry);
    const template = templateOf(product.entry);
    if (item) designer.load(cart.get(item).code); // the one on the list
    else {
      // Their last design of this product comes back (recently viewed)
      const code = FabShop.recent.codeFor(product.entry.key);
      if (!designer.has(template.id) && code) designer.load(code);
    }
    designer.open(template);
  }

  // Steps 3 and 4: beside the list, the product last added or changed
  function showListed() {
    const items = cart.list();
    const item = cart.get(shownItem) || items[items.length - 1];
    $("flow").classList.toggle("describing", !item || !item.code);
    $("stage-picture").hidden = !!(item && item.code);
    if (!item) return showPicture(catalog.byKey("other"), last.step === "sent" ? "sentTitle" : "cartEmptyTitle");
    if (item.code) designer.preview(item.code);
    else showPicture(catalog.byKey(item.key));
  }

  function showPicture(entry, caption) {
    const image = $("stage-picture-img");
    image.hidden = !entry.picture;
    $("stage-logo").toggleAttribute("hidden", !!entry.picture); // an <svg>, which has no .hidden
    if (entry.picture) {
      image.src = `assets/products/${entry.picture}`;
      image.alt = say(`${entry.key}Alt`);
    }
    $("stage-picture").querySelector("figcaption").textContent = say(caption || (entry.picture ? "pictureNote" : "pictureNoteOther"));
  }

  function setTitle() {
    if (!last || last.home) return;
    if (last.step === "sent") return (document.title = `${say("sentTitle")} | ${say("company")}`);
    document.title = `${quote.summaryLine(last.step).name}: ${say(stepNames[last.step])} | ${say("company")}`;
  }

  // ---- Where the customer is: 1 Product, 2 Design, 3 Details, 4 Send ----

  function showSteps() {
    const { step, product } = last;
    const describing = product ? !product.designed : !!(stepTwo && stepTwo.describe);
    const order = ["product", describing ? "describe" : "design", "details", "send"];
    const at = { design: 1, describe: 1, details: 2, send: 3, sent: 4 }[step];
    const targets = ["#products", stepTwo ? stepTwo.hash : "#products", "#quote", "#send"];
    $("steps").replaceChildren(...order.map((name, i) => {
      const done = i < at;
      // Steps already done can be gone back to (not once the request is sent)
      const link = element(done && step !== "sent" ? "a" : "span", { className: "step-link" },
        element("span", { className: "step-number", textContent: done ? "✓" : String(i + 1) }),
        element("span", { className: "step-name", textContent: say(stepNames[name]) }));
      if (link.tagName === "A") link.href = targets[i];
      if (i === at) link.setAttribute("aria-current", "step");
      if (done) link.append(element("span", { className: "visually-hidden", textContent: say("stepDone") }));
      return element("li", { className: done ? "done" : "" }, link);
    }));
  }

  // ---- The quote list in the top bar: an icon, how many products, and its word ----

  function showCartLink() {
    const count = cart.count();
    const onList = last && !last.home && ["details", "send", "sent"].includes(last.step);
    $("cart-link").hidden = count === 0 || onList;
    $("cart-count").textContent = String(count);
    $("cart-link").setAttribute("aria-label", say(count === 1 ? "cartLinkOne" : "cartLinkMany", { n: count }));
  }

  cart.onChange(() => {
    // A product that's gone can't be gone back to
    if (stepTwo && stepTwo.hash.startsWith("#edit-") && !cart.get(stepTwo.hash.slice(6))) stepTwo = null;
    showCartLink();
    if (!last || last.home) return;
    if (!last.product && last.step !== "sent") showListed();
    if (last.step === "details" || last.step === "send") showSteps();
    refresh();
  });

  // ---- Back and Next, along the bottom ----

  // What's in the way of Next, if anything: { text, show() }
  function trouble() {
    const { step, item } = last;
    if (step === "sent") return null;
    if (step !== "design" && step !== "describe") return quote.problem(step);
    const problem = step === "design" ? designer.problem() : quote.problem("describe");
    if (problem || item) return problem;
    // A new product needs room on the list (an identical design only adds to its quantity)
    if (!cart.canAdd(step === "design" ? designer.code() : null)) return { text: say("reasonFull"), show() {} };
    return null;
  }

  // Called whenever something changes: is the step ready, and if not, why not?
  function refresh() {
    if (!last || last.home) return;
    const { step, item } = last;
    const busy = quote.sending();
    const problem = trouble();
    const next = $("action-next");
    const label = { design: item ? "done" : "addToQuote", describe: item ? "done" : "addToQuote", details: "nextSend", send: "send", sent: "done" }[step];
    next.textContent = busy ? say("sending") : say(label);
    // Not ready: it looks it, but can still be pressed, to show what's missing
    next.setAttribute("aria-disabled", String(!!problem || busy));
    if (problem || busy) next.setAttribute("aria-describedby", "action-reason");
    else next.removeAttribute("aria-describedby");
    $("action-reason").hidden = !problem && !busy;
    $("action-reason").textContent = busy ? say("sendingNote") : problem ? problem.text : "";
    $("action-back").hidden = step === "sent";
    const line = quote.summaryLine(step);
    $("action-summary").replaceChildren(element("strong", { textContent: line.name }), line.rest ? ` · ${line.rest}` : "");
  }

  $("action-next").addEventListener("click", async () => {
    if (!last || last.home || quote.sending()) return;
    const { step, item, product } = last;
    if (step === "sent") return go("#top");
    const problem = trouble();
    if (problem) return problem.show();
    if (step === "send") {
      if (await quote.send()) showSent();
      return;
    }
    if (step === "details") return go("#send");
    // Step 2: a new product goes onto the list
    if (!item) {
      const added = quote.addToCart();
      if (!added) return;
      shownItem = added.id;
      // Going back from the list comes back to this product, as the one on the list
      const hash = `#edit-${added.id}`;
      scrollTops[`edit-${added.id}`] = scrollTops[scrollKey];
      history.replaceState(null, "", hash);
      trail[trail.length - 1] = hash;
      stepTwo = { hash, describe: !product.designed };
      FabShop.track("add_to_quote", { product: product.entry.key });
    }
    go("#quote");
  });

  $("action-back").addEventListener("click", () => {
    const { step, item } = last;
    const target = step === "send" ? "#quote"
      : step === "details" ? (stepTwo ? stepTwo.hash : "#products")
      : item ? "#quote" : "#products";
    const previous = trail[trail.length - 2];
    // Go back in the browser's history when that's where the customer came from
    if (previous !== undefined && (previous === target || (target === "#products" && parse(previous).home))) history.back();
    else go(target);
  });

  function showSent() {
    history.replaceState(null, "", "#sent");
    trail[trail.length - 1] = "#sent";
    show({ step: "sent" });
  }

  // ---- Switching product, from its name at the top of the designer ----

  const switchButton = $("product-switch");
  const menu = $("product-menu");
  function showMenu(open) {
    switchButton.setAttribute("aria-expanded", String(open));
    menu.hidden = !open;
  }
  function fillMenu() {
    const current = last && last.product && last.product.entry.key;
    menu.replaceChildren(...catalog.filter((entry) => entry.design && templateOf(entry)).map((entry) => {
      const link = element("a", { href: `#design-${entry.design}` },
        element("img", { src: `assets/products/${entry.picture}`, alt: "" }),
        element("span", { textContent: language.pick(templateOf(entry).name) }));
      if (entry.key === current) link.setAttribute("aria-current", "true");
      link.addEventListener("click", (event) => {
        showMenu(false);
        // Already showing: just close the list
        if (entry.key === current) {
          event.preventDefault();
          switchButton.focus();
        }
      });
      return element("li", {}, link);
    }));
  }
  switchButton.addEventListener("click", () => {
    const open = switchButton.getAttribute("aria-expanded") !== "true";
    if (open) fillMenu();
    showMenu(open);
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".product-switch")) showMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      showMenu(false);
      switchButton.focus();
    }
  });
  // Closes when the keyboard moves on past it
  $("product-name").parentElement.addEventListener("focusout", (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) showMenu(false);
  });

  // ---- Following the address ----

  let trail = [location.hash]; // addresses visited, to tell Back from a new page
  const go = (hash) => {
    location.hash = hash;
  };

  window.addEventListener("hashchange", () => {
    const hash = location.hash;
    const back = trail.length > 1 && trail[trail.length - 2] === hash;
    if (back) trail.pop();
    else trail.push(hash);
    const route = parse(hash);
    // Moving around the home page: the browser does the scrolling
    if (route.home && last && last.home) return;
    show(route, { back });
  });

  // "Get a quote": to the products, with the search ready to type in (not on phones,
  // where that would pop up the keyboard)
  document.querySelectorAll("[data-start]").forEach((link) => link.addEventListener("click", () => {
    if (matchMedia("(pointer: fine)").matches) setTimeout(() => $("product-search").focus({ preventScroll: true }), 0);
  }));

  // ---- Recently viewed, and changes to a product on the list ----

  let saving = 0;
  function rememberProduct() {
    if (!last || !last.product) return;
    FabShop.recent.remember(last.product.entry.key, last.product.designed ? designer.code() : "");
  }
  designer.onChange(() => {
    // Changing a product that's on the list: saved to it as it changes
    if (last && last.item && last.step === "design") cart.update(last.item, { code: designer.code() });
    refresh();
    clearTimeout(saving);
    saving = setTimeout(rememberProduct, 400);
  });

  // Anything typed can make a step ready, or not.
  document.addEventListener("input", refresh);
  document.addEventListener("change", refresh);

  document.addEventListener("fabshop:language", () => {
    showCartLink();
    if (!last || last.home) {
      document.title = say("siteTitle");
      return;
    }
    if (!last.product) showListed();
    else if (!last.product.designed) showPicture(last.product.entry);
    if (last.step === "sent") $("sent-text").textContent = say("sentText", { name: quote.sentTo() });
    showSteps();
    refresh();
    setTitle();
  });

  FabShop.flow = { refresh };
  show(parse(location.hash), { first: true });
})();
