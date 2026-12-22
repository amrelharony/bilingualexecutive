// Tilt for the series artwork. It turns the phone's orientation sensor into two calm
// numbers, x and y, and hands them to whatever is on the screen: the live scenes
// (series-art.js), the models (series-model.js), and the books, plates and medals below.
//
// Where the browser gives the readings freely, as Chrome on Android has done, the artwork leans
// from the start. An iPhone, and a Chrome set to ask, hold them back until the reader has tapped
// and agreed, so the button on the picture does that. Which of the two it is shows only in
// whether readings arrive: both kinds of browser have requestPermission().
// Turning tilt off lasts until it is turned on again. The choice is shared with Amr
// (mascot/amr-tilt.js). Readings stay in this file: none is stored or sent.
(() => {
  const api = window.DeviceOrientationEvent, key = 'amr:tilt:v1';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;
  const supported = touch && isSecureContext && !!api && !matchMedia('(hover: hover) and (pointer: fine)').matches;
  const asks = typeof api?.requestPermission === 'function';
  const reach = .3, limit = v => Math.max(-1, Math.min(1, v));

  const watchers = new Set();
  let x = 0, y = 0, tx = 0, ty = 0, frame = 0, last = 0, live = false, listening = false;
  // How the phone is being held. Every reading is measured from here.
  let level = null, heard = 0, rested = 0, anchor = [0, 0], asleep = false;

  function stored() {
    try { return localStorage.getItem(key) === 'off' ? 'off' : sessionStorage.getItem(key) || ''; } catch { return ''; }
  }
  const declined = () => stored() === 'off';
  const wanted = () => supported && !still.matches && !declined();
  function remember(on) {
    if (window.AmrTilt) return window.AmrTilt.remember(on ? {orientation:true, motion:false} : false);
    try {
      sessionStorage.setItem(key, on ? 'orientation' : 'off');
      if (on) localStorage.removeItem(key); else localStorage.setItem(key, 'off');
    } catch {}
  }

  // The three axes of the phone, as columns, in the room it is held in. Working with the whole
  // turn keeps the picture steady when the phone is upright, where the separate angles jump.
  function axes(alpha, beta, gamma) {
    const [a, b, g] = [alpha || 0, beta, gamma].map(v => v * Math.PI / 180), [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
    return [[ca * cg - sa * sb * sg, cg * sa + ca * sb * sg, -cb * sg], [-cb * sa, ca * cb, sb], [ca * sg + cg * sa * sb, sa * sg - ca * cg * sb, cb * cg]];
  }
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const unit = p => { const l = Math.hypot(...p) || 1; return p.map(v => v / l); };
  // Bring the resting position a little closer to how the phone is held now.
  function ease(now, k) {
    const right = unit(level[0].map((v, i) => v + (now[0][i] - v) * k)), up = level[1].map((v, i) => v + (now[1][i] - v) * k), out = unit(cross(right, up));
    level = [right, cross(out, right), out];
  }

  function read({alpha, beta, gamma}) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    const now = performance.now(), held = axes(alpha, beta, gamma), gap = now - heard; heard = now;
    if (!level || gap > 4000) level = held;
    const over = (dot(level[1], held[2]) - dot(level[2], held[1])) / -2, side = (dot(level[0], held[2]) - dot(level[2], held[0])) / 2;
    const turn = (window.AmrTilt?.screenAngle() ?? screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn);
    const left = side * c + over * s, down = over * c - side * s;
    // A lean holds for as long as a reader would look at it. A new way of sitting is taken up faster.
    ease(held, 1 - Math.exp(-Math.min(gap, 100) / (Math.hypot(left, down) > .5 ? 900 : 9000)));
    tx = Math.tanh(left / reach); ty = Math.tanh(down / reach);
    if (!live) { live = true; paint(); greet(); }
    // A phone lying on a table or held still needs no new frames.
    const far = Math.hypot(tx - anchor[0], ty - anchor[1]);
    if (far > (asleep ? .045 : .03)) { anchor = [tx, ty]; rested = now; asleep = false; } else if (now - rested > 2500) asleep = true;
    if (!asleep && !frame && (watchers.size || leaning.size)) { last = now - 16; frame = requestAnimationFrame(tick); }
  }
  function tick(now) {
    frame = 0;
    const k = 1 - Math.exp(-Math.min(64, now - last) / 95); last = now;
    x += (tx - x) * k; y += (ty - y) * k;
    share();
    if (listening && !document.hidden && Math.abs(tx - x) + Math.abs(ty - y) > .003) frame = requestAnimationFrame(tick);
  }
  function share() {
    for (const move of watchers) move(x, y);
    for (const node of leaning) { node.style.setProperty('--lean-x', x.toFixed(3)); node.style.setProperty('--lean-y', y.toFixed(3)); }
  }

  // Books, plates, medals and cards turn in the hand. Only the ones on the screen are kept up to date.
  const objects = '.book-3d, .plate, .lab-plate, .storey, .portrait img, .medal, .ac-card, .study-card, .certificate-face';
  const leaning = new Set(), known = new WeakSet();
  const near = new IntersectionObserver(list => {
    for (const {target, isIntersecting} of list) {
      if (isIntersecting && target.isConnected) { leaning.add(target); target.dataset.lean = ''; target.style.setProperty('--lean-x', x.toFixed(3)); target.style.setProperty('--lean-y', y.toFixed(3)); }
      else leaning.delete(target);
    }
  });
  let found = 0;
  const find = () => { found = 0; for (const node of document.querySelectorAll(objects)) if (!known.has(node)) { known.add(node); near.observe(node); } };
  const growth = new MutationObserver(() => { found ||= setTimeout(find, 350); });

  let silent = false, wait = 0;
  function follow(again) {
    const on = wanted();
    if (again === true && listening) { removeEventListener('deviceorientation', read); listening = false; }
    if (on !== listening) {
      listening = on; level = null; asleep = false; live = false; silent = false; clearTimeout(wait);
      window[on ? 'addEventListener' : 'removeEventListener']('deviceorientation', read, {passive:true});
      // No reading by now means that the browser wants to be asked, or that there is no sensor.
      if (on) wait = setTimeout(() => { if (!live) { silent = true; paint(); } }, 900);
      if (on) { find(); growth.observe(document.body, {childList:true, subtree:true}); } else { growth.disconnect(); tx = ty = x = y = 0; share(); }
    }
    paint();
  }

  // One small button on the picture in view. It asks an iPhone, and turns tilt off and on everywhere.
  const button = document.createElement('button'); button.type = 'button'; button.className = 'tilt-switch';
  button.innerHTML = '<svg viewBox="0 0 28 28" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9.4" y="5.4" width="9.2" height="17.2" rx="2"/><path class="tilt-arcs" d="M5.6 8.6C3.8 12 3.8 16 5.6 19.4M22.4 8.6c1.8 3.4 1.8 7.4 0 10.8"/><path class="tilt-bar" d="M5 23 23 5"/></svg><span></span>';
  const word = button.lastChild; let note = 0, busy = false;
  const places = new Set();
  const invite = 'Tilt to look around';
  function say(text, ms) { word.textContent = text; button.classList.toggle('is-open', !!text); clearTimeout(note); if (ms) note = setTimeout(() => say(live || declined() ? '' : invite), ms); }
  function paint() {
    if (!supported || still.matches || !(live || declined() || silent && asks)) return button.remove();
    button.setAttribute('aria-pressed', live); button.setAttribute('aria-label', 'Tilt the phone to look around the pictures'); button.classList.toggle('is-off', declined());
    const next = [...places][0];
    if (next && !(button.isConnected && places.has(button.parentElement))) { next.append(button); greet(); }
  }
  // Say what the button is for the first time a tab shows it. Where the reader has to agree first, the words stay.
  function greet() {
    if (!button.isConnected || busy) return;
    if (declined()) return say('');
    if (!live) return say(invite);
    let told = false; try { told = sessionStorage.getItem('series:tilt-told'); sessionStorage.setItem('series:tilt-told', '1'); } catch {}
    say(told ? '' : 'Tilt your phone', 4200);
  }
  button.addEventListener('click', async event => {
    event.preventDefault(); event.stopPropagation();
    if (busy) return;
    if (live) { remember(false); follow(); return say('Tilt is off', 1800); }
    busy = true; let answer = 'granted';
    try { if (asks) answer = await api.requestPermission(); } catch { answer = 'denied'; }
    busy = false;
    if (answer === 'denied') return say('Motion is blocked in your browser settings', 6000);
    if (answer !== 'granted') return say(invite);
    remember(true); try { sessionStorage.setItem('series:tilt-told', '1'); } catch {}
    follow(true); say('Tilt your phone', 4200);
    // The browser can agree and still send nothing.
    setTimeout(() => { if (listening && !live) say('This phone sends no tilt', 5000); }, 2500);
  });

  window.SeriesTilt = Object.freeze({
    supported,
    get on() { return listening && live; }, get x() { return x; }, get y() { return y; },
    // Calls move(x, y) while the phone turns, both from -1 to 1. Returns a function that stops it.
    watch(move) { watchers.add(move); if (listening && live) move(x, y); return () => watchers.delete(move); },
    // A picture that can carry the button says when it comes into view and when it leaves.
    place(node, seen) { if (seen) places.add(node); else places.delete(node); if (supported) paint(); }
  });
  dispatchEvent(new Event('series:tilt'));
  if (!supported) return;
  for (const kind of ['click', 'load', 'pageshow']) addEventListener(kind, () => { follow(); if (kind === 'click') setTimeout(follow, 1500); }, {passive:true});
  const fresh = () => { level = null; }; screen.orientation?.addEventListener?.('change', fresh); addEventListener('orientationchange', fresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fresh(); follow(); } });
  still.addEventListener('change', follow);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', follow, {once:true}); else follow();
})();
