/**
 * Tool Face: the opening picture of each Radar, Forge and Sims tool.
 * The tools share one live scene, which moves to whichever tool is open. It shows
 * the scene of the tool's chapter with the tool's own coin in front (js/tool-coin.js).
 */
(function () {
    'use strict';

    const visible = node => node.getClientRects().length > 0;
    let scene, canvas, chapter;

    function build() {
        scene = document.createElement('div');
        scene.className = 'tool-face-scene art-field';
        scene.setAttribute('aria-hidden', 'true');
        canvas = document.createElement('canvas');
        canvas.dataset.seriesArt = 'aside';
        const place = document.createElement('span');
        place.className = 'relief-at';
        scene.append(canvas, place);
        chapter = document.createElement('p');
        chapter.className = 'tool-face-chapter';
    }

    // The coin carries the tool's emblem, so a lone icon above the title is not needed.
    const isIcon = node => node.matches('div, i') && !node.matches('.tool-face-scene') && node.textContent.trim().length < 4 && !node.querySelector('button, input, canvas');

    // Some titles have a short line of their own above them.
    const isLine = node => node.matches('div, p') && !node.children.length && node.textContent.trim().length < 70;

    // A simulation opens on a briefing card. Every other tool opens on a title and a line of text.
    function findFace(root) {
        const card = [...root.querySelectorAll('.sim-briefing, .omar-intro')].find(node => visible(node) && node.querySelector(':scope > :is(h2, h3)') && !node.querySelector('input, select, table, :scope > :not(button) button'));
        if (card) return card;
        const title = [...root.querySelectorAll('h2')].find(visible);
        if (!title) return null;
        const parent = title.parentElement;
        if (parent.classList.contains('tool-face')) return parent;
        if (parent !== root && !parent.classList.contains('flex') && [...parent.children].every(node => node.matches('h2, p, button') || isIcon(node) || isLine(node))) return parent;
        const face = document.createElement('div');
        const before = title.previousElementSibling;
        parent.insertBefore(face, before && (isIcon(before) || isLine(before)) ? before : title);
        while (face.nextElementSibling && (face.nextElementSibling === title || !face.contains(title) || face.nextElementSibling.matches('p, button'))) face.append(face.nextElementSibling);
        return face;
    }

    function show(tool, district) {
        // Older tools have an outer frame as well, so the title may be in any of them.
        const roots = [...document.querySelectorAll('[x-show*="currentTab === \'' + tool.id + '\'"]')].filter(visible);
        const face = roots.reduce((found, root) => found || findFace(root), null);
        if (!face) return false;
        if (!scene) build();
        const relief = 'coin-' + tool.id;
        if (scene.parentElement === face && canvas.dataset.relief === relief) return true;
        face.classList.add('tool-face');
        const title = face.querySelector(':scope > :is(h2, h3)'), above = title.previousElementSibling;
        const line = above && above !== chapter && isLine(above) ? above : null;
        for (const node of face.children) if (isIcon(node)) node.classList.add('tool-face-icon');
        if (Math.max(...title.textContent.split(/[\s-]+/).map(word => word.length)) > 13) title.classList.add('has-long-word');
        chapter.textContent = district ? district.name + (district.title ? ' · ' + district.title : '') : '';
        line?.classList.add('tool-face-chapter');
        chapter.hidden = !!line;
        // The last tool's coin must not show in this one while its own is struck.
        canvas.style.transition = 'none';
        canvas.classList.remove('is-drawn');
        face.prepend(scene, chapter);
        // The print goes faint behind words.
        for (const node of face.children) if (node !== scene && !node.matches('button, .tool-face-icon')) node.dataset.quiet = '';
        canvas.getBoundingClientRect();
        canvas.style.transition = '';
        const number = Number(district?.key);
        const ground = number ? 'b1-' + String(number).padStart(2, '0') : district?.key === 'Prologue' ? 'sims' : 'radar';
        (window.seriesScenes ??= new Map()).set(relief, () => import(new URL('js/tool-coin.js?v=1', document.baseURI)).then(coin => coin.strike({ icon: tool.icon, name: tool.label, foot: district?.name || 'Toolkit', ground })));
        canvas.dataset.ground = ground;
        canvas.dataset.relief = relief;
        window.SeriesArt?.mount(canvas);
        return true;
    }

    window.ToolFace = { show };
})();
