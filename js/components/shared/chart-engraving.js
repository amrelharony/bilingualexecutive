/**
 * Chart Engraving: prints Chart.js results in the series' inks.
 * Each series keeps the meaning of its colour (red stays red) and gains a texture
 * of its own, so two series can be told apart without colour. The first is cut
 * like a banknote, the second is made of data cells, and later ones are cross-cut.
 */
(function () {
    'use strict';

    // Checked for colour-blind separation and contrast on the panel of each theme.
    const INKS = {
        light: { teal: '#00917a', blue: '#3a5fc0', gold: '#b57a00', red: '#b5314f', purple: '#7d4bb0', grey: '#5f7270', paper: '#fffef9', coin: '#ffc509', line: '#14305c' },
        dark: { teal: '#25ab92', blue: '#6d8fe6', gold: '#c7921a', red: '#d9607a', purple: '#a07ad8', grey: '#9fb2ad', paper: '#20383b', coin: '#ffc509', line: '#e3ece8' }
    };
    const inks = () => INKS[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
    const originals = new WeakMap(), tiles = new Map();
    let reader;

    function read(color) {
        reader ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        reader.canvas.width = 1;
        reader.fillStyle = '#000';
        reader.fillStyle = color;
        reader.fillRect(0, 0, 1, 1);
        return reader.getImageData(0, 0, 1, 1).data;
    }
    // The ink nearest to a tool's own colour.
    function inkFor(color) {
        if (typeof color !== 'string' || /^(transparent|rgba\([^)]*,\s*0\))$/.test(color.trim())) return null;
        const alpha = /^rgba\((.*),([^,]*)\)$/.exec(color.trim());
        const [r, g, b] = read(alpha ? 'rgb(' + alpha[1] + ')' : color.length === 9 ? color.slice(0, 7) : color);
        const high = Math.max(r, g, b), spread = high - Math.min(r, g, b);
        if (spread < 38) return 'grey';
        const hue = (high === r ? ((g - b) / spread + 6) % 6 : high === g ? (b - r) / spread + 2 : (r - g) / spread + 4) * 60;
        return hue < 22 || hue >= 318 ? 'red' : hue < 72 ? 'gold' : hue < 184 ? 'teal' : hue < 252 ? 'blue' : 'purple';
    }
    function tile(ink, texture) {
        const palette = inks(), key = palette.paper + ink + texture;
        if (tiles.has(key)) return tiles.get(key);
        const size = texture === 1 ? 6 : 8, sharp = 3, canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
        canvas.width = canvas.height = size * sharp;
        pen.scale(sharp, sharp);
        pen.fillStyle = palette.paper;
        pen.fillRect(0, 0, size, size);
        pen.globalAlpha = .26;
        pen.fillStyle = pen.strokeStyle = palette[ink];
        pen.fillRect(0, 0, size, size);
        pen.globalAlpha = 1;
        const cut = (width, step, lean) => {
            pen.lineWidth = width;
            pen.beginPath();
            for (let at = -size; at <= size * 2; at += step) { pen.moveTo(at, lean > 0 ? size + 1 : -1); pen.lineTo(at + size + 2, lean > 0 ? -1 : size + 1); }
            pen.stroke();
        };
        if (texture === 1) pen.fillRect(1.1, 1.1, 3.9, 3.9);
        else {
            cut(texture === 2 ? 1 : 1.7, 4, 1);
            if (texture === 2) cut(1, 4, -1);
        }
        const pattern = pen.createPattern(canvas, 'repeat');
        pattern.setTransform(new DOMMatrix().scale(1 / sharp));
        tiles.set(key, pattern);
        return pattern;
    }
    const each = (value, change) => Array.isArray(value) ? value.map(change) : change(value);

    function print(config) {
        const palette = inks(), type = config.type, taken = [];
        (config.data?.datasets || []).forEach((set, index) => {
            if (!originals.has(set)) originals.set(set, { fill: set.backgroundColor, line: set.borderColor, point: set.pointBackgroundColor });
            const own = originals.get(set), kind = set.type || type, texture = index % 3;
            if (typeof own.fill === 'function' || typeof own.line === 'function') return;
            const drawn = kind === 'line' || kind === 'radar', source = [own.line, own.fill].map(color => [].concat(color)[0]).find(inkFor);
            let main = inkFor(source) || 'teal';
            // Two different colours that come out as one ink are parted again. A line has nothing but its colour to go by.
            const same = taken.filter(other => other.ink === main);
            if (!Array.isArray(own.fill) && same.some(other => drawn || String(other.source).replace(/,[^,]*\)$/, '') !== String(source).replace(/,[^,]*\)$/, '')))
                main = ['teal', 'blue', 'gold', 'red', 'purple', 'grey'].find(ink => !taken.some(other => other.ink === ink)) || main;
            taken.push({ ink: main, source });
            if (drawn) {
                set.borderColor = palette[main];
                set.borderWidth = Math.max(2, set.borderWidth || 0);
                // Coins mark the readings of the first series. The others keep their own ink.
                const coin = index === 0 && main !== 'gold';
                set.pointBackgroundColor = coin ? palette.coin : palette[main];
                set.pointBorderColor = coin ? palette.line : palette.paper;
                set.pointBorderWidth = 1.5;
                if (!('pointRadius' in set) || set.pointRadius) { set.pointRadius = Math.max(4, set.pointRadius || 0); set.pointHoverRadius = 7; }
                if (inkFor([].concat(own.fill)[0])) set.backgroundColor = context => veil(context.chart, tile(main, texture), index ? .34 : .5);
                return;
            }
            const round = kind === 'pie' || kind === 'doughnut' || kind === 'polarArea';
            const inkOf = color => Array.isArray(own.fill) && inkFor(color) || main;
            set.backgroundColor = each(own.fill, (color, i) => tile(inkOf(color), round ? (i || 0) % 3 : texture));
            set.borderColor = round ? palette.paper : each(own.fill, color => palette[inkOf(color)]);
            set.borderWidth = round ? 3 : 1.5;
            if (!round) { set.borderRadius = 3; set.maxBarThickness ??= 72; }
        });
        return config;
    }
    // Areas are printed more lightly, so the grid and the series behind stay readable.
    const veils = new WeakMap();
    function veil(chart, pattern, strength) {
        const known = veils.get(pattern) || new Map();
        veils.set(pattern, known);
        if (known.has(strength)) return known.get(strength);
        const size = 24, sharp = 3, canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
        canvas.width = canvas.height = size * sharp;
        pen.scale(sharp, sharp);
        pen.globalAlpha = strength;
        pen.fillStyle = pattern;
        pen.fillRect(0, 0, size, size);
        const light = chart.ctx.createPattern(canvas, 'repeat');
        light.setTransform(new DOMMatrix().scale(1 / sharp));
        known.set(strength, light);
        return light;
    }

    // Behind a radar chart lies the rosette of a banknote, and bars stand on an inked line.
    const ground = {
        id: 'seriesGround',
        beforeDatasetsDraw(chart) {
            const { ctx: pen, chartArea: area, scales } = chart, palette = inks();
            pen.save();
            pen.strokeStyle = palette.line;
            if (scales.r) {
                const { xCenter: x, yCenter: y, drawingArea: reach } = scales.r;
                pen.globalAlpha = .13;
                pen.lineWidth = .6;
                for (let turn = 0; turn < 10; turn++) {
                    pen.beginPath();
                    for (let i = 0; i <= 240; i++) {
                        const at = i / 240 * Math.PI * 2, r = reach * (.8 + .17 * Math.cos(at * 10 + turn * Math.PI / 5));
                        pen.lineTo(x + Math.cos(at) * r, y + Math.sin(at) * r);
                    }
                    pen.stroke();
                }
            } else if (chart.config.type === 'bar' && area) {
                pen.globalAlpha = .8;
                pen.lineWidth = 1.5;
                pen.beginPath();
                const flat = chart.options.indexAxis === 'y', scale = flat ? scales.x : scales.y, zero = scale?.getPixelForValue(0);
                if (Number.isFinite(zero)) { if (flat) { pen.moveTo(zero, area.top); pen.lineTo(zero, area.bottom); } else { pen.moveTo(area.left, zero); pen.lineTo(area.right, zero); } }
                pen.stroke();
            }
            pen.restore();
        }
    };

    window.ChartEngraving = {
        apply(config) {
            const tip = ((config.options ??= {}).plugins ??= {}).tooltip ??= {};
            Object.assign(tip, { backgroundColor: '#0d1836', titleColor: '#ffc509', bodyColor: '#fffdf4', borderColor: '#5d7ab0', borderWidth: 1, cornerRadius: 6, padding: 10, ...tip });
            // Words the tool left in Chart.js's own grey follow the theme.
            const words = () => window.ChartHelpers.chartLabelColor();
            const labels = (config.options.plugins.legend ??= {}).labels ??= {};
            labels.color ??= words;
            labels.boxWidth ??= 22;
            for (const scale of Object.values(config.options.scales || {})) (scale.ticks ??= {}).color ??= words;
            config.plugins = [...(config.plugins || []), ground];
            return print(config);
        },
        refresh: chart => print(chart.config)
    };
})();
