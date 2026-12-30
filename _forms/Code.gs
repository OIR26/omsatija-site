/*
  Enquiry forms for omsatija.com
  Saves each enquiry to this Google Sheet, emails it to Om, and sends the
  visitor an automatic reply.

  SETUP (once, signed in as the Google account that should send the replies)
  1. Go to sheets.new and name the sheet "Website enquiries".
  2. Extensions > Apps Script. Delete what is there, paste this whole file, save.
  3. Choose "sendTest" in the toolbar, press Run and approve the permissions.
     You should get two test emails and a row in the sheet.
  4. Deploy > New deployment > Web app.
     Execute as: Me.   Who has access: Anyone.
  5. Copy the web app URL (it ends in /exec) into formUrl at the top of site.js.

  After editing this file: Deploy > Manage deployments > Edit > New version.
*/

const NOTIFY = 'om.satija@gmail.com';   // where enquiries arrive
const NOTIFY_PHYSIO = 'om@eliteakademy.com';   // where physio enquiries arrive

const FORMS = {
  talk:    { label: 'Speaking enquiry', thanks: 'Thanks for asking about a talk or workshop.' },
  gig:     { label: 'Gig enquiry',      thanks: 'Thanks for asking about a gig.' },
  physio:  { label: 'Physio enquiry',   thanks: 'Thanks for asking about a physio consult.', to: NOTIFY_PHYSIO },
  message: { label: 'Website message',  thanks: 'Thanks for getting in touch.' }
};

const MAX_PER_DAY = 33;   // Gmail allows 100 recipients a day; each enquiry uses up to three

function doPost(e) {
  try {
    return json(handle(JSON.parse(e.postData.contents)));
  } catch (err) {
    console.error(err);
    return json({ ok: false });
  }
}

function handle(data) {
  if (data.website) return { ok: true, confirmed: false };   // hidden field, only bots fill it in

  const form = Object.prototype.hasOwnProperty.call(FORMS, data.form) ? FORMS[data.form] : null;
  const fields = (Array.isArray(data.fields) ? data.fields : []).slice(0, 15)
    .map(f => [String(f[0]).slice(0, 60), String(f[1]).slice(0, 4000)]);
  const get = name => (fields.find(f => f[0] === name) || ['', ''])[1].trim();
  const email = get('Email');
  if (!form || !get('Name') || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) return { ok: false };

  const inbox = form.to || NOTIFY;
  const body = fields.map(f => f[0] + ': ' + f[1]).join('\n');

  // Save first, so an enquiry is never lost if an email fails.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let overLimit;
  try {
    SpreadsheetApp.getActiveSpreadsheet().getSheets()[0]
      .appendRow([new Date(), form.label, get('Name'), email, body].map(plain));
    overLimit = countToday() > MAX_PER_DAY;
  } finally {
    lock.releaseLock();
  }

  if (!overLimit) {
    try {
      MailApp.sendEmail({
        to: inbox,
        cc: inbox === NOTIFY ? '' : NOTIFY,   // physio enquiries are copied to the main inbox too
        replyTo: email,
        subject: form.label + ' from ' + get('Name').replace(/\s+/g, ' ').slice(0, 80),
        body: body + '\n\nReply to this email to answer them.'
      });
    } catch (err) { console.error(err); }
  }

  // The reply never repeats what was typed, so the form can't be used to send spam.
  let confirmed = false;
  const cache = CacheService.getScriptCache();
  const key = 'replied:' + Utilities.base64EncodeWebSafe(email.toLowerCase()).slice(0, 200);
  if (!overLimit && !cache.get(key)) {
    try {
      MailApp.sendEmail({
        to: email,
        name: 'Om Satija',
        replyTo: inbox,
        subject: 'Thanks, your enquiry has arrived',
        body: 'Hi,\n\n' + form.thanks + ' Your message has arrived and Om will reply to you at this address.\n\n' +
              'If you need to add anything, just reply to this email.\n\n' +
              'Om Satija\nhttps://omsatija.com\n\n' +
              'This is an automatic reply. If you did not fill in a form on omsatija.com, you can ignore it.'
      });
      cache.put(key, '1', 3600);   // one automatic reply per address per hour
      confirmed = true;
    } catch (err) { console.error(err); }
  }
  return { ok: true, confirmed: confirmed };
}

function countToday() {
  const props = PropertiesService.getScriptProperties();
  const day = new Date().toISOString().slice(0, 10);
  const saved = (props.getProperty('count') || '').split('|');
  const n = (saved[0] === day ? Number(saved[1]) : 0) + 1;
  props.setProperty('count', day + '|' + n);
  return n;
}

// Stops the sheet treating what someone typed as a formula.
function plain(v) { return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sendTest() {
  console.log(handle({ form: 'message', fields: [['Name', 'Test'], ['Email', NOTIFY], ['Message', 'Testing the website form.']] }));
}
