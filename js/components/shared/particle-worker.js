/* ═══════════════════════════════════════════════════════════════
   PARTICLE WORKER — OffscreenCanvas physics + render loop.
   Receives mouse/resize/orient/palette messages from main thread.
   ═══════════════════════════════════════════════════════════════ */

let ctx = null;
let canvas = null;
let W = 0, H = 0;
let DPR = 1;
let palette = ['#4ade80', '#22d3ee', '#38bdf8'];
const mouse = { x: -9999, y: -9999 };
const orient = { gamma: 0, beta: 0 };
const particles = [];
const N = 120;

function seed() {
    particles.length = 0;
    for (let i = 0; i < N; i++) {
        particles.push({
            x: Math.random() * W,
            y: Math.random() * H,
            vx: (Math.random() - 0.5) * 0.25 * DPR,
            vy: (Math.random() - 0.5) * 0.25 * DPR,
            phase: Math.random() * Math.PI * 2,
            r: (1.4 + Math.random() * 1.6) * DPR,
        });
    }
}

function frame() {
    if (!ctx) return;
    const CD = 140 * DPR;
    const REPEL = 200 * DPR;

    ctx.clearRect(0, 0, W, H);

    const gx = (orient.gamma || 0) * 0.002 * DPR;
    const gy = (orient.beta  || 0) * 0.002 * DPR;

    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < REPEL * REPEL && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const f = Math.min(2.5, 4000 / d2);
            p.vx += (dx / d) * f * 0.004;
            p.vy += (dy / d) * f * 0.004;
        }
        p.vx += gx * 0.002;
        p.vy += gy * 0.002;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985; p.vy *= 0.985;
        if (p.x < 0) p.x = W;
        if (p.x > W) p.x = 0;
        if (p.y < 0) p.y = H;
        if (p.y > H) p.y = 0;
        p.phase += 0.02;

        const alpha = 0.35 + 0.25 * Math.sin(p.phase);
        ctx.fillStyle = palette[i % palette.length];
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.lineWidth = 1 * DPR;
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const a = particles[i], b = particles[j];
            const dx = a.x - b.x, dy = a.y - b.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < CD * CD) {
                const d = Math.sqrt(d2);
                ctx.globalAlpha = (1 - d / CD) * 0.22;
                ctx.strokeStyle = palette[0];
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            }
        }
    }
    ctx.globalAlpha = 1;
    scheduleFrame();
}

function scheduleFrame() {
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(frame);
    } else {
        setTimeout(frame, 16);
    }
}

self.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || !m.type) return;
    switch (m.type) {
        case 'init':
            canvas = m.canvas;
            W = m.w; H = m.h; DPR = m.dpr || 1;
            if (Array.isArray(m.palette)) palette = m.palette;
            try {
                ctx = canvas.getContext('2d');
                seed();
                scheduleFrame();
            } catch (_) {}
            break;
        case 'resize':
            W = m.w; H = m.h;
            if (canvas) { canvas.width = W; canvas.height = H; }
            seed();
            break;
        case 'mouse':
            mouse.x = m.x; mouse.y = m.y;
            break;
        case 'orient':
            orient.gamma = m.gamma; orient.beta = m.beta;
            break;
        case 'palette':
            if (Array.isArray(m.palette)) palette = m.palette;
            break;
    }
});
