/* Only read a diagnostic's published metrics and its authored verdict. */
(() => {
    'use strict';
    const readers = window.AmrOutcomeReaders ||= {};
    const scope = panel => window.Alpine?.$data(panel);
    const at = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
    const numeric = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
        && Number.isFinite(Number(value));
    const positive = new Set(['SUSTAINABLE', 'SAFE', 'AGILE BANK', 'Innovation', 'Safety', 'Solid',
        'SOLID INVESTMENT', 'The Chameleon', 'Manageable', 'B', 'Outcome']);
    const caution = new Set(['Elevated', 'Needle Drift — uncentred but no named trap', 'Mild Silos']);
    function verdictTone(label, color) {
        if (positive.has(label)) return 'positive';
        if (caution.has(label)) return 'caution';
        if (/\btext-(green|emerald|success)\b/.test(color)) return 'positive';
        if (/\btext-(red|amber|yellow|orange|risk|warn|danger)\b/.test(color)) return 'caution';
        return 'neutral';
    }
    function summarize(object, labelKey, colorKey, metricKey, display) {
        if (!object || object.error) return null;
        const label = at(object, labelKey);
        if (typeof label !== 'string' || !label.trim()) return null;
        const value = at(object, metricKey);
        const metric = numeric(value) ? display.replace('#', String(value)) : '';
        return { tone:verdictTone(label, colorKey ? at(object, colorKey) : ''),
            caption:metric ? label + ' · ' + metric : label };
    }
    // The numeric fields below have different directions. The tool's own verdict badge
    // decides the reaction, including cases where a veto changes the reported grade.
    const results = {
        compdef: ['verdict','verdictColor','avgDefense','defense #/100'],
        expgap: ['verdict','verdictColor','experienceGapIndex','gap index #'],
        marginrisk: ['verdict','verdictColor','projectedErosionRate','#% projected erosion'],
        dataswamp: ['classification','classColor','swampIndex','swamp index #/5'],
        batchgauge: ['verdict','verdictColor','readinessScore','#% ready'],
        singleview: ['verdict','verdictColor','empathyScore','empathy #/100'],
        silodensity: ['severity','severityColor','siloDensityIndex','silo density #/100'],
        excelfragility: ['portfolio','color','portfolioFragility','fragility #/100'],
        esgchain: ['portfolio','color','greenwashRisk','#% greenwashing risk'],
        'cultural-debt': ['verdict','verdictColor','total','culture score #/25'],
        hippo: ['verdict','verdictColor','hippoScore','HIPPO index #/100'],
        watermelonscan: ['verdict','verdictColor','honestyScore','honesty #%'],
        blameidx: ['fordRAG','fordColor','blameIndex','blame index #/100'],
        labaudit: ['verdict','verdictColor','organRejectionProb','#% rejection probability'],
        psysafety: ['zone','zoneColor','composite','safety #/100'],
        empiricism: ['persona','color','score','empiricism #/100'],
        dodaudit: ['maturityTier','tierColor','coverageScore','#% coverage'],
        zombiescrum: ['zone','zoneColor','zombieIndex','zombie index #/100'],
        waterscrumfall: ['verdict.label','verdict.color','speedLossPct','#% speed loss'],
        featurefactory: ['zone','zoneColor','factoryIndex','factory index #/100'],
        govgap: ['severity','severityColor','gapScore','governance gap #/100'],
        govquadrant: ['quadrant','quadrantColor','governanceMaturity','#% governance maturity'],
        shadowrisk: ['aggregateLevel','aggregateColor','avgRisk','average risk #/100'],
        cloudbillshock: ['verdict','color','shockProb','#% bill shock probability'],
        p2pready: ['tier','tierColor','readiness','readiness #/100'],
        maturity: ['maturityStage','stageColor','effectiveLevel','level #/5'],
        zombieproj: ['portfolioHealth','healthColor','avgScore','zombie score #/100'],
        adaptation: ['archetype','color','aq','adaptability #/100'],
        'bilingual-compass': ['trapTitle','trapColor','needleScore','needle score #/100'],
        'talent-radar': ['verdict','verdictColor','roleFit','role fit #/100'],
        boardroom: ['verdict','verdictColor','consensusScore','consensus #/100'],
        resisttype: ['riskLevel','riskColor','avgResistance','#% resistance'],
        // Strategy postures describe allocation preferences; their display colors identify categories.
        stratcompass: ['posture',null,'balanceScore','balance #/100'],
        agenticready: ['currentTier','tierInfo.color','readiness','readiness #/100'],
        factsaudit: ['reviewStatus','gradeColor','overallAvg','FACTS score #/5'],
        factspentest: ['verdict','verdictColor','totalScore','defense #/100'],
        ailockin: ['verdict','color','lockInIndex','lock-in #/100'],
        invismap: ['verdict','verdictColor','trustPremium','trust premium #/100'],
        superapp: ['tier','tierColor','displacementScore','displacement #/100'],
        embedthreat: ['verdict','verdictColor','totalAsymmetry','asymmetry #/10'],
        detector: ['verdict','color','score','trust #/100'],
        readiness: ['verdict','verdictColor','finalScore','readiness #/100'],
        boardtriage: ['tier.label','tier.color','confidence','board confidence #/100'],
        repairkit: ['tier.label','tier.color','overall','severity #/100'],
        cognitive: ['zone','color','score','cognitive load #%']
    };
    for (const [id, descriptor] of Object.entries(results)) {
        readers[id] = panel => summarize(scope(panel)?.result, ...descriptor);
        // Keep comparisons on the same model field and scale as the displayed diagnostic.
        readers[id].comparisonMetric = state => ({
            value:at(state.result, descriptor[2]), display:descriptor[3]
        });
    }

    Object.assign(readers, {
        fintechimmune(panel) {
            const model = scope(panel);
            const r = model?.showingResults && model.result;
            if (!r?.verdict || !numeric(r.immunityScore)) return null;
            return { tone:r.verdict === 'IMMUNE' ? 'positive' : 'caution', caption:r.verdict + ' · immunity ' + r.immunityScore + '/100' };
        },
        dumbpipe: panel => summarize(scope(panel)?.dumbPipeCalc?.result, 'verdict','color','score','utility risk #/100'),
        dt_tracker: panel => summarize(scope(panel)?.results, 'verdict','color','roi24','two-year ROI #%'),
        sprintcheck: panel => summarize(scope(panel)?.analysis, 'weather','color','score','#% sprint success probability'),
        culture(panel) {
            const model = scope(panel);
            if (!model?.history?.length || !model.status) return null;
            return { tone:model.status.label === 'HEALTHY' ? 'positive' : 'caution',
                caption:model.status.label + ' · cultural debt ' + model.currentScore + '%' };
        },
        shadow(panel) {
            const audit = scope(panel)?.shadowAudit;
            if (!Array.isArray(audit?.inventory) || !numeric(audit.summary?.highRiskCount)) return null;
            const count = audit.inventory.length, risk = audit.summary.highRiskCount;
            return { tone:risk > 0 ? 'caution' : 'neutral',
                caption:count + (count === 1 ? ' tool in inventory' : ' tools in inventory') + ' · ' + risk + ' high risk' };
        },
        datagov(panel) {
            const model = scope(panel);
            const product = model?.selectedProduct;
            const label = { cust360:'Customer 360', risk_engine:'Credit Risk Engine', payments:'Real-Time Payments' }[product?.id] || 'Data product';
            if (model?.selectedProduct?.status === 'critical' && model.activeIncident) {
                const cost = model.activeIncident.totalCost;
                return { tone:'caution', caption:label + ' incident' + (numeric(cost) ? ' · $' + Math.round(cost).toLocaleString('en-US') + ' impact' : '') };
            }
            if (product?.status !== 'healthy') return null;
            const slo = product.slo;
            const metric = numeric(slo?.freshness) && numeric(slo?.accuracy) ? ' · ' + Math.min(slo.freshness, slo.accuracy).toFixed(1) + '% SLO' : '';
            return { tone:'positive', caption:label + ' operational' + metric };
        },
        assessment(panel) {
            const model = scope(panel);
            if (!model?.assessmentSubmitted || !numeric(model.calculateScore?.total)) return null;
            const band = model.getAssessmentResult();
            return { tone:band.title === 'AGILE BANK' ? 'positive' : 'caution',
                caption:band.title + ' · audit score ' + model.calculateScore.total + '/75' };
        },
        tshape(panel) {
            const r = scope(panel)?.result;
            if (!Array.isArray(r?.vulnerability) || !numeric(r.collaborationReadiness)) return null;
            const gaps = r.vulnerability.length;
            return { tone:gaps ? 'caution' : 'neutral', caption:'Collaboration ' + r.collaborationReadiness +
                '/5 · ' + gaps + (gaps === 1 ? ' vulnerable domain' : ' vulnerable domains') };
        },
        talent(panel) {
            const model = scope(panel);
            if (!model?.talentSkills?.length || !model.talentManager?.getArchetype) return null;
            const label = model.talentManager.getArchetype(model.talentSkills).label;
            const tone = label === 'MEDIOCRE GENERALIST' ? 'caution' : label === 'THE BILINGUAL' ? 'positive' : 'neutral';
            return { tone, caption:'Talent profile · ' + label };
        },
        stats(panel, changed) {
            const stats = window.Alpine?.store('visitorStats');
            if (!stats?.dashboardLoaded) return null;
            const focus = changed || document.activeElement;
            const output = changed?.matches?.('output[data-amr-live]') ? changed
                : panel.contains(focus) ? focus.closest('.radar-stat-detail')?.querySelector('output[data-amr-live]') : null;
            const metric = output?.textContent.trim();
            // Only fixed-format, computed counts from the dashboard may become a caption.
            if (metric && /^\d+ (?:visitors · \d+ tool uses|events)$/.test(metric)) return { tone:'neutral', caption:metric };
            const total = stats.summary?.total_unique_visitors;
            return numeric(total) ? { tone:'neutral', caption:Number(total).toLocaleString('en-US') + ' unique visitors' } : null;
        }
    });
})();
