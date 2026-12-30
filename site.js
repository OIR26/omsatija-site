/* ---------- Change these lines when the details change ---------- */
const SITE = {
  email: 'om.satija@gmail.com',   // shown on the site; form enquiries go to the addresses in _forms/Code.gs
  physioEmail: 'om@eliteakademy.com',   // shown if the physio form can't send
  formUrl: 'https://script.google.com/macros/s/AKfycbwMF6V3e234uiCF0F4YAFwiZJ18-HtTB-Czz_yVDzeqtXXAxX1Sirym-2Pp8IrvwjUP/exec',   // the web app URL from _forms/Code.gs, ending in /exec
  bookings: {                     // the two booking buttons on the physio page
    eliteAkademy: 'https://vigor.cliniko.com/bookings#location',
    moveForLife: 'https://bookingsau.gensolve.com/moveforlife/clinician-profile/om-satija'
  }
};
/* -------------------------------------------------------------------- */

document.documentElement.classList.add('js');

document.querySelectorAll('[data-email]').forEach(a => {
  a.href = 'mailto:' + SITE.email;
  a.textContent = SITE.email;
});

document.querySelectorAll('[data-booking]').forEach(a => { a.href = SITE.bookings[a.dataset.booking]; });

// The top bar stays on screen, and turns solid once the page is scrolled.
const bar = document.querySelector('.top');
const setBar = () => bar.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', setBar, { passive: true });
setBar();

const drawer = document.querySelector('.drawer');
document.querySelector('.menu-btn').addEventListener('click', () => drawer.showModal());
drawer.querySelector('.close').addEventListener('click', () => drawer.close());
drawer.addEventListener('click', e => { if (e.target === drawer) drawer.close(); });

// Forms are sent to the script in _forms/Code.gs, which emails Om and replies to the visitor.
document.querySelectorAll('form[data-form]').forEach(form => {
  const button = form.querySelector('button');
  const failed = form.querySelector('.failed');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    const data = new FormData(form);
    const website = data.get('website');
    data.delete('website');
    const fields = [...data].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v);
    failed.hidden = true;
    button.disabled = true;
    button.textContent = 'Sending…';
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 30000);
    try {
      if (!SITE.formUrl) throw new Error('formUrl is not set in site.js');
      // Sent as plain text because Apps Script does not accept a JSON content type from other sites.
      const res = await fetch(SITE.formUrl, {
        method: 'POST',
        body: JSON.stringify({ form: form.dataset.form, website, fields }),
        signal: stop.signal
      });
      const result = await res.json();
      if (!result.ok) throw new Error('The form was not accepted');
      showThanks(form, data.get('Email').trim(), result.confirmed);
    } catch (err) {
      console.error(err);
      failed.textContent = 'We couldn\u2019t confirm your message was sent. Your answers are still here, so try again, or email ';
      const a = document.createElement('a');
      const email = form.dataset.form === 'physio' ? SITE.physioEmail : SITE.email;
      a.href = 'mailto:' + email;
      a.textContent = email;
      failed.append(a, '.');
      failed.hidden = false;
      button.disabled = false;
      button.textContent = 'Submit';
    } finally {
      clearTimeout(timer);
    }
  });
});

function showThanks(form, email, confirmed) {
  const box = document.createElement('div');
  box.className = 'thanks';
  box.tabIndex = -1;
  const h = document.createElement('h3');
  h.textContent = 'Thank you. Your message has been sent.';
  const p = document.createElement('p');
  p.textContent = 'Om will reply to ' + email + '.' +
    (confirmed ? ' A confirmation email is on its way. If you can\u2019t see it, check your spam folder.' : '');
  box.append(h, p);
  form.replaceWith(box);
  box.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'center' });
}

// Only one clip plays at a time.
const clips = document.querySelectorAll('video');
clips.forEach(v => v.addEventListener('play', () => clips.forEach(o => { if (o !== v) o.pause(); })));

const tally = document.querySelector('.tally');
if (tally) new IntersectionObserver((entries, o) => {
  if (entries.some(e => e.isIntersecting)) { tally.classList.add('go'); o.disconnect(); }
}, { threshold: .15 }).observe(tally);

// Instagram tells the page how tall each embedded post is.
addEventListener('message', e => {
  if (e.origin !== 'https://www.instagram.com') return;
  let data = e.data;
  try { if (typeof data === 'string') data = JSON.parse(data); } catch { return; }
  const height = data && data.type === 'MEASURE' && data.details && Number(data.details.height);
  if (!height) return;
  document.querySelectorAll('.ig').forEach(f => { if (f.contentWindow === e.source) f.style.height = height + 'px'; });
});
