// The series artwork: a lathe-turned banknote rosette that turns into data where
// it crosses the seam of the book cover. Move the pointer and the seam follows.
// It plays once, then rests, and draws a still frame for reduced motion.
(() => {
  const TAU = Math.PI * 2;
  // radius, amplitude, lobes, strands, turn. A radius of 1 meets the hero's edge.
  const bands = [
    [.80, .085, 22, 9, .5], [1.0, .15, 14, 14, -.34], [1.26, .13, 30, 12, .24], [1.52, .16, 18, 12, -.18]
  ];
  const inks = {
    light: {bank:'#14244c', data:'#08736d', line:'243,234,208', dot:'205,255,240', edge:'#ffc509'},
    dark: {bank:'#101c3b', data:'#075a57', line:'226,217,190', dot:'170,240,224', edge:'#ffc509'}
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');

  function mount(canvas) {
    const host = canvas.parentElement;
    const ctx = canvas.getContext('2d');
    if (!host || !ctx) return;
    const aside = canvas.dataset.seriesArt === 'aside';
    let w = 0, h = 0, ratio = 1, turn = 0, shift = 0, target = 0;
    let seen = false, frame = 0, last = 0, wake = 0;

    function layout() {
      const box = host.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      const nextRatio = Math.min(devicePixelRatio || 1, 2);
      if (Math.round(box.width) === w && Math.round(box.height) === h && nextRatio === ratio) return true;
      w = Math.round(box.width); h = Math.round(box.height); ratio = nextRatio;
      canvas.width = w * ratio; canvas.height = h * ratio;
      return true;
    }
    function geometry() {
      if (!aside) {
        // The seam falls between the two words of the title, as on the cover.
        const word = host.querySelector('h1 em')?.getBoundingClientRect(), all = host.querySelector('h1')?.getBoundingClientRect();
        const gap = word && all && word.top - all.top < word.height * .5 ? word.left - host.getBoundingClientRect().left - 9 : w / 2;
        return {cx:w / 2, cy:h / 2, rx:Math.max(w * .5, 330), ry:Math.max(h * .66, w * .3), seam:gap};
      }
      // Centre the rosette on the cover or portrait, wherever the layout puts it.
      const art = host.querySelector('.jacket, .art, .book-jacket');
      const a = art?.getBoundingClientRect(), b = host.getBoundingClientRect();
      const cx = a?.width ? a.left + a.width / 2 - b.left : w * .75;
      const cy = a?.height ? a.top + a.height / 2 - b.top : h / 2;
      const r = Math.max((a?.height || 240) * .74, (a?.width || 160) * .95);
      return {cx, cy, rx:r, ry:r, seam:cx};
    }
    function draw() {
      const {cx, cy, rx, ry, seam} = geometry();
      const ink = inks[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'];
      const lean = .09, x0 = seam + shift * w;
      const edge = y => x0 + (y - h / 2) * lean;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = ink.bank; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ink.data;
      ctx.beginPath(); ctx.moveTo(edge(0), 0); ctx.lineTo(w, 0); ctx.lineTo(w, h); ctx.lineTo(edge(h), h); ctx.fill();

      // Engraving
      ctx.save();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(edge(0), 0); ctx.lineTo(edge(h), h); ctx.lineTo(0, h); ctx.clip();
      ctx.lineWidth = .9;
      for (const [r, a, n, k, speed] of bands) {
        ctx.beginPath();
        const steps = n * 14;
        for (let i = 0; i < k; i++) {
          let open = false;
          for (let s = 0; s <= steps; s++) {
            const q = s / steps * TAU, d = r + a * Math.sin(n * q + i * TAU / k + turn * speed * n);
            const x = cx + rx * d * Math.cos(q), y = cy + ry * d * Math.sin(q);
            if (x > x0 + h * lean + 40 || x < -60 || y < -60 || y > h + 60) { open = false; continue; }
            open ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
            open = true;
          }
        }
        ctx.strokeStyle = `rgba(${ink.line},${aside ? .36 : .52})`;
        ctx.stroke();
      }
      ctx.restore();

      // The same strands, sampled on a grid
      const grid = w < 600 ? 7 : 9;
      const sizes = [[], [], []];
      for (let y = grid / 2; y < h; y += grid) {
        for (let x = Math.ceil(Math.max(0, edge(y) + 3) / grid) * grid + grid / 2; x < w; x += grid) {
          const u = (x - cx) / rx, v = (y - cy) / ry, d = Math.hypot(u, v);
          let level = -1;
          for (const [r, a, n, k, speed] of bands) {
            const off = (d - r) / a;
            if (off < -1.05 || off > 1.05) continue;
            // Nearest strand: the band repeats k times over one lobe.
            const base = n * Math.atan2(v, u) + turn * speed * n, s = Math.asin(Math.max(-1, Math.min(1, off)));
            const phase = z => { const p = ((z - base) / TAU * k % 1 + 1) % 1; return Math.min(p, 1 - p) / k * TAU * Math.cos(s) * a; };
            const gap = Math.min(phase(s), phase(Math.PI - s)) * Math.min(rx, ry);
            level = Math.max(level, gap < 1.6 ? 2 : gap < 4 ? 1 : 0);
          }
          if (level >= 0) sizes[level].push(x, y);
        }
      }
      sizes.forEach((points, i) => {
        const size = [1.4, 2.8, 4.6][i] * (grid / 9);
        ctx.fillStyle = `rgba(${ink.dot},${[.3, .42, .62][i]})`;
        for (let p = 0; p < points.length; p += 2) ctx.fillRect(points[p] - size / 2, points[p + 1] - size / 2, size, size);
      });

      // Leave clear ground under the words.
      host.querySelectorAll('.series-intro, [data-quiet]').forEach(node => {
        const a = node.getBoundingClientRect(), b = host.getBoundingClientRect();
        if (!a.width) return;
        const pad = Math.min(56, w * .05), x = a.left - b.left - pad, y = a.top - b.top - pad;
        const ww = a.width + pad * 2, hh = a.height + pad * 2;
        for (const side of [0, 1]) {
          ctx.save();
          ctx.beginPath();
          if (side) { ctx.moveTo(edge(0), 0); ctx.lineTo(w, 0); ctx.lineTo(w, h); ctx.lineTo(edge(h), h); }
          else { ctx.moveTo(0, 0); ctx.lineTo(edge(0), 0); ctx.lineTo(edge(h), h); ctx.lineTo(0, h); }
          ctx.clip();
          // A shadow cast from off-canvas gives a soft edge in every browser.
          ctx.shadowColor = side ? ink.data : ink.bank;
          ctx.shadowBlur = pad * ratio;
          ctx.shadowOffsetX = w * 2 * ratio;
          ctx.globalAlpha = .9;
          ctx.fillStyle = '#000';
          ctx.fillRect(x + pad / 2 - w * 2, y + pad / 2, ww - pad, hh - pad);
          ctx.restore();
        }
      });
      canvas.classList.add('is-drawn');
    }
    function tick(now) {
      frame = 0;
      if (!seen || document.hidden) return;
      if (now - last >= 32) {
        const step = Math.min(80, now - last || 32) / 1000;
        last = now;
        const left = Math.max(0, wake - now) / 4200;
        turn += step * .5 * left * left;
        shift += (target - shift) * Math.min(1, step * 5);
        draw();
      }
      if (now < wake || Math.abs(target - shift) > .0006) frame = requestAnimationFrame(tick);
    }
    function play(ms) {
      if (still.matches) { if (layout()) draw(); return; }
      wake = Math.max(wake, performance.now() + ms);
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    }
    let played = false;
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (!seen || !layout()) return;
      draw();
      if (!played) { played = true; play(4200); }
    }).observe(host);
    new ResizeObserver(() => { if (layout() && seen) draw(); }).observe(host);
    addEventListener('series:color', () => { if (seen && layout()) draw(); });
    addEventListener('load', () => { if (seen && layout()) draw(); }, {once:true});
    if (fine.matches) {
      host.addEventListener('pointermove', event => {
        if (still.matches || !w) return;
        const at = (event.clientX - host.getBoundingClientRect().left) / w - .5;
        target = at * (aside ? .1 : .22);
        play(500);
      }, {passive:true});
      host.addEventListener('pointerleave', () => { target = 0; play(500); });
    }
  }
  function start() { document.querySelectorAll('canvas[data-series-art]').forEach(mount); }
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
