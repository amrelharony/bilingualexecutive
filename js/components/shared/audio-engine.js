/* ═══════════════════════════════════════════════════════════════
   ALGORITHMIC DATA SONIFICATION ENGINE (F1 + F7)
   Pure Web Audio API. Zero samples.
   - Click/hover/nav/success/error/pageFlip/xp blips (synthesized)
   - Background drone whose scale & root note follow the Mood Engine
   - Stereo pan from mouse X / gyro gamma
   - Lowpass filter frequency from scroll depth
   - Scroll-direction arpeggio sweep
   Off by default. Enable with $store.audio.enable() or /audio on.
   ═══════════════════════════════════════════════════════════════ */

document.addEventListener('alpine:init', () => {

    const MOOD_SCALE = {
        warm:       { root: 130.81, steps: [0, 2, 4, 7, 9] },
        focused:    { root: 110.00, steps: [0, 2, 3, 5, 7] },
        playful:    { root: 146.83, steps: [0, 2, 4, 6, 7, 9] },
        melancholy: { root:  87.31, steps: [0, 3, 5, 7, 10] },
        intense:    { root: 123.47, steps: [0, 1, 3, 6, 7, 9] },
    };

    function semis(root, s) { return root * Math.pow(2, s / 12); }

    function savedSoundEnabled() {
        try { return localStorage.getItem('audio.enabled') === '1'; }
        catch (_) { return false; }
    }

    Alpine.store('audio', {
        enabled: false,
        supported: typeof (window.AudioContext || window.webkitAudioContext) === 'function',
        get label() { return !this.supported ? 'Sound unavailable' : this.enabled ? 'Sound on' : 'Sound off'; },
        ready: false,
        ctx: null,
        masterGain: null,
        pannerNode: null,
        filterNode: null,
        droneGain: null,
        droneOscs: [],
        _mouseX: 0.5,
        _scrollDepth: 0,
        _lastScrollY: 0,
        _lastSweepTs: 0,
        _scrollTimer: null,

        init() {
            this.enabled = this.supported && savedSoundEnabled();

            window.addEventListener('storage', event => {
                if (event.key !== 'audio.enabled' && event.key !== null) return;
                this.enabled = this.supported && savedSoundEnabled();
                if (!this.enabled) this._teardown();
            });

            const boot = () => {
                if (this.ctx) return;
                if (!this.enabled) return;
                this._boot();
            };
            ['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
                document.addEventListener(ev, boot, { once: false, passive: true }));

            document.addEventListener('visibilitychange', () => {
                if (this.ctx && document.visibilityState === 'visible') {
                    this._recover();
                }
            });

            document.addEventListener('click', (e) => {
                if (!this.ready) return;
                const t = e.target && e.target.closest && e.target.closest(
                    'button, a, [data-audio], [role="button"]'
                );
                if (!t) return;
                this.fire(t.dataset && t.dataset.audio ? t.dataset.audio : 'click');
            }, true);

            document.addEventListener('mouseover', (e) => {
                if (!this.ready) return;
                const t = e.target && e.target.closest && e.target.closest('button, a');
                if (!t || t._audHover) return;
                t._audHover = true;
                setTimeout(() => { t._audHover = false; }, 300);
                this.fire('hover', { gain: 0.25 });
            }, true);

            window.addEventListener('mousemove', (e) => {
                this._mouseX = e.clientX / Math.max(1, window.innerWidth);
                this._applySpatial();
            }, { passive: true });

            window.addEventListener('scroll', () => {
                const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
                const y = window.scrollY;
                const depth = Math.min(1, Math.max(0, y / maxY));
                const dy = y - this._lastScrollY;
                this._lastScrollY = y;
                this._scrollDepth = depth;
                this._applyScroll();

                const now = performance.now();
                if (Math.abs(dy) > 120 && now - this._lastSweepTs > 900) {
                    this._lastSweepTs = now;
                    this._arpeggio(dy > 0 ? 'down' : 'up');
                }
            }, { passive: true });

            window.addEventListener('app-tilt-sample', ({ detail }) => {
                if (!this.ready) return;
                this._mouseX = (detail.roll + 1) / 2;
                this._applySpatial();
                if (this.droneOscs.length) {
                    const m = MOOD_SCALE[this._mood()] || MOOD_SCALE.warm;
                    const factor = 1 + detail.pitch * .2;
                    this.droneOscs.forEach((o, i) => {
                        try {
                            o.frequency.linearRampToValueAtTime(
                                semis(m.root, i === 1 ? 7 : (i === 2 ? 12 : 0)) * factor,
                                this.ctx.currentTime + 0.12
                            );
                        } catch (_) {}
                    });
                }
            }, { passive: true });

            window.addEventListener('moodchange', () => this._applyMood());
        },

        enable() {
            if (!this.supported) return;
            this.enabled = true;
            this._boot();
            if (!this.ready) return;
            try { localStorage.setItem('audio.enabled', '1'); } catch (_) {}
            window.dispatchEvent(new CustomEvent('app-sound-change', { detail: true }));
        },

        disable() {
            this.enabled = false;
            try { localStorage.setItem('audio.enabled', '0'); } catch (_) {}
            window.dispatchEvent(new CustomEvent('app-sound-change', { detail: false }));
            this._teardown();
        },

        toggle() { this.enabled ? this.disable() : this.enable(); },

        fire(name, opts) {
            if (!this.ready) return;
            opts = opts || {};
            try {
                const now = this.ctx.currentTime;
                const preset = this._preset(name);
                preset.forEach((note) => {
                    const osc = this.ctx.createOscillator();
                    const g = this.ctx.createGain();
                    osc.type = opts.type || note.type || 'sine';
                    osc.frequency.setValueAtTime(opts.freq || note.freq, now + note.start);
                    g.gain.setValueAtTime(0, now + note.start);
                    g.gain.linearRampToValueAtTime((opts.gain != null ? opts.gain : note.gain), now + note.start + 0.01);
                    g.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);
                    osc.connect(g);
                    g.connect(this.pannerNode);
                    osc.start(now + note.start);
                    osc.stop(now + note.start + note.dur + 0.02);
                });
            } catch (_) {}
        },

        _preset(name) {
            switch (name) {
                case 'click':    return [{ freq: 880, type: 'sine',     dur: 0.08, gain: 0.35, start: 0 }];
                case 'hover':    return [{ freq: 1320, type: 'triangle', dur: 0.05, gain: 0.15, start: 0 }];
                case 'nav':      return [
                    { freq: 523, type: 'triangle', dur: 0.10, gain: 0.30, start: 0 },
                    { freq: 784, type: 'triangle', dur: 0.12, gain: 0.25, start: 0.05 }
                ];
                case 'success':  return [
                    { freq: 523, type: 'sine', dur: 0.12, gain: 0.3, start: 0 },
                    { freq: 659, type: 'sine', dur: 0.12, gain: 0.3, start: 0.06 },
                    { freq: 784, type: 'sine', dur: 0.18, gain: 0.3, start: 0.12 }
                ];
                case 'error':    return [
                    { freq: 220, type: 'sawtooth', dur: 0.18, gain: 0.3, start: 0 },
                    { freq: 180, type: 'sawtooth', dur: 0.22, gain: 0.3, start: 0.08 }
                ];
                case 'pageFlip': return [
                    { freq: 1760, type: 'triangle', dur: 0.05, gain: 0.2, start: 0 },
                    { freq: 1320, type: 'triangle', dur: 0.06, gain: 0.2, start: 0.03 }
                ];
                case 'xp':       return [
                    { freq: 987,  type: 'square', dur: 0.05, gain: 0.2, start: 0 },
                    { freq: 1318, type: 'square', dur: 0.05, gain: 0.2, start: 0.04 },
                    { freq: 1760, type: 'square', dur: 0.08, gain: 0.2, start: 0.08 }
                ];
                default:         return [{ freq: 660, type: 'sine', dur: 0.08, gain: 0.25, start: 0 }];
            }
        },

        _boot() {
            if (!this.enabled || this.ctx) return;
            try {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) throw new Error('Audio context unavailable');
                this.ctx = new Ctx();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.value = 0.15;
                this.filterNode = this.ctx.createBiquadFilter();
                this.filterNode.type = 'lowpass';
                this.filterNode.frequency.value = 1200;
                this.filterNode.Q.value = 0.8;
                this.pannerNode = this.ctx.createStereoPanner
                    ? this.ctx.createStereoPanner()
                    : null;
                if (this.pannerNode) {
                    this.pannerNode.connect(this.filterNode);
                } else {
                    // Fallback: no panning
                    this.pannerNode = this.filterNode;
                }
                this.filterNode.connect(this.masterGain);
                this.masterGain.connect(this.ctx.destination);

                this.ready = true;
                this._recover();
                this._applyMood();
                this._applySpatial();
                this._applyScroll();
            } catch (_) {
                this.supported = false;
                this.disable();
            }
        },

        _teardown() {
            try {
                this.droneOscs.forEach(o => { try { o.stop(); } catch (_) {} });
                this.droneOscs = [];
                if (this.ctx) this.ctx.close()?.catch?.(() => {});
            } catch (_) {}
            this.ctx = null;
            this.masterGain = this.pannerNode = this.filterNode = this.droneGain = null;
            this.ready = false;
        },

        _recover() {
            const context = this.ctx;
            const failed = () => {
                if (this.ctx !== context) return;
                this.supported = false;
                this.disable();
            };
            try {
                if (context?.state === 'suspended') context.resume()?.catch(failed);
            } catch (_) { failed(); }
        },

        _applyMood() {
            if (!this.ready || !this.droneOscs.length) return;
            const m = MOOD_SCALE[this._mood()] || MOOD_SCALE.warm;
            const steps = [0, 7, 12];
            const t = this.ctx.currentTime + 0.4;
            this.droneOscs.forEach((o, i) => {
                try { o.frequency.linearRampToValueAtTime(semis(m.root, steps[i] || 0), t); } catch (_) {}
            });
        },

        _applySpatial() {
            if (!this.ready || !this.pannerNode || !this.pannerNode.pan) return;
            try {
                const pan = this._mouseX * 2 - 1;
                this.pannerNode.pan.linearRampToValueAtTime(pan, this.ctx.currentTime + 0.05);
            } catch (_) {}
        },

        _applyScroll() {
            if (!this.ready) return;
            try {
                const now = this.ctx.currentTime;
                this.filterNode.frequency.linearRampToValueAtTime(
                    400 + this._scrollDepth * 8000, now + 0.12
                );
                if (this.droneGain) {
                    this.droneGain.gain.linearRampToValueAtTime(
                        0.08 + this._scrollDepth * 0.12, now + 0.2
                    );
                }
            } catch (_) {}
        },

        _arpeggio(dir) {
            if (!this.ready) return;
            const m = MOOD_SCALE[this._mood()] || MOOD_SCALE.warm;
            const seq = dir === 'down' ? [0, 1, 2] : [2, 1, 0];
            seq.forEach((idx, i) => {
                setTimeout(() => {
                    const step = m.steps[idx % m.steps.length] + 12;
                    this.fire('click', { freq: semis(m.root, step) * 2, gain: 0.22, type: 'triangle' });
                }, i * 90);
            });
        },

        _mood() {
            try { return Alpine.store('mood') ? Alpine.store('mood').current : 'warm'; }
            catch (_) { return 'warm'; }
        },
    });

});
