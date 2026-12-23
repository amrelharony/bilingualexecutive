/* The six poses on each tool's own sheet are rest, reach, use, present,
   approve and inspect. Build a short performance around the real task, with
   no persistence, raw input text, form mutations or animation timers here. */
(() => {
    'use strict';
    // [gesture, prop detail, beat in ms, direction of a better headline]
    // Zero means a change is not intrinsically good or bad. For instance,
    // a higher CapEx share or a larger team is not necessarily preferable.
    const catalog = {
        fintechimmune:    ['guard',   'shield', 165, 1],
        expgap:           ['measure', 'tape',   175,-1],
        marginrisk:       ['balance', 'coin',   170,-1],
        dumbpipe:         ['listen',  'gear',   185,-1],
        batchgauge:       ['dial',    'clock',  160, 1],
        singleview:       ['scan',    'person', 185, 1],
        silodensity:      ['connect', 'link',   170,-1],
        excelfragility:   ['inspect', 'chart',  160,-1],
        esgchain:         ['trace',   'link',   175,-1],
        'cultural-debt':  ['sort',    'book',   180, 1],
        hippo:            ['move',    'person', 205,-1],
        watermelonscan:   ['open',    'search', 185, 1],
        blameidx:         ['trace',   'person', 180,-1],
        labaudit:         ['inspect', 'search', 165,-1],
        culture:          ['measure', 'chart',  175,-1],
        psysafety:        ['guard',   'person', 195, 1],
        empiricism:       ['compare', 'search', 160, 1],
        dodaudit:         ['stamp',   'check',  150, 1],
        zombiescrum:      ['mark',    'clock',  175,-1],
        waterscrumfall:   ['build',   'clock',  195,-1],
        featurefactory:   ['turn',    'gear',   175,-1],
        govgap:           ['measure', 'tape',   195,-1],
        govquadrant:      ['plot',    'flag',   150, 1],
        shadowrisk:       ['guard',   'search', 170,-1],
        cloudbillshock:   ['open',    'receipt',200,-1],
        shadow:           ['inspect', 'shield', 185,-1],
        datagov:          ['sort',    'folder', 190, 0],
        p2pready:         ['move',    'phone',  145, 1],
        maturity:         ['build',   'flag',   175, 1],
        zombieproj:       ['connect', 'gear',   165,-1],
        assessment:       ['mark',    'pencil', 140, 1],
        dt_tracker:       ['plot',    'chart',  170, 1],
        adaptation:       ['turn',    'flag',   180, 1],
        'bilingual-compass':['dial',  'flag',   175, 1],
        'talent-radar':   ['scan',    'person', 165, 1],
        tshape:           ['measure', 'person', 185, 1],
        talent:           ['scan',    'card',   150, 0],
        boardroom:        ['sort',    'person', 170, 1],
        resisttype:       ['press',   'gear',   180,-1],
        stratcompass:     ['trace',   'flag',   190, 0],
        agenticready:     ['mark',    'gear',   165, 1],
        factsaudit:       ['open',    'folder', 160, 1],
        factspentest:     ['inspect', 'shield', 190, 1],
        ailockin:         ['guard',   'link',   190,-1],
        invismap:         ['trace',   'search', 160, 1],
        superapp:         ['sort',    'phone',  155,-1],
        embedthreat:      ['inspect', 'card',   205,-1],
        detector:         ['scan',    'search', 160, 1],
        readiness:        ['lift',    'flag',   170, 1],
        boardtriage:      ['sort',    'folder', 145, 1],
        repairkit:        ['lift',    'gear',   180,-1],
        sprintcheck:      ['mark',    'flag',   165, 1],
        cognitive:        ['connect', 'lightbulb',170,-1],
        stats:            ['dial',    'chart',  150, 0],
        feed:             ['open',    'lightbulb',160,0],
        glossary:         ['scan',    'book',   170, 0],
        library:          ['sort',    'book',   150, 0],
        unbundle:         ['sort',    'card',   190,-1],
        fintechplan:      ['plot',    'flag',   190, 0],
        hiddenspread:     ['compare', 'coin',   185,-1],
        dumbpipecost:     ['turn',    'coin',   165, 1],
        piicarry:         ['guard',   'folder', 180,-1],
        excelfactory:     ['press',   'chart',  170,-1],
        legacy:           ['inspect', 'gear',   195,-1],
        geology:          ['scan',    'clock',  180,-1],
        greenlight:       ['lift',    'lightbulb',150,1],
        safetyplan:       ['guard',   'shield', 195, 1],
        agilecompliance:  ['connect', 'bridge', 180, 1],
        bioniceconomics:  ['balance', 'clock',  190, 1],
        aivelocity:       ['dial',    'clock',  135, 1],
        velvalue:         ['dial',    'chart',  185, 0],
        guardrails:       ['build',   'shield', 170, 1],
        canvas:           ['plot',    'pencil', 150, 1],
        dpcanvas:         ['build',   'card',   185, 1],
        datacontract:     ['mark',    'receipt',170, 0],
        datamesh:         ['connect', 'link',   150, 0],
        lineage:          ['trace',   'chart',  170, 1],
        dataslo:          ['dial',    'check',  165, 1],
        capex:            ['sort',    'ticket', 155, 0],
        vsfunding:        ['trace',   'coin',   195, 0],
        vsm:              ['trace',   'clock',  165,-1],
        ias38:            ['balance', 'receipt',195, 0],
        twoinbox:         ['sort',    'ticket', 175, 1],
        vendor:           ['open',    'receipt',190, 0],
        vendorpyramid:    ['build',   'person', 165, 0],
        vested:           ['connect', 'receipt',175, 0],
        goldilocks:       ['compare', 'card',   195, 1],
        bubblekit:        ['guard',   'gear',   175, 1],
        shields:          ['guard',   'coin',   190, 0],
        charter:          ['mark',    'receipt',190, 1],
        flow:             ['turn',    'clock',  160, 1],
        franchise:        ['open',    'coin',   180, 0],
        scaleroadmap:     ['open',    'flag',   190, 0],
        turnaround:       ['dial',    'flag',   165, 1],
        adr:              ['compare', 'book',   190, 0],
        kpi:              ['plot',    'chart',  160, 0],
        repair:           ['turn',    'gear',   165, 0],
        skillmatrix:      ['mark',    'person', 160, 1],
        reskill:          ['lift',    'lightbulb',175,0],
        jargonbuilder:    ['compare', 'card',   160, 1],
        claylayer:        ['open',    'person', 195,-1],
        nbc:              ['compare', 'card',   145, 0],
        eagles:           ['lift',    'flag',   205, 1],
        mmr:              ['sort',    'card',   155, 1],
        storyboard:       ['move',    'card',   175, 1],
        reversementor:    ['connect', 'person', 200, 1],
        memo:             ['sort',    'receipt',180, 1],
        policyencoder:    ['compare', 'check',  170, 0],
        threelevelai:     ['build',   'gear',   170, 0],
        aikillswitch:     ['press',   'shield', 155, 0],
        adaptflywheel:    ['dial',    'gear',   180, 1],
        flywheel:         ['turn',    'gear',   135, 1],
        threephaseroadmap:['trace',   'flag',   165, 1],
        'three-r':        ['turn',    'person', 170, 0],
        phygital:         ['press',   'phone',  150, 0],
        onyx:             ['move',    'coin',   165, 1],
        fintechattack:    ['move',    'flag',   185, 1],
        conway:           ['connect', 'person', 185, 0],
        escaperoom:       ['turn',    'clock',  145, 1],
        silobreaker:      ['open',    'bridge', 170, 1],
        strangler:        ['trace',   'gear',   175, 1],
        swampescape:      ['move',    'bridge', 200, 0],
        workingsoftware:  ['inspect', 'check',  165,-1],
        clapforred:       ['lift',    'card',   160, 0],
        redscreen:        ['scan',    'shield', 145, 0],
        bingo:            ['stamp',   'card',   145, 0],
        zombieroom:       ['open',    'clock',  185, 0],
        auditgame:        ['inspect', 'receipt',165, 0],
        regsim:           ['plot',    'shield', 165, 0],
        risksim:          ['balance', 'shield', 195, 0],
        govtightrope:     ['balance', 'scale',  180, 1],
        hirefire:         ['compare', 'person', 200, 0],
        bubblesim:        ['guard',   'person', 165, 1],
        lighthousescale:  ['compare', 'lightbulb',160,0],
        lighthouseconsole:['dial',    'lightbulb',150,1],
        gemba:            ['mark',    'search', 180, 1],
        hipposim:         ['move',    'person', 165, 0],
        resistneg:        ['connect', 'link',   195, 1],
        bilingual90day:   ['turn',    'clock',  190, 1],
        whatif:           ['move',    'flag',   175, 0],
        meridianday1:     ['scan',    'card',   175, 1],
        instantloanmvp:   ['press',   'phone',  165, 1],
        simulator:        ['turn',    'flag',   155, 1],
        future:           ['inspect', 'chart',  200, 1],
        aria:             ['dial',    'person', 175, 1],
        selfdrive:        ['turn',    'coin',   175, 1],
        bionicbank:       ['build',   'gear',   155, 1],
        superbuilder:     ['build',   'phone',  155, 0],
        translator:       ['compare', 'book',   155, 0],
        roi:              ['balance', 'coin',   150, 1],
        board:            ['plot',    'chart',  185, 0],
        squad:            ['move',    'person', 180, 0],
        compdef:          ['guard',   'shield', 180,-1],
        roleplay:         ['listen',  'folder', 190, 0],
        roadmap12:        ['trace',   'clock',  190, 0],
        mysteryshop:      ['compare', 'phone',  145,-1],
        excel:            ['mark',    'chart',  150,-1],
        dataswamp:        ['connect', 'chart',  170, 1],
        ticker:           ['dial',    'clock',  140,-1],
        lighthouse:       ['lift',    'lightbulb',185,1],
        andoncord:        ['press',   'flag',   135, 0],
        omar2015:         ['scan',    'receipt',165, 0],
        'national-rails': ['press',   'card',   155, 1]
    };

    // Keep comparisons within the same saved task and scale. A different mix
    // of simulation moves, thresholds, wording or score units has no sign.
    function compare(current, previous) {
        if (!current || !previous || previous.tool !== current.tool ||
            previous.taskKey !== current.taskKey) return 'first';
        if (current.fingerprint && current.fingerprint === previous.fingerprint) return 'same';
        if (current.kind === 'decision' || previous.kind === 'decision') return 'changed';
        const before = previous.metric, after = current.metric;
        if (current.tool==='national-rails' || current.tool==='workingsoftware') {
            // A simulation's ending outranks a single improving component.
            const tier={positive:2,neutral:1,caution:0};
            const change=tier[current.tone]-tier[previous.tone];
            if (change) return change>0 ? 'improved' : 'worse';
        }
        if (current.tool==='national-rails' || current.tool==='twoinbox') {
            const movement=window.AmrComparisons?.pairedChanges?.(previous,current);
            if (!movement || movement.tradeoff) return 'changed';
            const change=movement.first || movement.next;
            return change>0 ? 'improved' : change<0 ? 'worse' : 'changed';
        }
        if (current.tool==='roi' && comparable(before,after)) {
            if (after.value===0) return before.value>0?'worse':'changed';
            if (Math.abs(after.value)<.001 || Math.abs(before.value)<.001) {
                const delta=after.value-before.value;
                return delta>0 ? 'improved' : delta<0 ? 'worse' : 'changed';
            }
        }
        const sign = catalog[current.tool]?.[3];
        if (sign && comparable(before,after)) {
            // The comparison caption rounds to three fractional digits.
            const delta = (Math.round(after.value * 1000) - Math.round(before.value * 1000)) * sign;
            if (delta > 0 && !(previous.tone === 'positive' && current.tone === 'caution')) return 'improved';
            if (delta < 0 && !(previous.tone === 'caution' && current.tone === 'positive')) return 'worse';
        }
        if (previous.tone === 'positive' && current.tone === 'caution') return 'worse';
        if (previous.tone === 'caution' && current.tone === 'positive') return 'improved';
        return 'changed';
    }

    const unit = n => Math.max(0, Math.min(1, n));
    const nonnegative = n => Number.isFinite(n) && n >= 0;
    // Counts are animation beats (never a displayed total). Group large batches
    // so thousands of tickets or clicks do not create thousands of timers.
    function cue(icon, action, side = 'center', level = .5, count = 1) {
        return { icon, action, side, level:unit(level), count:Math.max(1, Math.min(5, Math.round(count))) };
    }
    // Read only fixed markup and coarse control states. Never copy a field's
    // contents, label, DOM node or exact slider position into a performance.
    function controlFor(target) {
        if (!target || target.disabled || target.getAttribute?.('aria-disabled') === 'true') return '';
        const attr = key => target.getAttribute?.(key);
        const operation = attr('data-amr-manipulate');
        if (['add','remove','reorder'].includes(operation)) return operation;
        if (target.matches?.('[data-sim-advance]')) return 'advance';
        const tag = target.tagName?.toLowerCase();
        const type = target.type;
        const role = attr('role');
        if (type === 'checkbox' || role === 'checkbox' || role === 'switch')
            return (type === 'checkbox' ? target.checked : attr('aria-checked') === 'true') ? 'toggle-on' : 'toggle-off';
        // Native checked is post-change. Button clicks reach the capture
        // listener before the toggle updates aria-pressed.
        if (tag === 'button' && target.dataset?.amrChoice != null && target.dataset.amrSingleChoice == null &&
            attr('aria-pressed') === 'true') return 'toggle-off';
        if (type === 'radio' || target.matches?.('[data-amr-choice],[data-sim-choice],[data-sim-option],[data-sim-record],[role=radio],button[aria-pressed],[role=button][aria-pressed]')) return 'choice';
        if (tag === 'select' || role === 'listbox' || role === 'combobox') return 'select';
        if (type === 'range' || role === 'slider') return 'slider';
        if (type === 'search' || role === 'searchbox') return 'search';
        if (type === 'number' || role === 'spinbutton') return 'number';
        if (['date','time','datetime-local','week','month'].includes(type)) return 'date';
        if (tag === 'textarea' || target.isContentEditable || role === 'textbox' ||
            tag === 'input' && (!type || ['text','email','url','tel'].includes(type))) return 'text';
        return '';
    }
    // Two columns of the same tool deserve visibly different attention.
    const pairs = {
        expgap:['tp.score','tp.benchmark'], flow:['step.work','step.wait'],
        vsm:['step.workTime','step.waitTime'], dataslo:['ds.target','ds.actual'],
        vested:['k.current','k.target'], aivelocity:['phase.currentHours','phase.aiAssistedHours'],
        twoinbox:['bizCandidate[','techCandidate['], skillmatrix:['inputs.bizSkills[','inputs.techSkills['],
        embedthreat:['t.bankSignal','t.compSignal'], fintechimmune:['c.threatLevel','c.capability'],
        sprintcheck:['$data.inputs.plannedPts','$data.inputs.completedPts']
    };
    // Where a slider stands between its ends, so his eyes can follow the thumb.
    function position(target) {
        const min = Number(target?.min || 0), max = Number(target?.max || 100);
        const at = (target?.valueAsNumber - min) / (max - min);
        return Number.isFinite(at) ? at : .5;
    }
    function inputCue(tool, target) {
        const id = target?.id || '';
        const attr = key => target?.getAttribute?.(key);
        const model = attr('x-model.number') || attr('x-model') || '';
        const control = controlFor(target);
        const icon = catalog[tool]?.[1] || 'card';
        if (tool === 'mysteryshop') {
            const side = attr('data-amr-side');
            const action = control === 'toggle-off' ? 'shift' : 'tap';
            if (id.startsWith('shop-own-') || side === 'own') return cue('phone',action,'right');
            if (id.startsWith('shop-rival-') || side === 'rival') return cue('phone',action,'left');
        }
        const column = pairs[tool]?.findIndex(prefix => model.startsWith(prefix));
        if (column >= 0) return cue(icon,'move',column ? 'right' : 'left');
        if (tool === 'capex') {
            if (id === 'forge-capex-cost') return cue('coin','pulse');
            if (id === 'forge-capex-sensitivity') return cue('scale','balance');
        }
        if (tool === 'roi') {
            if (/weeks|cycle/.test(id)) return cue('clock','pulse');
            if (/cost-avoided|revenue/.test(id)) return cue('coin','grow','right');
            if (/squad|software/.test(id)) return cue('coin','move','left');
        }
        if (control === 'slider') {
            const fraction = position(target);
            return cue(icon,'move',fraction < .34 ? 'left' : fraction > .66 ? 'right' : 'center');
        }
        if (control === 'search') return cue('search','move');
        if (control === 'text') return cue('pencil','tap');
        if (control === 'date') return cue('clock','tap');
        if (control === 'advance') return cue('book','shift','right');
        if (control === 'remove' || control === 'toggle-off') return cue(icon,'shift','left');
        if (control === 'add' || control === 'reorder' || control === 'select') return cue(icon,'shift','right');
        if (tool === 'ticker' && control === 'choice') return cue('clock','tap');
        if (control === 'choice' || control === 'toggle-on') return cue(icon,'tap');
        if (control === 'number') {
            if (/salary|spend|avgrate|cost|hourlyRate/.test(id || model)) return cue('coin','pulse');
            if (/frequency|weeks|duration|hoursWasted/.test(id || model)) return cue('clock','pulse');
            if (/attendees|teamSize/.test(id || model)) return cue('person','tap');
            if (model === 'd.score') return cue('chart','tap');
            return cue(icon,'tap');
        }
        return null;
    }

    function simulationIcon(measure, fallback) {
        const label = measure.label;
        if (measure.unit === '$' || measure.unit === '$M' || /budget|discount|profit|fee revenue/i.test(label)) return 'coin';
        if (/team|morale|customer|patience|trust|users|satisfaction|standing|political|credibility|stress/i.test(label)) return 'person';
        if (/safety|risk|health|damage|scrutiny|quality|resilience|stability|toxicity/i.test(label)) return 'shield';
        if (/day|speed|timeline|time|progress|quarter|level/i.test(label)) return 'clock';
        if (/technology|capabilities|coupling|transfers|readiness|technical|innovation/i.test(label)) return 'gear';
        return fallback;
    }
    function comparable(a,b) {
        return a && b && a.label === b.label && a.unit === b.unit &&
            Number.isFinite(a.value) && Number.isFinite(b.value);
    }

    // Build temporary cues from committed model data only. Do not keep an
    // Alpine scope, names, ticket text, raw monetary figures or typed values.
    function details(tool, state, current, previous, phase) {
        const metric = current?.metric;
        const outOf = metric?.unit?.match(/^\/(\d+)$/)?.[1];
        const max = metric?.unit === '%' ? 100 : Number(outOf);
        const prior = previous?.metric;
        const relative = comparable(metric,prior) && metric.value !== prior.value;
        const divisor = relative ? Math.max(max || 0, Math.abs(metric.value), Math.abs(prior.value)) : max;
        const signed = metric?.value < 0 || relative && prior.value < 0;
        const ratio = n => unit(signed ? .5 + .5 * n / divisor : n / divisor);
        const level = divisor && Number.isFinite(metric?.value) ? ratio(metric.value) : .5;
        const beforeLevel = relative ? ratio(prior.value) : .5;
        const scene = [];
        const consequences = [];
        const add = (pose, icon, action, side, strength, count, duration = 1.4) =>
            scene.push({pose, beat:cue(icon,action,side,strength,count), duration});
        switch (tool) {
            case 'mysteryshop': {
                const r = state?.result;
                if (!nonnegative(r?.ownScore) || !nonnegative(r?.rivalScore)) break;
                const high = Math.max(r.ownScore,r.rivalScore);
                if (!high) break;
                // The red phone in Amr's pointing frame is on the right.
                for (const [app, side, score] of [['own','right',r.ownScore], ['rival','left',r.rivalScore]]) {
                    const taps = Number(state[app]?.clicks);
                    const hasTaps = Number.isSafeInteger(taps) && taps > 0;
                    add(1,'phone','appear',side,score / high,1,.85);
                    add(2,'phone',hasTaps ? 'tap' : 'pulse',side,score / high,hasTaps ? taps : 1,
                        hasTaps ? 1.15 + Math.min(taps,5) * .39 : 1.4);
                }
                const gap = r.ownScore - r.rivalScore;
                add(gap > 0 && phase !== 'preview' ? 5 : 1, 'scale','balance',
                    gap > 0 ? 'right' : gap < 0 ? 'left' : 'center', Math.abs(gap) / high,1,2.1);
                if (phase === 'improved') add(2,'phone','shift','right',r.ownScore / high);
                break;
            }
            case 'roi': {
                const r = state?.results;
                if (!nonnegative(r?.totalInvestment) || !nonnegative(r?.annualValue)) break;
                const largest = Math.max(1,r.totalInvestment,r.annualValue);
                for (const [sum, side] of [[r.totalInvestment,'left'],[r.annualValue,'right']]) {
                    if (!sum) continue;
                    add(1,'coin','appear',side,sum / largest,1,.85);
                    add(2,'coin','grow',side,sum / largest,Math.ceil(5 * sum / largest),1.9);
                }
                // Use the calculator's verdict, including at fractional-cost
                // parity. What If previews only carry the two amounts.
                const raw = r.annualValue - r.totalInvestment;
                const net = r.netProfit1Year ?? (Math.abs(raw) <= Number.EPSILON * Math.max(r.annualValue,r.totalInvestment) ? 0 : raw);
                add(1,'scale','balance',net === 0 ? 'center' : net > 0 ? 'right' : 'left',Math.abs(net) / largest,1,2.0);
                if (r.totalInvestment && (nonnegative(r.paybackMonths) || r.paybackMonths === 'Never')) {
                    const months = r.paybackMonths;
                    const late = months !== 'Never' && (months > 12 || (months === 12 && net < 0));
                    add(2,'clock',months === 'Never' ? 'pulse' : 'grow',late ? 'right' : 'center',
                        months === 'Never' ? 0 : months / 12,1,2.5);
                }
                break;
            }
            case 'capex': {
                const s = state?.stats;
                if (!nonnegative(s?.totalValue) || !s.totalValue) break;
                const batch = state.analysis;
                if (!Array.isArray(batch) || !batch.length) break;
                // Animate actual classifications in order for a small run.
                // For a long list use the three summary stacks in the report.
                const batches = batch.length <= 5 ? batch.map(row => [row.type,1]) :
                    [['CapEx',s.capexValue / s.unitCost],['OpEx',s.opexValue / s.unitCost],['Review',s.reviewValue / s.unitCost]];
                add(1,'ticket','appear','center',1,batch.length);
                for (const [type, quantity] of batches) {
                    if (!nonnegative(quantity) || !quantity) continue;
                    if (type === 'Review') add(phase === 'preview' ? 2 : 5,'search','pulse','center',quantity / batch.length,1,1.9);
                    else if (type === 'CapEx' || type === 'OpEx') {
                        add(2,'ticket','shift',type === 'CapEx' ? 'left' : 'right',quantity / batch.length,quantity,1.5);
                    }
                }
                // The classification is provisional, so present the receipt without approval.
                add(3,'receipt','appear','center',1);
                break;
            }
            case 'expgap': {
                const gap = state?.result?.experienceGapIndex;
                if (!nonnegative(gap)) break;
                const before = previous?.metric;
                if (before && before.label === metric?.label && before.unit === metric.unit && nonnegative(before.value)) {
                    add(1,'tape','appear','left',before.value / 9);
                }
                add(2,'tape','grow','right',gap / 9,1,2.1);
                if (nonnegative(state.result.criticalCount) && state.result.criticalCount > 0) {
                    add(2,'search','pulse','right',gap / 9,state.result.criticalCount,1.6);
                }
                if (phase === 'improved' || (!gap && phase !== 'preview')) {
                    add(1,'bridge','appear','left',0);
                    add(3,'bridge','grow','right',1 - gap / 9,1,2.2);
                }
                break;
            }
        }
        // Simulation metrics can pull in different directions. Show the
        // trade-off with one cue per changed measure, without assigning an
        // overall win to a single move, or comparing two different stages.
        if ((current?.kind === 'decision' || current?.kind === 'simulation') && previous &&
            previous.taskKey === current.taskKey && previous.tool === tool && phase !== 'preview') {
            for (const change of current.measures || []) {
                const priorMeasure = previous.measures?.find(item => comparable(item,change));
                if (!priorMeasure || change.value === priorMeasure.value) continue;
                const divisor = Math.max(Math.abs(priorMeasure.value), Math.abs(change.value));
                const difference = change.value - priorMeasure.value;
                const icon = simulationIcon(change, catalog[tool]?.[1] || 'chart');
                consequences.push(cue(icon,'shift',difference > 0 ? 'right' : 'left',Math.abs(difference) / divisor));
                if (consequences.length >= 3) break;
            }
        }
        // A blank lookup invites another search. Displaying a book or page
        // turn would incorrectly suggest that a match was found.
        if (current?.kind === 'lookup' && metric && /entries/i.test(metric.label)) {
            if (metric.value === 0) {
                add(1,'search','appear','left',.25);
                add(2,'search','move','right',.75);
            } else if (metric.value > 0) {
                add(1,'search','appear','center',.5);
                add(2,catalog[tool][1],'shift','right',1,metric.value,2.2);
            }
        }
        return {level, beforeLevel, scene, consequences};
    }

    // [hand position, effect, side, multiple of this prop's beat].
    // The empty hand frames separate individual taps and lifts.
    const gestures = {
        guard:   [[1,'appear','left',1.1],[2,'grow','center',1.5],[1,'pulse','center',1.35]],
        listen:  [[1,'appear','right',.8],[2,'pulse','right',2.2],[1,null,null,1.5]],
        dial:    [[1,'appear','left',1.2],[2,'move','right',1.4],[1,'pulse','right',1.1]],
        scan:    [[1,'appear','left',1],[2,'move','center',1.25],[2,'shift','right',1.5]],
        connect: [[1,'appear','left',1],[2,'appear','right',1],[2,'grow','center',1.8]],
        inspect: [[1,'appear','right',1.2],[2,'grow','right',1.75],[2,'pulse','right',1.4]],
        trace:   [[1,'appear','left',1],[2,'move','center',1.5],[1,'move','right',1.4]],
        sort:    [[1,'appear','center',.8],[2,'shift','left',1.15],[1,null,null,.95],[2,'shift','right',1.4]],
        move:    [[1,'appear','left',1],[1,'move','center',1.3],[2,'shift','right',1.5]],
        open:    [[0,null,null,.85],[1,'appear','center',1.2],[2,'grow','center',1.95]],
        measure: [[1,'appear','left',1],[2,'grow','right',1.7],[1,'pulse','right',1.6]],
        compare: [[1,'appear','left',1.3],[2,'appear','right',1.4],[1,'balance','center',1.6]],
        stamp:   [[1,'appear','right',1.3],[2,'stamp','center',1.4],[1,null,null,1]],
        mark:    [[1,'appear','left',.95],[2,'tap','center',1.1],[1,null,null,.75],[2,'tap','right',1.3]],
        build:   [[1,'appear','left',1.1],[2,'shift','center',1.1],[2,'grow','center',1.7]],
        turn:    [[1,'appear','left',.95],[2,'shift','right',1.3],[1,'shift','left',1.3],[2,null,null,.8]],
        plot:    [[1,'appear','left',1.2],[2,'tap','left',1.1],[2,'move','right',1.7]],
        press:   [[1,'appear','center',1],[2,'tap','center',1.65],[1,null,null,1.2]],
        lift:    [[0,null,null,.9],[1,'appear','right',1.05],[2,'grow','right',1.45],[1,null,null,1.25]],
        balance: [[1,'appear','left',1.25],[2,'appear','right',1.35],[1,'balance','center',1.8]]
    };
    // Hand contacts and gaze run independently of the optional illustrated
    // effects. Balanced can use the actual prop without displaying a badge.
    const handling = {
        choice:'press', 'toggle-on':'press', 'toggle-off':'release', number:'press',
        text:'write', search:'scan', slider:'adjust', date:'turn', select:'turn',
        advance:'turn', add:'place', remove:'release', reorder:'sort'
    };
    function motionTrack(activity, phase, result, order, beats, finish, mode) {
        if (mode === 'quiet' || mode === 'professional') return order.map(() => null);
        const [gesture,icon] = catalog[activity.tool];
        const [,action,side] = gestures[gesture].find(([frame,a]) => frame === 2 && a);
        const {scene,consequences,level,beforeLevel} = activity.staging || {};
        const field = activity.inputCue;
        const outcome = scene?.find(step => step.beat.action === 'balance')?.beat ||
            scene?.find(step => step.pose === 2)?.beat || consequences?.[0];
        const reviewing = ['changed','improved','worse'].includes(phase);
        return order.map((frame,i) => {
            if (frame === 0 || finish && i === order.length - 1) return null;
            const presenting = frame === 3 || frame === 4;
            let contact = beats[i] || (result ? outcome : field) || cue(icon,action,side,level);
            let move = gesture;
            if (presenting) move = 'present';
            else if (phase === 'invalid' || phase === 'calculating') move = 'inspect';
            else if (result) {
                if (reviewing && i < 2 && mode !== 'playful' && !outcome) {
                    contact = cue(icon,'balance',i ? 'right' : 'left',i ? level : beforeLevel);
                }
                if (contact.action === 'balance') move = 'balance';
                else if (contact.icon === 'ticket') move = 'sort';
                else if (contact.icon === 'tape') move = 'measure';
                else if (contact.icon === 'phone') move = 'press';
                else if (contact.icon === 'search') move = 'inspect';
            } else {
                move = handling[activity.control] || gesture;
                if (field?.icon === 'phone' && move === 'write') move = 'press';
                if (field?.action === 'balance' || field?.icon === 'coin' && field.side !== 'center') move = 'balance';
                else if (field?.action === 'move' && field.side !== 'center' && move !== 'adjust') move = 'compare';
                if (phase === 'edit' && i === 0) move = 'inspect';
            }
            // Anticipate a contact, then relax the grip once it is complete.
            if (frame === 1 && !presenting && move !== 'inspect' && !reviewing)
                move = i === 0 || order[i - 1] === 0 ? 'reach' : 'settle';
            return {...contact,move};
        });
    }
    function compose(activity, pose, mode) {
        const [gesture, icon, tempo] = catalog[activity.tool];
        const result = pose === 'tool-result';
        const phase = activity.preview ? 'preview' : activity.repeated ? 'same' :
            activity.phase || (result ? 'result' : 'start');
        const level = activity.staging?.level ?? .5;
        const mixed = !!activity.comparison?.tradeoff;
        const preliminary = ['decision','lookup'].includes(activity.kind);
        const approval = result && !mixed && !preliminary && activity.tone === 'positive' &&
            ['first','improved','result'].includes(phase);
        const concern = phase === 'worse' || (activity.tone === 'caution' && phase!=='preview');
        const order = [], timing = [], beats = [];
        function put(frame, duration, beat = null) {
            order.push(frame);
            const pace=phase==='start' && !result && mode!=='quiet' ? .72 : 1;
            timing.push(Math.round(duration * tempo * pace));
            // A check mark is a verdict, even when a tool uses it as its ordinary icon.
            if (beat?.icon==='check' && !approval) beat={...beat,icon:concern?'search':'card',action:'appear'};
            if (beat?.action==='stamp' && !approval) beat={...beat,action:'appear'};
            if (beat?.icon==='chart' && beat.action==='grow' &&
                (!result || phase !== 'improved' || mixed || concern || preliminary))
                beat={...beat,action:'appear'};
            beats.push(beat);
        }
        const [,motion,side] = gestures[gesture].find(([frame,action]) => frame === 2 && action);
        const field = activity.inputCue || cue(icon,motion,side);
        function useProp() {
            let pending = result ? null : activity.inputCue;
            for (const [frame, action, side, duration] of gestures[gesture]) {
                if (activity.inputCue && !result) {
                    const contact = frame === 2 && action && pending;
                    put(frame, duration, contact || null);
                    if (contact) pending = null;
                } else put(frame, duration, action && cue(icon,action,side,level));
            }
        }
        if (mode === 'quiet' || mode === 'professional') {
            put(result && !concern ? 3 : 2,1);
        } else if (mode !== 'playful') {
            if (result) {
                const compare = ['changed','improved','worse'].includes(phase);
                put(compare || phase === 'preview' ? 1 : 2,2);
                if (compare) put(2,1.8);
                put(approval ? 4 : concern ? 2 : 3,2.2);
            } else if (phase === 'invalid') {
                put(2,2.3); put(1,1.65);
            } else if (phase === 'calculating' || activity.control === 'search') {
                put(1,1.4); put(2,2.8);
            } else if (['remove','toggle-off'].includes(activity.control)) {
                put(2,2); put(1,1.7); put(0,1);
            } else if (phase === 'edit') {
                put(2,1.25); put(1,1.05); put(2,2);
            } else {
                if (phase === 'start') put(0,1.1);
                const sustained = ['slider','text','reorder'].includes(activity.control);
                put(1,sustained ? 1.15 : 1.35);
                put(2,sustained ? 2.55 : 2.05);
                if (phase !== 'start' && ['choice','toggle-on','add','advance','select'].includes(activity.control)) put(1,1.15);
            }
        } else if (!result) {
            if (phase === 'invalid') {
                put(2,1.1);
                put(1,1.5,cue('search','pulse',field.side));
                put(2,1.2);
            } else if (phase === 'edit') {
                put(2,1.4,cue(field.icon,'shift',field.side,field.level));
                put(1,.8);
                put(2,1.75,field);
                put(1,1);
            } else if (phase === 'work') {
                put(1,1);
                put(2,1.45,field);
                put(1,.95);
                put(2,1.8);
            } else if (phase === 'calculating') {
                put(1,1.1,cue('gear','appear'));
                put(2,2.25,cue('clock','pulse'));
                put(1,1.3);
            } else {
                if (gestures[gesture][0][0] !== 0) put(0,.85);
                useProp();
                put(2,1.6);
            }
        } else if (phase === 'same') {
            // A small silent double-check, never a second celebration.
            put(1,1.45,cue('card','appear','left'));
            put(2,1.55,cue('card','appear','right'));
            put(activity.tone==='caution'?2:3,1.8);
        } else {
            if (phase === 'preview') put(1,1.45,cue('book','appear','center'));
            if (['improved','worse','changed'].includes(phase)) {
                // An improving result can still be a warning. Keep the two
                // readings, without the success-folder or rising-chart cue.
                const marker=mixed || (concern && phase==='improved')?'card':'folder';
                put(1,1.25,cue(marker,'appear','left',activity.staging?.beforeLevel));
                put(2,1.3,cue(marker,'appear','right',level));
            }
            if (activity.staging?.scene?.length) {
                for (const step of activity.staging.scene) put(step.pose,step.duration,step.beat);
            } else useProp();
            for (const beat of activity.staging?.consequences || []) put(2,1.65,beat);

            if (phase === 'improved' && !concern && !mixed && !preliminary) put(3,1.9,cue('chart','grow','right',level));
            if (concern) {
                put(1,2,cue('search','appear','right',level));
            } else if (approval) {
                put(3,1.5,cue('check','stamp','center'));
                put(4,2.2,cue('star','grow','left'));
            } else if (phase === 'preview') put(2,1.25,cue('book','shift','left'));
            put(approval ? 4 : concern ? 2 : 3,2);
        }
        // Let the result settle before returning to the workspace pose.
        const total = timing.reduce((sum, ms) => sum + ms, 0);
        // Even a detailed replay settles before the next action.
        const max = result ? 3500 : mode === 'balanced' ? 960 : 1100;
        if (total > max) for (let i = 0; i < timing.length; i++) timing[i] = Math.round(timing[i] * max / total);
        // Use a shared attentive portrait for the final warning (and the still).
        // The preceding action keeps the tool-specific prop in hand.
        const finish = result && concern ? 'expression@1' : null;
        const motions = motionTrack(activity,phase,result,order,beats,finish,mode);
        return {order, timing, beats, motions, phase, finish, still:order.length - 1, loop:-1};
    }
    // A fresh activity restarts the sequence. Repaints from movement, tool
    // typing bursts or geometry changes retain the same immutable track.
    const cache = new WeakMap();
    function plan(activity, pose) {
        if (!activity || !Object.hasOwn(catalog,activity.tool) || (pose !== 'tool-input' && pose !== 'tool-result')) return null;
        const mode = window.AmrLife?.mode || 'balanced';
        const prior = cache.get(activity);
        if (prior?.pose === pose && prior.mode === mode) return prior.track;
        const track = compose(activity,pose,mode);
        cache.set(activity, {mode,pose,track});
        return track;
    }
    window.AmrToolChoreography = Object.freeze({
        tools:Object.freeze(Object.keys(catalog)), compare, details, controlFor, inputCue, position, plan
    });
})();
