// Switches the front page between "home" and "design your build".
// The web address decides which one shows: adding #design-sink to the end opens
// the sink designer. Because it's part of the address, the browser's Back button works.

(function () {
  const home = FabShop.templates.find((item) => !item.comingSoon); // shown on the home page
  let designing = false;
  let homeScroll = 0; // how far down the home page the customer was

  function showPage() {
    const id = location.hash.startsWith("#design-") ? location.hash.slice("#design-".length) : "";
    const template = FabShop.templates.find((item) => item.id === id && !item.comingSoon);
    const leaving = designing && !template;
    if (!designing && !template) return; // just moving around the home page

    const arriving = !designing && !!template;
    designing = !!template;
    document.body.classList.toggle("designing", designing);
    if (arriving) playArrival();
    document.querySelector("#top-links a").toggleAttribute("aria-current", designing);
    FabShop.designer.open(template || home, designing);
    if (template) FabShop.track("design_open", { product: template.id });

    const target = leaving && location.hash ? document.getElementById(location.hash.slice(1)) : null;
    if (target) target.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: leaving ? homeScroll : 0, behavior: "instant" });
  }

  // A short animation when the design page opens, so it's clear the page changed:
  // a light sweeps across the top, the page rises into place, and the product
  // buttons glow. The look is in site.css, under "Arriving on the design page".
  let arrivalTimer = 0;
  function playArrival() {
    const body = document.body;
    body.classList.remove("arriving");
    void body.offsetWidth; // lets the animation start over if it was already playing
    body.classList.add("arriving");
    clearTimeout(arrivalTimer);
    arrivalTimer = setTimeout(() => body.classList.remove("arriving"), 2200);
  }

  document.addEventListener("click", () => {
    if (!designing) homeScroll = window.scrollY;
  }, true);

  window.addEventListener("hashchange", showPage);
  showPage();
})();
