/* Read the same committed models as the Forge reports. Never copy a reader's
   free-form text, names, code, or generated document into a mascot bubble. */
(() => {
    'use strict';
    const readers = window.AmrOutcomeReaders ||= {};
    const format = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
    function metric(value, prefix = '', suffix = '') {
        if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return '';
        if (!Number.isFinite(Number(value))) return '';
        // A loss reads −$5M, with the sign before the currency.
        if (prefix === '$' && value < 0) return '−$' + format.format(-value) + suffix;
        return prefix + format.format(Number(value)) + suffix;
    }
    function outcome(caption, tone = 'neutral') {
        return caption ? { caption, tone } : null;
    }
    function toneOf(color) {
        if (/^text-(green|emerald)-|^text-primary$/.test(color)) return 'positive';
        if (/^text-(red|rose|orange|amber|yellow)-|^text-(risk|warn)$/.test(color)) return 'caution';
        return 'neutral';
    }
    // Grade, readiness and verdict fields below are authored by these tools.
    // The explanatory suffix in some reports is longer than the actor's bubble.
    function graded(label, detail, tone) {
        if (typeof label !== 'string' || !label.trim()) return null;
        const headline = label.split(' — ')[0];
        return outcome(detail ? headline + ' · ' + detail : headline, tone);
    }
    const verdict = (r, detail, tone = toneOf(r.verdictColor ?? r.color)) => graded(r.verdict, detail, tone);
    const grade = (label, good, bad) => good.includes(label) ? 'positive' : bad.includes(label) ? 'caution' : 'neutral';

    const reports = {
        mysteryshop: r => outcome(r.delta ? r.driver + metric(r.ratio, ' · ', '× friction') : 'Equal friction',
            r.delta > 0 ? 'caution' : r.delta < 0 ? 'positive' : 'neutral'),
        unbundle: r => outcome(metric(r.totals?.endErosionPct, 'Projected revenue erosion ', '%')),
        fintechplan: r => graded(r.recommendation, metric(r.response_urgency, 'urgency ', '/10')),
        hiddenspread: r => verdict(r, metric(r.totalAsymmetry, 'asymmetry ', '/100')),
        dumbpipecost: r => r.months_to_negative === null ? outcome('Margin stays positive in the 10-year model.', 'positive')
            : outcome(metric(r.months_to_negative, 'Months to negative margin: '), 'caution'),
        piicarry: r => verdict(r, metric(r.toxicity, 'toxicity ', '/100')),
        excel: r => verdict(r, metric(r.annualCost, '$', ' annual cost'), grade(r.verdict, [], ['AUTOMATE','KILL SWITCH'])),
        excelfactory: r => outcome(metric(r.annualErrors, '', ' modeled errors per year')),
        geology: r => verdict(r, metric(r.totalLatency, '', ' ms total latency')),
        greenlight: r => graded(r.fordRagStage, metric(r.protocolMaturity, 'protocol maturity ', '/100'), toneOf(r.ragColor)),
        safetyplan: r => graded(r.safetyLevel, metric(r.safetyScore, 'safety ', '/100'), grade(r.safetyLevel, ['HEALTHY'], ['AT RISK','CRITICAL'])),
        agilecompliance: r => graded(r.overallRisk && r.overallRisk + ' gap risk', metric(r.overallCoverage, '', '% coverage'), grade(r.overallRisk, ['LOW'], ['MEDIUM','HIGH'])),
        bioniceconomics: r => verdict(r, metric(r.totalSavedHoursPerWeek, '', ' h saved weekly')),
        aivelocity: r => graded(r.maturityTier, metric(r.compositeMultiplier, '', '× productivity'), toneOf(r.maturityColor)),
        velvalue: r => graded(r.classification, metric(r.correlation, 'correlation '), toneOf(r.classColor)),
        guardrails: r => outcome(metric(r.overallReduction, 'Modeled wait reduction ', '%')),
        dpcanvas: r => graded(r.readinessLabel, metric(r.readiness, '', '% ready'), grade(r.readinessLabel, ['READY TO PUBLISH'], ['INCOMPLETE'])),
        datacontract: r => outcome(metric(r.summary?.fieldCount, 'Fields in the compiled contract: ')),
        datamesh: r => graded(r.meshHealth, metric(r.totalDomains, 'domains: '), toneOf(r.meshColor)),
        lineage: r => outcome(metric(r.healthScore, 'Lineage health ', '/100')),
        dataslo: r => graded(r.healthLabel, Number.isFinite(r.totalSlosMet) && Number.isFinite(r.totalSlos) ? r.totalSlosMet + '/' + r.totalSlos + ' SLOs met' : '', toneOf(r.healthColor)),
        vsfunding: r => verdict(r, metric(Number.isFinite(r.totalDelta) ? r.totalDelta / 1e6 : null, '$', 'M projected delta')),
        vsm: r => graded(r.leanClass, metric(r.leadTimeDays, 'lead time ', ' days'), toneOf(r.leanColor)),
        ias38: r => graded(r.riskLevel && r.riskLevel + ' accounting risk', '', toneOf(r.riskColor)),
        twoinbox: r => verdict(r, [metric(r.pairStrength,'pair strength ','/100'),
            metric(r.swapKpiStrength,'KPI swap readiness ','/100')].filter(Boolean).join(' · ')),
        vendorpyramid: r => graded(r.healthVerdict, metric(r.totalVendors, 'vendors: '), toneOf(r.healthColor)),
        vested: r => verdict(r, metric(r.bonusPaidM, '$', 'M bonus'), r.verdict === 'CONTRACT WORKING' ? 'positive' : toneOf(r.verdictColor)),
        goldilocks: r => verdict(r, metric(r.score, 'gate ', '/10')),
        bubblekit: r => graded(r.bubble, metric(r.overall, 'kit score ', '/100'), toneOf(r.color)),
        shields: r => verdict(r, metric(r.volumeCap?.capitalImpactPct, '', '% capital impact')),
        charter: r => graded(r.readinessLabel, metric(r.readinessScore, '', '% ready'), toneOf(r.readinessColor)),
        roadmap12: r => outcome(metric(r.adjustedWeeks, 'Risk-adjusted schedule: ', ' weeks')),
        franchise: r => outcome(metric(r.totalCost, '$', ' modeled scale-up cost')),
        scaleroadmap: r => verdict(r, metric(r.horizonUsed, '', ' months planned')),
        turnaround: r => graded(r.riskLabel && r.riskLabel + ' risk', metric(r.successProbability, '', '% modeled chance of success'), toneOf(r.riskColor)),
        skillmatrix: r => verdict(r, metric(r.bilingualScore, 'bilingual score ', '/100')),
        reskill: r => r.verdict === 'NO MODULES' ? null : verdict(r, metric(r.redeploymentGoal, 'redeployment goal: ')),
        jargonbuilder: r => verdict(r, metric(r.communicationHealth, 'communication health ', '/100')),
        claylayer: r => verdict(r, metric(r.resistanceScore, 'resistance ', '/100')),
        nbc: r => r.verdict === 'NO TRIGGERS' ? null : verdict(r, metric(r.dailyAlerts, 'daily alerts: ')),
        eagles: r => r.verdict === 'NO SKILLS' ? null : verdict(r, metric(r.reframeScore, 'reframe score ', '/100')),
        mmr: r => verdict(r, metric(r.total, 'reinvention ', '/25')),
        storyboard: r => verdict(r, metric(r.authenticity, 'authenticity ', '/100')),
        reversementor: r => outcome(metric(r.matchingScore, 'Mentor match ', '/100')),
        memo: r => verdict(r, metric(r.clarity, 'clarity ', '/100')),
        policyencoder: r => outcome(metric(r.coverage?.testCount, 'Tests in the compiled policy: ')),
        threelevelai: r => verdict(r, '', grade(r.verdict, ['BIONIC READY','AGENTIC READY'], ['BUILD FOUNDATIONS FIRST'])),
        aikillswitch: r => outcome(metric(r.triggers?.length, 'Automatic stop triggers in the plan: ')),
        adaptflywheel: r => verdict(r, metric(r.rotationSpeed, 'rotation ', '/100'), r.verdict === 'GOOD ROTATION' ? 'positive' : toneOf(r.verdictColor)),
        flywheel: r => verdict(r, metric(r.momentum, 'momentum ', '/100')),
        threephaseroadmap: r => verdict(r, metric(r.coherence, 'coherence ', '/100')),
        'three-r': r => r.verdict === 'EMPTY' ? null : verdict(r, metric(r.buckets?.RETRAIN, 'retrain: ')),
        phygital: r => verdict(r, metric(r.utilizationPct, '', '% utilization')),
        onyx: r => verdict(r, metric(r.totalNetBenefit, '$', 'M net benefit per year'))
    };
    for (const [id, describe] of Object.entries(reports)) {
        readers[id] = panel => {
            const result = window.Alpine.$data(panel).result;
            return result && !result.error ? describe(result) : null;
        };
    }

    // These workspaces publish derived live previews or use distinct model roots.
    const workspaces = {
        legacy: m => {
            const r = m.analysis;
            return r && graded(r.archetype, metric(r.riskScore, 'risk ', '/100'),
                r.archetype?.startsWith('THE BLACK BOX') || r.archetype?.startsWith('TECHNICAL DEBT') ? 'caution' : 'neutral');
        },
        squad: m => m.roster.length ? graded(m.stats.status, metric(m.stats.velocity, 'velocity '),
            grade(m.stats.status, ['OPTIMIZED'], ['HEADLESS CHICKEN','BLOATED','FRAGILE','STALLED'])) : null,
        ticker: m => outcome(metric(m.burnRatePerMinute * 30, '$', ' for a 30-minute meeting')),
        canvas: m => {
            const filled = ['name','owner','jobs','slo1'].filter(key => m.canvasData[key]?.trim()).length;
            return outcome(filled + '/4 canvas fields filled.');
        },
        capex: m => m.analysis?.length ? outcome(metric(m.stats.ratio, '', '% of estimated cost is CapEx')) : null,
        vendor: m => {
            if (m.step === 'sim' && m.sim?.history?.at(-1)?.role === 'bot') {
                return outcome(metric(m.sim.savings, 'Negotiated savings ', '%') + ' · trust ' + m.sim.trust + '/100');
            }
            const r = m.analysis;
            return m.step === 'analysis' && r ? graded(r.readiness, metric(r.leverage,'leverage ','/100'),
                grade(r.readiness,['READY TO RENEGOTIATE'],['WEAK POSITION'])) : null;
        },
        lighthouse: m => {
            const status = m.getLighthouseStatus();
            return graded(status.title, m.lighthouseCount() + '/10 checks met', grade(status.title, ['GREEN LIGHT'], ['AMBER LIGHT','RED LIGHT']));
        },
        roi: m => {
            const r = m.results;
            if (!r) return null;
            if (r.roiPercent == null) return outcome('No upfront cost to recover.');
            const net = r.netProfit1Year ?? r.roiPercent;
            const payback = r.compactPayback || (typeof r.paybackMonths === 'number' ?
                (r.paybackMonths===0 ? 'under 0.1 mo payback' : metric(r.paybackMonths, '', ' mo payback')) : 'no payback');
            const headline = net === 0 ? 'Break-even in year one' : (r.roiText || metric(r.roiPercent,'','%'))+' year one';
            return outcome(headline+' · '+payback, net < 0 ? 'caution' : net > 0 ? 'positive' : 'neutral');
        },
        flow: m => m.metrics && verdict(m.metrics, metric(m.metrics.efficiency,'','% flow efficiency')),
        adr: m => m.winner && outcome(metric(m.winner.total,'Leading weighted score: ')),
        kpi: m => {
            if (m.step !== 5 || m.loading || !m.generatedPrompt) return null;
            const filled = ['project','who','pain','value'].filter(key => m.form[key]?.trim()).length;
            return outcome('KPI prompt ready · ' + filled + '/4 brief fields filled.');
        },
        repair: m => {
            const selected = m.activeRepair == null ? null : m.repairKitData[m.activeRepair];
            return selected && outcome(selected.symptom + ' · ' + selected.prescription.length + ' repair steps');
        }
    };
    for (const [id, describe] of Object.entries(workspaces)) {
        readers[id] = panel => describe(window.Alpine.$data(panel)) || null;
    }
})();
