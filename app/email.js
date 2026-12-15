// The shop's email address. It isn't written out anywhere in the page, so the
// robots that collect addresses for spam can't find it. Every link marked
// data-email is filled in here when the page opens. The footer notes (privacy,
// terms, accessibility) are opened from here too.

FabShop.shopEmail = ["HerculesSSF", "gmail.com"].join("@");

document.querySelectorAll("[data-email]").forEach((link) => {
  link.href = "mailto:" + FabShop.shopEmail;
  link.textContent = FabShop.shopEmail;
});

// The privacy, terms and accessibility notes: buttons marked data-open="privacy"
// open the note with that id, and its × closes it.
document.querySelectorAll("[data-open]").forEach((button) =>
  button.addEventListener("click", () => document.getElementById(button.dataset.open).showModal()));
document.querySelectorAll("dialog.note [data-close]").forEach((button) =>
  button.addEventListener("click", () => button.closest("dialog").close()));
