'use strict';
/* Kiroku app lock: unlock with the phone's fingerprint, face or screen lock (WebAuthn platform authenticator).
   It is a per-device gate in front of the journal. The key never leaves the phone and nothing is sent to a server.
   It does not encrypt the data in the browser; it stops someone who picks up an unlocked phone from opening Kiroku.
   Loaded first, so the lock screen is up before the journal paints. */
const Lock = (() => {
  const KEY = 'kiroku_lock', AWAY = 'kiroku_lock_away';
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) } catch (e) { return null } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true } catch (e) { return false } },
    del() { try { localStorage.removeItem(KEY) } catch (e) { } }
  };
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const GRACE = [[0, 'Right away'], [60, '1 minute'], [300, '5 minutes']];
  let locked = false, busy = false, el = null, hiddenAt = 0, was = {};

  const enabled = () => !!(store.get() || {}).id;
  const after = () => { const a = (store.get() || {}).after; return GRACE.some(g => g[0] === a) ? a : 60 };
  async function supported() {
    try { return !!(window.PublicKeyCredential && navigator.credentials && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) } catch (e) { return false }
  }
  const msg = e => {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'AbortError') return 'Cancelled. Try again when you are ready.';
    if (n === 'InvalidStateError') return 'This phone already has a Kiroku lock key. Turn the lock off and on again.';
    if (n === 'SecurityError') return 'Biometric unlock needs the secure Kiroku address (https).';
    if (n === 'NotSupportedError') return 'This phone does not support fingerprint or face unlock here.';
    return 'Could not check your fingerprint or face. Try again.';
  };

  /* Ask the phone to verify the person. Resolves true only if the phone says the user was verified (UV flag). */
  async function verify() {
    const c = store.get(); if (!c || !c.id) return true;
    const cred = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: unb64(c.id), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    const flags = new Uint8Array(cred.response.authenticatorData)[32];
    if (!(flags & 4)) throw Object.assign(new Error('not verified'), { name: 'NotAllowedError' });
    return true;
  }

  async function enable() {
    if (!(await supported())) throw Object.assign(new Error('unsupported'), { name: 'NotSupportedError' });
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: 'Kiroku', id: location.hostname },
      user: { id: rnd(16), name: 'kiroku-device', displayName: 'Kiroku on this phone' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none', timeout: 60000
    } });
    if (!store.set({ id: b64(cred.rawId), t: Date.now(), after: after() })) throw new Error('storage');
  }
  async function disable() { await verify(); store.del(); unlockUi() }
  function setAfter(s) { const c = store.get(); if (c) { c.after = s; store.set(c) } }

  /* ---------- lock screen ---------- */
  const ROOTS = ['#side', '#main', '#bn', '#fab', '#flow'];
  function build() {
    if (el) return el;
    el = document.createElement('div'); el.id = 'lock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Kiroku is locked');
    el.innerHTML = `<div class="lk-in"><div class="lk-ic" aria-hidden="true"><span class="ms">fingerprint</span></div><h1>Kiroku is locked</h1><p class="lk-m" id="lk_m" role="status" aria-live="polite">Use your fingerprint, face or screen lock to open your journal.</p><button type="button" class="btn lg" id="lk_go"><span class="ms" aria-hidden="true">fingerprint</span> Unlock</button><button type="button" class="lnk" id="lk_help">Can’t unlock?</button><div class="lk-h" id="lk_hp" hidden><p>Your phone’s PIN, pattern or password works too. If your fingerprints or face changed and Kiroku still won’t open, you can reset the lock. That signs you out and removes the journal from this phone. A journal synced to your Google account stays safe there; a journal kept only on this phone is erased.</p><button type="button" class="btn g d wide" id="lk_rs">Reset lock and sign out</button></div></div>`;
    document.body.appendChild(el);
    el.querySelector('#lk_go').addEventListener('click', () => prompt());
    el.querySelector('#lk_help').addEventListener('click', () => { const h = el.querySelector('#lk_hp'); h.hidden = !h.hidden });
    el.querySelector('#lk_rs').addEventListener('click', async e => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to erase this phone’s journal and reset'; return }
      b.disabled = true; b.textContent = 'Resetting…';
      store.del();
      try { await Cloud.signOut() } catch (x) { }
      location.reload();
    });
    return el;
  }
  function setMsg(t) { const m = el && el.querySelector('#lk_m'); if (m) m.textContent = t }
  function lockUi() {
    if (!enabled() || locked) return;
    locked = true; build(); el.hidden = false;
    document.documentElement.classList.add('is-locked');
    ROOTS.forEach(s => { const n = document.querySelector(s); if (n) { was[s] = n.inert; n.inert = true } });
  }
  function unlockUi() {
    if (!locked) return;
    locked = false; if (el) el.hidden = true;
    document.documentElement.classList.remove('is-locked');
    ROOTS.forEach(s => { const n = document.querySelector(s); if (n) n.inert = !!was[s] }); was = {};
  }
  async function prompt() {
    if (busy || !locked) return; busy = true;
    const go = el.querySelector('#lk_go'); go.disabled = true;
    try { await verify(); unlockUi(); try { sessionStorage.removeItem(AWAY) } catch (e) { } }
    catch (e) { setMsg(msg(e)) }
    finally { busy = false; go.disabled = false }
  }

  /* ---------- when to lock ---------- */
  document.addEventListener('visibilitychange', () => {
    if (!enabled()) return;
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); try { sessionStorage.setItem(AWAY, String(hiddenAt)) } catch (e) { } return }
    if (locked) { prompt(); return }
    let t = hiddenAt; try { t = t || +sessionStorage.getItem(AWAY) || 0 } catch (e) { }
    hiddenAt = 0;
    if (t && Date.now() - t >= after() * 1000) { lockUi(); prompt() }
  });
  /* Cold start: lock before anything shows, then ask straight away. */
  if (enabled()) {
    const boot = () => { lockUi(); prompt() };
    document.body ? boot() : addEventListener('DOMContentLoaded', boot);
  }
  return { supported, enabled, enable, disable, verify, after, setAfter, GRACE, msg, lockNow() { lockUi(); prompt() } };
})();
