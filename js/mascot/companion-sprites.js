/* The launcher, chat and Book home follow the current route, Cairo weather and calendar. */
(() => {
    'use strict';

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
    const holidays = {
        ramadan: ['lantern', 'Ramadan Kareem'],
        hijriNewYear: ['lantern', 'Happy Hijri New Year'],
        mawlid: ['lantern', 'Mawlid al-Nabi'],
        eidFitr: ['celebrate', 'Eid al-Fitr Mubarak'],
        eidAdha: ['celebrate', 'Eid al-Adha Mubarak'],
        newYear: ['celebrate', 'Happy New Year'],
        copticChristmas: ['celebrate', 'Merry Coptic Christmas'],
        copticEaster: ['celebrate', 'Happy Coptic Easter'],
        shamElNessim: ['celebrate', 'Happy Sham El-Nessim'],
        egyptNational: ['celebrate', 'Egyptian National Day'],
        labourDay: ['celebrate', 'Labour Day in Egypt'],
        sinaiLiberation: ['celebrate', 'Sinai Liberation Day'],
        juneRevolution: ['celebrate', 'June 30 Revolution Day'],
        januaryRevolution: ['celebrate', 'January 25 Revolution Day'],
        mothersDay: ['celebrate', 'Happy Mother’s Day'],
        earthDay: ['celebrate', 'Happy Earth Day'],
        halloween: ['celebrate', 'Happy Halloween']
    };
    const reactions = {
        wave: 'Hello from Amr!',
        reading: 'Reading along with you.',
        cheer: 'A milestone worth celebrating!',
        'tool-input': 'Amr is following your inputs.',
        'tool-result': 'Your result is ready to review.'
    };

    function cairoNight() {
        const hour = Number(new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23'
        }).format(new Date()));
        return hour < 6 || hour >= 19;
    }

    function weatherPose(weather, fallbackText) {
        const temperature = weather?.ready && Number.isFinite(weather.tempC) ? weather.tempC : null;
        const suffix = temperature === null ? '' : ' · ' + temperature + '°C';
        const inCairo = (pose, condition) => [pose, condition + ' in Cairo' + suffix];
        if (weather?.ready) {
            const code = weather.code;
            if (code >= 95 && code <= 99) return inCairo('rain', 'Storms');
            if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return inCairo('rain', 'Rain');
            if ((code >= 71 && code <= 77) || code === 85 || code === 86) return inCairo('cold', 'Snow');
            if (weather.windKph >= 30) return inCairo('wind', 'Windy weather');
            if (temperature !== null && temperature <= 12) return inCairo('cold', 'Cool weather');
            if (weather.isDay === 0 || weather.isDay === false) return inCairo('night', 'Nighttime');
            if (code === 45 || code === 48) return inCairo('idle', 'Fog');
            if (code === 0 || code === 1) return inCairo('sunny', code === 0 ? 'Clear skies' : 'Mostly clear skies');
            if (code === 2 || code === 3) return inCairo('idle', 'Clouds');
        }
        return cairoNight() ? ['night', 'Nighttime in Cairo'] : ['idle', fallbackText];
    }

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

    function mount({ launcher, avatar, panelAvatar, caption }) {
        const originalCaption = caption.textContent;
        const hosts = [avatar, panelAvatar];
        const fallback = hosts.map(host => Array.from(host.childNodes));
        const sprites = hosts.map(() => {
            const sprite = document.createElement('span');
            sprite.className = 'amr-sprite';
            sprite.setAttribute('aria-hidden', 'true');
            return sprite;
        });
        const events = new AbortController();
        const listen = (target, name, handler) => target.addEventListener(name, handler, { signal: events.signal });
        const effects = [];
        let weather;
        let holiday;
        let section;
        let transient;
        let thinking = false;
        let timer;
        let hourly;

        function render(replay = false) {
            const occasion = holidays[holiday];
            const context = section && occasion ? [section[0], section[1] + ' · ' + occasion[1]] : section;
            let state = thinking ? ['thinking', 'Amr is thinking…'] : transient || context || occasion;
            if (!state) {
                state = weatherPose(weather, originalCaption);
                if (state[0] === 'idle' && state[1] === originalCaption) state[0] = 'book';
            }
            const [pose, text] = state;
            sprites.forEach((sprite, i) => {
                if (sprite.dataset.pose === pose && replay && transient && !thinking) {
                    sprite.getAnimations?.().forEach(animation => { animation.currentTime = 0; });
                }
                window.AmrArt?.paint(sprite, pose, () => {
                    if (sprite.parentNode !== hosts[i]) hosts[i].replaceChildren(sprite);
                });
                sprite.classList.toggle('amr-paused', document.hidden);
            });
            if (caption.textContent !== text) caption.textContent = text;
            if (launcher.dataset.amrPose !== pose || launcher.dataset.amrCaption !== text) {
                launcher.dataset.amrPose = pose;
                launcher.dataset.amrCaption = text;
                window.dispatchEvent(new CustomEvent('amr-pose-change', { detail: { pose, caption: text } }));
            }
        }

        function react(pose, message = reactions[pose]) {
            if (!Object.hasOwn(reactions, pose) || document.hidden || thinking) return;
            if (pose === 'cheer' && transient?.[0] === 'tool-result') return;
            const replay = !pose.startsWith('tool-') || transient?.[0] !== pose;
            transient = [pose, message];
            clearTimeout(timer);
            render(replay);
            timer = setTimeout(() => { transient = null; render(); }, 2200);
        }

        function refreshCalendar() {
            clearTimeout(hourly);
            holiday = window.HolidayEngine?.detectActive();
            if (!document.hidden) {
                hourly = setTimeout(refreshCalendar, 3600000 - (Date.now() % 3600000) + 100);
            }
            render();
        }

        function observeApp() {
            const alpine = window.Alpine;
            if (!alpine?.effect || effects.length) return;
            effects.push(alpine.effect(() => {
                const store = alpine.store('weather');
                if (store) {
                    const { ready, code, tempC, windKph, isDay } = store;
                    weather = { ready, code, tempC, windKph, isDay };
                }
                render();
            }));
            const shell = document.querySelector('.app-shell');
            if (!shell) return;
            const toolkit = alpine.$data(shell);
            effects.push(alpine.effect(() => {
                section = sectionPose(toolkit);
                clearTimeout(timer);
                transient = null;
                render();
            }));
        }

        listen(launcher, 'pointerenter', event => {
            if (event.pointerType === 'mouse' || event.pointerType === 'pen') react('wave');
        });
        listen(launcher, 'focus', () => { if (launcher.matches(':focus-visible')) react('wave'); });
        listen(panelAvatar, 'click', () => react('wave'));
        listen(document, 'visibilitychange', () => {
            if (document.hidden) { clearTimeout(timer); transient = null; }
            refreshCalendar();
        });
        listen(window, 'pageshow', refreshCalendar);
        listen(window, 'popstate', refreshCalendar);
        listen(document, 'alpine:initialized', observeApp);
        refreshCalendar();
        observeApp();
        const stopToolActivity = window.AmrToolActivity?.subscribe(pose => {
            if (pose) react(pose);
            else if (transient?.[0].startsWith('tool-')) {
                clearTimeout(timer);
                transient = null;
                render();
            }
        });

        return {
            react,
            setThinking(value) {
                thinking = Boolean(value);
                clearTimeout(timer);
                transient = null;
                render();
            },
            destroy() {
                stopToolActivity?.();
                sprites.forEach(sprite => window.AmrArt?.cancel(sprite));
                events.abort();
                clearTimeout(timer);
                clearTimeout(hourly);
                effects.forEach(effect => window.Alpine.release(effect));
                hosts.forEach((host, i) => host.replaceChildren(...fallback[i]));
                caption.textContent = originalCaption;
                delete launcher.dataset.amrPose;
                delete launcher.dataset.amrCaption;
            }
        };
    }

    window.CompanionSprites = { mount };
})();
