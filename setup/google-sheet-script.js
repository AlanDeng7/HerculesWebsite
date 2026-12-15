// SETUP ONLY, not part of the website. Paste all of this into the Apps Script
// editor of the "Hercules Quote Requests" sheet (Extensions > Apps Script).


// Hercules Stainless Steel: quote requests from the website.
// Each request sent from the "Get a quote" form becomes a new row in the
// "Hercules Quote Requests" sheet, and an email is sent to the shop.

const SHEET_ID = "1U9nkakebDHULfadJNWpKGsOtN3_ssx7I0VJULy8u7b0"; // the "Hercules Quote Requests" sheet
const SHEET_NAME = "Quote requests";                               // its tab
const NOTIFY_EMAIL = "HerculesSSF@gmail.com"; // who gets an email for each request. "" for no email.
const SITE_URL = "https://herculesstainlesssteel.ca/";             // the website, for the "Open 3D model" links

// The sheet's columns, left to right:
// Date | Time | Status | Name | Phone | Email | Product | Design details | Customer's notes | 3D model | Quoted price | Our notes

// The website sends each request here.
function doPost(e) {
  const p = (e && e.parameter) || {};

  // Spam robots fill in a field that people never see. Say "thanks" and keep nothing.
  if (p._gotcha) return reply({ ok: true });

  const request = {
    name: clean(p.name, 100),
    phone: clean(p.phone, 30),
    email: clean(p.email, 200),
    product: clean(p.product, 100),
    details: clean(p.details, 3000),
    notes: clean(p.notes, 3000),
    language: clean(p.language, 20),
  };
  // The design as a short code, such as "p=work-table&length=60&...". It opens the
  // design in 3D on the website's shop page. Anything else is ignored.
  const design = /^p=[\w.%=&-]{1,1500}$/.test(p.design || "") ? p.design : "";
  const link = design ? SITE_URL + "shop.html?" + design : "";
  // The website already checks these. This stops anything that skipped it:
  // a name, and a 10-digit phone number or a real-looking email.
  const goodPhone = /^[2-9]\d{9}$/.test(request.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""));
  const goodEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.email);
  if (!request.name || (!goodPhone && !goodEmail)) return reply({ ok: false, error: "A name and a phone number or email are needed." });

  // One request at a time, so two at once can't land on the same row.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = new Date(); // shown as the date in one column and the time in the next
    const row = [
      now, now, "New", request.name, request.phone, request.email, request.product,
      request.details, request.notes,
    ].map(asText);
    // The link is checked above, so it's safe to put in a formula.
    row.push(link ? '=HYPERLINK("' + link + '", "Open 3D model")' : "", "", "");
    SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME).appendRow(row);
  } finally {
    lock.releaseLock();
  }

  if (NOTIFY_EMAIL) {
    const lines = [
      "New quote request from the website.",
      "",
      "Name: " + request.name,
      "Phone: " + (request.phone || "-"),
      "Email: " + (request.email || "-"),
      "Product: " + request.product,
      "Language: " + request.language,
      "",
      request.details ? "Design:\n" + request.details + "\n" : "",
      link ? "3D model and drawing:\n" + link + "\n" : "",
      request.notes ? "Notes:\n" + request.notes + "\n" : "",
      "All requests: https://docs.google.com/spreadsheets/d/" + SHEET_ID,
    ];
    const message = {
      to: NOTIFY_EMAIL,
      subject: "Quote request: " + request.product + " from " + request.name,
      body: lines.join("\n"),
    };
    // Replying to the email goes straight to the customer.
    if (goodEmail) message.replyTo = request.email;
    MailApp.sendEmail(message);
  }

  return reply({ ok: true });
}

// Opening the web address in a browser shows this, which confirms it's running.
function doGet() {
  return reply({ ok: true, message: "Hercules quote requests are being received." });
}

// Trims the text and caps its length.
function clean(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

// Text starting with = + - @ would be treated as a formula by Google Sheets,
// so it's kept as plain text instead. (The date is left as it is.)
function asText(value) {
  return typeof value === "string" && /^[=+\-@]/.test(value) ? "'" + value : value;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor (choose it at the top, then press Run) to
// give the permissions and check that it works. It adds a "TEST" row and
// sends a test email. Delete the row afterwards.
function sendTestRequest() {
  doPost({ parameter: {
    name: "TEST - delete this row", phone: "(647)-993-8132", email: "",
    product: "Work tables", details: "Length: 60\"\nWidth: 30\"\nHeight: 36\"",
    notes: "Test from the Apps Script editor", language: "English",
    design: "p=work-table&length=60&width=30&height=36&legStyle=round&underShelf=1&backsplash=1",
  } });
}
