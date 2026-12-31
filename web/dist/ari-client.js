// DEV STUB written by /root. The real client (encrypted bundle + live backend) replaces this file at integration.
// Development stub of the window.ARI data client. Dev password: "demo". Dev data: served from /data/<name>.json (symlink or copy ../data into your dev server root).
(function () {
  let unlocked = false;
  const base = (window.__ARI_DATA_BASE__ || './data');
  window.ARI = {
    async unlock(pw) { unlocked = pw === 'demo'; return unlocked; },
    async get(name) {
      if (!unlocked) throw new Error('locked');
      const r = await fetch(`${base}/${name}.json`);
      if (!r.ok) throw Object.assign(new Error('missing ' + name), { missing: true });
      return r.json();
    },
    async liveAvailable() { return false; },
    async scan(url, category) { throw Object.assign(new Error('offline'), { offline: true }); },
  };
})();
