// Turnstile widget for the log in and sign up sheet.
// Loaded from boot.js so the existing auth form markup and styling stay unchanged.
import { TURNSTILE_SITE_KEY } from './config.js';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loader = null, el = null, widget = null, token = '', failed = false, gen = 0;

function load() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loader) loader = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = SCRIPT; s.async = true; s.defer = true;
    s.onload = () => window.turnstile ? res(window.turnstile) : rej(new Error('Turnstile unavailable'));
    s.onerror = () => { loader = null; rej(new Error('Turnstile unavailable')) };
    document.head.append(s);
  });
  return loader;
}

function isAuth(sb) {
  const h = sb.querySelector('h3');
  if (!h) return false;
  const t = h.textContent.trim();
  if (t !== 'Create your account' && t !== 'Welcome back') return false;
  return !!(sb.querySelector('#un') && sb.querySelector('#pw') && sb.querySelector('#go'));
}

function note(msg) {
  if (!el || !el.isConnected) return;
  const sb = el.closest('.sb'), er = sb && sb.querySelector('#er');
  if (er && !er.textContent) er.textContent = msg;
}

function scan() {
  const forms = [...document.querySelectorAll('.sheet .sb')].filter(isAuth);
  const sb = forms[forms.length - 1];
  if (!sb) return;
  let host = sb.querySelector('#ts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'ts'; host.style.cssText = 'margin-bottom:.6rem;min-height:65px';
    const er = sb.querySelector('#er');
    if (er) sb.insertBefore(host, er); else sb.insertBefore(host, sb.querySelector('#go'));
  }
  if (host === el) return;
  el = host; token = ''; failed = false; widget = null;
  const my = ++gen;
  load().then(ts => {
    if (my !== gen || !el || !el.isConnected) return;
    widget = ts.render(el, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'light',
      callback: tok => { token = tok || ''; failed = false },
      'error-callback': () => { token = ''; failed = true; note('The bot check failed. Reload and try again.') },
      'expired-callback': () => { token = ''; failed = true; note('The bot check expired. Please try again.') },
      'timeout-callback': () => { token = ''; failed = true; note('The bot check timed out. Try again.') }
    });
  }).catch(() => {
    if (my !== gen) return;
    failed = true; note('Couldn’t load the bot check. Check your connection and try again.');
  });
}

function reset() {
  token = ''; failed = false;
  try { if (widget && window.turnstile) window.turnstile.reset(widget) } catch { }
}

// Do not submit when the widget failed or has no token yet.
document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('#go');
  if (!b) return;
  const sb = b.closest('.sb');
  if (!sb || !isAuth(sb)) return;
  if (token) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const er = sb.querySelector('#er');
  if (er) er.textContent = failed ? 'The bot check failed. Reload and try again.' : 'Complete the bot check first.';
}, true);

// Add the token to login and sign up requests.
const origFetch = typeof window !== 'undefined' && typeof window.fetch === 'function' ? window.fetch : null;
if (origFetch) {
  window.fetch = async function (input, init) {
    let url = '';
    try { url = typeof input === 'string' ? input : (input && input.url) || String(input) } catch { }
    const auth = /\/auth\/(signin|signup)(?:[?#]|$)/.test(url);
    let used = false;
    if (auth && init && typeof init.body === 'string') {
      let b = null;
      try { b = JSON.parse(init.body) } catch { }
      if (b && typeof b === 'object' && !Array.isArray(b) && !b.turnstile) {
        if (!token) throw new Error('Complete the bot check first.');
        b.turnstile = token;
        init = { ...init, body: JSON.stringify(b) };
        used = true;
      }
    }
    let r;
    try { r = await origFetch.call(this, input, init); }
    catch (err) { if (used) reset(); throw err; }
    if (used) reset();
    return r;
  };
}

const start = () => {
  try { new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }) } catch { }
  scan();
};
if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
