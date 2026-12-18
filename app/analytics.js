// Visitor stats (Google Analytics) and the cookie notice.
// Nothing is counted until the visitor clicks Accept.

FabShop.analytics = {
  // TO TURN ON VISITOR STATS: paste your Google Analytics measurement ID between
  // the quotes, for example "G-ABC123XYZ". It's under Admin > Data streams in
  // Google Analytics. While this is blank, nothing is sent anywhere.
  googleId: "",
};

(function () {
  const $ = (id) => document.getElementById(id);
  const saved = "fabshop-cookies"; // "yes" or "no", remembered in the browser
  let started = false;

  // Records something a visitor did, such as opening the 3D designer.
  // Does nothing unless the visitor accepted and an ID is set above.
  FabShop.track = function (name, details = {}) {
    if (started) window.gtag("event", name, details);
  };

  function start() {
    const id = FabShop.analytics.googleId;
    if (started || !id) return;
    started = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", id);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.append(script);
  }

  function remember(choice) {
    try { localStorage.setItem(saved, choice); } catch { /* storage is off */ }
  }
  function choice() {
    try { return localStorage.getItem(saved); } catch { return null; }
  }

  const notice = $("cookie-notice");
  function close() {
    notice.hidden = true;
    document.body.classList.remove("cookie-asking");
  }
  function ask() {
    notice.hidden = false;
    document.body.classList.add("cookie-asking");
  }

  $("cookie-yes").addEventListener("click", () => { remember("yes"); close(); start(); });
  $("cookie-no").addEventListener("click", () => {
    remember("no");
    close();
    // Stats that already started stop on the next visit.
  });
  // With no ID there's nothing to ask about, so the notice and "Cookie settings" stay hidden.
  const asking = !!FabShop.analytics.googleId;
  document.querySelectorAll("[data-cookie-settings]").forEach((button) => {
    button.hidden = !asking;
    button.addEventListener("click", ask);
  });

  if (!asking) return;
  if (choice() === "yes") start();
  else if (!choice()) ask();
})();
