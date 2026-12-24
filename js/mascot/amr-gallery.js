/* Handpicked full-body scenes from the book. These names describe what the
   reader sees, independent of the event that normally triggers a gesture. */
(() => {
    'use strict';

    // These scenes show both halves of the same gestures used on the page.
    const tips = {
        'wave-back': 'Sweep left, right, left in open space near Amr.',
        'high-five-together': 'Hold his jacket, then release.',
        'friendly-pat': 'Hold his head, then release.',
        'shoe-hop': 'Hold either shoe, then release.',
        'pickup-wave': 'With tilt on, lift your phone after 12 seconds lying flat.',
        'pickup-book': 'Set your phone down briefly and lift it again.'
    };
    const groups = {
        'Try a gesture': {
            'wave-back': 'Wave back',
            'high-five-together': 'High five',
            'friendly-pat': 'A friendly pat',
            'shoe-hop': 'Ticklish toes'
        },
        'Companion stories': {},
        'Highlights': {
            'wave': 'Wave hello',
            'selfie': 'Take a selfie',
            'drop-pen': 'Pick up the dropped pen',
            'polish': 'Polish the screen',
            'fix-hair': 'Smooth down a stray hair',
            'catch-papers': 'Catch a flying page',
            'straighten': 'Straighten the blazer',
            'catch-pointer': 'Catch the cursor',
            'peek': 'Take a closer look',
            'high-five': 'Give a high five',
            'catch-book': 'Catch a falling book',
            'popcorn': 'Watch the trailer with popcorn',
            'knock-glass': 'Knock on the screen',
            'lights-off': 'Switch the lamp off',
            'lights-on': 'Switch the lamp on',
            'make-chair': 'Build a chair from a sketch',
            'make-umbrella': 'Bring an umbrella drawing to life'
        },
        'Books & learning': {
            'turn-page': 'Turn the page',
            'highlight': 'Highlight a passage',
            'keep-quote': 'Pocket a quote',
            'bookmark': 'Save a bookmark',
            'save-place': 'Slip a ribbon into the book',
            'signed-copy': 'Sign a copy of the book',
            'mark-quiz': 'Mark the quiz',
            'quiz-review': 'Review a tricky answer',
            'quiz-passed': 'Give a thumbs up',
            'chapter-done': 'Close the chapter',
            'five-tools': 'Hold up a gold star',
            'graduate': 'Unroll a certificate',
            'climb-progress': 'Climb the ladder',
            'hint': 'Offer a hint',
            'reassure': 'Check the notes together'
        },
        'At the office': {
            'arrive-work': 'Arrive with a briefcase',
            'clock-in': 'Check the time before work',
            'late': 'Running late',
            'incoming-call': 'Answer the phone',
            'retrieve-folder': 'Open a folder',
            'file-away': 'File the paperwork',
            'paper-storm': 'Save a slipping stack of papers',
            'pick-up-papers': 'Gather loose pages',
            'filing-day': 'Move a filing cabinet',
            'shred-process': 'Shred a long process chart',
            'change-tools': 'Open the briefcase',
            'report-ready': 'Present the results',
            'pack-report': 'Pack up for the day',
            'spreadsheet-nap': 'Doze off over a spreadsheet',
            'loosen-collar': 'Loosen the collar after work'
        },
        'Tools & strategy': {
            'check-math': 'Check the calculator',
            'weigh': 'Balance the scales',
            'stamp': 'Stamp a page',
            'compare-phones': 'Compare two cards',
            'span-gap': 'Measure the gap',
            'pull-lever': 'Pull the lever',
            'reset-lever': 'Reset the lever',
            'point-left-up': 'Point to the upper left',
            'point-left-middle': 'Point straight left',
            'point-left-down': 'Point to the lower left',
            'present': 'Compare two charts',
            'inspect-roi': 'Inspect the ROI chart',
            'inside-laptop': 'Meet a miniature Amr',
            'open-vault': 'Open a small safe',
            'chess-match': 'Think over a chess move',
            'miniature-bank': 'Build a miniature bank',
            'technical-debt': 'Lift the toolbox',
            'debt-pack': 'Shoulder a heavy backpack',
            'lighten-load': 'Put down the backpack'
        },
        'Conversation': {
            'listen': 'Invite the reader to speak',
            'key-point': 'Make a point',
            'mirror-talk': 'Rehearse in the mirror',
            'lean-in': 'Cup an ear to listen',
            'high-five-ready': 'Raise a hand',
            'thinking': 'Think it through',
            'cheer': 'Cheer a success',
            'headphones': 'Listen through headphones',
            'bashful': 'Feel a little shy',
            'delight': 'Light up with delight'
        },
        'Expressions': {
            'feel-curious-1': 'Curious',
            'feel-focused-1': 'Focused',
            'feel-encouraging-1': 'Encouraging',
            'feel-impressed-1': 'Impressed',
            'feel-concerned-1': 'Concerned',
            'feel-confident-1': 'Confident',
            'feel-reflective-1': 'Reflective',
            'feel-relaxed-2': 'Relaxed',
            'feel-playful-1': 'Playful',
            'feel-sleepy-1': 'Sleepy'
        },
        'Phone & mouse': {
            'pickup-wave': 'A welcome wave',
            'scroll-rush': 'Hold on through a fast scroll',
            'spot-left-up': 'Spot something up high',
            'spot-left-middle': 'Spot something to the side',
            'spot-left-down': 'Spot something below',
            'goodbye': 'See a visitor off',
            'glad-return': 'Jump for joy when they return',
            'pickup-book': 'Book and thumbs-up',
            'balance-left': 'Keep balance',
            'recover': 'Regain balance',
            'brace': 'Brace for a gust',
            'jacket-left': 'Hold the blazer in the wind',
            'pat': 'React to a pat',
            'poke': 'React to a poke',
            'startle': 'Jump in surprise',
            'lifted': 'Lift off the ground',
            'dangle-left': 'Swing left',
            'dangle-right': 'Swing right',
            'fall': 'Drop feet first',
            'land': 'Land on both feet',
            'walk-right': 'Take a stroll',
            'walk-across': 'Walk with the briefcase',
            'run-right': 'Break into a run',
            'edge-seat': 'Sit on the edge',
            'corner-peek': 'Peek around a corner'
        },
        'Attention': {
            'notice-up-left': 'Look up and left',
            'notice-up': 'Look up',
            'notice-up-right': 'Look up and right',
            'watch-overhead': 'Watch something pass overhead',
            'notice-left': 'Look left',
            'notice-center': 'Look back at the reader',
            'notice-right': 'Look right',
            'notice-down-left': 'Look down and left',
            'notice-down': 'Look down',
            'notice-down-right': 'Look down and right'
        },
        'Breaks': {
            'stretch': 'Take a stretch',
            'coffee-break': 'Blow on hot coffee',
            'lunch-break': 'Take a lunch break',
            'tea': 'Pour a glass of tea',
            'hydrate': 'Drink some water',
            'warm-hands': 'Rub cold hands warm',
            'dry-umbrella': 'Shake off the umbrella',
            'sleepy': 'Drift off to sleep',
            'wake': 'Wake up from a nap',
            'trophy-selfie': 'Take a confetti selfie'
        },
        'Time of day': {
            'time-dawn': 'Wake up at dawn',
            'time-morning': 'Morning coffee',
            'time-midday': 'Nearly lunchtime',
            'time-afternoon': 'Afternoon tea',
            'time-sunset': 'Pack up at sunset',
            'time-evening': 'Close the evening planner',
            'time-night': 'Read by lamplight'
        },
        'Weather': {
            'weather-clear': 'Sunglasses in the sunshine',
            'weather-cloud': 'Spot a passing cloud',
            'weather-fog': 'Shine a light through fog',
            'weather-rain': 'Open an umbrella in the rain',
            'weather-snow': 'Keep warm in the snow',
            'weather-wind': 'Lean into the wind',
            'weather-hot': 'Shade his eyes in the heat',
            'weather-cold': 'Wrap up in a warm scarf',
            'weather-dust': 'Pull up a scarf against dust',
            'weather-drizzle': 'Open an umbrella in the drizzle',
            'weather-clearNight': 'Look up at the stars'
        },
        'Holidays': {
            'holiday-newYear': 'New Year bell',
            'holiday-copticChristmas': 'Coptic Christmas star',
            'holiday-copticChristmasGift': 'Coptic Christmas gift',
            'holiday-januaryRevolution': 'January 25 Cairo sketchbook',
            'holiday-mothersDay': 'Mother’s Day roses',
            'holiday-mothersDayCard': 'Mother’s Day, smell the roses',
            'holiday-earthDay': 'Earth Day seedling',
            'holiday-earthDayWater': 'Water the Earth Day seedling',
            'holiday-sinaiLiberation': 'Sinai Liberation Day flag',
            'holiday-copticEaster': 'Coptic Easter candle',
            'holiday-shamElNessim': 'Sham El-Nessim spring eggs',
            'holiday-shamElNessimKite': 'Fly a Sham El-Nessim kite',
            'holiday-labourDay': 'Labour Day building',
            'holiday-juneRevolution': 'June 30 flag',
            'holiday-egyptNational': 'Egyptian National Day flag',
            'holiday-halloween': 'Halloween candle',
            'holiday-ramadan': 'Raise the Ramadan lantern',
            'holiday-ramadanDates': 'Share Ramadan dates',
            'holiday-eidFitr': 'Eid al-Fitr kahk',
            'holiday-eidFitrEnvelope': 'Eid al-Fitr eidiya envelope',
            'holiday-eidAdha': 'Eid al-Adha gift',
            'holiday-hijriNewYear': 'Hijri New Year lantern',
            'holiday-mawlid': 'Mawlid al-Nabi sweets'
        }
    };

    for (const [id, {title, group}] of Object.entries({...window.AmrStories?.catalog,...window.AmrMoments?.catalog,...window.AmrContext?.catalog})) {
        (groups[group] ||= {})[id] = title;
    }
    const entries = new Map();
    for (const [group, scenes] of Object.entries(groups)) {
        for (const [id, label] of Object.entries(scenes)) entries.set(id, { id, label, group, tip:tips[id] });
    }
    for (const {id,title,group} of window.AmrPacks?.list || []) {
        entries.set(id,{id,label:title,group});
    }

    // Browsing the whole year can surface food from holidays outside Ramadan.
    // Recheck at playback too, in case the clock or preference has changed.
    const festiveFood = new Set(['holiday-eidFitr', 'holiday-ramadanSweets', 'holiday-mawlid', 'holiday-shamElNessim']);
    function preview(id) {
        const scenes = window.AmrScenes;
        if (!entries.has(id) || !scenes?.allowed(id) || (festiveFood.has(id) && scenes.fasting())) return;
        if (/^x\d{3}$/.test(id) && !window.AmrPacks?.allowed(id)) return;
        const scene = window.AmrArt?.preview?.(id);
        if (scene?.duration > 0 && scene.thumbnail) return scene;
    }
    function list() {
        const result = [];
        for (const entry of entries.values()) {
            const scene = preview(entry.id);
            if (scene) result.push({ ...entry, thumbnail: scene.thumbnail });
        }
        return result;
    }
    function duration(id) {
        return preview(id)?.duration ?? 0;
    }
    window.AmrGallery = Object.freeze({ list, duration });
})();
