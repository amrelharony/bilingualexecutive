/* Every atlas uses four columns of uncropped, 3:4 full-body cells. */
(() => {
    'use strict';
    const atlases = {
        character: ['idle', 'blink', 'greet', 'wave', 'walk-left', 'walk-right', 'lifted', 'land',
            'sunny', 'rain', 'wind', 'cold', 'night', 'celebrate', 'lantern', 'reading'],
        tools: ['book', 'academy', 'radar', 'forge', 'sims', 'translator', 'roi', 'board',
            'team', 'security', 'negotiation', 'planning'],
        fieldwork: ['mysteryshop', 'spreadsheet', 'data', 'meeting', 'lighthouse', 'incident', 'branch', 'payments']
    };
    const frames = new Map();
    const images = new Map();
    const pending = new WeakMap();
    for (const [atlas, names] of Object.entries(atlases)) {
        const rows = names.length / 4;
        const url = new URL('assets/companion/amr-' + atlas + '.webp?v=1', document.baseURI).href;
        names.forEach((frame, index) => frames.set(frame, { frame, atlas, url,
            size: '400% ' + rows * 100 + '%',
            position: (index % 4) * 100 / 3 + '% ' + Math.floor(index / 4) * 100 / (rows - 1) + '%' }));
    }
    frames.set('thinking', frames.get('reading'));
    frames.set('cheer', frames.get('celebrate'));

    function load(url) {
        if (!images.has(url)) {
            const image = new Image();
            const ready = new Promise(resolve => {
                image.onload = () => resolve(true);
                image.onerror = () => { images.delete(url); resolve(false); };
            });
            images.set(url, ready);
            image.src = url;
        }
        return images.get(url);
    }
    function paint(sprite, pose, onReady) {
        const cell = frames.get(pose);
        if (!cell || pending.get(sprite) === pose || sprite.dataset.pose === pose && !pending.has(sprite)) return;
        pending.set(sprite, pose);
        load(cell.url).then(ready => {
            if (pending.get(sprite) !== pose) return;
            pending.delete(sprite);
            if (!ready) return;
            sprite.style.backgroundImage = 'url("' + cell.url + '")';
            sprite.style.backgroundSize = cell.size;
            sprite.style.backgroundPosition = cell.position;
            sprite.dataset.pose = pose;
            sprite.dataset.frame = cell.frame;
            sprite.dataset.atlas = cell.atlas;
            onReady?.();
        });
    }
    window.AmrArt = { paint, has: pose => frames.has(pose), cancel: sprite => pending.delete(sprite) };
})();
