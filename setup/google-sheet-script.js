// SETUP ONLY, not part of the website. Paste all of this into the Apps Script
// editor of the "Hercules Quote Requests" sheet (Extensions > Apps Script).


// Hercules Stainless Steel: quote requests from the website.
// Each request sent from the "Get a quote" form becomes a new row in the
// "Hercules Quote Requests" sheet, and an email is sent to the shop.

const SHEET_ID = "1U9nkakebDHULfadJNWpKGsOtN3_ssx7I0VJULy8u7b0"; // the "Hercules Quote Requests" sheet
const SHEET_NAME = "Quote requests";                               // its tab
const NOTIFY_EMAIL = "HerculesSSF@gmail.com"; // who gets an email for each request. "" for no email.
const SITE_URL = "https://herculesstainlesssteel.ca/";             // the website, for the "Open 3D model" links
const PHOTO_FOLDER = "Hercules Quote Photos"; // a folder in your Google Drive; each request with photos gets its own folder inside

// The sheet's columns are found by the names in its first row, so they can be
// moved around. Any column below that's missing (such as "Quantity") is added at
// the right-hand end the first time it's needed. Columns with other names, such
// as "Quoted price" and "Our notes", are left empty for you.
// Date | Time | Status | Name | Phone | Email | Product | Quantity | Delivery |
// Design details | Customer's notes | 3D model | Photos
// A request with several products (the website's quote list) lists them numbered,
// one per line, in Product, Quantity and 3D model, and one after another in Design details.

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
    quantity: /^[1-9]\d{0,2}$/.test(String(p.quantity || "").trim()) ? Number(p.quantity) : "",
    delivery: clean(p.delivery, 400), // "Pickup", or "Delivery to " and the address
    details: clean(p.details, 3000),
    notes: clean(p.notes, 3000),
    language: clean(p.language, 20),
  };
  // The website also puts the quantity and delivery at the top of the details, for an
  // older copy of this script. They have their own columns here, so that copy is dropped.
  const top = "Quantity: " + request.quantity + "\n" + request.delivery + "\n";
  if (request.quantity && request.delivery && request.details.indexOf(top) === 0) {
    request.details = request.details.slice(top.length);
  }

  // The design as a short code, such as "p=work-table&length=60&...&qty=2". It opens the
  // design in 3D on the website's shop page. Anything else is ignored.
  const link = modelLink(p.design);

  // Each product on the quote list. (An older website sent just one, in the fields above.)
  const items = readItems(p.items);
  const numbered = items.length > 1;
  const number = (i) => (numbered ? (i + 1) + ". " : "");
  if (items.length) {
    request.product = clean(items.map((item) => item.product).join(", "), 200);
    request.details = items.map((item, i) =>
      (numbered ? number(i) + item.product + " × " + item.quantity + "\n" : "") + item.details).join("\n\n");
  }
  // The website already checks these. This stops anything that skipped it:
  // a name, and a 10-digit phone number or a real-looking email.
  const goodPhone = /^[2-9]\d{9}$/.test(request.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""));
  const goodEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.email);
  if (!request.name || (!goodPhone && !goodEmail)) return reply({ ok: false, error: "A name and a phone number or email are needed." });

  // Photos: up to 5 JPEG pictures, already made smaller by the website. Anything
  // that isn't a JPEG, or is too big, is left out. Each request's photos go in
  // their own folder, such as "2026-12-17 Jane Lee - Kitchen sinks".
  const photos = [];
  for (let i = 1; i <= 5; i++) {
    const data = p["photo" + i] || "";
    if (!data || data.length > 4000000 || !/^[A-Za-z0-9+\/=]+$/.test(data)) continue;
    let bytes;
    try { bytes = Utilities.base64Decode(data); } catch (error) { continue; }
    const isJpeg = bytes.length > 3 && (bytes[0] & 255) === 0xff && (bytes[1] & 255) === 0xd8;
    if (isJpeg) photos.push(Utilities.newBlob(bytes, "image/jpeg", "photo " + (photos.length + 1) + ".jpg"));
  }
  let photoLink = "";
  if (photos.length) {
    const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
    const folder = photoFolder().createFolder(day + " " + request.name + " - " + request.product);
    photos.forEach((photo) => folder.createFile(photo));
    photoLink = folder.getUrl();
  }

  // One request at a time, so two at once can't land on the same row.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
    const now = new Date(); // shown as the date in one column and the time in the next
    const photoText = photos.length + (photos.length === 1 ? " photo" : " photos");
    const row = rowFor(sheet, {
      "Date": now,
      "Time": now,
      "Status": "New",
      "Name": asText(request.name),
      "Phone": asText(request.phone),
      "Email": asText(request.email),
      "Product": items.length ? asText(items.map((item, i) => number(i) + item.product).join("\n")) : asText(request.product),
      "Quantity": items.length ? (numbered ? items.map((item) => String(item.quantity)).join("\n") : items[0].quantity) : request.quantity,
      "Delivery": asText(request.delivery),
      "Design details": asText(request.details),
      "Customer's notes": asText(request.notes),
      // The links are checked above, so they're safe to put in a formula.
      "3D model": items.length ? "" : link ? '=HYPERLINK("' + link + '", "Open 3D model")' : "",
      "Photos": photoLink ? '=HYPERLINK("' + photoLink + '", "' + photoText + '")' : "", // a Google Drive address
    });
    sheet.appendRow(row.values);
    // Just the date in one column, just the time in the other
    const added = sheet.getLastRow();
    if (row.columns["Date"]) sheet.getRange(added, row.columns["Date"]).setNumberFormat("yyyy-mm-dd");
    if (row.columns["Time"]) sheet.getRange(added, row.columns["Time"]).setNumberFormat("h:mm am/pm");
    // One "Open 3D model" link for each product that has one
    if (items.length && row.columns["3D model"]) {
      const lines = items.map((item, i) => number(i) + (item.link ? "Open 3D model" : "No 3D model (described)"));
      const text = SpreadsheetApp.newRichTextValue().setText(lines.join("\n"));
      let at = 0;
      items.forEach((item, i) => {
        if (item.link) text.setLinkUrl(at, at + lines[i].length, item.link);
        at += lines[i].length + 1;
      });
      sheet.getRange(added, row.columns["3D model"]).setRichTextValue(text.build());
    }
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
      items.length ? null : "Product: " + request.product,
      items.length ? null : "Quantity: " + (request.quantity || "-"),
      "Pickup or delivery: " + (request.delivery || "-"),
      "Language: " + request.language,
      "",
      items.length ? (numbered ? "Products:\n\n" : "Product:\n") + items.map((item, i) =>
        number(i) + item.product + " × " + item.quantity + "\n" + item.details +
        (item.link ? "\n3D model and drawing: " + item.link : "") + "\n").join("\n") : "",
      !items.length && request.details ? "Design:\n" + request.details + "\n" : "",
      !items.length && link ? "3D model and drawing:\n" + link + "\n" : "",
      request.notes ? "Notes:\n" + request.notes + "\n" : "",
      photoLink ? "Photos (" + photos.length + ", also attached):\n" + photoLink + "\n" : "",
      "All requests: https://docs.google.com/spreadsheets/d/" + SHEET_ID,
    ];
    const message = {
      to: NOTIFY_EMAIL,
      subject: "Quote request: " + request.product + " from " + request.name,
      body: lines.filter((line) => line !== null).join("\n"),
    };
    // Replying to the email goes straight to the customer.
    if (goodEmail) message.replyTo = request.email;
    if (photos.length) message.attachments = photos;
    MailApp.sendEmail(message);
  }

  return reply({ ok: true });
}

// Puts each value under the column with its name, and returns the row, plus where
// each column is (1 = column A). A name that isn't in the first row yet is added there.
function rowFor(sheet, named) {
  const width = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(function (name) { return String(name).trim(); });
  Object.keys(named).forEach(function (name) {
    if (headers.indexOf(name) === -1) {
      headers.push(name);
      sheet.getRange(1, headers.length).setValue(name);
    }
  });
  const columns = {};
  headers.forEach(function (name, i) { if (name && !(name in columns)) columns[name] = i + 1; });
  return {
    values: headers.map(function (name, i) { return name in named && columns[name] === i + 1 ? named[name] : ""; }),
    columns: columns,
  };
}

// The address of a design's 3D model and drawing on the website, or "" if the code
// isn't one (only letters, numbers and a few marks are let through).
function modelLink(code) {
  return /^p=[\w.%=&-]{1,1500}$/.test(String(code || "")) ? SITE_URL + "shop.html?" + code : "";
}

// The products on the quote list, sent as JSON: [{ product, quantity, details, design }].
// Anything odd is left out; at most 10 products.
function readItems(text) {
  let list;
  try { list = JSON.parse(text || "[]"); } catch (error) { return []; }
  if (!Array.isArray(list)) return [];
  return list.slice(0, 10).map(function (item) {
    item = item || {};
    const quantity = Number(item.quantity);
    return {
      product: clean(item.product, 100),
      quantity: Number.isInteger(quantity) && quantity >= 1 && quantity <= 999 ? quantity : 1,
      details: clean(item.details, 2000),
      link: modelLink(item.design),
    };
  }).filter(function (item) { return item.product; });
}

// The Drive folder that holds the photos, made the first time it's needed.
function photoFolder() {
  const found = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return found.hasNext() ? found.next() : DriveApp.createFolder(PHOTO_FOLDER);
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
    delivery: "Pickup", notes: "Test from the Apps Script editor", language: "English",
    items: JSON.stringify([
      { product: "Work table", quantity: 2, details: "Length: 60\"\nWidth: 30\"\nHeight: 36\"",
        design: "p=work-table&length=60&width=30&height=36&legStyle=round&underShelf=1&backsplash=1&qty=2" },
      { product: "Kitchen hood", quantity: 1, details: "What they need: 8 ft wall hood over a 6-burner range" },
    ]),
  } });
}
