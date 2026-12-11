/* Every frame uses a 3:4 full-body cell. Sheets load when their first pose is shown. */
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
    function register(atlas, names, cols = 4) {
        const rows = names.length / cols;
        const url = new URL('assets/companion/amr-' + atlas + '.webp?v=1', document.baseURI).href;
        names.forEach((frame, index) => frames.set(frame, { frame, atlas, url,
            size: cols * 100 + '% ' + rows * 100 + '%',
            position: (index % cols) * 100 / (cols - 1) + '% ' + Math.floor(index / cols) * 100 / (rows - 1) + '%' }));
    }
    Object.entries(atlases).forEach(([atlas, names]) => register(atlas, names));

    // Each original illustration below belongs to exactly one catalog tool.
    const existingToolFrames = {
        'compdef': 'security',
        'dataswamp': 'data',
        'translator': 'translator',
        'board': 'board',
        'mysteryshop': 'mysteryshop',
        'excel': 'spreadsheet',
        'squad': 'team',
        'ticker': 'meeting',
        'roadmap12': 'planning',
        'lighthouse': 'lighthouse',
        'roi': 'roi',
        'omar2015': 'branch',
        'national-rails': 'payments',
        'andoncord': 'incident',
        'roleplay': 'negotiation'
    };
    Object.entries(existingToolFrames).forEach(([id, original]) => frames.set('tool-' + id, frames.get(original)));
    const toolSheets = [
        [
            'fintechimmune', 'expgap', 'marginrisk', 'dumbpipe',
            'batchgauge', 'singleview', 'silodensity', 'excelfragility',
            'esgchain', 'cultural-debt', 'hippo', 'watermelonscan'
        ],
        [
            'blameidx', 'labaudit', 'culture', 'psysafety',
            'empiricism', 'dodaudit', 'zombiescrum', 'waterscrumfall',
            'featurefactory', 'govgap', 'govquadrant', 'shadowrisk'
        ],
        [
            'cloudbillshock', 'shadow', 'datagov', 'p2pready',
            'maturity', 'zombieproj', 'assessment', 'dt_tracker',
            'adaptation', 'bilingual-compass', 'talent-radar', 'tshape'
        ],
        [
            'talent', 'boardroom', 'resisttype', 'stratcompass',
            'agenticready', 'factsaudit', 'factspentest', 'ailockin',
            'invismap', 'superapp', 'embedthreat', 'detector'
        ],
        [
            'readiness', 'boardtriage', 'repairkit', 'sprintcheck',
            'cognitive', 'stats', 'feed', 'glossary',
            'library', 'unbundle', 'fintechplan', 'hiddenspread'
        ],
        [
            'dumbpipecost', 'piicarry', 'excelfactory', 'legacy',
            'geology', 'greenlight', 'safetyplan', 'agilecompliance',
            'bioniceconomics', 'aivelocity', 'velvalue', 'guardrails'
        ],
        [
            'canvas', 'dpcanvas', 'datacontract', 'datamesh',
            'lineage', 'dataslo', 'capex', 'vsfunding',
            'vsm', 'ias38', 'twoinbox', 'vendor'
        ],
        [
            'vendorpyramid', 'vested', 'goldilocks', 'bubblekit',
            'shields', 'charter', 'flow', 'franchise',
            'scaleroadmap', 'turnaround', 'adr', 'kpi'
        ],
        [
            'repair', 'skillmatrix', 'reskill', 'jargonbuilder',
            'claylayer', 'nbc', 'eagles', 'mmr',
            'storyboard', 'reversementor', 'memo', 'policyencoder'
        ],
        [
            'threelevelai', 'aikillswitch', 'adaptflywheel', 'flywheel',
            'threephaseroadmap', 'three-r', 'phygital', 'onyx',
            'fintechattack', 'conway', 'escaperoom', 'silobreaker'
        ],
        [
            'strangler', 'swampescape', 'workingsoftware', 'clapforred',
            'redscreen', 'bingo', 'zombieroom', 'auditgame',
            'regsim', 'risksim', 'govtightrope', 'hirefire'
        ],
        [
            'bubblesim', 'lighthousescale', 'lighthouseconsole', 'gemba',
            'hipposim', 'resistneg', 'bilingual90day', 'whatif',
            'meridianday1', 'instantloanmvp', 'simulator', 'future'
        ],
        [
            'aria', 'selfdrive', 'bionicbank', 'superbuilder',
            'tool-input', 'tool-result'
        ]
    ];
    toolSheets.forEach((ids, index) => {
        const names = ids.map(id => id === 'tool-input' || id === 'tool-result' ? id : 'tool-' + id);
        register('kit-' + String(index + 1).padStart(2, '0'), names, ids.length === 6 ? 3 : 4);
    });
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
