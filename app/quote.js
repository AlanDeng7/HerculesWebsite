// The "Get a quote" form on the front page.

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
  const service = FabShop.quoteService;
  const shopEmail = FabShop.shopEmail; // from app/email.js

  // Everything in the dropdown, in order. "design" is the matching 3D template.
  const products = [
    { key: "tables", design: "work-table" },
    { key: "sinks", design: "sink" },
    { key: "shelves", design: "shelf" },
    { key: "ducts", design: "air-duct" },
    { key: "cabinets" },
    { key: "hoods" },
    { key: "handrails" },
    { key: "repairs" },
  ];

  let designKey = ""; // the product being designed in 3D, if that's where they came from

  // Show one part of the pop-up: the form, the thank-you, or the problem notice.
  function showPart(id) {
    ["quote-form", "quote-sent", "quote-problem"].forEach((part) => ($(part).hidden = part !== id));
    $("quote").scrollTop = 0;
    if (id !== "quote-form") $(id).focus();
  }

  // kind is a product from the list, "design" (the 3D model on screen), or "any".
  function openQuote(kind) {
    const designer = FabShop.designer;
    if (kind === "any") {
      const designing = document.body.classList.contains("designing");
      kind = designing || designer.touched() ? "design" : "";
    }
    designKey = "";
    if (kind === "design") {
      if (designer.focusBadSize()) return; // fix the size first
      kind = designKey = products.find((item) => item.design === designer.id()).key;
    }

    const menu = $("quote-product");
    menu.replaceChildren(
      new Option(language.say("chooseProduct"), ""),
      ...products.map((item) => new Option(language.say(item.key), item.key))
    );
    menu.value = kind;
    showDetails();
    ["product", "name", "phone", "email"].forEach((field) => setError(field, ""));
    showPart("quote-form");
    $("quote").showModal();
    $(kind ? "quote-name" : "quote-product").focus();
    FabShop.track("quote_open", { product: kind || "not chosen" });
  }

  // The sizes from the 3D designer, unless they've switched to a different product.
  function hasDesign() {
    return designKey !== "" && $("quote-product").value === designKey;
  }

  function showDetails() {
    $("quote-details").hidden = !hasDesign();
    $("quote-details").textContent = hasDesign() ? FabShop.designer.details().join(language.say("listComma")) : "";
  }

  // ---- Checking and sending ----

  // Shows the error under a field, or hides it if there's no text.
  function setError(field, text) {
    const error = $(`quote-${field}-error`);
    error.hidden = !text;
    error.textContent = text;
    $(`quote-${field}`).setAttribute("aria-invalid", String(!!text));
  }

  function send(event) {
    event.preventDefault();
    const value = (field) => $(`quote-${field}`).value.trim();
    const product = value("product"), name = value("name"), phone = value("phone"), email = value("email");

    // A phone number or an email is enough, but whatever they enter has to work.
    const errors = { product: "", name: "", phone: "", email: "" };
    if (!product) errors.product = "productError";
    if (!name) errors.name = "nameError";
    if (!phone && !email) errors.phone = "reachError";
    if (phone && !/^[2-9]\d{9}$/.test(phone.replace(/\D/g, ""))) errors.phone = "phoneError";
    if (email && !/^\S+@\S+\.\S+$/.test(email)) errors.email = "emailError";
    Object.entries(errors).forEach(([field, key]) => setError(field, key && language.say(key)));
    const firstBad = Object.keys(errors).find((field) => errors[field]);
    if (firstBad) return $(`quote-${firstBad}`).focus();

    // Product details are always in English, for the shop.
    const message = {
      name, phone, email,
      product: language.say(product, {}, "en"),
      details: hasDesign() ? FabShop.designer.details("en").join("\n") : "",
      design: hasDesign() ? FabShop.designer.code() : "", // opens the design in 3D for the shop (shop.html)
      notes: value("notes"),
      language: language.current === "zh" ? "Chinese" : "English",
    };
    if (!service.url) return showProblem("notConnected", message);
    return deliver(message, name);
  }

  async function deliver(message, name) {
    // Sent as a plain web form, which Google Apps Script reads directly.
    const body = new URLSearchParams();
    Object.entries({
      ...service.extraFields,
      ...message,
      _subject: `Quote request: ${message.product}`,
      _gotcha: $("quote-trap").value,
    }).forEach(([key, value]) => value && body.append(key, value)); // leave out blanks

    $("quote-send").disabled = true;
    $("quote-send").textContent = language.say("sending");
    try {
      const reply = await fetch(service.url, {
        method: "POST", body, headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000),
      });
      if (!reply.ok) throw new Error(`The form service answered ${reply.status}`);
      const answer = await reply.json().catch(() => ({}));
      if (answer.ok === false) throw new Error(`The form service said no: ${answer.error || "no reason given"}`);
      $("quote-sent-text").textContent = language.say("sentText", { name });
      FabShop.track("generate_lead", { product: message.product });
      $("quote-form").reset();
      showPart("quote-sent");
    } catch (error) {
      console.error(error);
      showProblem("notSent", message);
    } finally {
      $("quote-send").disabled = false;
      $("quote-send").textContent = language.say("send");
    }
  }

  // Nothing was sent, so give the customer another way to reach the shop.
  function showProblem(title, message) {
    const text = [
      message.product, message.details, message.notes, "", message.name, message.phone, message.email,
    ].filter((line, i) => line || i === 3).join("\n");
    $("quote-problem-title").textContent = language.say(title);
    $("quote-copy").textContent = text;
    $("quote-mail").href =
      `mailto:${shopEmail}?subject=${encodeURIComponent("Quote request: " + message.product)}&body=${encodeURIComponent(text)}`;
    showPart("quote-problem");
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
  let lastPhone = "";
  phoneBox.addEventListener("input", (event) => {
    const text = phoneBox.value;
    let digits = phoneDigits(text);
    let kept = phoneDigits(text.slice(0, phoneBox.selectionStart ?? text.length)).length; // digits before the cursor

    // Backspacing over a bracket or dash removes the digit before it instead.
    if (event.inputType === "deleteContentBackward" && digits === phoneDigits(lastPhone) && kept > 0) {
      digits = digits.slice(0, kept - 1) + digits.slice(kept);
      kept -= 1;
    }

    phoneBox.value = lastPhone = formatPhone(digits);

    // Put the cursor back after the same number of digits.
    let caret = 0;
    for (let seen = 0; seen < kept && caret < phoneBox.value.length; caret++) {
      if (/\d/.test(phoneBox.value[caret])) seen++;
    }
    if (document.activeElement === phoneBox) phoneBox.setSelectionRange(caret, caret);
  });
  $("quote-form").addEventListener("reset", () => (lastPhone = ""));

  // ---- Buttons ----

  document.querySelectorAll("[data-quote]").forEach((button) => {
    button.addEventListener("click", () => openQuote(button.dataset.quote));
  });

  $("quote-product").addEventListener("change", () => {
    showDetails();
    setError("product", "");
  });
  $("quote-form").addEventListener("submit", send);
  $("quote-close").addEventListener("click", () => $("quote").close());
  $("quote-done").addEventListener("click", () => $("quote").close());
  $("quote-back").addEventListener("click", () => showPart("quote-form"));
})();
