// Agent Readiness Index data client.
// Reports are held in an encrypted bundle (AES-256-GCM, key derived from the password with PBKDF2-SHA-256).
// Nothing is readable without the password, and the reports keep working if the live-scan service is down.
(function () {
  'use strict';
  var state = { data: null, key: null, token: null, pw: null, live: null, filesPromise: null };
  var te = new TextEncoder(), td = new TextDecoder();

  function apiBase() {
    var raw = String(window.__API_BASE__ || '');
    if (!raw || raw.indexOf('__PORT_') === 0) {
      var h = location.hostname;
      return (h === 'localhost' || h === '127.0.0.1') ? 'http://localhost:8787' : null;
    }
    return raw.replace(/\/$/, '');
  }
  function timeout(ms) { var c = new AbortController(); setTimeout(function () { c.abort(); }, ms); return c.signal; }
  async function api(path, opts, ms) {
    var base = apiBase(); if (!base) throw Object.assign(new Error('offline'), { offline: true });
    var res;
    try { res = await fetch(base + path, Object.assign({ signal: timeout(ms || 8000) }, opts || {})); }
    catch (e) { throw Object.assign(new Error('offline'), { offline: true }); }
    var body = null; try { body = await res.json(); } catch (e) { /* not JSON: proxy or server is down */ }
    if (!body) throw Object.assign(new Error('offline'), { offline: true });
    return { status: res.status, body: body };
  }
  async function gunzip(bytes) {
    var ds = new DecompressionStream('gzip');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  // The encrypted files are shipped as small script files (a base64 string each) rather than fetched,
  // because a sandboxed frame has no origin and the browser would refuse the fetch.
  var loading = {};
  function loadEnc(name) {
    window.__ARI_ENC__ = window.__ARI_ENC__ || {};
    if (window.__ARI_ENC__[name]) return Promise.resolve(window.__ARI_ENC__[name]);
    if (!loading[name]) loading[name] = new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = './ari-' + name + '.js';
      el.onload = function () { window.__ARI_ENC__[name] ? resolve(window.__ARI_ENC__[name]) : reject(new Error('The data file could not be loaded.')); };
      el.onerror = function () { delete loading[name]; reject(new Error('The data file could not be loaded.')); };
      document.head.appendChild(el);
    });
    return loading[name];
  }
  function fromB64(b64) { var bin = atob(b64), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  async function open(name, password) {
    var buf = fromB64(await loadEnc(name));
    if (td.decode(buf.slice(0, 4)) !== 'ARI1') throw new Error('The data file is not in the expected format.');
    var iterations = new DataView(buf.buffer).getUint32(4);
    var salt = buf.slice(8, 24), iv = buf.slice(24, 36), ct = buf.slice(36);
    if (!(window.crypto && crypto.subtle)) throw Object.assign(new Error('This browser cannot decrypt the reports here.'), { noCrypto: true });
    var base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
    var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    var plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct); }
    catch (e) { throw Object.assign(new Error('Wrong password.'), { wrongPassword: true }); }
    return JSON.parse(td.decode(await gunzip(new Uint8Array(plain))));
  }
  async function login(password) {
    try {
      var r = await api('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: password }) });
      if (r.status === 200 && r.body.ok) { state.token = r.body.token; state.live = !!r.body.live; } else { state.live = false; }
    } catch (e) { state.live = false; }
  }

  window.ARI = {
    version: '1.0.0',
    async unlock(password) {
      password = String(password || '').trim();
      if (!password) return false;
      var bundle;
      try { bundle = await open('bundle', password); }
      catch (e) { if (e && e.wrongPassword) return false; throw e; }
      state.data = bundle.data || {}; state.builtAt = bundle.builtAt; state.pw = password;
      login(password);                                  // live scanning is optional; do not wait for it
      return true;
    },
    lock() { state.data = null; state.token = null; state.pw = null; state.filesPromise = null; },
    builtAt() { return state.builtAt || null; },
    async get(name) {
      if (!state.data) throw Object.assign(new Error('locked'), { locked: true });
      if (!(name in state.data)) throw Object.assign(new Error('missing ' + name), { missing: true });
      return JSON.parse(JSON.stringify(state.data[name]));
    },
    list() { return state.data ? Object.keys(state.data).sort() : []; },
    async liveAvailable() {
      if (!state.data) return false;
      try {
        var h = await api('/api/health', {}, 5000);
        if (!(h.status === 200 && h.body.live)) return false;
        if (!state.token) await login(state.pw);
        return !!state.token;
      } catch (e) { return false; }
    },
    async scan(url, category) {
      if (!state.data) throw Object.assign(new Error('locked'), { locked: true });
      if (!state.token) await login(state.pw);
      if (!state.token) throw Object.assign(new Error('Live scanning is offline.'), { offline: true });
      var send = function () {
        return api('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.token }, body: JSON.stringify({ url: url, category: category }) }, 90000);
      };
      var r = await send();
      if (r.status === 401) { state.token = null; await login(state.pw); if (!state.token) throw Object.assign(new Error('Live scanning is offline.'), { offline: true }); r = await send(); }
      if (r.status !== 200 || !r.body.ok) throw Object.assign(new Error(r.body.error || 'The scan failed.'), { status: r.status });
      return r.body.result;
    },
    async file(name) {
      if (!state.data) throw Object.assign(new Error('locked'), { locked: true });
      if (!state.filesPromise) state.filesPromise = open('files', state.pw);
      var f = (await state.filesPromise).files[name];
      if (!f) throw Object.assign(new Error('missing ' + name), { missing: true });
      var bytes = fromB64(f.b64);
      return { blob: new Blob([bytes], { type: f.type }), filename: f.filename };
    },
  };
})();
