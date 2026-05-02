/* ═══════════════════════════════════════════════════════════════
   WEBGL FLUID DYNAMICS BACKGROUND
   GPU Navier-Stokes solver as site-wide ambient layer.
   Reacts to mouse, site audio (AnalyserNode on $store.audio),
   and live Cairo weather (wind / WMO code / PM10 / temp).

   Desktop-only. Skips on prefers-reduced-motion and touch/mobile.
   Shader set adapted from Pavel Dobryakov's fluid sim (MIT).
   ═══════════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    const CONFIG = {
        SIM_RES: 128,
        DYE_RES: 512,
        DENSITY_DISSIPATION: 0.97,
        VELOCITY_DISSIPATION: 0.985,
        PRESSURE_ITERATIONS: 25,
        CURL: 30,
        SPLAT_RADIUS: 0.22,
        SPLAT_FORCE: 6000,
        OPACITY: 0.65,
    };

    // ─── Gates ──────────────────────────────────────────────────────
    function shouldSkip() {
        try {
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced-motion';
        } catch (_) { /* fall through */ }
        return null;
    }

    // ─── Color helpers ──────────────────────────────────────────────
    function HSVtoRGB(h, s, v) {
        const i = Math.floor(h * 6);
        const f = h * 6 - i;
        const p = v * (1 - s);
        const q = v * (1 - f * s);
        const t = v * (1 - (1 - f) * s);
        switch (i % 6) {
            case 0: return { r: v, g: t, b: p };
            case 1: return { r: q, g: v, b: p };
            case 2: return { r: p, g: v, b: t };
            case 3: return { r: p, g: q, b: v };
            case 4: return { r: t, g: p, b: v };
            default: return { r: v, g: p, b: q };
        }
    }

    let _hue = 0;
    function moodTintedColor() {
        _hue = (_hue + 0.01) % 1;
        let rgb = null;
        try {
            const v = getComputedStyle(document.documentElement)
                .getPropertyValue('--cairo-particle-rgb').trim();
            if (v) {
                const p = v.split(',').map(n => parseFloat(n));
                if (p.length === 3 && p.every(n => !isNaN(n))) {
                    rgb = { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255 };
                }
            }
        } catch (_) {}
        if (!rgb) {
            const hsv = HSVtoRGB(_hue, 0.75, 0.85);
            rgb = hsv;
        } else {
            // Mix 60% theme color + 40% hue cycle for variation
            const hsv = HSVtoRGB(_hue, 0.8, 0.8);
            rgb = {
                r: rgb.r * 0.6 + hsv.r * 0.4,
                g: rgb.g * 0.6 + hsv.g * 0.4,
                b: rgb.b * 0.6 + hsv.b * 0.4,
            };
        }
        return rgb;
    }

    // ─── GLSL Shaders ───────────────────────────────────────────────
    const baseVertex = `
        precision highp float;
        attribute vec2 aPosition;
        varying vec2 vUv;
        varying vec2 vL, vR, vT, vB;
        uniform vec2 texelSize;
        void main () {
            vUv = aPosition * 0.5 + 0.5;
            vL = vUv - vec2(texelSize.x, 0.0);
            vR = vUv + vec2(texelSize.x, 0.0);
            vT = vUv + vec2(0.0, texelSize.y);
            vB = vUv - vec2(0.0, texelSize.y);
            gl_Position = vec4(aPosition, 0.0, 1.0);
        }
    `;

    const copyShader = `
        precision mediump float;
        precision mediump sampler2D;
        varying highp vec2 vUv;
        uniform sampler2D uTexture;
        void main () { gl_FragColor = texture2D(uTexture, vUv); }
    `;

    const clearShader = `
        precision mediump float;
        precision mediump sampler2D;
        varying highp vec2 vUv;
        uniform sampler2D uTexture;
        uniform float value;
        void main () { gl_FragColor = value * texture2D(uTexture, vUv); }
    `;

    const splatShader = `
        precision highp float;
        precision highp sampler2D;
        varying vec2 vUv;
        uniform sampler2D uTarget;
        uniform float aspectRatio;
        uniform vec3 color;
        uniform vec2 point;
        uniform float radius;
        void main () {
            vec2 p = vUv - point.xy;
            p.x *= aspectRatio;
            vec3 splat = exp(-dot(p, p) / radius) * color;
            vec3 base = texture2D(uTarget, vUv).xyz;
            gl_FragColor = vec4(base + splat, 1.0);
        }
    `;

    const advectionShader = `
        precision highp float;
        precision highp sampler2D;
        varying vec2 vUv;
        uniform sampler2D uVelocity;
        uniform sampler2D uSource;
        uniform vec2 texelSize;
        uniform vec2 dyeTexelSize;
        uniform float dt;
        uniform float dissipation;

        vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
            vec2 st = uv / tsize - 0.5;
            vec2 iuv = floor(st);
            vec2 fuv = fract(st);
            vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
            vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
            vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
            vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
            return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
        }

        void main () {
            vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
            vec4 result = bilerp(uSource, coord, dyeTexelSize);
            float decay = 1.0 + dissipation * dt;
            gl_FragColor = result / decay;
        }
    `;

    const divergenceShader = `
        precision mediump float;
        precision mediump sampler2D;
        varying highp vec2 vUv;
        varying highp vec2 vL, vR, vT, vB;
        uniform sampler2D uVelocity;
        void main () {
            float L = texture2D(uVelocity, vL).x;
            float R = texture2D(uVelocity, vR).x;
            float T = texture2D(uVelocity, vT).y;
            float B = texture2D(uVelocity, vB).y;
            vec2 C = texture2D(uVelocity, vUv).xy;
            if (vL.x < 0.0) L = -C.x;
            if (vR.x > 1.0) R = -C.x;
            if (vT.y > 1.0) T = -C.y;
            if (vB.y < 0.0) B = -C.y;
            float div = 0.5 * (R - L + T - B);
            gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
        }
    `;

    const curlShader = `
        precision mediump float;
        precision mediump sampler2D;
        varying highp vec2 vUv;
        varying highp vec2 vL, vR, vT, vB;
        uniform sampler2D uVelocity;
        void main () {
            float L = texture2D(uVelocity, vL).y;
            float R = texture2D(uVelocity, vR).y;
            float T = texture2D(uVelocity, vT).x;
            float B = texture2D(uVelocity, vB).x;
            float vorticity = R - L - T + B;
            gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
        }
    `;

    const vorticityShader = `
        precision highp float;
        precision highp sampler2D;
        varying vec2 vUv;
        varying vec2 vL, vR, vT, vB;
        uniform sampler2D uVelocity;
        uniform sampler2D uCurl;
        uniform float curl;
        uniform float dt;
        void main () {
            float L = texture2D(uCurl, vL).x;
            float R = texture2D(uCurl, vR).x;
            float T = texture2D(uCurl, vT).x;
            float B = texture2D(uCurl, vB).x;
            float C = texture2D(uCurl, vUv).x;
            vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
            force /= length(force) + 0.0001;
            force *= curl * C;
            force.y *= -1.0;
            vec2 velocity = texture2D(uVelocity, vUv).xy;
            velocity += force * dt;
            velocity = min(max(velocity, -1000.0), 1000.0);
            gl_FragColor = vec4(velocity, 0.0, 1.0);
        }
    `;

    const pressureShader = `
        precision mediump float;
        precision mediump sampler2D;
        varying highp vec2 vUv;
        varying highp vec2 vL, vR, vT, vB;
        uniform sampler2D uPressure;
        uniform sampler2D uDivergence;
        void main () {
            float L = texture2D(uPressure, vL).x;
            float R = texture2D(uPressure, vR).x;
            float T = texture2D(uPressure, vT).x;
            float B = texture2D(uPressure, vB).x;
            float C = texture2D(uPressure, vUv).x;
            float divergence = texture2D(uDivergence, vUv).x;
            float pressure = (L + R + B + T - divergence) * 0.25;
            gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
        }
    `;

    const gradientSubtractShader = `
        precision mediump float;
        precision mediump sampler2D;
        varying highp vec2 vUv;
        varying highp vec2 vL, vR, vT, vB;
        uniform sampler2D uPressure;
        uniform sampler2D uVelocity;
        void main () {
            float L = texture2D(uPressure, vL).x;
            float R = texture2D(uPressure, vR).x;
            float T = texture2D(uPressure, vT).x;
            float B = texture2D(uPressure, vB).x;
            vec2 velocity = texture2D(uVelocity, vUv).xy;
            velocity.xy -= vec2(R - L, T - B);
            gl_FragColor = vec4(velocity, 0.0, 1.0);
        }
    `;

    const displayShader = `
        precision highp float;
        precision highp sampler2D;
        varying vec2 vUv;
        uniform sampler2D uTexture;
        uniform vec3 tint;
        void main () {
            vec3 c = texture2D(uTexture, vUv).rgb * tint;
            float a = max(c.r, max(c.g, c.b));
            gl_FragColor = vec4(c, a);
        }
    `;

    // ─── GL utilities ───────────────────────────────────────────────
    function compileShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.warn('[fluid-bg] shader compile failed:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    function createProgram(gl, vertSrc, fragSrc, disposables) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
        if (!vs || !fs) return null;
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.warn('[fluid-bg] program link failed:', gl.getProgramInfoLog(program));
            gl.deleteProgram(program);
            gl.deleteShader(vs);
            gl.deleteShader(fs);
            return null;
        }
        disposables.shaders.push(vs, fs);
        disposables.programs.push(program);
        const uniforms = {};
        const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < count; i++) {
            const name = gl.getActiveUniform(program, i).name;
            uniforms[name] = gl.getUniformLocation(program, name);
        }
        return { program, uniforms };
    }

    function getSupportedFormat(gl, internalFormat, format, type) {
        if (!supportRenderTextureFormat(gl, internalFormat, format, type)) {
            if (gl.RG16F && internalFormat === gl.R16F)
                return getSupportedFormat(gl, gl.RG16F, gl.RG, type);
            if (gl.RGBA16F && internalFormat === gl.RG16F)
                return getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, type);
            return null;
        }
        return { internalFormat, format };
    }

    function supportRenderTextureFormat(gl, internalFormat, format, type) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        gl.deleteTexture(tex);
        gl.deleteFramebuffer(fbo);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return status === gl.FRAMEBUFFER_COMPLETE;
    }

    // ─── Weather-code → splat descriptor ────────────────────────────
    function weatherSplatFor(sensors, width, height) {
        if (!sensors) return null;
        const wmo = sensors.wmo;
        const rand = Math.random;

        // Thunderstorm
        if (wmo >= 95 && wmo <= 99) {
            return {
                x: rand() * width,
                y: rand() * height * 0.3,
                dx: (rand() - 0.5) * 500,
                dy: rand() * 400,
                color: { r: 0.85, g: 0.7, b: 1.0 },
                radius: 0.35,
            };
        }
        // Rain
        if ((wmo >= 51 && wmo <= 67) || (wmo >= 80 && wmo <= 82)) {
            return {
                x: rand() * width,
                y: rand() * height * 0.15,
                dx: (rand() - 0.5) * 100,
                dy: 400 + rand() * 300,
                color: { r: 0.2, g: 0.6, b: 0.9 },
                radius: 0.18,
            };
        }
        // Fog
        if (wmo === 45 || wmo === 48) {
            return {
                x: rand() * width,
                y: height * 0.4 + rand() * height * 0.4,
                dx: (rand() - 0.5) * 150,
                dy: (rand() - 0.5) * 50,
                color: { r: 0.5, g: 0.55, b: 0.6 },
                radius: 0.4,
            };
        }
        // Dust (high PM10)
        if (sensors.aq && sensors.aq.pm10 != null && sensors.aq.pm10 > 200) {
            return {
                x: rand() * width,
                y: rand() * height,
                dx: (rand() - 0.5) * 300,
                dy: (rand() - 0.5) * 200,
                color: { r: 0.8, g: 0.5, b: 0.2 },
                radius: 0.28,
            };
        }
        // Partly cloudy
        if (wmo >= 1 && wmo <= 3) {
            return {
                x: rand() * width,
                y: rand() * height * 0.5,
                dx: (rand() - 0.5) * 200,
                dy: (rand() - 0.3) * 100,
                color: { r: 0.6, g: 0.7, b: 0.85 },
                radius: 0.3,
            };
        }
        // Clear sky — warm gold sparkle
        if (wmo === 0) {
            return {
                x: rand() * width,
                y: rand() * height * 0.7,
                dx: (rand() - 0.5) * 200,
                dy: (rand() - 0.5) * 200,
                color: { r: 0.98, g: 0.8, b: 0.3 },
                radius: 0.2,
            };
        }
        return null;
    }

    // Interval (ms) between weather splats for a given wmo/pm10
    function weatherSplatInterval(sensors) {
        if (!sensors) return 999999;
        const wmo = sensors.wmo;
        if (wmo >= 95 && wmo <= 99) return 8000;
        if ((wmo >= 51 && wmo <= 67) || (wmo >= 80 && wmo <= 82)) return 500;
        if (wmo === 45 || wmo === 48) return 5000;
        if (sensors.aq && sensors.aq.pm10 != null && sensors.aq.pm10 > 200) return 2000;
        if (wmo >= 1 && wmo <= 3) return 4000;
        if (wmo === 0) return 3000;
        return 999999;
    }

    // ─── Main ───────────────────────────────────────────────────────
    function start() {
        const skip = shouldSkip();
        if (skip) { return; }

        const canvas = document.createElement('canvas');
        canvas.id = 'fluid-bg';
        canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:-2;opacity:' + CONFIG.OPACITY + ';';
        canvas.setAttribute('aria-hidden', 'true');
        document.body.insertBefore(canvas, document.body.firstChild);

        const glOpts = {
            alpha: true,
            premultipliedAlpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            preserveDrawingBuffer: false,
        };
        let gl = canvas.getContext('webgl2', glOpts);
        let isWebGL2 = !!gl;
        if (!gl) gl = canvas.getContext('webgl', glOpts) || canvas.getContext('experimental-webgl', glOpts);
        if (!gl) { canvas.remove(); return; }

        // Extensions
        let halfFloat;
        let supportLinearFiltering;
        if (isWebGL2) {
            gl.getExtension('EXT_color_buffer_float');
            supportLinearFiltering = gl.getExtension('OES_texture_float_linear');
        } else {
            halfFloat = gl.getExtension('OES_texture_half_float');
            supportLinearFiltering = gl.getExtension('OES_texture_half_float_linear');
        }

        gl.clearColor(0.0, 0.0, 0.0, 0.0);

        const halfFloatTexType = isWebGL2 ? gl.HALF_FLOAT : (halfFloat ? halfFloat.HALF_FLOAT_OES : gl.UNSIGNED_BYTE);

        let formatRGBA, formatRG, formatR;
        if (isWebGL2) {
            formatRGBA = getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, halfFloatTexType);
            formatRG = getSupportedFormat(gl, gl.RG16F, gl.RG, halfFloatTexType);
            formatR = getSupportedFormat(gl, gl.R16F, gl.RED, halfFloatTexType);
        } else {
            formatRGBA = getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
            formatRG = getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
            formatR = getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
        }

        if (!formatRGBA) {
            console.warn('[fluid-bg] no usable texture format; bailing');
            canvas.remove();
            return;
        }

        // ─── Disposables tracking ──
        const disposables = {
            shaders: [],
            programs: [],
            textures: [],
            framebuffers: [],
            buffers: [],
        };

        // ─── Fullscreen triangle buffer ──
        const blit = (() => {
            const buffer = gl.createBuffer();
            disposables.buffers.push(buffer);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 3, 3, -1]), gl.STATIC_DRAW);
            gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
            gl.enableVertexAttribArray(0);
            return (destination) => {
                gl.bindFramebuffer(gl.FRAMEBUFFER, destination);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            };
        })();

        // Bind position attribute to location 0 in all programs
        function bindAttrib(progInfo) {
            gl.bindAttribLocation(progInfo.program, 0, 'aPosition');
        }
        // Need to relink if we call bindAttribLocation after link — instead, use explicit attribute setup
        // Already did vertexAttribPointer on location 0; programs use "attribute vec2 aPosition"
        // WebGL auto-assigns locations on link. To force location 0, we need a slight change.
        // Simplest workaround: call gl.getAttribLocation after link and re-setup each draw — cheap.

        function setupAttribs(progInfo) {
            const loc = gl.getAttribLocation(progInfo.program, 'aPosition');
            if (loc < 0) return;
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        }

        // ─── Build shader programs ──
        const progs = {
            copy: createProgram(gl, baseVertex, copyShader, disposables),
            clear: createProgram(gl, baseVertex, clearShader, disposables),
            splat: createProgram(gl, baseVertex, splatShader, disposables),
            advection: createProgram(gl, baseVertex, advectionShader, disposables),
            divergence: createProgram(gl, baseVertex, divergenceShader, disposables),
            curl: createProgram(gl, baseVertex, curlShader, disposables),
            vorticity: createProgram(gl, baseVertex, vorticityShader, disposables),
            pressure: createProgram(gl, baseVertex, pressureShader, disposables),
            gradientSubtract: createProgram(gl, baseVertex, gradientSubtractShader, disposables),
            display: createProgram(gl, baseVertex, displayShader, disposables),
        };
        for (const k in progs) {
            if (!progs[k]) {
                console.warn('[fluid-bg] shader program failed to build:', k);
                canvas.remove();
                return;
            }
        }

        // ─── FBO creation ──
        function createFBO(w, h, internalFormat, format, type, param) {
            gl.activeTexture(gl.TEXTURE0);
            const texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

            const fbo = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
            gl.viewport(0, 0, w, h);
            gl.clear(gl.COLOR_BUFFER_BIT);

            disposables.textures.push(texture);
            disposables.framebuffers.push(fbo);

            const texelSizeX = 1.0 / w, texelSizeY = 1.0 / h;
            return {
                texture, fbo, width: w, height: h, texelSizeX, texelSizeY,
                attach(id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, texture); return id; }
            };
        }

        function createDoubleFBO(w, h, internalFormat, format, type, param) {
            let fbo1 = createFBO(w, h, internalFormat, format, type, param);
            let fbo2 = createFBO(w, h, internalFormat, format, type, param);
            return {
                width: w, height: h,
                texelSizeX: fbo1.texelSizeX, texelSizeY: fbo1.texelSizeY,
                get read() { return fbo1; },
                set read(v) { fbo1 = v; },
                get write() { return fbo2; },
                set write(v) { fbo2 = v; },
                swap() { const t = fbo1; fbo1 = fbo2; fbo2 = t; }
            };
        }

        const texType = halfFloatTexType;
        const filtering = supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

        // ─── Simulation / dye dimensions ──
        function getResolution(targetRes) {
            const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
            if (aspect < 1) {
                return { width: targetRes, height: Math.round(targetRes / aspect) };
            } else {
                return { width: Math.round(targetRes * aspect), height: targetRes };
            }
        }

        let dye, velocity, divergence, curl, pressure;
        let simWidth, simHeight, dyeWidth, dyeHeight;

        function initFramebuffers() {
            const simRes = getResolution(CONFIG.SIM_RES);
            const dyeRes = getResolution(CONFIG.DYE_RES);
            simWidth = simRes.width;
            simHeight = simRes.height;
            dyeWidth = dyeRes.width;
            dyeHeight = dyeRes.height;

            gl.disable(gl.BLEND);

            dye = createDoubleFBO(dyeWidth, dyeHeight, formatRGBA.internalFormat, formatRGBA.format, texType, filtering);
            velocity = createDoubleFBO(simWidth, simHeight, formatRG.internalFormat, formatRG.format, texType, filtering);
            divergence = createFBO(simWidth, simHeight, formatR.internalFormat, formatR.format, texType, gl.NEAREST);
            curl = createFBO(simWidth, simHeight, formatR.internalFormat, formatR.format, texType, gl.NEAREST);
            pressure = createDoubleFBO(simWidth, simHeight, formatR.internalFormat, formatR.format, texType, gl.NEAREST);
        }

        function resizeCanvas() {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const w = Math.floor(window.innerWidth * dpr);
            const h = Math.floor(window.innerHeight * dpr);
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
                return true;
            }
            return false;
        }

        resizeCanvas();
        initFramebuffers();

        // Shared state (must be declared before any function that captures it)
        const state = {
            destroyed: false,
            audioTimer: 0,
        };

        // ─── Splat queue (mouse + audio + weather) ──
        const splatQueue = [];

        function pushSplat(x, y, dx, dy, color, radiusOverride) {
            if (splatQueue.length >= 30) splatQueue.shift();
            splatQueue.push({
                x, y, dx, dy,
                color: { r: color.r, g: color.g, b: color.b },
                radius: radiusOverride != null ? radiusOverride : CONFIG.SPLAT_RADIUS,
            });
        }

        function runSplat(x, y, dx, dy, color, radius) {
            // Velocity splat
            gl.viewport(0, 0, velocity.width, velocity.height);
            gl.useProgram(progs.splat.program);
            setupAttribs(progs.splat);
            gl.uniform1i(progs.splat.uniforms.uTarget, velocity.read.attach(0));
            gl.uniform1f(progs.splat.uniforms.aspectRatio, canvas.width / canvas.height);
            gl.uniform2f(progs.splat.uniforms.point, x / canvas.width, 1.0 - y / canvas.height);
            gl.uniform3f(progs.splat.uniforms.color, dx * CONFIG.SPLAT_FORCE, -dy * CONFIG.SPLAT_FORCE, 0);
            gl.uniform1f(progs.splat.uniforms.radius, correctRadius(radius / 100.0));
            blit(velocity.write.fbo);
            velocity.swap();

            // Dye splat
            gl.viewport(0, 0, dye.width, dye.height);
            gl.uniform1i(progs.splat.uniforms.uTarget, dye.read.attach(0));
            gl.uniform3f(progs.splat.uniforms.color, color.r, color.g, color.b);
            blit(dye.write.fbo);
            dye.swap();
        }

        function correctRadius(r) {
            const aspect = canvas.width / canvas.height;
            if (aspect > 1) r *= aspect;
            return r;
        }

        // ─── Simulation step ──
        function step(dt) {
            gl.disable(gl.BLEND);

            // Curl
            gl.viewport(0, 0, velocity.width, velocity.height);
            gl.useProgram(progs.curl.program);
            setupAttribs(progs.curl);
            gl.uniform2f(progs.curl.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
            gl.uniform1i(progs.curl.uniforms.uVelocity, velocity.read.attach(0));
            blit(curl.fbo);

            // Vorticity
            gl.useProgram(progs.vorticity.program);
            setupAttribs(progs.vorticity);
            gl.uniform2f(progs.vorticity.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
            gl.uniform1i(progs.vorticity.uniforms.uVelocity, velocity.read.attach(0));
            gl.uniform1i(progs.vorticity.uniforms.uCurl, curl.attach(1));
            gl.uniform1f(progs.vorticity.uniforms.curl, CONFIG.CURL);
            gl.uniform1f(progs.vorticity.uniforms.dt, dt);
            blit(velocity.write.fbo);
            velocity.swap();

            // Divergence
            gl.useProgram(progs.divergence.program);
            setupAttribs(progs.divergence);
            gl.uniform2f(progs.divergence.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
            gl.uniform1i(progs.divergence.uniforms.uVelocity, velocity.read.attach(0));
            blit(divergence.fbo);

            // Clear pressure
            gl.useProgram(progs.clear.program);
            setupAttribs(progs.clear);
            gl.uniform1i(progs.clear.uniforms.uTexture, pressure.read.attach(0));
            gl.uniform1f(progs.clear.uniforms.value, 0.8);
            blit(pressure.write.fbo);
            pressure.swap();

            // Pressure iterations
            gl.useProgram(progs.pressure.program);
            setupAttribs(progs.pressure);
            gl.uniform2f(progs.pressure.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
            gl.uniform1i(progs.pressure.uniforms.uDivergence, divergence.attach(0));
            for (let i = 0; i < CONFIG.PRESSURE_ITERATIONS; i++) {
                gl.uniform1i(progs.pressure.uniforms.uPressure, pressure.read.attach(1));
                blit(pressure.write.fbo);
                pressure.swap();
            }

            // Gradient subtract
            gl.useProgram(progs.gradientSubtract.program);
            setupAttribs(progs.gradientSubtract);
            gl.uniform2f(progs.gradientSubtract.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
            gl.uniform1i(progs.gradientSubtract.uniforms.uPressure, pressure.read.attach(0));
            gl.uniform1i(progs.gradientSubtract.uniforms.uVelocity, velocity.read.attach(1));
            blit(velocity.write.fbo);
            velocity.swap();

            // Advect velocity
            gl.useProgram(progs.advection.program);
            setupAttribs(progs.advection);
            gl.uniform2f(progs.advection.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
            if (progs.advection.uniforms.dyeTexelSize) {
                gl.uniform2f(progs.advection.uniforms.dyeTexelSize, velocity.texelSizeX, velocity.texelSizeY);
            }
            const velocityId = velocity.read.attach(0);
            gl.uniform1i(progs.advection.uniforms.uVelocity, velocityId);
            gl.uniform1i(progs.advection.uniforms.uSource, velocityId);
            gl.uniform1f(progs.advection.uniforms.dt, dt);
            gl.uniform1f(progs.advection.uniforms.dissipation, 1.0 - CONFIG.VELOCITY_DISSIPATION);
            blit(velocity.write.fbo);
            velocity.swap();

            // Advect dye
            gl.viewport(0, 0, dye.width, dye.height);
            if (progs.advection.uniforms.dyeTexelSize) {
                gl.uniform2f(progs.advection.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
            }
            gl.uniform1i(progs.advection.uniforms.uVelocity, velocity.read.attach(0));
            gl.uniform1i(progs.advection.uniforms.uSource, dye.read.attach(1));
            gl.uniform1f(progs.advection.uniforms.dissipation, 1.0 - CONFIG.DENSITY_DISSIPATION);
            blit(dye.write.fbo);
            dye.swap();
        }

        // ─── Tint (temp & night bias) ──
        let tintR = 1, tintG = 1, tintB = 1;

        function updateTint(sensors) {
            if (!sensors) { tintR = tintG = tintB = 1; return; }
            let r = 1, g = 1, b = 1;
            if (sensors.tempC != null) {
                if (sensors.tempC > 30) { r = 1.08; b = 0.92; }
                else if (sensors.tempC < 15) { r = 0.92; b = 1.08; }
            }
            if (sensors.isDay === 0 || sensors.isDay === false) {
                r *= 0.75; g *= 0.75; b *= 0.78;
            }
            tintR = r; tintG = g; tintB = b;
        }

        function render() {
            gl.disable(gl.BLEND);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.useProgram(progs.display.program);
            setupAttribs(progs.display);
            gl.uniform1i(progs.display.uniforms.uTexture, dye.read.attach(0));
            gl.uniform3f(progs.display.uniforms.tint, tintR, tintG, tintB);
            blit(null);
        }

        // ─── Pointer input (mouse + touch) ──
        const mouse = { x: 0, y: 0, px: 0, py: 0, moved: false };

        function emitPointerSplat(cx, cy) {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            mouse.px = mouse.x;
            mouse.py = mouse.y;
            mouse.x = cx * dpr;
            mouse.y = cy * dpr;
            const dx = mouse.x - mouse.px;
            const dy = mouse.y - mouse.py;
            if (mouse.moved && (dx * dx + dy * dy) > 1) {
                const color = moodTintedColor();
                const i = audioIntensity();
                pushSplat(mouse.x, mouse.y, dx, dy, {
                    r: color.r * i,
                    g: color.g * i,
                    b: color.b * i,
                });
            }
            mouse.moved = true;
        }

        const onMouseMove = (e) => emitPointerSplat(e.clientX, e.clientY);
        const onTouchMove = (e) => {
            const touches = e.touches || e.changedTouches;
            if (!touches || !touches.length) return;
            for (let i = 0; i < touches.length; i++) {
                emitPointerSplat(touches[i].clientX, touches[i].clientY);
            }
        };
        window.addEventListener('mousemove', onMouseMove, { passive: true });
        window.addEventListener('touchmove', onTouchMove, { passive: true });
        window.addEventListener('touchstart', onTouchMove, { passive: true });

        // Seed the field with a few splats at start so something is visible
        // without interaction (especially on touch devices where mouse events
        // may never arrive).
        function seedSplats() {
            const w = canvas.width, h = canvas.height;
            for (let i = 0; i < 6; i++) {
                const angle = (i / 6) * Math.PI * 2;
                const cx = w / 2 + Math.cos(angle) * w * 0.25;
                const cy = h / 2 + Math.sin(angle) * h * 0.25;
                const color = moodTintedColor();
                const dx = Math.cos(angle + Math.PI / 2) * 300;
                const dy = Math.sin(angle + Math.PI / 2) * 300;
                pushSplat(cx, cy, dx, dy, color, 0.4);
            }
        }

        // ─── Resize ──
        let resizeTimer = 0;
        const onResize = () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                if (resizeCanvas()) {
                    // Sim/dye dims depend on aspect — recreate if they change
                    const simRes = getResolution(CONFIG.SIM_RES);
                    const dyeRes = getResolution(CONFIG.DYE_RES);
                    if (simRes.width !== simWidth || simRes.height !== simHeight ||
                        dyeRes.width !== dyeWidth || dyeRes.height !== dyeHeight) {
                        initFramebuffers();
                    }
                }
            }, 150);
        };
        window.addEventListener('resize', onResize);

        // ─── Audio (analyser on $store.audio.masterGain) ──
        let analyser = null;
        let freqBuf = null;

        function attachAudio() {
            let attempts = 0;
            const timer = setInterval(() => {
                attempts++;
                if (state.destroyed) { clearInterval(timer); return; }
                try {
                    const s = (window.Alpine && Alpine.store) ? Alpine.store('audio') : null;
                    if (s && s.ready && s.ctx && s.masterGain) {
                        analyser = s.ctx.createAnalyser();
                        analyser.fftSize = 256;
                        analyser.smoothingTimeConstant = 0.8;
                        s.masterGain.connect(analyser);
                        freqBuf = new Uint8Array(analyser.frequencyBinCount);
                        clearInterval(timer);
                    }
                } catch (_) {}
                if (attempts > 20) clearInterval(timer);
            }, 500);
            state.audioTimer = timer;
        }

        function audioIntensity() {
            if (!analyser || !freqBuf) return 1.0;
            try {
                analyser.getByteFrequencyData(freqBuf);
                let bass = 0;
                for (let i = 0; i < 8; i++) bass += freqBuf[i];
                bass /= (8 * 255);
                return 0.8 + bass * 1.0;
            } catch (_) { return 1.0; }
        }

        // ─── Cairo weather subscription ──
        let currentSensors = null;
        let lastWeatherSplat = 0;
        let lastWindSplat = 0;

        function attachWeather() {
            try {
                const s = (window.Alpine && Alpine.store) ? Alpine.store('weather') : null;
                if (!s || typeof s.onUpdate !== 'function') {
                    // Retry later — store may not be ready yet
                    setTimeout(attachWeather, 800);
                    return;
                }
                s.onUpdate((sensors) => {
                    if (state.destroyed) return;
                    currentSensors = sensors;
                    updateTint(sensors);
                });
            } catch (_) {}
        }

        attachAudio();
        attachWeather();
        seedSplats();

        // ─── Main loop ──
        let lastTime = performance.now();
        let rafId = 0;
        let paused = false;

        function frame() {
            if (state.destroyed) return;
            if (paused) { rafId = requestAnimationFrame(frame); return; }

            const now = performance.now();
            let dt = (now - lastTime) / 1000;
            if (dt > 0.0167) dt = 0.0167;
            lastTime = now;

            // Weather-driven splats
            const winter = weatherSplatInterval(currentSensors);
            if (now - lastWeatherSplat > winter) {
                lastWeatherSplat = now;
                const ws = weatherSplatFor(currentSensors, canvas.width, canvas.height);
                if (ws) splatQueue.push(ws);
            }

            // Wind force splat (independent cadence)
            if (currentSensors && currentSensors.windKph > 5 && now - lastWindSplat > 500) {
                lastWindSplat = now;
                const force = Math.min(1, currentSensors.windKph / 60);
                splatQueue.push({
                    x: canvas.width * 0.9,
                    y: canvas.height * (0.3 + Math.random() * 0.4),
                    dx: -400 * force,
                    dy: (Math.random() - 0.5) * 60 * force,
                    color: { r: 0.3, g: 0.35, b: 0.42 },
                    radius: 0.28,
                });
            }

            // Drain splat queue
            if (splatQueue.length > 0) {
                gl.disable(gl.BLEND);
                for (const s of splatQueue) {
                    runSplat(s.x, s.y, s.dx, s.dy, s.color, s.radius);
                }
                splatQueue.length = 0;
            }

            step(dt);
            render();

            rafId = requestAnimationFrame(frame);
        }
        rafId = requestAnimationFrame(frame);

        // ─── Visibility ──
        const onVisibility = () => {
            paused = document.hidden;
            if (!paused) lastTime = performance.now(); // avoid huge dt
        };
        document.addEventListener('visibilitychange', onVisibility);

        // Expose one-shot step+render (used for offline verification when RAF is throttled)
        function tick() {
            if (splatQueue.length > 0) {
                gl.disable(gl.BLEND);
                for (const s of splatQueue) runSplat(s.x, s.y, s.dx, s.dy, s.color, s.radius);
                splatQueue.length = 0;
            }
            step(1 / 60);
            render();
        }

        // ─── Teardown API ──
        window.FluidBG = {
            _tick: tick,
            destroy() {
                if (state.destroyed) return;
                state.destroyed = true;
                cancelAnimationFrame(rafId);
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('touchmove', onTouchMove);
                window.removeEventListener('touchstart', onTouchMove);
                window.removeEventListener('resize', onResize);
                document.removeEventListener('visibilitychange', onVisibility);
                clearTimeout(resizeTimer);
                if (state.audioTimer) clearInterval(state.audioTimer);
                try { analyser && analyser.disconnect(); } catch (_) {}
                for (const b of disposables.buffers) gl.deleteBuffer(b);
                for (const f of disposables.framebuffers) gl.deleteFramebuffer(f);
                for (const t of disposables.textures) gl.deleteTexture(t);
                for (const p of disposables.programs) gl.deleteProgram(p);
                for (const s of disposables.shaders) gl.deleteShader(s);
                try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) {}
                canvas.remove();
            },
            pause() { paused = true; },
            resume() { paused = false; lastTime = performance.now(); },
            pushSplat,
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
