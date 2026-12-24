/* Shared character state for the on-page figure, book stage and chat portrait. */
(() => {
    'use strict';
    if (window.AmrPose) return;

    const toolPoses = new Map();
    const toolGroups = {
        translator: ['translator', 'jargonbuilder', 'glossary', 'bilingual-compass'],
        roi: ['roi', 'dt_tracker', 'unbundle', 'hiddenspread', 'dumbpipecost', 'piicarry',
            'bioniceconomics', 'aivelocity', 'velvalue', 'capex',
            'vsfunding', 'ias38', 'flow', 'onyx', 'cloudbillshock', 'marginrisk'],
        board: ['board', 'boardroom', 'boardtriage', 'memo', 'kpi', 'stats'],
        team: ['squad', 'talent', 'talent-radar', 'tshape', 'skillmatrix', 'reskill', 'eagles', 'reversementor',
            'twoinbox', 'mmr', 'hirefire', 'conway', 'silobreaker', 'psysafety', 'cultural-debt', 'culture', 'blameidx'],
        security: ['compdef', 'shadowrisk', 'shadow', 'shields', 'guardrails', 'embedthreat',
            'factsaudit', 'factspentest', 'policyencoder', 'aikillswitch', 'detector', 'fintechimmune',
            'agilecompliance', 'esgchain', 'auditgame', 'regsim', 'risksim', 'govtightrope'],
        negotiation: ['roleplay', 'resistneg', 'vendor', 'vested', 'vendorpyramid', 'nbc', 'hipposim'],
        planning: ['roadmap12', 'scaleroadmap', 'threephaseroadmap', 'turnaround', 'fintechplan',
            'stratcompass', 'charter', 'safetyplan', 'threelevelai', 'bilingual90day'],
        book: ['feed', 'library', 'resources'],
        mysteryshop: ['mysteryshop', 'expgap'],
        spreadsheet: ['excel', 'excelfactory', 'excelfragility', 'escaperoom'],
        data: ['dataswamp', 'swampescape', 'datagov', 'dpcanvas', 'datamesh', 'dataslo', 'datacontract', 'lineage', 'singleview'],
        meeting: ['ticker', 'bingo'],
        lighthouse: ['lighthouse', 'goldilocks', 'lighthouseconsole', 'lighthousescale'],
        incident: ['andoncord', 'redscreen', 'clapforred'],
        branch: ['omar2015', 'phygital', 'gemba'],
        payments: ['national-rails', 'instantloanmvp', 'p2pready', 'selfdrive']
    };
    Object.entries(toolGroups).forEach(([pose, ids]) => ids.forEach(id => toolPoses.set(id, pose)));
    const families = {
        book: 'Explore the book with Amr.', academy: 'Choose a chapter to study.',
        radar: 'Choose a diagnostic to assess your organization.',
        forge: 'Choose a tool to build your plan.', sims: 'Choose a scenario to practise a decision.'
    };
    const tips = {
        book: 'Explore the reading.', academy: 'Work through the exercise.',
        radar: 'Review the findings.', forge: 'Work through the inputs.', sims: 'Compare your choices.',
        translator: 'Connect technical and business language.', roi: 'Compare costs and value.',
        board: 'Frame a decision for the board.', team: 'Explore the people side.',
        security: 'Review risks and safeguards.', negotiation: 'Consider the other side.',
        planning: 'Set your next steps.', mysteryshop: 'Compare the customer experience.',
        spreadsheet: 'Trace the work behind the cells.', data: 'Follow the path of your data.',
        meeting: 'Look at how meeting time is spent.', lighthouse: 'Decide what the pilot proves.',
        incident: 'Decide when to raise the alarm.', branch: 'See the journey from the branch.',
        payments: 'Follow the transaction.'
    };
    const reactions = {
        wave: 'Hello from Amr!',
        reading: 'Reading along with you.',
        cheer: 'A milestone worth celebrating!',
        'tool-input': 'Amr is following your inputs.',
        'tool-result': 'Your result is ready to review.'
    };

    function sectionPose(toolkit) {
        if (toolkit.showLanding) return null;
        if (toolkit.viewer?.active) return ['book', 'Reading along with you.'];
        if (toolkit.viewMode === 'academy') {
            return ['academy', toolkit.activeChapterId ? 'Studying chapter ' + toolkit.activeChapterId + ' with you.' : families.academy];
        }
        if (toolkit.viewMode !== 'tools') return null;
        const family = Object.hasOwn(families, toolkit.currentGroup) ? toolkit.currentGroup : 'forge';
        if (toolkit.currentTab === 'dashboard') return [family, families[family]];
        const subject = toolPoses.get(toolkit.currentTab) || family;
        const toolFrame = 'tool-' + toolkit.currentTab;
        const pose = window.AmrArt?.has(toolFrame) ? toolFrame : subject;
        const label = toolkit.currentTool?.label || window.TAB_LABELS?.[toolkit.currentTab];
        return [pose, label ? label + ' · ' + tips[subject] : tips[subject]];
    }

    function start() {
        const defaultCaption = 'Your book companion';
        let current = null;
        let observing = false;
        let weather;
        let holiday;
        let section;
        let transient;
        let quietUntil = 0;
        let lastInput, lastLive;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
        const mode = () => reduced?.matches ? 'quiet' : window.AmrLife?.mode || 'balanced';
        const covered = () => !!document.querySelector('dialog[open]');
        const editing = () => document.activeElement?.matches?.('input,textarea,select,[contenteditable=true],[role=slider]');
        let thinking = false;
        let timer;
        let clockTimer;
        let scenes = [];
        let sceneSignature = '';
        let previewIndex = 0;
        function updateScenes() {
            const next = window.AmrScenes?.choices(holiday, weather) || [{kind:'time', pose:'book', caption:defaultCaption}];
            const signature = JSON.stringify(next);
            if (signature === sceneSignature) return;
            sceneSignature = signature;
            scenes = next;
            previewIndex = 0;
            window.dispatchEvent(new Event('amr-scenes-change'));
        }

        function render(replay = false) {
            updateScenes();
            const sky = scenes.find(scene => scene.kind === 'weather');
            const day = scenes.find(scene => scene.kind === 'time');
            const celebration = scenes.find(scene => scene.kind === 'occasion');
            const notableWeather = sky && !['weather-clear','weather-cloud','weather-clearNight'].includes(sky.pose);
            const background = celebration || (notableWeather && sky) || day;
            const style = mode();
            const occasion = style === 'playful' && celebration?.caption.split(/[!·]/)[0].trim();
            const context = section && occasion ? [section[0], section[1] + ' · ' + occasion] : section;
            const resting = style === 'quiet' || style === 'professional' ? ['book', defaultCaption] :
                [background.pose, background.caption];
            const state = thinking && style !== 'quiet' ? ['thinking', 'Amr is thinking…'] :
                transient || context || resting;
            const [pose, text, activity] = state;
            if (current?.pose === pose && current.caption === text && current.activity === activity && !replay) return;
            current = Object.freeze({ pose, caption: text, activity });
            window.dispatchEvent(new CustomEvent('amr-pose-change', { detail: current }));
        }

        function refreshScenes() {
            // The local forecast stays current even when its picture must wait.
            // Never change an active form, reading or chat to announce the weather.
            if (mode() !== 'playful' && current && (covered() || editing() || transient || thinking || section)) {
                updateScenes();
                return;
            }
            render();
        }
        function clearTransient() {
            clearTimeout(timer);
            if (!transient) return;
            transient = null;
            render();
        }
        function endInteraction() {
            lastInput = lastLive = null;
            clearTransient();
        }
        function continuingInput(activity) {
            const now = Date.now();
            const status = ['invalid','calculating'].includes(activity?.phase) ? activity.phase : 'editing';
            const cue = activity?.inputCue;
            // A changed prop or control deserves a fresh gesture. The value,
            // slider position and ordinary typing phases never restart one.
            const gesture = [activity?.control, cue?.icon, cue?.action, cue?.side].join('/');
            const continuous = lastInput && lastInput.tool === activity?.tool && lastInput.status === status &&
                now - lastInput.time < (status === 'invalid' ? 3000 : 1400);
            if (continuous && (status !== 'editing' || lastInput.gesture === gesture || now - lastInput.shown < 500)) {
                lastInput.time = now;
                return true;
            }
            lastInput = {tool:activity?.tool, status, gesture, shown:now, time:now};
            return false;
        }
        function react(pose, message = reactions[pose], activity) {
            if (!Object.hasOwn(reactions, pose) || document.hidden || thinking || covered()) return;
            const style = mode();
            if (style === 'quiet' || (style !== 'playful' && ['cheer','wave'].includes(pose))) return;
            if (pose === 'cheer' && message === reactions.cheer &&
                (section?.[0].startsWith('tool-') || transient?.[0].startsWith('tool-') || Date.now() < quietUntil)) return;
            if (pose === 'tool-input') {
                // Any edit invalidates the last verdict, even with input animation off.
                if (style === 'professional') return clearTransient();
                if (style !== 'playful' && continuingInput(activity)) {
                    if (transient?.[0] === 'tool-result') clearTransient();
                    return;
                }
            }
            if (pose === 'tool-result') {
                const now = Date.now();
                const live = !!activity?.live;
                const updating = live && lastLive?.tool === activity.tool && now - lastLive.time < 2800;
                lastLive = live ? {tool:activity.tool, time:now} : null;
                if (activity?.repeated || activity?.historical || activity?.preview ||
                    activity?.kind === 'lookup' || activity?.kind === 'decision' ||
                    (style !== 'playful' && (updating || live && editing()))) return clearTransient();
                // A quiet lookup or an intermediate decision is still part of
                // the same edit, even after its separate save delay has elapsed.
                if (!live) lastInput = null;
            }
            const duration = pose === 'tool-result' ? (style === 'playful' ? 4800 : style === 'professional' ? 1400 : 2300)
                : pose === 'tool-input' && style !== 'playful' ? 1000 : 2200;
            const source = pose === 'tool-input' ? (activity?.phase === 'invalid' ? 'validation' : 'input') :
                pose === 'tool-result' ? 'result' : pose === 'thinking' ? 'direct' : 'attention';
            const vote = window.AmrBehavior?.decide(source,pose,duration);
            if (vote && !vote.allowed) return;
            if (source === 'result') window.AmrBehavior?.outcome(activity);
            const replay = !pose.startsWith('tool-') || transient?.[0] !== pose;
            transient = [pose, message, activity];
            clearTimeout(timer);
            render(replay);
            timer = setTimeout(clearTransient,vote?.duration ?? duration);
        }

        function refreshCalendar() {
            clearTimeout(clockTimer);
            const active = window.HolidayEngine?.previewId || window.HolidayEngine?.detectActive();
            holiday = active;
            if (!document.hidden) {
                clockTimer = setTimeout(refreshCalendar, 60000 - (Date.now() % 60000) + 100);
            }
            refreshScenes();
        }

        function observeApp() {
            const alpine = window.Alpine;
            if (!alpine?.effect || observing) return;
            observing = true;
            alpine.effect(() => {
                const store = alpine.store('weather');
                if (store && 'companionWeather' in store) {
                    weather = store.companionWeather;
                } else if (store) {
                    const { ready, observedAt, code, tempC, windKph, isDay, sunsetAt } = store;
                    weather = { ready, observedAt, code, tempC, windKph, isDay, sunsetAt, apparentC: store.apparentC, dust: store.aq?.dust };
                }
                refreshScenes();
            });
            const shell = document.querySelector('.app-shell');
            if (!shell) return;
            const toolkit = alpine.$data(shell);
            alpine.effect(() => {
                section = sectionPose(toolkit);
                quietUntil = 0;
                lastInput = lastLive = null;
                clearTimeout(timer);
                transient = null;
                render();
            });
        }

        function reset() {
            clearTimeout(timer);
            transient = lastInput = lastLive = null;
            render(true);
        }
        window.addEventListener('amr-mode-change', reset);
        reduced?.addEventListener?.('change', reset);
        window.addEventListener('amr-chat-loaded', endInteraction);
        window.addEventListener('amr-task-changing', endInteraction);
        document.addEventListener('click', event => {
            // Returning to the form ends the review, even before the next keystroke.
            if (event.target.closest?.('[aria-controls="app-options-panel"],.radar-report-nav button,.forge-view-switch [aria-controls$="-form"]'))
                endInteraction();
        },true);
        document.addEventListener('beforetoggle', event => {
            if (event.newState === 'open' && event.target.matches?.('dialog')) endInteraction();
        },true);
        document.addEventListener('close', event => {
            if (event.target.matches?.('dialog')) endInteraction();
        },true);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) endInteraction();
            refreshCalendar();
        });
        window.addEventListener('pageshow', refreshCalendar);
        window.addEventListener('popstate', refreshCalendar);
        window.addEventListener('amr-calendar-change', refreshCalendar);
        window.addEventListener('amr-seasonal-change', refreshCalendar);
        document.addEventListener('alpine:initialized', observeApp);
        window.AmrPose = Object.freeze({
            get current() { return current; },
            // Where the visitor is, also while a gesture or a result is showing.
            get section() { return section?.[0] || ''; },
            get scenes() { return scenes.slice(); },
            ambientScene() {
                const available = scenes.filter(scene => scene.kind !== 'invitation');
                return available[previewIndex++ % available.length];
            },
            react,
            setThinking(value) {
                thinking = Boolean(value);
                clearTimeout(timer);
                transient = null;
                render();
            }
        });
        refreshCalendar();
        observeApp();
        window.AmrToolActivity?.subscribe((pose, activity) => {
            if (activity?.repeated) quietUntil = Date.now() + 2200;
            if (pose) react(pose, pose === 'tool-input' ? '' : activity.comparison?.cue || activity.caption, activity);
            else if (transient?.[0].startsWith('tool-') ||
                (activity?.repeated && transient?.[0] === 'cheer' && transient[1] === reactions.cheer)) {
                clearTransient();
            }
        });
    }

    start();
})();
