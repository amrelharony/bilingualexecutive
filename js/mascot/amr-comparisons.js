/* A snapshot describes a committed result. Raw reports, search text and drafts
   are digested locally and never become part of Amr's memory or chat context. */
(() => {
    'use strict';
    const get = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
    const numbers = new Intl.NumberFormat('en', {maximumFractionDigits:3});
    const simulations = new Set(('omar2015 fintechattack conway escaperoom silobreaker strangler swampescape national-rails ' +
        'andoncord workingsoftware clapforred redscreen bingo zombieroom auditgame regsim risksim govtightrope hirefire ' +
        'bubblesim lighthousescale lighthouseconsole gemba hipposim resistneg bilingual90day roleplay whatif meridianday1 ' +
        'instantloanmvp simulator future aria selfdrive bionicbank superbuilder').split(' '));
    const documents = new Set('canvas datacontract policyencoder kpi charter dpcanvas aikillswitch'.split(' '));
    const lookups = new Set(['translator','glossary','library','repair']);

    const dataSwampThresholds=Object.freeze({poorBelow:3,healthy:4});
    // Each field identifies the subject of the work, independent of its editable
    // scores and assumptions. Other calculators support a private task selector.
    const subjectFields = {
        mysteryshop:'journeyName own.name rival.name', roi:'inputs.name', excel:'inputs.process_name',
        dt_tracker:'inputs.projectName', assessment:'teamManager.activeTeam.id selectedIndustry selectedTitle',
        canvas:'canvasData.name', dpcanvas:'inputs.productName',
        datacontract:'contract.productName', policyencoder:'input.policyName', kpi:'form.project',
        charter:'charter.pilotName', bubblekit:'kit.pilotName', goldilocks:'candidate',
        storyboard:'journeyName', shields:'product', reskill:'program.programName',
        nbc:'program.programName', eagles:'program.programName', vested:'contract.vendorName',
        piicarry:'portfolio.scenario', greenlight:'inputs.teamName', fintechplan:'inputs.competitorName',
        flow:'processName unit', adr:'title', threephaseroadmap:'org currency',
        scaleroadmap:'inputs.org inputs.domain', roadmap12:'inputs.goal', twoinbox:'productLine',
        'talent-radar':'candidate.name candidate.role', factspentest:'model.name model.useCase',
        aikillswitch:'config.modelName config.jurisdiction', ailockin:'primaryVendor',
        threelevelai:'useCaseId', datagov:'selectedProduct.id', vendor:'inputs.vendorName',
        feed:'day currentLesson.term', repair:'activeRepair', regsim:'selectedReg.id',
        roleplay:'currentScenario.id', whatif:'currentScenario.id', future:'activeScenario.id',
        fintechattack:'attackVector', escaperoom:'playerName', translator:'translatorView',
        glossary:'glossarySearch', library:'view', legacy:'targetAudience',
        turnaround:'inputs.painPoint'
    };
    const metricFields = {
        mysteryshop:['ratio','Friction','×'], roi:['roiPercent','First-year ROI','%'],
        unbundle:['totals.endErosionPct','Projected revenue erosion','%'], fintechplan:['response_urgency','Response urgency','/10'],
        hiddenspread:['totalAsymmetry','Asymmetry','/100'], dumbpipecost:['months_to_negative','Time to negative margin',' months'],
        piicarry:['toxicity','Toxicity','/100'], excel:['annualCost','Annual cost','$'],
        excelfactory:['annualErrors','Modeled annual errors'], geology:['totalLatency','Total latency',' ms'],
        greenlight:['protocolMaturity','Protocol maturity','/100'], safetyplan:['safetyScore','Safety','/100'],
        agilecompliance:['overallCoverage','Coverage','%'], bioniceconomics:['totalSavedHoursPerWeek','Weekly time saved',' h'],
        aivelocity:['compositeMultiplier','Productivity','×'], velvalue:['correlation','Correlation'],
        guardrails:['overallReduction','Modeled wait reduction','%'], dpcanvas:['readiness','Publish readiness','%'],
        datacontract:['summary.fieldCount','Contract fields'], datamesh:['totalDomains','Domains'],
        lineage:['healthScore','Lineage health','/100'], vsfunding:['totalDelta','Projected funding delta','$'],
        vsm:['leadTimeDays','Lead time',' days'], twoinbox:['swapKpiStrength','KPI swap readiness','/100'],
        vendorpyramid:['totalVendors','Vendors'], vested:['bonusPaidM','Bonus','$M'],
        goldilocks:['score','Gate score','/10'], bubblekit:['overall','Kit score','/100'],
        shields:['volumeCap.capitalImpactPct','Capital impact','%'], charter:['readinessScore','Charter readiness','%'],
        roadmap12:['adjustedWeeks','Risk-adjusted schedule',' weeks'], franchise:['totalCost','Scale-up cost','$'],
        scaleroadmap:['horizonUsed','Planned horizon',' months'], turnaround:['successProbability','Modeled chance of success','%'],
        skillmatrix:['bilingualScore','Bilingual score','/100'], reskill:['redeploymentGoal','Redeployment goal'],
        jargonbuilder:['communicationHealth','Communication health','/100'], claylayer:['resistanceScore','Resistance','/100'],
        nbc:['dailyAlerts','Daily alerts'], eagles:['reframeScore','Reframe score','/100'], mmr:['total','Reinvention','/25'],
        storyboard:['authenticity','Authenticity','/100'], reversementor:['matchingScore','Mentor match','/100'],
        memo:['clarity','Memo clarity','/100'], policyencoder:['coverage.testCount','Compiled tests'],
        aikillswitch:['triggers.length','Automatic stop triggers'], adaptflywheel:['rotationSpeed','Rotation','/100'],
        flywheel:['momentum','Momentum','/100'], threephaseroadmap:['coherence','Coherence','/100'],
        'three-r':['buckets.RETRAIN','Retrain assignments'], phygital:['utilizationPct','Utilization','%'],
        onyx:['totalNetBenefit','Annual net benefit','$M'], legacy:['riskScore','Risk score','/100'],
        squad:['velocity','Velocity'], capex:['ratio','CapEx share','%'], flow:['efficiency','Flow efficiency','%'],
        adr:['total','Leading weighted score'], fintechimmune:['immunityScore','Immunity','/100'],
        dumbpipe:['score','Utility risk','/100'], dt_tracker:['roi24','Two-year ROI','%'],
        sprintcheck:['score','Sprint health','/100'], tshape:['collaborationReadiness','Collaboration readiness','/5'],
        assessment:['total','Audit score','/75'], culture:['currentScore','Cultural debt','%'],
        shadow:['highRiskCount','High-risk tools'], conway:['couplingScore','Coupling'],
        fintechattack:['marketShare','Market share','%'], escaperoom:['finalScore','Final score',' points'],
        silobreaker:['score','Efficiency','%'], strangler:['migratedCount','Capabilities migrated','/6'],
        'national-rails':['state.customerAdoption','Customer adoption','%'], regsim:['cost','Estimated cost','$'],
        workingsoftware:['truthGap','Truth gap',' points'], govtightrope:['score','Score',' points'],
        bubblesim:['hp','Pilot health','/100'], lighthousescale:['totalTeams','Teams'], lighthouseconsole:['finalScore','Final score','/100'],
        gemba:['issuesFound','Issues found','/4'], resistneg:['roundsWon','Rounds won','/3'],
        bilingual90day:['totalScore','Total score','/100'], meridianday1:['score','Score',' points'],
        instantloanmvp:['overall','Overall score','/100'], simulator:['politicalCapital','Political capital'],
        future:['profit','2030 profit','$M'], aria:['agencyScore','Agency score','/100'], selfdrive:['health','Financial health'],
        bionicbank:['bionicScore','Bionic score','/100'], superbuilder:['servicesCount','Services']
    };

    function metric(value, label, unit = '') {
        if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
        return Number.isFinite(Number(value)) ? {label,value:Number(value),unit} : null;
    }
    function radarMetric(template) {
        const [prefix, suffix] = template.display.split('#');
        const unit = suffix.match(/^(?:%|\/\d+)/)?.[0] || '';
        const name = (prefix || suffix.slice(unit.length)).trim() || 'Score';
        return metric(template.value, name.charAt(0).toUpperCase() + name.slice(1), unit);
    }
    const bookkeeping = /^(?:timestamp|generatedAt|createdAt|updatedAt|calculatedAt|savedAt|color|icon|verdictColor|verdictBg)$/i;
    function digest(data) {
        const chain = new WeakSet();
        function canonical(value) {
            if (value === null || typeof value !== 'object') return value;
            if (chain.has(value)) return undefined;
            chain.add(value);
            let normalized;
            if (Array.isArray(value)) normalized = value.map(canonical);
            else {
                normalized = Object.create(null);
                for (const key of Object.keys(value).sort()) {
                    if (bookkeeping.test(key)) continue;
                    const item = value[key];
                    if (typeof item !== 'function') normalized[key] = canonical(item);
                }
            }
            chain.delete(value);
            return normalized;
        }
        const text = JSON.stringify(canonical(data)) || '';
        let a = 2166136261, b = 5381;
        for (let i = 0; i < text.length; i++) {
            const n = text.charCodeAt(i);
            a = Math.imul(a ^ n, 16777619);
            b = Math.imul(b, 33) ^ n;
        }
        return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
    }
    const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g,' ').toLowerCase() : value;
    const sourceNode = origin => origin?.source || origin?.target || origin;
    function openedItem(origin, selector, key) {
        const node = sourceNode(origin)?.closest?.(selector);
        return node?.open ? window.Alpine.$data(node)?.[key] : null;
    }
    function statistics(origin) {
        const stats = window.Alpine.store('visitorStats');
        const node = sourceNode(origin)?.closest?.('.radar-stat-detail');
        if (!node) return {key:'summary', data:stats?.summary, label:'Unique visitors', value:stats?.summary?.total_unique_visitors};
        const state = window.Alpine.$data(node);
        if (node.querySelector('select')?.getAttribute('x-model.number') === 'hour') {
            const hour = stats?.hourlyDist?.find(row => row.hour == state.hour);
            return {key:['hour',state.hour], data:hour?.event_count || 0, label:'Events',value:hour?.event_count || 0};
        }
        const day = stats?.dailyTrend?.[state.selectedDay];
        return {key:['day',day?.day || state.selectedDay], data:[day?.visitors,day?.tool_uses],label:'Visitors',value:day?.visitors};
    }
    function isEnding(panel) {
        return [...(panel.querySelectorAll?.('.sim-outcome,.omar-benchmark') || [])].some(el => el.getClientRects().length);
    }
    function heading(text) {
        return String(text || '').trim().split('\n')[0].trim().split(/\s+/).slice(0,10).join(' ');
    }
    const bespokeKeys = new Set(['stats','board','memo','capex']);
    const supportsTasks = id => !!id && !simulations.has(id) && !Object.hasOwn(subjectFields,id) && !bespokeKeys.has(id);
    const defaultKey = id => digest([id,[]]);
    function task(id, s, panel, origin, ending, currentStage) {
        if (supportsTasks(id)) return window.AmrTasks?.key(id) || defaultKey(id);
        const fields = subjectFields[id] || '';
        const keys = fields ? fields.split(' ').map(path => clean(get(s,path))) : [];
        switch (id) {
            case 'bingo': keys.push(s.board?.map(cell=>cell.text)); break;
            case 'conway': keys.push(s.teams?.map(team=>[clean(team.name),team.type]).sort()); break;
            case 'translator': keys.push(clean(s.translatorView === 'reporting' ? s.boardSearch : s.searchQuery), s.translatorView === 'reporting' ? s.boardFilter : '', openedItem(origin,'details.study-evidence','item')?.tech); break;
            case 'glossary': keys.push(openedItem(origin,'details.study-entry','term')?.term); break;
            case 'library': {
                const progress = sourceNode(origin)?.closest?.('.study-progress,.study-mark');
                keys.push(progress ? 'progress' : [clean(s.libraryQuery), s.view === 'books' ? s.themeFilter : s.stackFilter, !!s.showRemaining]);
                break;
            }
            case 'stats': keys.push(statistics(origin).key); break;
            case 'board': keys.push(openedItem(origin,'details.board-risk','risk')?.title || 'agenda'); break;
            case 'vendor': keys.push(s.step === 'sim' ? 'negotiation' : 'readiness'); break;
            case 'memo': keys.push(clean(heading(s.memoText))); break;
            case 'legacy': keys.push(clean(heading(s.input))); break;
            case 'capex': keys.push(String(s.input || '').split('\n').map(line => clean(line.split(':')[0])).sort()); break;
        }
        if (simulations.has(id)) {
            keys.push(ending ? 'ending' : 'move');
            if (!ending && !['conway','bingo','regsim'].includes(id)) {
                const stage = currentStage ?? window.BookSimDecision?.stageFor?.(panel);
                keys.push(stage ?? [s.round ?? s.currentWeek ?? s.week ?? s.day ?? s.level ?? s.quarter ?? s.step ?? s.phase ?? s.year ?? s.turn,
                    s.currentNode, s.currentScenario?.id ?? s.currentEvent?.id]);
            }
        }
        return digest([id,keys]);
    }
    // Readers with a different model root explicitly select the published data.
    // In particular, never serialize the Alpine toolkit scope or document DOM.
    function resultData(id, s, panel, origin, ending) {
        if (simulations.has(id)) {
            if (!ending) {
                if (id === 'bingo') return s.board?.map(cell=>!!cell.selected);
                if (id === 'conway') {
                    const team = id => s.teams?.find(member=>member.id === id)?.name;
                    return s.dependencies?.map(link=>[team(link.from),team(link.to)]).sort();
                }
                return panel.querySelector?.('.sim-path-list li:first-child span')?.textContent || window.BookSimDecision?.latestFor(panel);
            }
            if (id === 'regsim') return s.analysis;
            if (id === 'simulator' || id === 'future') return s.metrics;
            if (id === 'roleplay' || id === 'whatif') return [s.result,s.metrics,s.finalMessage];
            return s.outcome;
        }
        switch (id) {
            case 'translator': return s.translatorView === 'reporting' ? openedItem(origin,'details.study-evidence','item') || s.filteredBoard : s.filteredDictionary;
            case 'glossary': return openedItem(origin,'details.study-entry','term') || s.filteredGlossary;
            case 'board': return openedItem(origin,'details.board-risk','risk') || s.agenda;
            case 'library': return sourceNode(origin)?.closest?.('.study-progress,.study-mark')
                ? [s.literacyScore,s.readBooks,s.knownTools]
                : s.view === 'books' ? ['agile','data','leadership'].flatMap(k=>s.booksByTheme?.(k)?.map(b=>b.id) || []) :
                    ['delivery','data','collab'].flatMap(k=>s.toolsByStack?.(k)?.map(b=>b.id) || []);
            case 'feed': return [s.currentLesson?.term,s.quizState,s.lastChoice,s.scoreChange];
            case 'canvas': return s.canvasData;
            case 'kpi': return s.generatedPrompt;
            case 'roi': case 'dt_tracker': return s.results;
            case 'legacy': case 'sprintcheck': return s.analysis;
            case 'capex': return {stats:s.stats, lines:s.analysis};
            case 'squad': return {stats:s.stats,roles:s.roster?.map(member=>member.id).sort()};
            case 'ticker': return s.burnRatePerMinute;
            case 'vendor': return s.step === 'sim' ? [s.sim?.trust,s.sim?.savings,s.sim?.round] : s.analysis;
            case 'lighthouse': return s.lighthouseData?.map(item => !!item.checked);
            case 'flow': return s.metrics;
            case 'adr': return {winner:s.winner,options:s.options,criteria:s.criteria};
            case 'repair': return s.repairKitData?.[s.activeRepair];
            case 'dumbpipe': return s.dumbPipeCalc?.result;
            case 'culture': return [s.currentScore,s.status?.label,s.history?.at(-1)?.answers];
            case 'shadow': return s.shadowAudit?.inventory;
            case 'datagov': return [s.selectedProduct?.status,s.selectedProduct?.slo,s.activeIncident?.totalCost];
            case 'assessment': return s.calculateScore;
            case 'talent': return s.talentSkills;
            case 'stats': return statistics(origin).data;
            default: return s.result;
        }
    }
    function currentMetric(id, s, data, ending, outcome, origin) {
        if (simulations.has(id) && !ending) return null;
        const read = window.AmrOutcomeReaders?.[id]?.comparisonMetric;
        if (read) return radarMetric(read(s));
        switch (id) {
            case 'dataslo': return Number.isInteger(data?.totalSlos) ? metric(data.totalSlosMet,'SLOs met','/'+data.totalSlos) : null;
            case 'ticker': return metric(s.burnRatePerMinute * 30,'30-minute meeting cost','$');
            case 'canvas': return metric(['name','owner','jobs','slo1'].filter(key => s.canvasData?.[key]?.trim()).length,'Canvas fields','/4');
            case 'lighthouse': return metric(s.lighthouseCount?.(),'Checks met','/10');
            case 'stats': {
                const stats = statistics(origin);
                return metric(stats.value,stats.label);
            }
            case 'board': return Array.isArray(data) ? metric(data.length,'Agenda questions') : null;
            case 'translator': case 'glossary': return Array.isArray(data) ? metric(data.length,'Matching entries') : null;
            case 'library': return outcome.caption.includes('progress') ? metric(s.literacyScore,'Library progress','%') : metric(s.visibleCount,'Shelf entries');
            case 'vendor': return s.step === 'sim' ? metric(s.sim?.savings,'Negotiated savings','%') : metric(data?.leverage,'Leverage','/100');
            case 'culture': return metric(s.currentScore,'Cultural debt','%');
            case 'shadow': return metric(s.shadowAudit?.summary?.highRiskCount,'High-risk tools');
        }
        const definition = metricFields[id];
        if (!definition) return null;
        const target = id === 'squad' || id === 'capex' ? data?.stats : id === 'adr' ? data?.winner : data;
        return metric(get(target,definition[0]),definition[1],definition[2]);
    }
    const guide = {
        kpi:'Check who benefits, what changes for them, and how you will measure it before using the prompt.',
        ticker:'Change the headcount or blended hourly rate and check the cost of the same 30-minute meeting.',
        squad:'Change one role and compare velocity, quality and alignment for the new squad.',
        vendor:'Compare the savings from this negotiation round with the trust still available for the next one.',
        repair:'Try the first step in the selected prescription and review the symptom again.',
        stats:'Compare the visitor count with tool uses for the same period.'
    };
    function studyStep(id, s, data) {
        switch (id) {
            case 'translator':
                if (Array.isArray(data) && !data.length) {
                    if (s.translatorView !== 'reporting' && s.filteredBoard?.length) return 'Choose Board reporting to see the examples with this search.';
                }
                if (s.translatorView === 'reporting') {
                    if (Array.isArray(data) && !data.length) {
                        const hint = s.filteredDictionary?.length ? 'Choose Dictionary to see translations with this search. ' : '';
                        return hint + (s.boardFilter && s.boardFilter !== 'all'
                            ? 'Choose All discussions to widen the search, or use Show all pairings to clear both filters.'
                            : 'Try a shorter search term or use Show all pairings to browse the board examples.');
                    }
                    return Array.isArray(data) ? 'Open “Metrics behind this example” on a pairing to see the technical measure and the financial outcome to check.' :
                        'Use Copy pairing to take the technical measure and financial outcome into your board report.';
                }
                return Array.isArray(data) && !data.length ? 'Try a shorter banking or engineering term, or use Clear search to see all translations.' :
                    'Read the banking and engineering terms side by side. Use Copy translation to share the explanation.';
            case 'glossary':
                return Array.isArray(data) && !data.length ? 'Try a shorter term or a chapter number, or use Clear search to browse the glossary.' :
                    Array.isArray(data) && data.length > 1 ? 'Open a matching term to read its definition and chapter reference.' :
                        'Read the definition and its chapter reference. Use Copy definition if you want to keep it.';
            case 'board':
                if (!Array.isArray(data)) return 'Read the evidence and the question for the CEO. Select Add question to agenda if it belongs in your meeting.';
                return data.length ? 'Review your selected questions, then use Copy agenda to take them into your meeting.' :
                    'Open a risk that matters to your meeting, then select Add question to agenda beside it.';
            case 'library': {
                const books = s.view === 'books';
                const catalog = books ? s.books : s.techStack, completed = books ? s.readBooks : s.knownTools;
                if (catalog?.length && catalog.every(item => completed?.includes(item.id))) {
                    const revisit = s.visibleCount ? 'Revisit a resource here' : 'Use Show all items to revisit a resource';
                    return books ? 'You have marked every book as read. '+revisit+', or switch to Tech stack.' :
                        'You have marked every tool as familiar. '+revisit+', or switch to Strategy books.';
                }
                if (s.visibleCount !== 0) return books ? 'Read a book summary, then use Mark as read when you finish the book.' :
                    'Read a tool’s description, then use Mark as familiar if you know it.';
                if (s.showRemaining) return 'Use Show all items to include completed resources and clear the search, then narrow it again if needed.';
                return 'Try a broader search or use Show all items to see the whole shelf.';
            }
        }
    }
    // These tools interpolate private inputs into their advice. Keep that advice
    // in the original report only, including when reading a pre-upgrade receipt.
    const privateAdvice = Object.freeze({
        shields:'Check both the customer cap and transaction limit. Rerun the stress case before widening the sandbox.',
        fintechplan:'Compare the response window with your internal capability before choosing whether to build or partner.',
        piicarry:'Check retention requirements and the modeled impact of deleting eligible records.',
        reskill:'Identify the roles learners can move into and agree how to measure successful redeployment.',
        nbc:'Compare daily alerts with adviser capacity before changing the confidence threshold.',
        storyboard:'Review the lowest-scoring frame and repeat the audit after making one change.',
        'talent-radar':'Review the largest capability gap and check whether the team can cover it.',
        flywheel:'Audit the lowest-rated handoff for friction and assign someone to improve that connection.',
        regsim:'Review the system with the highest modeled impact for this regulation.'
    });
    function safeRecord(record) {
        const s=record?.snapshot;
        if (!s || !Object.hasOwn(privateAdvice,s.tool) || typeof s.nextStep!=='string' || s.nextStep===privateAdvice[s.tool]) return record;
        return {...record,snapshot:{...s,nextStep:privateAdvice[s.tool]}};
    }
    // Only fields written by the tool's rules may become advice. In particular,
    // some report titles, frame names and generated prompts contain user text.
    const adviceField = {
        mysteryshop:'action', excel:'action', goldilocks:'action', mmr:'action', memo:'action',
        vested:'action', eagles:'action',
        'three-r':'action', 'cultural-debt':'action', 'bilingual-compass':'prescription',
        vendor:'strategy', sprintcheck:'prescription', adaptation:'advice',
        govquadrant:'migrationPath.0.action', labaudit:'reorg.requiredAction', empiricism:'fixes.0',
        featurefactory:'fixes.0', safetyplan:'prioritized.0.phases.0.action',
        adaptflywheel:'bottleneckActions.0',
        claylayer:'primaryStrategy', threelevelai:'phasing.0.action', geology:'roadmap.0.action',
        repair:'prescription.0', readiness:'nextChapter',
        andoncord:'insights.0', omar2015:'lesson', workingsoftware:'lesson', 'national-rails':'lesson', clapforred:'lesson'
    };
    function nextStep(id, panel, s, data, ending) {
        if (Object.hasOwn(privateAdvice,id)) return privateAdvice[id];
        if (id==='roi' && data) {
            if (data.roiPercent==null) return 'Check for missing setup or staffing costs before estimating the return.';
            const net=data.netProfit1Year ?? data.roiPercent;
            return net<0 ? 'Compare the first-year shortfall with realistic cost cuts or additional benefits.' :
                net===0 ? 'At break-even, test what happens if costs rise or benefits arrive late.' :
                'Check whether the projected benefits can last the full year.';
        }
        if (id==='twoinbox' && data) return data.pairStrength<70 ?
            'Compare the leads’ specialties and risk appetites. Agree who can make a difficult decision before swapping KPIs.' :
            'Test whether each lead can explain the other role’s KPI. Strong specialization alone cannot show readiness to switch.';
        if (id === 'feed') return s.currentLesson?.quiz?.why || 'Review the lesson and its banking example.';
        const study = studyStep(id,s,data);
        if (study) return study;
        if (id === 'hiddenspread' && data?.mostExposed?.ripeness) return 'Review the top-ranked product. Its exposure rating is '+data.mostExposed.ripeness+'.';
        if (id === 'agilecompliance') {
            const gap = data?.regResults?.find(row => row.gaps?.length)?.gaps[0];
            if (gap?.action) return gap.action;
        }
        if (id === 'risksim' && ending) {
            return data?.status === 'DELAYED' ? 'Replay the negotiation and protect launch speed while maintaining trust.' :
                data?.status === 'APPROVED' ? 'Review which choices kept both trust and launch speed above the approval thresholds.' :
                    'Try a choice that builds trust with the risk officer, then check its effect on launch speed.';
        }
        const authored = adviceField[id] && get(data,adviceField[id]);
        if (typeof authored === 'string' && authored.trim()) return authored.trim();
        const note = panel.querySelector?.('.radar-result-note,.sim-model-note')?.textContent?.replace(/^\s*Reading your result\s*/i,'').trim();
        return note || window.forgeFieldGuides?.[id]?.[1] || guide[id] ||
            (simulations.has(id) ? 'Review the recorded choices and try a different choice in the same scenario.' :
                'Review the result breakdown, change one assumption and run the same task again.');
    }
    function snapshot(id,panel,origin,outcome) {
        if (!outcome?.caption || !window.AmrOutcomeReaders?.[id] || !panel) return null;
        const s = window.Alpine.$data(panel);
        const ending = simulations.has(id) && isEnding(panel);
        const data = resultData(id,s,panel,origin,ending);
        const measure = currentMetric(id,s,data,ending,outcome,origin);
        let measures = simulations.has(id) ? window.BookSimDecision?.measuresFor?.(panel,id) || [] : [];
        if (id==='dataswamp') measures = [
            metric(data?.annualDataTax,'Annual estimate','$'), metric(data?.teamSize,'Team size'),
            metric(data?.hoursWasted,'Hours lost per week'), metric(data?.hourlyRate,'Hourly cost','$')
        ].filter(Boolean);
        if (id==='twoinbox') measures=[metric(data?.pairStrength,'Pair strength','/100')].filter(Boolean);
        if (id==='national-rails' && ending) {
            const claim=metric(data?.state?.defaultChannelClaim,'Default-channel claim','/100');
            measures=[claim,...measures.filter(m=>!['Default-channel claim','Customer adoption'].includes(m.label))].filter(Boolean);
        }
        const advice = nextStep(id,panel,s,data,ending);
        return {
            tool:id, taskKey:task(id,s,panel,origin,ending),
            fingerprint:digest([outcome.caption,outcome.tone,data,measures,ending && s.metrics,advice]),
            kind:simulations.has(id) ? (ending?'simulation':'decision') : documents.has(id) ? 'document' : lookups.has(id) ? 'lookup' : 'result',
            caption:outcome.caption, tone:outcome.tone || 'neutral', metric:measure, measures,
            nextStep:advice
        };
    }
    function amount(m) {
        if (m.label==='Friction' && m.unit==='×') return new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(m.value)+'×';
        if ((m.unit === '$' || m.unit === '$M') && m.value<0) return '−'+amount({...m,value:-m.value});
        const number = m.value && Math.abs(m.value)<.001 ?
            m.value.toLocaleString('en-US',{maximumSignificantDigits:3}) : numbers.format(m.value);
        if (m.unit === '$' || m.unit === '$M') return '$'+number+(m.unit === '$M' ? 'M' : '');
        const duration = m.unit.trim();
        if (['months','days','weeks','points'].includes(duration)) return number+' '+(Math.abs(m.value) === 1 ? duration.slice(0,-1) : duration);
        return number+m.unit;
    }
    // Some captions are sentences with their own full stop.
    const sentence = text => text.replace(/\.$/,'')+'.';
    function pairedChanges(previous,current) {
        const rails=current.tool==='national-rails';
        if ((!rails && current.tool!=='twoinbox') || current.kind==='decision' || previous.kind==='decision') return null;
        const secondary=rails?'Default-channel claim':'Pair strength';
        const second=s=>s.measures?.find(m=>m.label===secondary && m.unit==='/100');
        const pairs=[[previous.metric,current.metric],[second(previous),second(current)]];
        // Older receipts did not retain the second measure. Never infer it
        // from the badge or the other reading.
        if (!pairs.every(([a,b])=>a && b && a.label===b.label && a.unit===b.unit &&
            Number.isFinite(a.value) && Number.isFinite(b.value))) return null;
        const [first,next]=pairs.map(([a,b])=>Math.sign(b.value-a.value));
        return {pairs,first,next,tradeoff:first*next<0};
    }
    function compareSwamp(previous, current) {
        const metricFor=(snap,label)=>snap.measures?.find(m=>m.label===label)?.value;
        const before=metricFor(previous,'Annual estimate'), after=metricFor(current,'Annual estimate');
        if (!Number.isFinite(after)) return null;
        const old=previous.metric?.value, next=current.metric?.value;
        const score=Number.isFinite(old)&&Number.isFinite(next) ?
            (old===next ? 'Swamp index unchanged at '+next+'/5.' : 'Swamp index '+old+' → '+next+'/5.') : '';
        if (!Number.isFinite(before)) return {changed:true, cue:'Annual estimate available',
            summary:'Previous cost unavailable. Current estimate '+amount({value:after,unit:'$'})+' per year. '+score};
        if (before===after) return null;
        const delta=after-before;
        const cash=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:Math.abs(n)>=1e6?'compact':'standard',maximumFractionDigits:2,minimumFractionDigits:0}).format(n);
        const cue='Annual cost '+(delta>0?'+':'−')+cash(Math.abs(delta));
        const rate=before?' ('+numbers.format(Math.round(Math.abs(delta)*1000/before)/10)+'%)':'';
        const changes=['Team size','Hours lost per week','Hourly cost'].flatMap(label=>{
            const a=metricFor(previous,label), b=metricFor(current,label);
            return Number.isFinite(a)&&Number.isFinite(b)&&a!==b ? [label+' '+numbers.format(a)+' → '+numbers.format(b)] : [];
        });
        return {changed:true,cue,summary:cue+rate+', from '+cash(before)+' to '+cash(after)+'. '+
            (changes.length?changes.join(' · ')+'. ':'')+score};
    }
    function compare(previous, current) {
        if (!previous || !current || previous.tool !== current.tool || previous.taskKey !== current.taskKey) return null;
        if (previous.fingerprint === current.fingerprint) return {changed:false,cue:'Same result', summary:'This result matches your previous run.'};
        if (current.tool==='dataswamp') {
            const comparison=compareSwamp(previous,current);
            if (comparison) return comparison;
        }
        const movement=pairedChanges(previous,current);
        if (movement && (movement.first || movement.next)) {
            const {pairs,tradeoff}=movement;
            const labels=current.tool==='twoinbox'?['Swap','Pair']:['Adoption','Claim'];
            const cue=(tradeoff?'Trade-off · ':'')+pairs.map(([a,b],i)=>{
                const suffix=b.unit==='%'?'%':'';
                return labels[i]+' '+a.value+suffix+'→'+b.value+suffix;
            }).join(' · ');
            const lines=pairs.map(([a,b],i)=>{
                const label=i ? (current.tool==='twoinbox'?'pair strength':'default-channel claim') : b.label;
                if (b.value===a.value) return label+' stayed at '+amount(b);
                return label+(b.value>a.value?' rose from ':' fell from ')+amount(a)+' to '+amount(b);
            });
            let summary=(tradeoff?'Trade-off · ':'')+lines.join(tradeoff?' while ':' and ')+'.';
            if (previous.tone!==current.tone) summary+=' The verdict changed from '+previous.caption.split(' · ')[0]+' to '+current.caption.split(' · ')[0]+'.';
            return {changed:true,cue,summary,tradeoff};
        }
        const headline = previous.metric, latestHeadline = current.metric;
        const oldMeasures = [headline,...(previous.measures || [])].filter(Boolean);
        const changes = [];
        for (const b of [latestHeadline,...(current.measures || [])].filter(Boolean)) {
            const a = oldMeasures.find(m => m.label === b.label && m.unit === b.unit);
            if (!a || amount(a) === amount(b) || changes.some(change => change.after.label === b.label)) continue;
            changes.push({before:a, after:b});
            if (changes.length === 2) break;
        }
        if (changes.length) {
            const {before:a,after:b} = changes[0];
            const cue = b.label+' '+amount(a)+' → '+amount(b);
            let summary = changes.map(({before,after}) => after.label+(after.value > before.value ? ' rose from ' : ' fell from ')+
                amount(before)+' to '+amount(after)+'.').join(' ');
            if (current.tool === 'mysteryshop') {
                if (b.value > 1) summary += ' Your journey has '+amount(b)+' the friction of the comparison journey.';
                else if (b.value === 1) summary += ' The two journeys have equal weighted friction.';
                else summary += ' Your journey now has less weighted friction than the comparison journey.';
            } else if (current.tone !== previous.tone || current.caption !== previous.caption &&
                (current.kind === 'simulation' || current.caption.includes(' · ') &&
                current.caption.split(' · ')[0] !== previous.caption.split(' · ')[0])) summary += ' Current result: '+sentence(current.caption);
            return {changed:true,cue,summary};
        }
        if (previous.caption !== current.caption) {
            return {changed:true,cue:current.caption,summary:'Previously: '+sentence(previous.caption)+' This run: '+sentence(current.caption)};
        }
        if (current.tool === 'library' && previous.nextStep !== current.nextStep) {
            return {changed:true,cue:'Shelf progress changed',summary:'Your completion status changed. '+current.caption};
        }
        const detail = current.kind === 'document' ? 'The document changed' : current.kind === 'lookup' ? 'The matching entries changed' :
            current.kind === 'decision' ? 'The decision details changed' : 'The report details changed';
        const steady = headline && latestHeadline && headline.label === latestHeadline.label && headline.unit === latestHeadline.unit ?
            latestHeadline.label+' stayed at '+amount(latestHeadline)+'.' : 'The headline is unchanged.';
        return {changed:true,cue:detail+'.',summary:detail+'. '+steady};
    }
    // A draft can identify an existing task before it has produced a new report.
    function taskKeyFor(id, panel) {
        const simulation = simulations.has(id), ending = simulation && isEnding(panel);
        const stage = simulation && !ending ? window.BookSimDecision?.currentStageFor?.(panel, id) : undefined;
        return task(id, window.Alpine.$data(panel), panel, null, ending, stage);
    }
    window.AmrComparisons = Object.freeze({snapshot,compare,pairedChanges,taskKeyFor,supportsTasks,defaultKey,safeRecord,dataSwampThresholds,isLookup:id=>lookups.has(id)});
})();
