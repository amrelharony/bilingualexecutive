/* Private, deterministic coaching. Only saved receipts, published book content
   and the reader's local settings are used here. No draft values or chat log. */
(() => {
    'use strict';
    const profileKey = 'amr-coach-v1';
    const storage = window.safeStorage;
    const app = () => {
        const shell = document.querySelector('.app-shell');
        return shell && window.Alpine?.$data(shell);
    };
    const dateText = stamp => new Date(stamp).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    function localDay(offset = 0) {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    }
    const validDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day));
    const dayText = day => dateText(day + 'T12:00:00');
    const short = (s, max = 180) => typeof s === 'string' ? s.trim().replace(/\s+/g,' ').slice(0,max) : '';
    const pick = (value, options) => options.includes(value) ? value : options[0];
    const audience = ['both','business','technology'];
    const depth = ['standard','brief','detailed'];
    function profile(data) {
        return {
            perspective:pick(data?.perspective, audience),
            depth:pick(data?.depth, depth),
            useStudy:data?.useStudy !== false,
            goal:short(data?.goal),
            commitments:(Array.isArray(data?.commitments) ? data.commitments : [])
                .filter(item => short(item?.text) && validDay(item.due)).slice(0,30)
                .map(item => ({text:short(item.text), due:item.due, done:validDay(item.done) ? item.done : ''}))
        };
    }
    let session;
    const read = () => profile(session || storage?.getJSON(profileKey));
    const changed = () => window.dispatchEvent(new Event('amr-coach-change'));
    function save(patch) {
        const updated = profile({...read(), ...patch});
        const durable = storage?.setJSON(profileKey,updated);
        session = durable ? null : updated;
        changed();
        return !!durable;
    }
    // Called only by the paired transfer after the receiver confirms the preview.
    // Never trust keys or types from a remote profile, even on a paired device.
    function validProfile(data) {
        const validDate = s => validDay(s) && new Date(s).toISOString().slice(0,10)===s;
        return !!data && audience.includes(data.perspective) && depth.includes(data.depth) &&
            typeof data.useStudy==='boolean' && typeof data.goal==='string' && data.goal.length<=180 &&
            Array.isArray(data.commitments) && data.commitments.length<=30 &&
            data.commitments.every(item=>!!short(item?.text) && item.text.length<=180 && validDate(item.due) &&
                (item.done==='' || validDate(item.done)));
    }
    function importProfile(data) {
        if (!validProfile(data)) return false;
        const updated=profile(data);
        if (!storage?.setJSON(profileKey,updated)) return false;
        session=null;
        changed();
        if (dialog?.open) render(section,true);
        return true;
    }
    function preferences() {
        const {depth, perspective} = read();
        return {depth, perspective};
    }
    function setPreferences(patch) {
        return save({...preferences(), ...Object.fromEntries(['depth','perspective']
            .filter(key => patch?.[key]).map(key => [key,patch[key]]))});
    }
    const style = () => window.AmrLife?.mode || 'balanced';
    function setStyle(mode) {
        const control = document.getElementById('amr-style');
        if (!control) return;
        control.value = mode;
        control.dispatchEvent(new Event('change'));
    }
    function progress(prefs) {
        if (!prefs.useStudy) return {chapters:[], frequent:[]};
        const chapters = (app()?.metroMap || []).flatMap(p => p.chapters)
            .filter(c => c.status === 'completed').map(c => c.id);
        const frequent = Object.entries(window.Alpine?.store?.('gamification')?.tools || {})
            .filter(([,row]) => Number.isSafeInteger(row?.uses) && row.uses > 1)
            .map(([tool,row]) => ({tool,uses:row.uses})).sort((a,b) => b.uses - a.uses).slice(0,5);
        return {chapters, frequent};
    }

    // Chapter themes supply the questions for a review, never a score or a
    // threshold. Each tool owns the interpretation of its own measurements.
    const tracks = [
        [1,'customer experience',/customer|friction|onboard|fintech|journey|conversion|experience gap/,
            'fintechimmune compdef expgap marginrisk dumbpipe mysteryshop unbundle fintechplan hiddenspread dumbpipecost omar2015 fintechattack',
            'Which customer step costs the most completions?',
            'Trace one attempt from first tap to confirmation. Where does it stall?',
            'Compare the same task, device and customer segment before and after one change.',
            ['mysteryshop','Count the steps on your journey and a comparable rival journey.'],
            ['expgap','Test whether the wider experience assessment agrees with the walkthrough.'],
            ['flow','Separate work time from time spent waiting.']],
        [2,'data quality',/data quality|spreadsheet|excel|legacy|data product|lineage|data sla/,
            'dataswamp batchgauge singleview silodensity excelfragility esgchain datagov piicarry excel excelfactory legacy geology canvas dpcanvas datacontract datamesh lineage dataslo conway escaperoom silobreaker strangler swampescape',
            'Which decision or customer promise depends on this data?',
            'Trace one field back to the source, its owner and its last successful update.',
            'Agree a freshness or accuracy target with the team that uses the data.',
            ['dataswamp','Check how much effort goes into making one dataset usable.'],
            ['datacontract','Specify who owns each field and how to check it.'],
            ['dataslo','Check whether the service meets the agreed targets.']],
        [3,'team culture',/culture|safety|hippo|resistance|blame|bad news|trust|speak up/,
            'cultural-debt hippo watermelonscan blameidx labaudit culture psysafety greenlight safetyplan andoncord workingsoftware clapforred redscreen bingo resisttype claylayer',
            'Which recent decision would have changed if bad news had surfaced earlier?',
            'Trace the last blocked change. When did the team first see the risk and when did it escalate?',
            'Review that delay with the team, then try one safer way to raise a concern.',
            ['cultural-debt','Use a recent decision to test how easily people can disagree.'],
            ['psysafety','Check whether people feel safe raising a concern.'],
            ['watermelonscan','Compare status reports with what the team saw.'],
            ['greenlight','Design a routine to surface risks earlier.']],
        [4,'delivery',/flow|delivery|agile|sprint|backlog|cycle time|lead time|velocity|handoff/,
            'empiricism dodaudit zombiescrum waterscrumfall featurefactory govgap sprintcheck cognitive squad bioniceconomics aivelocity velvalue ticker flow zombieroom',
            'Which customer outcome should change if delivery improves?',
            'Time one change from request to release. Separate queue time, build time and rework.',
            'Remove one delay and check completion time and quality together.',
            ['flow','Measure time waiting versus time doing work.'],
            ['vsm','Find the handoff with the longest wait.'],
            ['velvalue','Compare delivery speed with a customer outcome.']],
        [5,'oversight and cost',/risk|guardrail|compliance|control|cloud|finops|capex|costs?|regulat/,
            'govquadrant shadowrisk cloudbillshock shadow agilecompliance guardrails capex policyencoder auditgame regsim risksim govtightrope national-rails',
            'What exposure or expense does this control address, and who owns it?',
            'Walk one real request through the checks and list the evidence each step produces.',
            'Measure review time alongside the exceptions caught by the check.',
            ['govquadrant','Compare oversight with the time it takes to make a decision.'],
            ['guardrails','Test a repeatable check against a manual approval.'],
            ['agilecompliance','Look for a gap in the evidence behind the controls.']],
        [6,'product ownership',/funding|ownership|product|vendor|outsource|supplier/,
            'p2pready vsfunding vsm ias38 twoinbox vendor vendorpyramid vested hirefire',
            'Who is accountable for the outcome after the initial budget runs out?',
            'Check the handoff between delivery and support. Who can change and operate the service?',
            'Name one owner and agree the outcome they will review after release.',
            ['p2pready','Check who funds the work and who owns it after launch.'],
            ['twoinbox','Compare the measures used by business and engineering leads.'],
            ['kpi','Write one measurable outcome both leads can own.']],
        [7,'pilot evidence',/pilot|roi|payback|return|scale|transformation|roadmap|adoption|leader/,
            'maturity zombieproj assessment dt_tracker adaptation readiness repairkit goldilocks bubblekit shields charter roadmap12 lighthouse roi franchise scaleroadmap turnaround adr kpi repair bubblesim lighthousescale lighthouseconsole',
            'What would justify funding the next stage? Name one measurable customer benefit.',
            'What is the smallest reversible test, and which dependency could block it?',
            'Agree a success threshold and a stopping condition before expanding the pilot.',
            ['goldilocks','Check if the candidate is small enough for a pilot.'],
            ['roi','Estimate the first-year return and payback under explicit assumptions.'],
            ['charter','Record an owner, a target and a review date.']],
        [8,'executive communication',/board|communication|memo|pitch|skill|executive|jargon|talent/,
            'bilingual-compass talent-radar tshape talent boardroom stratcompass boardtriage stats skillmatrix reskill jargonbuilder nbc eagles mmr storyboard reversementor memo feed glossary translator board library gemba hipposim resistneg bilingual90day roleplay whatif',
            'What decision do you want from the room? State the impact on customers or cost.',
            'Name one technical constraint and show what would change if it were removed.',
            'Put the decision, the trade-off and one measurable outcome in the same sentence.',
            ['translator','Find a business explanation for one technical constraint.'],
            ['memo','Check whether your memo makes the decision clear.'],
            ['board','Prepare one board question and the evidence to answer it.']],
        [9,'case study',/meridian|loan|case study/,
            'meridianday1 instantloanmvp simulator',
            'Which borrower outcome should improve first in this scenario?',
            'Identify one dependency on the lending path and test a smaller change.',
            'Replay one decision and compare the customer outcome and constraints.',
            ['mysteryshop','Measure how many steps a borrower must complete.'],
            ['charter','Describe the smallest lending pilot worth testing.'],
            ['roi','Test whether the pilot assumptions support a rollout.']],
        [10,'adaptation and AI',/\bai\b|automation|agentic|model|adapt|lock.in/,
            'agenticready factsaudit factspentest ailockin invismap superapp embedthreat detector threelevelai aikillswitch adaptflywheel flywheel threephaseroadmap three-r phygital onyx future aria selfdrive bionicbank superbuilder',
            'What decision should stay with a person, and who takes responsibility for mistakes?',
            'Test a failure case. Can the team detect it, stop the workflow and restore service?',
            'Agree an observable stop condition and an escalation owner before increasing autonomy.',
            ['agenticready','Check readiness to delegate a decision.'],
            ['factsaudit','Review the safeguards for the proposed use case.'],
            ['aikillswitch','Define when the system should stop and alert a person.']]
    ].map(([chapter,name,match,tools,business,technology,together,...steps]) =>
        ({chapter,name,match,tools:tools.split(' '),business,technology,together,steps}));
    const trackByTool = new Map(tracks.flatMap(t => t.tools.map(id => [id,t])));
    const byWords = query => tracks.find(track => track.match.test(query.toLowerCase()));
    const labels = {
        mysteryshop:'Mystery-Shop Test', expgap:'Experience Gap', 'cultural-debt':'Cultural Debt Audit',
        culture:'Debt Monitor', flow:'Flow Efficiency', roi:'Pilot ROI', capex:'FinOps Audit', vsm:'Value Stream',
        watermelonscan:'Watermelon Scan', greenlight:'Green Light Kit', velvalue:'Velocity Value',
        goldilocks:'Goldilocks Gate', charter:'Charter Builder', memo:'Six-Page Memo', kpi:'Outcome Gen'
    };
    // Index once per book instance. Lists can contain many tasks per tool.
    let registry, index;
    function catalog() {
        const source = app()?.tools;
        if (!index || source !== registry) {
            registry = source;
            index = new Map(Object.values(source || {}).flat().map(t => [t.id,t]));
        }
        return index;
    }
    const label = id => catalog().get(id)?.label || labels[id] || id;
    function needsAccess(id) {
        const book = app();
        return !book?.isVipMode && Boolean(catalog().get(id)?.vip || book?.tools?.sims?.some(t => t.id === id));
    }
    const localRecords = () => (window.AmrResultMemory?.all() || []).filter(r => trackByTool.has(r.snapshot.tool))
        .sort((a,b) => b.savedAt - a.savedAt);
    const headline = r => label(r.snapshot.tool) + ' · ' + short(r.snapshot.caption);
    function recentByTool(records) {
        const latest = new Map();
        for (const r of records) {
            if (!latest.has(r.snapshot.tool)) latest.set(r.snapshot.tool,r);
        }
        return latest;
    }
    function challenge(record) {
        return record?.snapshot.tone === 'caution' && record.snapshot.kind === 'result';
    }
    function recurring(record) {
        return challenge(record) && (record.repeated || record.trend?.at?.(-1)?.tone === 'caution');
    }

    // Pair specific judgments. A positive rating in a random tool cannot
    // contradict another score. Discard previews, simulation moves and lookups.
    const pairs = [
        ['expgap mysteryshop','cultural-debt culture watermelonscan','Do teams hear about the customer’s delay?',
            'Check whether one extra step was reported and how long the response took.'],
        ['expgap mysteryshop','roi','Does the pilot address the friction?',
            'Check completion on the same journey, then revisit the adoption assumption behind the return.'],
        ['expgap mysteryshop','flow vsm','Where does the delay occur?',
            'Time the customer journey and the internal handoffs separately for the same case.'],
        ['expgap','mysteryshop','Is the gap visible in a single journey?',
            'Repeat the walkthrough for the same channel and customer segment.'],
        ['cultural-debt culture psysafety','greenlight watermelonscan','Can the team trust its status reports?',
            'Compare the date a risk was raised with the first report that showed it.'],
        ['sprintcheck dodaudit empiricism','featurefactory waterscrumfall flow','Is work reaching customers?',
            'Trace one finished item to release and check how many people actually used it.'],
        ['dataswamp lineage','dataslo datagov','Do checks reflect data quality?',
            'Follow one field from its source to a customer decision and compare it with the stated service target.'],
        ['agenticready','factsaudit factspentest detector','Is the team ready for this use case?',
            'Match each readiness claim to evidence from a failure test on the same model.'],
        ['roi','goldilocks lighthouse charter','Is the pilot ready to scale?',
            'Check one dependency behind the projected benefit against the pilot’s readiness evidence.'],
        ['roi','dt_tracker','Do the horizons tell the same story?',
            'Reconcile one-year and two-year assumptions before comparing returns.'],
        ['flow','waterscrumfall vsm','Are approval delays included in the timeline?',
            'Start both clocks at the same request and end at release. Check whether waiting outside a sprint is missing.'],
        ['velvalue sprintcheck','flow govgap','Does sprint progress translate into time saved?',
            'Check the timestamp of the last customer release alongside the sprint report.'],
        ['excelfragility','excel excelfactory','Which spreadsheet is most expensive to operate?',
            'Compare maintenance time and the cost of errors on that sheet over one year.'],
        ['lineage dpcanvas','batchgauge dataswamp','Could faster data still be unreliable?',
            'Check that the most time-sensitive field has an owner and an agreed source.'],
        ['agenticready','ailockin','Could a vendor change interrupt the automation?',
            'Repeat the same case using the alternate provider before increasing automation.'],
        ['aivelocity','bioniceconomics','Do time savings cover additional costs?',
            'Check how many engineers actually use the tools and where they spend the recovered hours.'],
        ['bilingual-compass skillmatrix','twoinbox talent-radar','Does the role match the work?',
            'Compare the responsibilities assigned to the person with one real decision they make.'],
        ['goldilocks','charter bubblekit','Are limits in place for the pilot?',
            'Check that the pilot owner can identify the first stopping condition.'],
        ['agilecompliance','dodaudit govgap','Is a required check missing from the release process?',
            'Choose one obligation and follow it to the evidence attached to a release.'],
        ['stratcompass','vsfunding','Is the funding plan consistent with the work selected?',
            'Verify which teams retain funding across periods and compare their work with the stated priorities.']
    ];
    function numericalChecks(latest) {
        const candidates=[];
        const check=(left,right,units,inspect,question,test)=>{
            const evidence=[latest.get(left),latest.get(right)];
            if (!evidence.every((r,i)=>r?.snapshot?.kind==='result' && !r.preview && !r.snapshot.preview &&
                r.snapshot.metric?.unit===units[i] && Number.isFinite(r.snapshot.metric.value))) return;
            const comparison=inspect(...evidence.map(r=>r.snapshot.metric.value));
            if (comparison) candidates.push({mixed:true,question,evidence,test:comparison+' '+test});
        };
        const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
        check('roi','dt_tracker',['%','%'],(a,b)=>Math.sign(a)*Math.sign(b)<0 &&
            'Year one is '+fmt(a)+'% and the two-year result is '+fmt(b)+'%.',
            'When does the investment turn around?',
            'Verify adoption timing, upfront costs and the definition of return before deciding whether the difference makes sense.');
        check('flow','waterscrumfall',['%','%'],(a,b)=>Math.abs(100-a-b)>1 &&
            'Flow implies '+fmt(100-a)+'% waiting, versus '+fmt(b)+'% lost to gates. The gap is '+fmt(Math.abs(100-a-b))+' percentage points.',
            'Do both clocks include the same delays?',
            'If these describe one process, check approval dates and other queue time. Otherwise, keep the timelines separate.');
        check('mysteryshop','expgap',['×',''],(a,b)=>a>1 && b===0 &&
            'The journey costs '+fmt(a)+'× the rival’s friction, while the broader assessment shows no measured gap.',
            'Is this customer journey in the assessment?',
            'Check that the same step, segment and benchmark appear in the touchpoint list.');
        check('sprintcheck','flow',['%','%'],(a,b)=>a>=80 && b<25 &&
            'Sprint success is estimated at '+fmt(a)+'%, but work occupies just '+fmt(b)+'% of elapsed time.',
            'Is a sprint forecast masking wait time?',
            'This coaching check flags forecasts of at least 80% with less than 25% active work. Verify the handoff dates.');
        check('agenticready','factspentest',['/100','/100'],(a,b)=>a>=80 && b<50 &&
            'Readiness is '+fmt(a)+'/100 alongside a control score of '+fmt(b)+'/100.',
            'Are readiness and control checks aligned?',
            'This prompt compares readiness at or above 80 with controls below 50. Repeat both for the same deployment.');
        check('aivelocity','bioniceconomics',['×',' h'],(a,b)=>a>1 && b<=0 &&
            'The productivity model shows '+fmt(a)+'× performance while the economics model saves '+fmt(b)+' hours per week.',
            'Where did the saved time go?',
            'Compare the same engineering group and include time spent checking the output before attributing the difference to adoption.');
        check('dpcanvas','lineage',['%','/100'],(a,b)=>a===100 && b<50 &&
            'The publication checklist is complete, while lineage health is '+fmt(b)+'/100.',
            'Can the owner trace a published field back to its source?',
            'This check pairs a complete canvas with lineage below 50. Check whether the field and owner refer to the same product.');
        check('goldilocks','charter',['/10','%'],(a,b)=>a>=8 && b<50 &&
            'The candidate clears '+fmt(a)+' of 10 selection checks. Charter readiness is '+fmt(b)+'%.',
            'Is a promising pilot ready to start?',
            'At least eight selection checks and less than 50% charter readiness trigger this prompt. Confirm the same sponsor, budget and decision date.');
        check('agilecompliance','dodaudit',['%','%'],(a,b)=>a===100 && b<100 &&
            'The selected obligations show full coverage. The release checklist covers '+fmt(b)+'%.',
            'Do the missing release checks cover a required obligation?',
            'Inspect the missing items against the selected obligations. The two checklists may cover different work.');
        check('psysafety','blameidx',['/100','/100'],(a,b)=>a>=80 && b>=70 &&
            'Safety is '+fmt(a)+'/100 and the blame index is '+fmt(b)+'/100.',
            'Are reported conditions consistent with the incident reviews?',
            'This coaching prompt pairs safety of at least 80 with blame of at least 70. Compare dates, team membership and the response to one incident.');
        check('skillmatrix','twoinbox',['/100','/100'],(a,b)=>a>=80 && b<50 &&
            'The skills score is '+fmt(a)+'/100, yet responsibility sharing scores '+fmt(b)+'/100.',
            'Do the measured skills show up in joint decisions?',
            'This prompt compares a skills score of at least 80 with a KPI swap below 50. Check the same roles and decision rights in both tools.');
        return candidates;
    }
    function pattern(latest, focus) {
        const specific=numericalChecks(latest).find(o=>!focus || o.evidence.some(r=>r.snapshot.tool===focus));
        if (specific) return {...specific,text:'Mixed signals. '+specific.question,
            caveat:'These figures flag a question and cannot establish a cause. Confirm both dates and the scope before comparing them.'};
        const find = ids => ids.split(' ').map(id => latest.get(id)).filter(r =>
            r?.snapshot.kind === 'result' && ['positive','caution'].includes(r.snapshot.tone))
            .sort((a,b) => Number(b.snapshot.tool === focus) - Number(a.snapshot.tool === focus) ||
                Number(challenge(b)) - Number(challenge(a)) || b.savedAt - a.savedAt)[0];
        const options = [];
        for (const [left,right,question,test] of pairs) {
            const a = find(left), b = find(right);
            if (!a || !b || !(challenge(a) || challenge(b))) continue;
            const mixed = a.snapshot.tone !== b.snapshot.tone;
            const evidence = [a,b];
            if (left.includes('expgap') && right.includes('cultural-debt')) {
                if (challenge(latest.get('roi'))) evidence.push(latest.get('roi'));
                if (latest.get('capex')?.snapshot.kind === 'result') evidence.push(latest.get('capex'));
            }
            const relevant = evidence.some(r => r.snapshot.tool === focus);
            options.push({mixed,question,test,evidence,relevant});
        }
        const best = options.find(o => o.relevant && o.mixed) || options.find(o => o.relevant)
            || (!focus && (options.find(o => o.mixed) || options[0]));
        if (!best) return null;
        const text = (best.mixed ? 'Mixed signals. ' : 'Related warnings. ') + best.question;
        const caveat = 'Check that the tasks and dates describe the same situation. These results cannot establish a cause.';
        const cost = best.evidence.some(r => r.snapshot.tool === 'capex')
            ? ' CapEx share alone cannot show overspending.' : '';
        return {...best, text, caveat:caveat + cost};
    }

    function prepare(context = {}, question = '', mode = '') {
        const prefs = read();
        const study = progress(prefs);
        const records = localRecords(), latest = recentByTool(records);
        const normalized = short(question,500).toLowerCase();
        const named = normalized && [...catalog().values()].filter(t => t.label.length >= 5 && normalized.includes(t.label.toLowerCase()))
            .sort((a,b) => b.label.length - a.label.length)[0]?.id;
        const active = context.outcome?.tool || context.tool;
        const id = named || active;
        const live = context.outcome?.tool === id ? context.outcome : null;
        const topic = byWords(normalized);
        const goal = byWords(prefs.goal) || byWords(prefs.commitments.find(i => !i.done)?.text || '');
        const mostRelevant = t => t && [...latest.values()].find(r => trackByTool.get(r.snapshot.tool) === t);
        const priority = records.find(recurring) || records.find(challenge);
        // Never silently use another task as a baseline for an open, edited form.
        const current = live?.caption ? {
            snapshot:live, comparison:live.comparison, savedAt:live.savedAt, preview:live.preview,
            historical:live.historical, otherTask:live.recallScope === 'tool'
        } : null;
        const chapter = tracks.find(t => t.chapter === context.chapter?.id);
        const requested = topic || (mode !== 'progress' && (chapter || goal));
        const focus = current || (id ? (mode === 'progress' || named ? latest.get(id) : null) :
            requested ? mostRelevant(requested) : (mode === 'coach' ? priority : null) || records[0]);
        const selected = id || focus?.snapshot.tool;
        const track = trackByTool.get(selected) || topic || chapter || goal
            || trackByTool.get(study.frequent[0]?.tool) || tracks.find(t => !study.chapters.includes(t.chapter)) || tracks[0];
        const matching = latest.get(selected);
        const link = !focus || current?.preview || current?.otherTask || matching?.savedAt !== focus.savedAt ||
            matching?.snapshot.taskKey !== focus.snapshot.taskKey
            ? null : pattern(latest, id || (requested && selected));
        // Lead with validation after a favorable verdict. After a warning,
        // start with diagnosis. Unknown verdicts follow the chapter sequence.
        const sequence = focus?.snapshot.tone === 'positive' && !focus.preview && !focus.otherTask
            ? [...track.steps].reverse() : track.steps;
        const steps = sequence.filter(([tool]) => selected !== tool)
            .map(([tool,reason]) => {
                const locked = needsAccess(tool);
                return {tool,reason,label:label(tool) + (locked ? ' · VIP' : ''),locked,already:latest.has(tool)};
            }).sort((a,b) => Number(a.locked) - Number(b.locked) || Number(a.already) - Number(b.already));
        return {prefs,study,records,latest,focus,track,selected,link,steps,priority};
    }
    function next(context, question = '') {
        return prepare(context,question,'coach').steps[0] || null;
    }
    // Share the book's tool order, permissions and evidence checks with the
    // interactive guide. Explicit questions can override the current panel.
    function guidance(context = {}, question = '') {
        const words = short(question,500).toLowerCase();
        const topic = byWords(words);
        const named = words && [...catalog().values()].filter(tool =>
            tool.label.length >= 4 && words.includes(tool.label.toLowerCase()))
            .sort((a,b) => b.label.length - a.label.length)[0]?.id;
        const alias = /\b(mystery[ -]?shop|onboarding friction)\b/.test(words) ? 'mysteryshop' :
            /\b(two.year|24.month) roi\b/.test(words) ? 'dt_tracker' : /\broi\b/.test(words) ? 'roi' :
            /\b(flow efficiency|flow)\b/.test(words) ? 'flow' : /\b(experience gap|expgap)\b/.test(words) ? 'expgap' : '';
        const conflict = /contradictions?|mixed signals|conflicting (results|assumptions)/.test(words)
            ? pattern(recentByTool(localRecords())) : null;
        const requested = named || alias || conflict?.evidence[0].snapshot.tool || (topic && topic !== trackByTool.get(context.tool) &&
            topic.steps.find(([id]) => !needsAccess(id))?.[0]);
        const ctx = requested && requested !== context.tool ? {tool:requested} : context;
        const first = prepare(ctx,'','coach');
        const id = first.selected || first.track.steps.find(([key]) => !needsAccess(key))?.[0] || 'mysteryshop';
        const {track,steps,link,focus} = prepare({...ctx,tool:id},'','progress');
        return {id,track,steps,link,focus,locked:needsAccess(id)};
    }
    const translations = [
        [/\btechnical debt\b|\btech debt\b/,'Technical debt',
            'Earlier shortcuts can make the next change slower or more expensive.',
            'Find the component that repeatedly needs rework and isolate it behind tests.',
            'Compare the effort for two similar changes before and after the repair.'],
        [/\bslos?\b|service level objective/,'Service level objective',
            'A measurable promise about how often a service should work for customers.',
            'Pick an indicator, a target and a time window, such as successful requests over a month.',
            'Agree which failures count and who responds when the target is missed.'],
        [/\broi\b|return on investment/,'Return on investment',
            'A way to compare net benefit with the amount invested over a stated period.',
            'Check delivery costs, operating effort and the assumptions behind adoption.',
            'Use the same time window for costs and benefits, then test lower adoption.'],
        [/\bapis?\b|application programming interface/,'API',
            'An agreed way for one service to request something from another, such as a balance.',
            'A contract for allowed requests, responses, permissions and errors.',
            'Define what a customer sees if the request fails or arrives late.'],
        [/friction/,'Customer friction',
            'Extra effort a person spends to finish a task.',
            'Measure repeat inputs, retries and waits at each step.',
            'Watch someone complete the journey and time the hardest step.'],
        [/lead time/,'Lead time',
            'How long someone waits from requesting something to receiving it.',
            'Measure elapsed time including queues, reviews, rework and deployment.',
            'Agree the start and end events before comparing teams.']
    ];
    function translate(query) {
        const text = short(query,500).toLowerCase();
        const found = translations.find(([match]) => match.test(text));
        if (found) return found.slice(1);
        const book = app();
        const contains = t => t && text.includes(t.toLowerCase());
        const pair = book?.dictionary?.find(t => contains(t.banker) || contains(t.tech));
        if (pair) return ['Translator',pair.banker,pair.tech,pair.translation];
        const term = book?.glossaryData?.filter(t => contains(t.term.split(' (')[0]))
            .sort((a,b) => b.term.length - a.term.length)[0];
        if (term) return [term.term, 'Which customer decision depends on this concept?', term.def,term.ref];
        return null;
    }
    const views = (which,business,technology,together) => [
        which !== 'technology' && 'Business · ' + business,
        which !== 'business' && 'Technology · ' + technology,
        which === 'both' && 'Together · ' + together
    ].filter(Boolean).join('\n');
    const reviewDue = () => read().commitments.some(item => !item.done && item.due <= localDay());
    function followUp(prefs) {
        const active = prefs.commitments.filter(i => !i.done).sort((a,b) => a.due.localeCompare(b.due))[0];
        if (!active) return '';
        return (active.due <= localDay() ? 'Ready to review' : 'Next commitment') + ' · ' + dayText(active.due) +
            ' · “' + active.text + '”' + (active.due <= localDay() ? ' What changed?' : '');
    }
    function evidence(r) {
        if (r.preview) return 'Example only · ' + headline(r);
        const source = r.otherTask ? 'Another task in this tool' : r.historical === false ? 'Current result' : 'Saved result';
        return source + (r.savedAt ? ' · ' + dateText(r.savedAt) : '') + '\n' + headline(r);
    }
    const lenses = {
        roi:['What adoption level supports the first-year return?', 'Check build effort and monthly running costs against the pilot plan.',
            'Rerun with fewer users and compare payback.'],
        capex:['This is a cost split. You still need actual spending and a budget to assess overruns.',
            'Check how each line item was classified and verify the recurring costs.',
            'Review a disputed item with the finance and engineering owners.'],
        mysteryshop:['Are customers abandoning the journey at the extra step?', 'Count retries and slow screens separately from required actions.',
            'Repeat the same task on both services and check completion as well as taps.'],
        expgap:['Which part of the experience matters most to a returning customer?', 'Trace the step with the widest gap to a wait, failure or extra input.',
            'Repeat the comparison with the same customer segment on the same device.'],
        flow:['How long does the customer wait before receiving value?', 'Compare active time with time in queues, especially at handoffs.',
            'Retest one handoff and compare elapsed time as well as efficiency.']
    };
    function answer(mode, question = '', context = {}) {
        const preferred = preferences();
        const which = pick(context.perspective || preferred.perspective,audience);
        if (mode === 'translate') {
            const words = translate(question);
            if (!words) return 'I couldn’t match that to a book term. Try “SLO”, “technical debt”, “ROI” or “API”, or search the Glossary.';
            return words[0] + '\n' + views(which,...words.slice(1)) +
                (preferred.depth === 'detailed' ? '\nTry using it in a decision. What would the listener do differently?' : '');
        }
        const {prefs,study,records,latest,focus,selected,track,link,steps} = prepare(context,question,mode);
        const brief = prefs.depth === 'brief', detailed = prefs.depth === 'detailed';
        const lines = [];
        const review = followUp(prefs);
        const ask = short(question,500).toLowerCase();
        const wantsCross = /pattern|contradic|across|root cause|conflict|mixed|connection/.test(ask);
        const wantsChange = /progress|trend|change|improv|previous|same|last time/.test(ask);
        const step = steps[0];
        // Only react to deliberate practice in this chapter. A shorter
        // requested answer always takes priority over extra coaching.
        const level = window.AmrGuide?.practiceLevel?.(track.chapter);
        if (!brief && mode === 'coach' && !focus?.preview && !review) {
            const focusSkill=window.AmrGuide?.practiceFocus?.(track.chapter);
            if (focusSkill) {
                if (focusSkill.gains) lines.push(focusSkill.gains);
                lines.push('From your last practice · '+focusSkill.next);
            } else if (level === 0) lines.push('Let’s practise one step. Name the person affected and one thing you could observe.');
            else if (level === 1) lines.push('You’ve practised the basics. What would the other team need to see before agreeing?');
            else if (level === 2) lines.push('Take the board’s perspective. Set a limit, choose an owner and give the decision a review date.');
        }
        if (mode === 'progress') {
            lines.push(review, prefs.goal && 'Goal · ' + prefs.goal,
                records.length ? records.length + ' saved ' + (records.length === 1 ? 'task' : 'tasks') + ' across ' +
                latest.size + (latest.size === 1 ? ' tool.' : ' tools.') : 'No saved results yet. Run a tool with your own values to start a comparison.');
            if (!brief && study.chapters.length) lines.push('Completed chapters · ' + study.chapters.join(', '));
            if (!brief && study.frequent.length) lines.push('Often used · ' + study.frequent.slice(0,3).map(item => label(item.tool)).join(', '));
            const repeated = records.find(recurring);
            if (repeated && !brief) lines.push('Repeated warning · ' + headline(repeated));
        } else if (mode === 'coach') {
            lines.push(review || (prefs.goal && 'Goal · ' + prefs.goal));
        }
        if (focus) {
            lines.push(evidence(focus));
            if (!focus.preview && (mode === 'progress' || detailed || wantsChange)) {
                lines.push(focus.comparison?.summary || 'I need another run of this same task to measure a change.');
            }
            if (focus.preview) lines.push('Run with your own values to save a baseline.');
        } else if (selected) {
            lines.push('I have no confirmed result in view for ' + label(selected) + '. Run it with your own values to check this task.');
        } else if (mode !== 'progress') {
            lines.push('Start with ' + track.name + '. I have no saved result for this topic yet.');
        }
        if (link && (wantsCross || !brief && ['challenge','coach','progress'].includes(mode))) {
            lines.push(link.text,...link.evidence.filter(r => r.snapshot.tool !== focus?.snapshot.tool).map(headline),
                link.caveat,link.test);
        } else if (wantsCross && !focus?.preview) {
            lines.push('No comparable pair of saved assessments supports that inference yet.');
        }
        const first = selected && lenses[selected];
        const [business,technology,together] = first || [track.business, track.technology, track.together];
        if (mode === 'challenge') {
            lines.push(level===2 ? 'What would make you stop the rollout, and who can make that call?' :
                'What observation would reverse your decision? Check it against a second source.');
        }
        if (mode === 'explain' && focus?.snapshot.nextStep) {
            const guide = short(focus.snapshot.nextStep,350);
            lines.push(brief ? guide.match(/^.+?[.!?](?=\s|$)/)?.[0] || guide : guide);
        }
        if (mode === 'explain' && !focus) {
            const hint = window.forgeFieldGuides?.[selected]?.[0] || catalog().get(selected)?.desc;
            if (hint) lines.push(short(hint, 260));
        }
        if (mode === 'coach' || detailed || /next|missing|path/.test(ask)) {
            lines.push((step.already ? 'Revisit ' : 'Try ') + step.label + ' · ' + step.reason);
        }
        if (mode !== 'progress' || detailed || question) lines.push(views(which,business,technology,together));
        if (detailed) {
            lines.push((study.chapters.includes(track.chapter) ? 'Revisit' : 'Explore') + ' Chapter ' + track.chapter +
                ' for practice on ' + track.name + '.');
            if (mode === 'coach' && focus?.snapshot.nextStep) lines.push(short(focus.snapshot.nextStep, 350));
        }
        return lines.filter(Boolean).join('\n');
    }

    // Build the sheet on demand, keeping all user-supplied text out of HTML.
    const tabs = {profile:'Profile',results:'Results',insights:'Insights',path:'My path'};
    let dialog, body, status, nav, returnTo, section;
    function element(tag, text, className) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text) el.textContent = text;
        return el;
    }
    function button(text, onClick, className) {
        const el = element('button',text,className);
        el.type = 'button';
        el.addEventListener('click',onClick);
        return el;
    }
    const note = text => element('p',text,'coach-note');
    const title = text => element('h3',text);
    function group(...children) {
        const el = element('div',null,'coach-row');
        el.append(...children);
        return el;
    }
    function card(...children) {
        const el = element('section',null,'coach-card');
        el.append(...children);
        return el;
    }
    const message = text => { status.textContent = text; };
    function update(patch) {
        message(save(patch) ? 'Saved on this browser.' : 'Storage unavailable. Changes last for this visit only.');
    }
    const erased = () => window.dispatchEvent(new Event('amr-coach-erased'));
    const selectedTab = () => nav.querySelector('[aria-pressed="true"]');
    function render(key, keep = false) {
        const top = keep ? body.scrollTop : 0;
        section = Object.hasOwn(tabs,key) ? key : 'profile';
        for (const b of nav.children) b.setAttribute('aria-pressed',String(b.dataset.section === section));
        body.replaceChildren();
        if (!keep) message('');
        if (section === 'profile') renderProfile();
        if (section === 'results') renderResults();
        if (section === 'insights') renderInsights();
        if (section === 'path') renderPath();
        body.scrollTop = top;
        if (keep) selectedTab().focus({preventScroll:true});
    }
    function confirmAction(label, warning, action) {
        const root = element('div',null,'coach-confirm');
        const start = button(label,() => {
            const no = button('Cancel',() => { root.replaceChildren(start); start.focus(); });
            const yes = button('Confirm deletion',async () => {
                no.disabled = yes.disabled = true;
                try {
                    const ok = await action();
                    if (ok) erased();
                    if (dialog.open) {
                        render(section,true);
                        message(ok ? 'Deleted.' : 'Could not delete. Check the latest saved information and try again.');
                    }
                } catch {
                    message('Could not confirm deletion. Check the connection and review your latest results.');
                    no.disabled = yes.disabled = false;
                }
            },'coach-danger');
            const description = element('p',warning);
            description.setAttribute('role','alert');
            root.replaceChildren(description,group(no,yes));
            no.focus();
        },'coach-danger');
        root.append(start);
        return root;
    }
    function exportData() {
        const prefs = read();
        const journal = window.AmrGuide?.exportMemory();
        if (!journal) {
            message('Could not read all of your decisions and practice. Nothing was exported or removed.');
            return;
        }
        const measure = m => m && typeof m.label==='string' && typeof m.unit==='string' && Number.isFinite(m.value)
            ? {label:m.label,unit:m.unit,value:m.value} : null;
        const result = {
            exportedAt:new Date().toISOString(), profile:prefs, style:style(),
            ...journal,
            study:progress(prefs), history:window.AmrMemorySync?.state().linked ? 'linked cache' : 'browser',
            results:localRecords().map(({snapshot,comparison,savedAt,previousAt,trend}) => ({
                tool:snapshot.tool, name:label(snapshot.tool), savedAt, previousAt, caption:snapshot.caption,
                nextStep:snapshot.nextStep, metric:measure(snapshot.metric), measures:snapshot.measures.map(measure), tone:snapshot.tone,
                change:comparison?.summary,
                trend:Array.isArray(trend) ? trend.slice(-5).filter(v=>Number.isSafeInteger(v?.savedAt) &&
                    ['positive','neutral','caution'].includes(v.tone)).map(v=>({savedAt:v.savedAt,tone:v.tone,metric:measure(v.metric)})) : undefined
            }))
        };
        try {
            const url = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
            const a = element('a');
            a.href = url;
            a.download = 'amr-memory-' + localDay() + '.json';
            dialog.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url),60000);
            message('Requested a JSON download. Keep this file private.');
        } catch { message('This browser could not download a file.'); }
    }
    function field(name, control) {
        const el = element('label',name,'coach-field');
        el.append(control);
        return el;
    }
    function dropdown(name,value,options,apply) {
        const el = element('select');
        for (const [key,text] of Object.entries(options)) {
            const option = element('option',text);
            option.value = key;
            el.append(option);
        }
        el.value = value;
        el.addEventListener('change',() => apply(el.value));
        return field(name,el);
    }
    function textField(value, placeholder) {
        const el = element('textarea');
        el.maxLength = 180;
        el.rows = 2;
        el.value = value;
        el.placeholder = placeholder;
        el.autocomplete = 'off';
        return el;
    }
    function renderProfile() {
        const prefs = read();
        const goal = textField(prefs.goal,'e.g. Reduce onboarding friction');
        const controls = card(title('What are you working on?'),field('My goal',goal),
            group(button('Save goal',() => {
                update({goal:goal.value});
                goal.value = read().goal;
                if (!goal.value) erased();
            },'coach-main'),button('Clear goal',() => {
                update({goal:''});
                goal.value = '';
                erased();
            })),
            note('Amr keeps these settings on this browser unless you choose to transfer them to a paired device.'),
            button('My commitments →',() => render('path')));
        const settings = card(title('How Amr responds'),
            dropdown('Explanation depth',prefs.depth,{brief:'Brief',standard:'Standard',detailed:'Detailed'},v => update({depth:v})),
            dropdown('Default perspective',prefs.perspective,{both:'Both perspectives',business:'Business',technology:'Technology'},v => update({perspective:v})));
        if (document.getElementById('amr-style')) {
            settings.append(dropdown('Interaction style',style(),
                {professional:'Professional',balanced:'Balanced',playful:'Playful',quiet:'Quiet'},mode => {
                    setStyle(mode);
                    message(storage?.get('amr-style') === mode ? 'Interaction style saved.' : 'Style changed for this visit.');
                }));
        }
        const study = progress(prefs);
        const studyBlock = element('div',null,'coach-study');
        const use = element('input');
        use.type = 'checkbox';
        use.checked = prefs.useStudy;
        function renderStudy(summary) {
            studyBlock.replaceChildren(note(use.checked
                ? 'Completed chapters · ' + (summary.chapters.join(', ') || 'None yet') : 'Study activity is excluded from coaching.'));
            if (summary.frequent.length) {
                studyBlock.append(note('Often used · ' + summary.frequent.map(t => label(t.tool) + ' (' + t.uses + ')').join(' · ')));
            }
            studyBlock.append(note('Amr reads this from Academy and your activity profile. Turning it off leaves your book progress intact.'));
        }
        use.addEventListener('change',() => {
            update({useStudy:use.checked});
            renderStudy(progress(read()));
            if (!use.checked) erased();
        });
        const studyLabel = element('label','Use chapter progress and tool activity','coach-check');
        studyLabel.prepend(use);
        renderStudy(study);
        const privacy = card(title('Your data'),studyLabel,studyBlock,
            button('Export memory as JSON',exportData),
            note('Includes your profile, current decisions and reasons, practice totals, enabled study activity and available results. It excludes the private link code.'),
            confirmAction('Delete profile…','Remove goals and commitments on this browser and reset Amr’s preferences? Results are managed separately.',() => {
                const success = storage?.remove(profileKey);
                session = null;
                setStyle('balanced');
                changed();
                return success;
            }));
        if (window.AmrBridge?.open) {
            const transfer=button('Transfer to a paired device',()=>window.AmrBridge.open(transfer,'continuity'));
            privacy.append(transfer,note('Only linked tool results sync automatically. Transfer sends a one-time copy of the categories you choose. Interaction style stays on this browser.'));
        }
        body.append(controls,settings,privacy);
    }
    function visit(id) {
        dialog.close();
        document.getElementById('amr-office')?.close();
        document.getElementById('amr-chat')?.close();
        app()?.resumeById(id);
    }
    function measure(m) {
        if (!m || !Number.isFinite(m.value)) return '';
        const value = m.value.toLocaleString('en',{maximumFractionDigits:3});
        return m.label + ' ' + (m.unit?.startsWith('$') ? '$' + value + m.unit.slice(1) : value + (m.unit || ''));
    }
    function readings(r) {
        const el = element('ol',null,'coach-history');
        const points = Array.isArray(r.trend) ? [...r.trend.slice(-5),{...r.snapshot,savedAt:r.savedAt}] : [];
        for (const point of points) {
            if (!Number.isSafeInteger(point?.savedAt)) continue;
            const when = new Date(point.savedAt).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'});
            const item = element('li',when + ' · ' + (measure(point.metric) || point.tone));
            el.append(item);
        }
        return el;
    }
    function renderResults() {
        const records = localRecords();
        const sync = window.AmrMemorySync;
        const state = sync?.state();
        const linked = state?.linked;
        const summary = card(title(linked ? 'Linked history' : 'This browser'),
            note(records.length ? 'Latest result per task. To correct a result, reopen the tool and rerun the same task with the right inputs.'
                : 'No saved results yet. Use your own values to save a result.'));
        if (linked) {
            summary.append(note('Linked results can only be deleted together, across devices. Older readings stay local to this browser.'),
                note(state.phase === 'synced' ? 'Up to date at last sync.' : 'Showing this device’s copy. Sync may be incomplete.'));
        }
        body.append(summary);
        const rows = element('div',null,'coach-list');
        for (const r of records) {
            const s = r.snapshot;
            const item = element('details',null,'coach-card');
            const heading = element('summary',label(s.tool));
            heading.append(note(new Date(r.savedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) +
                (r.persisted === false ? ' · This visit' : '')),element('p',s.caption));
            item.append(heading);
            if (r.comparison?.summary) item.append(element('p',r.comparison.summary));
            if (r.trend?.length) item.append(note('Recent readings available here'),readings(r));
            if (s.nextStep) item.append(note(s.nextStep));
            const actions = group(button(needsAccess(s.tool) ? 'Open tool · VIP' : 'Open tool',() => visit(s.tool),'coach-main'));
            if (!linked) actions.append(confirmAction('Delete task…',
                'Delete this saved result and its earlier readings from Amr’s memory on this browser?',
                () => window.AmrResultMemory.remove(s.tool,s.taskKey,r.savedAt)));
            item.append(actions);
            rows.append(item);
        }
        if (records.length > 6) {
            const search = element('input');
            search.type = 'search';
            search.placeholder = 'Find a tool';
            search.setAttribute('aria-label','Find saved results by tool');
            const count = note('');
            count.setAttribute('role','status');
            search.addEventListener('input',() => {
                let visible = 0;
                [...rows.children].forEach((row,i) => {
                    row.hidden = !label(records[i].snapshot.tool).toLowerCase().includes(search.value.trim().toLowerCase());
                    if (!row.hidden) visible++;
                });
                count.textContent = visible ? visible + ' saved' : 'No matching results.';
            });
            summary.append(search,count);
        }
        if (records.length || linked) body.append(rows,button('Export memory as JSON',exportData),
            confirmAction(linked ? 'Delete all linked results…' : 'Delete all local results…',
                linked ? 'Delete every linked result for every paired device, including results not shown here? Separate browser histories stay intact.'
                    : 'Delete all of Amr’s local results and readings? Your profile, tool drafts and Academy progress stay intact.',
                () => {
                    if (Boolean(sync?.state().linked) !== Boolean(linked)) return false;
                    return linked ? sync.clear() : window.AmrToolActivity?.clearSavedResults();
                }));
    }
    function renderInsights() {
        const {records,latest,priority,steps} = prepare({},'','coach');
        const insight = pattern(latest);
        if (insight) {
            const section = card(title(insight.text),element('p',insight.test));
            for (const r of insight.evidence) {
                section.append(element('p',headline(r),'coach-evidence'),note(dateText(r.savedAt)));
            }
            section.append(note(insight.caveat));
            body.append(section);
        } else {
            body.append(card(title('Look for a pattern'),
                note('I compare completed assessments using their figures and warnings. I leave simulation choices and lookups out.'),
                note('Try Experience Gap and Mystery-Shop Test on the same journey.')));
        }
        const repeated = records.filter(recurring);
        if (repeated.length) {
            const alerts = card(title('Warnings that returned'),note('The same task was flagged on its last two available readings.'));
            for (const r of repeated.slice(0,5)) alerts.append(element('p',headline(r)),note(dateText(r.savedAt)));
            body.append(alerts);
        }
        const gap = steps.find(s => !s.already);
        const follow = card(title(gap ? 'Missing evidence' : 'Check a result'));
        if (priority) follow.append(element('p',headline(priority)),note(priority.snapshot.nextStep));
        if (gap) follow.append(note('No saved result for ' + gap.label + '. ' + gap.reason),
            button('Try ' + gap.label,() => visit(gap.tool),'coach-main'));
        else follow.append(note('Rerun one task with a single changed assumption and check the difference.'));
        follow.append(button('Explore my path →',() => render('path')));
        body.append(follow);
    }

    function renderPath() {
        const {prefs,study,focus,steps,track} = prepare({},'','coach');
        const path = card(title('Practise ' + track.name),note(prefs.goal ? 'Goal · ' + prefs.goal : 'You can set a personal goal in Profile.'));
        if (focus) path.append(element('p',headline(focus),'coach-evidence'));
        const chapter = app()?.metroMap?.flatMap(p => p.chapters).find(c => c.id === track.chapter);
        if (chapter) {
            path.append(note((study.chapters.includes(track.chapter) ? 'Review' : 'Study') +
                ' Chapter ' + chapter.id + ' · ' + chapter.title + (chapter.status === 'locked' ? ' (locked)' : '')));
        }
        for (const [index,step] of steps.entries()) {
            const item = element('div',null,'coach-step');
            item.append(element('strong',String(index+1)),group(element('p',step.reason),
                button((step.already ? 'Revisit ' : 'Try ') + step.label,() => visit(step.tool))));
            path.append(item);
        }
        const commitments = card(title('My commitments'));
        const list = prefs.commitments;
        const apply = items => {
            update({commitments:items});
            render('path',true);
        };
        const edit = element('div',null,'coach-edit');
        function form(index) {
            const value = list[index];
            const text = textField(value?.text || '','Time three onboarding attempts');
            const due = element('input');
            due.type = 'date';
            due.value = value?.due || localDay(7);
            const submit = button(value ? 'Save changes' : 'Add commitment',() => {
                if (!short(text.value)) { message('Write a commitment first.'); text.focus(); return; }
                if (!validDay(due.value)) { message('Choose a review date.'); due.focus(); return; }
                const updated = {text:text.value,due:due.value,done:value?.done || ''};
                if (value) list[index] = updated;
                else list.push(updated);
                apply(list);
            },'coach-main');
            const controls = group(submit);
            if (value) controls.append(button('Cancel',() => form()));
            edit.replaceChildren(field('One action',text),field('Review on',due),controls);
            if (value) text.focus();
            else if (list.length >= 30) edit.replaceChildren(note('Delete a commitment before adding another.'));
        }
        form();
        commitments.append(note('Amr checks in here and in local coaching. No alerts are sent.'));
        for (const [index,item] of list.entries()) {
            const row = element('div',null,'coach-edit');
            const when = item.done ? 'Completed · ' + dayText(item.done) :
                (item.due <= localDay() ? 'Ready to review · ' : 'Review · ') + dayText(item.due);
            row.append(element('strong',item.text),note(when),
                group(button(item.done ? 'Reopen' : 'Mark done',() => {
                    item.done = item.done ? '' : localDay();
                    apply(list);
                }),button('Edit',() => form(index)),
                confirmAction('Delete…','Delete this commitment?',() => save({commitments:list.filter(i => i !== item)}))));
            commitments.append(row);
        }
        commitments.append(edit);
        if (reviewDue()) body.append(commitments,path);
        else body.append(path,commitments);
    }
    // Most phone keyboards shrink only the visual viewport. Reflow the
    // editing surface while leaving browser zoom and native scrolling intact.
    function fit() {
        const viewport = window.visualViewport;
        if (!dialog.open || !viewport) return;
        const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 100;
        dialog.classList.toggle('coach-typing',keyboard);
        if (!keyboard) return;
        dialog.style.setProperty('--coach-height',viewport.height + 'px');
        dialog.style.setProperty('--coach-top',viewport.offsetTop + 'px');
    }
    function init() {
        dialog = element('dialog');
        dialog.id = 'amr-coach';
        dialog.setAttribute('aria-labelledby','amr-coach-title');
        const header = element('header');
        const heading = element('h2','What Amr remembers');
        heading.id = 'amr-coach-title';
        header.append(heading,button('Close',() => dialog.close()));
        nav = element('div',null,'coach-tabs');
        nav.setAttribute('role','group');
        nav.setAttribute('aria-label','Memory views');
        for (const [key,text] of Object.entries(tabs)) {
            const b = button(text,() => render(key));
            b.dataset.section = key;
            nav.append(b);
        }
        body = element('div',null,'coach-body');
        body.tabIndex = 0;
        status = element('p',null,'coach-status');
        status.setAttribute('role','status');
        dialog.append(header,nav,body,status);
        document.body.append(dialog);
        dialog.addEventListener('close',() => {
            if (dialog.open) return;
            body.replaceChildren();
            if (returnTo?.isConnected) returnTo.focus({preventScroll:true});
        });
        window.visualViewport?.addEventListener('resize',fit);
        window.visualViewport?.addEventListener('scroll',fit);
        dialog.addEventListener('keydown',e => { if (e.key === 'Escape') e.stopPropagation(); });
        window.addEventListener('amr-sync-scope-change',() => {
            if (dialog.open) {
                render(section,true);
                message('Your active result history changed.');
            }
        });
        window.addEventListener('amr-stored-results-change',() => {
            if (dialog.open && ['results','insights'].includes(section)) render(section,true);
        });
        window.addEventListener('storage',e => {
            if (e.key === profileKey || e.key === null) {
                changed();
                if (dialog.open) {
                    render(section,true);
                    message('Your profile changed in another tab.');
                }
            }
        });
    }
    function open(trigger, tab = 'profile') {
        if (!dialog) init();
        if (!dialog.open) returnTo = trigger || document.activeElement;
        render(tab);
        if (!dialog.open) dialog.showModal();
        fit();
        selectedTab().focus({preventScroll:true});
    }
    const chapterFor = id => trackByTool.get(id)?.chapter;
    const calendar = () => read().commitments.filter(item=>!item.done).sort((a,b)=>a.due.localeCompare(b.due));
    window.AmrCoach = Object.freeze({answer,preferences,setPreferences,next,open,reviewDue,guidance,chapterFor,calendar,
        exportProfile:read,importProfile,validProfile});
})();
