// sono-engine.js — Web Audio synth + spatial controller for the 3D mascot.
// Provides the two globals the mascot's audio layer expects but that were never
// ported into the book app, leaving the companion silent:
//   • window._sono         — sample-free synth: chime / note / sweep / chimeSweep / droneFiltered
//   • window._spatialAudio  — isEnabled() gate + panFromElement() stereo positioning
//
// Mirrors the sound design of the amrelharony.com mascot: soft glassy chimes for
// UI events, gliding sweeps for transitions, and ultra-quiet mood drones whose
// volume/filter/pitch/pan are modulated every frame by the mascot's physics.
//
// Pure Web Audio API, zero assets. Lazily boots a single AudioContext on the
// first user gesture (autoplay policy) and shares the site's `audio.enabled`
// preference so one mute toggle silences both the page and the companion.
(function () {
  'use strict';
  if (window._sono && window._spatialAudio) return; // idempotent

  var MASTER = 0.8;            // master headroom — the mascot passes very low per-voice gains
  var PREF_KEY = 'audio.enabled';

  // ── Enabled preference (shared with the page sonification store) ──
  // Default ON; off only when explicitly muted ('0'). Cached and re-read at most
  // once a second so the per-frame drone updates never thrash localStorage.
  var enabledPref = true, prefCheckedAt = 0;
  function readPref() {
    try { enabledPref = localStorage.getItem(PREF_KEY) !== '0'; }
    catch (_) { enabledPref = true; }
  }
  readPref();
  function isEnabled() {
    var now = Date.now();
    if (now - prefCheckedAt > 1000) { readPref(); prefCheckedAt = now; applyMasterMute(); }
    return enabledPref;
  }

  // ── Audio graph (created lazily) ──
  var ctx = null, master = null, comp = null, hasPanner = false;

  function ensureCtx() {
    if (!enabledPref) return null;
    if (ctx) { if (ctx.state === 'suspended') { try { ctx.resume(); } catch (_) {} } return ctx; }
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = enabledPref ? MASTER : 0;
      // Soft limiter so stacked drones + chimes never clip.
      comp = ctx.createDynamicsCompressor();
      try {
        comp.threshold.value = -18; comp.knee.value = 24; comp.ratio.value = 8;
        comp.attack.value = 0.003; comp.release.value = 0.25;
      } catch (_) {}
      master.connect(comp);
      comp.connect(ctx.destination);
      hasPanner = typeof ctx.createStereoPanner === 'function';
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (_) {} }
      return ctx;
    } catch (_) { ctx = null; return null; }
  }

  function applyMasterMute() {
    if (!ctx || !master) return;
    try {
      var t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(enabledPref ? MASTER : 0.0001, t, 0.05);
    } catch (_) {}
  }

  function clampPan(p) { p = +p || 0; return p < -1 ? -1 : (p > 1 ? 1 : p); }

  // Build a per-voice stereo panner (or a passthrough gain on browsers without
  // StereoPannerNode) and wire it into the master bus.
  function makePanner(pan) {
    var node;
    if (hasPanner) { node = ctx.createStereoPanner(); try { node.pan.value = clampPan(pan); } catch (_) {} }
    else { node = ctx.createGain(); } // no positioning available — centred passthrough
    node.connect(master);
    return node;
  }

  // ── One-shot voices ──────────────────────────────────────────────

  // Glassy bell: fundamental sine + a quiet 2× partial, fast attack, exp decay.
  function chime(freq, duration, gain, pan) {
    var c = ensureCtx(); if (!c) return;
    try {
      duration = duration || 0.4; gain = gain == null ? 0.025 : gain;
      var now = c.currentTime;
      var out = makePanner(pan);
      var env = c.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      env.connect(out);
      [[freq, 1], [freq * 2, 0.35]].forEach(function (p) {
        var o = c.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(p[0], now);
        var g = c.createGain(); g.gain.value = p[1];
        o.connect(g); g.connect(env);
        o.start(now); o.stop(now + duration + 0.05);
      });
      cleanup(out, now + duration + 0.1);
    } catch (_) {}
  }

  // Plain oscillator tone — attack scaled to length so it works for both quick
  // blips (0.04s) and sustained pads (0.8s).
  function note(freq, type, duration, gain, pan) {
    var c = ensureCtx(); if (!c) return;
    try {
      duration = duration || 0.1; gain = gain == null ? 0.02 : gain;
      var now = c.currentTime;
      var attack = Math.min(0.012, duration * 0.3);
      var out = makePanner(pan);
      var env = c.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      env.connect(out);
      var o = c.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, now);
      o.connect(env);
      o.start(now); o.stop(now + duration + 0.05);
      cleanup(out, now + duration + 0.1);
    } catch (_) {}
  }

  // Pitch glide, centred (no pan param in the mascot's API).
  function sweep(f0, f1, duration, type, gain) {
    var c = ensureCtx(); if (!c) return;
    try {
      duration = duration || 0.12; gain = gain == null ? 0.02 : gain;
      var now = c.currentTime;
      var out = makePanner(0);
      var env = c.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(0.02, duration * 0.3));
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      env.connect(out);
      var o = c.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(1, f0), now);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + duration);
      o.connect(env);
      o.start(now); o.stop(now + duration + 0.05);
      cleanup(out, now + duration + 0.1);
    } catch (_) {}
  }

  // Bell timbre that also glides its pitch — used for mood/spin flourishes.
  function chimeSweep(f0, f1, duration, gain, pan) {
    var c = ensureCtx(); if (!c) return;
    try {
      duration = duration || 0.3; gain = gain == null ? 0.02 : gain;
      var now = c.currentTime;
      var out = makePanner(pan);
      var env = c.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      env.connect(out);
      [[1, 1], [2, 0.3]].forEach(function (h) {
        var o = c.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(Math.max(1, f0 * h[0]), now);
        o.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * h[0]), now + duration);
        var g = c.createGain(); g.gain.value = h[1];
        o.connect(g); g.connect(env);
        o.start(now); o.stop(now + duration + 0.05);
      });
      cleanup(out, now + duration + 0.1);
    } catch (_) {}
  }

  function cleanup(node, at) {
    if (!ctx) return;
    var ms = Math.max(0, (at - ctx.currentTime) * 1000) + 60;
    setTimeout(function () { try { node.disconnect(); } catch (_) {} }, ms);
  }

  // ── Sustained, filtered drone ────────────────────────────────────
  // Returns a live handle the mascot modulates every frame; null if unavailable.
  function droneFiltered(freq, type, vol, filterHz, pan) {
    var c = ensureCtx(); if (!c) return null;
    try {
      var now = c.currentTime;
      var osc = c.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(1, freq), now);
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(20, filterHz || 800), now);
      filter.Q.value = 0.7;
      var gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.00005, vol || 0.004), now + 1.2); // gentle fade-in
      var out = makePanner(pan);
      osc.connect(filter); filter.connect(gain); gain.connect(out);
      osc.start(now);

      var stopped = false;
      function smooth(param, value, tc) {
        if (stopped || !ctx) return;
        try { param.setTargetAtTime(value, ctx.currentTime, tc || 0.04); } catch (_) {}
      }
      return {
        setVol:    function (v) { smooth(gain.gain, Math.max(0.00001, v), 0.05); },
        setFilter: function (f) { smooth(filter.frequency, Math.max(20, f), 0.05); },
        setFreq:   function (f) { smooth(osc.frequency, Math.max(1, f), 0.03); },
        setPan:    function (p) { if (hasPanner && out.pan) smooth(out.pan, clampPan(p), 0.05); },
        stop:      function (fade) {
          if (stopped || !ctx) return; stopped = true;
          fade = fade == null ? 0.5 : fade;
          var t = ctx.currentTime;
          try {
            gain.gain.cancelScheduledValues(t);
            gain.gain.setTargetAtTime(0.00001, t, Math.max(0.05, fade / 3));
            osc.stop(t + fade + 0.1);
          } catch (_) {}
          setTimeout(function () {
            try { osc.disconnect(); filter.disconnect(); gain.disconnect(); out.disconnect(); } catch (_) {}
          }, (fade + 0.3) * 1000);
        }
      };
    } catch (_) { return null; }
  }

  // ── Stereo positioning from the floating mascot's screen location ──
  function panFromElement(el) {
    try {
      if (!el || !el.getBoundingClientRect) return 0;
      var r = el.getBoundingClientRect();
      var cx = r.left + r.width / 2;
      var w = window.innerWidth || document.documentElement.clientWidth || 1;
      return clampPan((cx / w) * 2 - 1);
    } catch (_) { return 0; }
  }

  // ── Lazy boot on the first gesture + resume on tab refocus ──
  function boot() { ensureCtx(); }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, boot, { capture: true, passive: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (ctx && document.visibilityState === 'visible' && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (_) {}
    }
  });
  // Cross-tab mute changes take effect immediately.
  window.addEventListener('storage', function (e) {
    if (e && e.key === PREF_KEY) { readPref(); prefCheckedAt = Date.now(); applyMasterMute(); }
  });

  // ── Publish the globals the mascot expects ──
  window._sono = { chime: chime, note: note, sweep: sweep, chimeSweep: chimeSweep, droneFiltered: droneFiltered };
  window._spatialAudio = {
    isEnabled: isEnabled,
    panFromElement: panFromElement,
    // Programmatic control, kept in sync with the shared preference.
    setEnabled: function (on) {
      enabledPref = !!on; prefCheckedAt = Date.now();
      try { localStorage.setItem(PREF_KEY, on ? '1' : '0'); } catch (_) {}
      if (on) ensureCtx();
      applyMasterMute();
    },
    toggle: function () { this.setEnabled(!enabledPref); }
  };
})();
