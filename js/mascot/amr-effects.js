/* Small, independent foreground sprites. Geometry is local to the 3:4
   figure and never participates in hit testing. All paths are authored here.
   No field text, result labels, money or private values enter the artwork. */
(() => {
    'use strict';
    const paths = {
        phone:'M6 2h12v20H6z M9 5h6 M11 19h2',
        ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z M8 6v3m0 3v2m0 3v1',
        tape:'M2 7h20v10H2z M6 8v5m4-5v3m4-3v5m4-5v3',
        bridge:'M1 18h22M4 20V5m16 15V5M4 6q8 13 16 0M8 11v7m4-6v6m4-7v7',
        chart:'M3 21V4m0 17h19M7 17v-5m6 5V8m6 9V4',
        scale:'M12 2v19m-5 0h10 M3 6h18M6 6l-4 9q4 4 8 0zm12 0-4 9q4 4 8 0z',
        check:'M3 12l6 6L21 5',
        card:'M2 4h20v16H2zM3 9h18m-15 6h5',
        book:'M12 6Q7 2 2 4v15q5-2 10 2 5-4 10-2V4q-5-2-10 2v15',
        clock:'M12 2a10 10 0 1 1-.01 0 M12 6v6l4 2',
        pencil:'M3 16 17 2l5 5L8 21l-6 1zM14 5l5 5 M4 16l4 4',
        folder:'M2 4h8l3 3h8v3H6L2 20zM6 10h17l-4 10H2z',
        lightbulb:'M9 17q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4zM10 21h4',
        shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6',
        flag:'M4 22V3m0 1q5-3 9 0t8 0v10q-4 3-8 0t-9 0',
        gear:'M12 2v3m7-1-2 3m5 5h-3m0 7-2-2m-5 5v-3m-7 0 2-2m-5-5h3M5 5l2 2M12 5a7 7 0 1 1-.01 0M12 10a2 2 0 1 1-.01 0',
        link:'M12 6l3-3a5 5 0 0 1 7 7l-5 5M7 9l-5 5a5 5 0 0 0 7 7l3-3M8 16l8-8',
        person:'M12 2a4.5 4.5 0 1 1-.01 0 M3 21a9 8 0 0 1 18 0z',
        search:'M10 2a8 8 0 1 1-.01 0 M16 16l6 6',
        star:'M12 1 15 8 23 9 17 15 19 22 12 18 5 22 7 15 1 9 9 8z',
        receipt:'M5 2h14v20l-4-3-3 3-3-3-4 3zM8 7h8m-8 4h8m-8 4h4',
        coin:'M12 2a10 10 0 1 1-.01 0 M12 6a6 6 0 1 1-.01 0',
        pointer:'M4 2v18l5-5 4 7 4-2-4-7h7z',
        spark:'M12 0Q12 12 24 12 12 12 12 24 12 12 0 12 12 12 12 0',
        ribbon:'M6 2h12v20l-6-6-6 6z',
        streak:'M1 6h14M6 12h17M3 18h13',
        breeze:'M2 9h13a3.5 3.5 0 1 0-3-5M5 14h14a3 3 0 1 1-2 5',
        rain:'M8 3 3 13m12-7L9 20M22 4l-5 11',
        snow:'M12 1v22M2 6l20 12M2 18 22 6M8 3l4 4 4-4M8 21l4-4 4 4',
        sun:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M12 6a6 6 0 1 1-.01 0',
        steam:'M6 21Q2 17 6 13t0-9M13 21q-4-4 0-8t0-9M20 21q-4-4 0-8t0-9',
        sleep:'M4 5h16L4 19h16',
        moon:'M19 18C7 18 5 6 11 2a10 10 0 1 0 10 16z',
        leaf:'M3 19C1 6 16 6 21 2q1 20-17 17l10-8',
        heart:'M12 22 3 13C-3 6 5-2 12 6c7-8 15 0 9 7z',
        monitor:'M2 3h20v14H2zM12 17v4m-5 0h10',
        bolt:'M13 2 4 14h7l-1 8 10-13h-8z'
    };
    const art = {
        rain:'rain',drizzle:'rain',snow:'snow',wind:'breeze',dust:'breeze',hot:'sun',cold:'snow',
        fog:'streak',cloud:'breeze',storm:'bolt',clear:'sun',clearNight:'moon',dizzy:'star',
        speed:'streak',award:'star',heat:'sun',dawn:'sun',morning:'steam',midday:'sun',sunset:'sun',
        night:'moon',afternoon:'steam',evening:'moon',flash:'spark',shine:'spark',hint:'lightbulb',
        cursor:'pointer',ramadan:'moon',ramadanDates:'moon',hijriNewYear:'moon',eidFitr:'star',
        earthDay:'leaf',earthDayWater:'leaf',mothersDay:'heart',mothersDayCard:'heart',shamElNessim:'leaf',
        egyptNational:'flag',juneRevolution:'flag',sinaiLiberation:'flag',januaryRevolution:'flag'
    };
    const namespace = 'http://www.w3.org/2000/svg';
    const layers = new WeakMap();
    function clear(sprite) {
        layers.get(sprite)?.remove();
        layers.delete(sprite);
    }
    function draw(sprite,clip,index,pose,still) {
        if (!sprite.classList?.contains('amr-page-sprite') && !sprite.classList?.contains('office-actor') && sprite.id !== 'drawing') return;
        const beat = clip?.beats?.[index];
        const effect = clip?.effect;
        if (still || !(beat || effect) || effect === 'peek' ||
            (effect === 'flash' && index !== 3) || (effect === 'cursor' && index > 2) ||
            (['check','award','shine','ribbon'].includes(effect) && index < clip.cells.length-2)) return clear(sprite);
        const icon = beat?.icon || (effect === 'transfer' ? ['monitor','folder','folder','phone','check'][index] : art[effect] || effect);
        const shape = Object.hasOwn(paths,icon) ? icon : 'spark';
        const level = beat?.level ?? .5;
        // Upper corners are free of text and held objects. Center cues go
        // to the outer shoulder rather than across the eyes or the mouth.
        const side = beat?.side === 'left' || effect === 'cursor' || effect === 'transfer' && index<2 ? 'left' : 'right';
        const action = beat?.action || (effect === 'dizzy' ? 'orbit' : effect === 'transfer' ? 'move' :
            ['breeze','speed','dust','wind','snow','rain','drizzle','storm'].includes(effect) ? 'drift' : 'pulse');
        const stamp = beat ? index : effect + shape + side;
        let layer = layers.get(sprite);
        if (layer?.dataset.stamp === String(stamp)) return;
        if (!layer) {
            layer = document.createElement('span');
            layer.setAttribute('aria-hidden','true');
            layer.className = 'amr-effect';
            layers.set(sprite,layer);
            sprite.appendChild(layer);
        }
        layer.dataset.stamp = stamp;
        layer.dataset.icon = shape;
        layer.dataset.side = side;
        layer.dataset.action = action;
        layer.style.setProperty('--amr-duration', (beat ? Math.max(70,clip.timing[index] / (action === 'tap' ? beat.count : 1)) : 710) + 'ms');
        layer.style.setProperty('--amr-count', beat ? beat.count : 2);
        layer.style.setProperty('--amr-level',level);
        layer.style.setProperty('--amr-angle', (beat?.side === 'center' ? 0 : level*(side === 'right' ? 22 : -22)) + 'deg');
        // SVG geometry is independent of the actor. Repeat symbols inside a
        // single viewBox for a pile of coins or a batch of tickets.
        const svg = document.createElementNS(namespace,'svg');
        svg.setAttribute('viewBox','-2 -2 28 28');
        svg.setAttribute('focusable','false');
        const pile = beat && ['coin','ticket'].includes(shape) ? beat.count : 1;
        for (let n = 0; n < pile; n++) {
            const path = document.createElementNS(namespace,'path');
            path.setAttribute('d',paths[shape]);
            if (pile > 1) path.setAttribute('transform','translate(3 '+(n*2.2)+') scale(.75 .62)');
            if (shape === 'scale') path.setAttribute('transform','rotate('+(beat?.side==='center' ? 0 : (side==='left' ? -1 : 1)*level*23)+' 12 12)');
            svg.appendChild(path);
        }
        layer.replaceChildren(svg);
    }
    window.AmrEffects = Object.freeze({draw,clear});
})();
