/* ============================================================
   storage.js: where El Camino keeps everyone's progress.

   The app calls window.storage.get / set / delete / list. This file
   provides that API, backed by your Firebase Realtime Database so
   every phone and tablet in the house sees the same progress.

   Safety rules built in:
   1. Every value is also cached on the device. If the Wi-Fi drops,
      the app keeps working from the cache instead of starting over.
   2. Every write is timestamped. When a device comes back online,
      whichever copy is newer wins, so offline practice is not lost.
   3. "Which profile was I on", "only I use this device" and the
      sound on/off switch stay on each device, so Liam opening his
      tablet never switches Milani's phone to Liam.
   4. If firebase-config.js is not filled in yet, the app still works,
      saving on this device only, and shows a small notice.
   ============================================================ */
(function () {
  var cfg = window.FIREBASE_CONFIG || {};
  var url = (cfg.databaseURL || "").replace(/\/$/, "");
  var configured = /^https:\/\/.+/.test(url) && url.indexOf("YOUR-PROJECT") === -1;
  var DEVICE_ONLY = { "camino3-lastprofile": true, "camino3-solo": true, "camino3-sound": true, "camino3-calm": true };
  var CACHE = "camino-cache:";

  function safeKey(k) { return String(k).replace(/[.#$\[\]\/]/g, "_"); }
  function remote(k) { return url + "/camino/" + safeKey(k) + ".json"; }
  function readCache(k) {
    try { var raw = localStorage.getItem(CACHE + k); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  // Mamá's voice clips are big: they stay in Firebase and are not copied to the phone's small storage,
  // so they can never crowd out offline progress.
  function noCache(k) { return String(k).indexOf("camino3-voice-") === 0; }
  function writeCache(k, rec) { if (noCache(k)) return; try { localStorage.setItem(CACHE + k, JSON.stringify(rec)); } catch (e) {} }

  var notice = null;
  function showNotice(text) {
    try {
      if (!document.body) { document.addEventListener("DOMContentLoaded", function () { showNotice(text); }); return; }
      if (!notice) {
        notice = document.createElement("div");
        notice.setAttribute("role", "status");
        notice.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;background:#FFE7A8;color:#5A3E06;font:700 12px system-ui,sans-serif;padding:8px 12px;border-radius:12px;text-align:center";
        document.body.appendChild(notice);
      }
      notice.textContent = text;
    } catch (e) {}
  }
  if (!configured && !cfg.preview) showNotice("Saving on this device only. Add your Firebase address to firebase-config.js to sync the family.");
  function offline() { showNotice("Offline. Progress is saved on this device and will sync when you are back online."); }
  function online() { if (notice && configured) { notice.remove(); notice = null; } }

  async function fetchRemote(k) {
    var res = await fetch(remote(k), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json(); // null when missing, else { v, t }
  }
  async function pushRemote(k, rec) {
    var res = await fetch(remote(k), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rec) });
    if (!res.ok) throw new Error("HTTP " + res.status);
  }

  async function get(key, shared) {
    var local = readCache(key);
    if (!configured || DEVICE_ONLY[key]) return local ? { key: key, value: local.v, shared: !!shared } : null;
    try {
      var rec = await fetchRemote(key);
      online();
      if (rec && typeof rec === "object" && "v" in rec) {
        if (local && local.t > rec.t) { pushRemote(key, local).catch(function () {}); return { key: key, value: local.v, shared: !!shared }; }
        writeCache(key, rec);
        return { key: key, value: rec.v, shared: !!shared };
      }
      if (local) { pushRemote(key, local).catch(function () {}); return { key: key, value: local.v, shared: !!shared }; }
      return null;
    } catch (e) {
      offline();
      return local ? { key: key, value: local.v, shared: !!shared } : null;
    }
  }

  async function set(key, value, shared) {
    var rec = { v: value, t: Date.now() };
    writeCache(key, rec);
    if (configured && !DEVICE_ONLY[key]) {
      try { await pushRemote(key, rec); online(); } catch (e) { offline(); }
    }
    return { key: key, value: value, shared: !!shared };
  }

  async function del(key, shared) {
    try { localStorage.removeItem(CACHE + key); } catch (e) {}
    if (configured && !DEVICE_ONLY[key]) {
      try { await fetch(remote(key), { method: "DELETE" }); } catch (e) { offline(); }
    }
    return { key: key, deleted: true, shared: !!shared };
  }

  async function list(prefix, shared) {
    var keys = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(CACHE) === 0) keys.push(k.slice(CACHE.length)); } } catch (e) {}
    if (configured) {
      try {
        var res = await fetch(url + "/camino.json?shallow=true", { cache: "no-store" });
        if (res.ok) { var obj = await res.json(); if (obj) Object.keys(obj).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); }); }
      } catch (e) {}
    }
    if (prefix) keys = keys.filter(function (k) { return k.indexOf(prefix) === 0; });
    return { keys: keys, prefix: prefix, shared: !!shared };
  }

  window.storage = { get: get, set: set, delete: del, list: list };
})();
