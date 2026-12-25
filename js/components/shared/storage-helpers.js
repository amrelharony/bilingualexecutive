/**
 * Storage Helpers — localStorage persistence for tool results
 * Provides history tracking, trend detection, and safe read/write.
 */
(function () {
    'use strict';

    var PREFIX = 'bilingual_tool_';

    // Historic component keys predate the tool registry. The canonical ID is
    // also the one used for run review, private tasks and sync receipts.
    const aliases = {
        agileCompliance:'agilecompliance', 'ai-velocity':'aivelocity', bionic:'bioniceconomics',
        charterBuilder:'charter', clayLayer:'claylayer', dataMeshBuilder:'datamesh',
        dataProductCanvas:'dpcanvas','data-slo':'dataslo', excelFactoryCost:'excelfactory',
        forge_flywheel:'flywheel', franchiseScaler:'franchise', forge_greenlight:'greenlight',
        guardrailsBuilder:'guardrails', forge_ias38:'ias38', forge_jargon:'jargonbuilder',
        'lighthouse-gate':'goldilocks', reverseMentor:'reversementor', roadmap12week:'roadmap12',
        safetyPlaybook:'safetyplan', skillsMatrix:'skillmatrix', forge_turnaround:'turnaround',
        forge_vsm:'vsm','velocity-value':'velvalue', forge_vendor:'vendorpyramid',
        'blame-index':'blameidx','dod-audit':'dodaudit','gov-quadrant':'govquadrant',
        'gov-velocity-gap':'govgap','psych-safety':'psysafety','shadow-risk-deep':'shadowrisk',
        'silo-density':'silodensity','zombie-scrum':'zombiescrum'
    };
    const ids = ('adaptflywheel datacontract dumbpipecost fintechplan geology hiddenspread lineage onyx phygital '+
        'threelevelai twoinbox unbundle agenticready readiness batchgauge boardroom compdef cultural-debt '+
        'dataswamp embedthreat expgap factsaudit factspentest fintechimmune hippo invismap labaudit marginrisk '+
        'maturity p2pready resisttype singleview stratcompass superapp tshape watermelonscan zombieproj culture').split(' ');
    const legacy = new Map([...ids.map(id=>[id,id]),...Object.entries(aliases).map(([key,id])=>[id,key])]);
    const canonical = name => Object.hasOwn(aliases,name) ? aliases[name] : name;
    const panelFor = id => legacy.has(id) && window.document?.querySelector?.('[x-show="currentTab === \''+id+'\'"]');
    const scope = () => window.AmrMemorySync?.historyScope?.() || 'device';
    function taskFor(id) {
        const api = window.AmrComparisons;
        if (!api || !legacy.has(id)) return '';
        if (api.supportsTasks(id)) return window.AmrTasks?.key(id) || api.defaultKey(id);
        const panel = panelFor(id);
        return panel?._x_dataStack ? api.taskKeyFor(id,panel) : '';
    }
    function localKey(name, task, owner=scope()) {
        const id = canonical(name);
        if (!legacy.has(id)) return PREFIX+name;
        const key = task ?? taskFor(id);
        const simple = !key || key === window.AmrComparisons?.defaultKey(id);
        // Original unnamed history stays with the unlinked browser. It is never
        // assigned retroactively to a named task or imported into a linked vault.
        if (owner==='device' && simple) return id==='culture'?'bilingual_culture_history':PREFIX+legacy.get(id);
        return PREFIX+'v2/'+owner+'/'+id+'/'+(simple?'default':key);
    }
    const progressKey = () => localKey('safetyplan')===PREFIX+'safetyPlaybook'
        ? 'safetyPlaybookProgress' : localKey('safetyplan')+'/progress';
    // Only these fields agree with the receipt's headline. Never fabricate a
    // report, supporting values, or an input draft from a remote measurement.
    const headline = {
        dataswamp:'swampIndex', marginrisk:'projectedErosionRate', batchgauge:'readinessScore',
        hippo:'hippoScore', watermelonscan:'honestyScore', boardroom:'consensusScore',
        superapp:'displacementScore', hiddenspread:'totalAsymmetry', geology:'totalLatency',
        fintechimmune:'immunityScore', psysafety:'composite', blameidx:'blameIndex',
        dodaudit:'coverageScore', govgap:'gapScore', charter:'readinessScore',
        safetyplan:'safetyScore', agilecompliance:'overallCoverage', claylayer:'resistanceScore',
        dpcanvas:'readiness'
    };
    function priorMetric(id, task, history) {
        const field = headline[id];
        if (!field || !task) return;
        const prior = window.AmrResultMemory?.get?.(id,task);
        const value = prior?.snapshot.metric?.value;
        if (!Number.isFinite(value) || !Number.isFinite(prior.savedAt)) return;
        const last=history.at(-1);
        if (last?.data?.[field] === value) return;
        history.push({timestamp:prior.savedAt,date:new Date(prior.savedAt).toLocaleDateString(),
            data:{[field]:value},measurementOnly:true});
    }
    function saveToolResult(name, result, maxHistory=5) {
        const id=canonical(name);
        if (window.RunReview?.isPreview(id)) return false;
        const task=taskFor(id);
        const history=loadToolHistory(name);
        priorMetric(id,task,history);
        history.push({timestamp:Date.now(),date:new Date().toLocaleDateString(),data:result});
        return safeStorage.setJSON(localKey(name,task),history.slice(-maxHistory));
    }

    function loadToolHistory(name) {
        const rows=safeStorage.getJSON(localKey(name),[]);
        return Array.isArray(rows) ? rows : [];
    }
    function historyForPrompt(name) {
        if (window.RunReview?.isPreview(canonical(name))) return [];
        return loadToolHistory(name).map(row=>row.data).filter(Boolean);
    }

    /**
     * Get trend direction for a specific metric key across history.
     * @param {Array} history - Array from loadToolHistory()
     * @param {string} key - Dot-notation path to the metric (e.g., 'score', 'metrics.trust')
     * @returns {'improving'|'worsening'|'stable'|'insufficient'}
     */
    function getTrend(history, key, toolId) {
        if (toolId && window.RunReview?.isPreview(toolId)) return 'insufficient';
        if (!history || history.length < 2) return 'insufficient';

        function getNestedValue(obj, path) {
            var parts = path.split('.');
            var val = obj;
            for (var i = 0; i < parts.length; i++) {
                if (val == null) return undefined;
                val = val[parts[i]];
            }
            return val;
        }

        var values = history.map(function (h) {
            const value=getNestedValue(h.data ?? h, key);
            return typeof value==='string' && value.trim() ? Number(value) : value;
        }).filter(Number.isFinite);

        if (values.length < 2) return 'insufficient';

        var recent = values[values.length - 1];
        var previous = values[values.length - 2];
        if (recent === previous) return 'stable';
        const lowerBetter = ['hippoScore','displacementScore','totalLatency','totalAsymmetry','cxDebt',
            'projectedErosionRate','totalErosionPct','revenueLossPct'].includes(key);
        return (recent < previous) === lowerBetter ? 'improving' : 'worsening';
    }

    /**
     * Get trend arrow character.
     * @param {'improving'|'worsening'|'stable'|'insufficient'} trend
     * @returns {string}
     */
    function trendArrow(trend) {
        switch (trend) {
            case 'improving': return '\u2191'; // ↑
            case 'worsening': return '\u2193'; // ↓
            case 'stable': return '\u2192'; // →
            default: return '\u2014'; // —
        }
    }

    /**
     * Get trend color class.
     * @param {'improving'|'worsening'|'stable'|'insufficient'} trend
     * @returns {string}
     */
    function trendColor(trend) {
        switch (trend) {
            case 'improving': return 'text-green-400';
            case 'worsening': return 'text-red-400';
            case 'stable': return 'text-yellow-400';
            default: return 'text-slate-500';
        }
    }

    /**
     * Clear all history for a tool.
     * @param {string} toolId
     */
    function clearToolHistory(name,task) {
        const id=canonical(name);
        const key=localKey(name,task);
        let ok=safeStorage.remove(key);
        if (id==='safetyplan') ok=safeStorage.remove(key===PREFIX+'safetyPlaybook'?'safetyPlaybookProgress':key+'/progress') && ok;
        return ok;
    }

    // Only erase calculators belonging to the chosen vault. Simulations, saved
    // exercises, unrelated links and a pre-link device history have their own keys.
    function clearCalculatorHistory(owner=scope()) {
        const prefix=PREFIX+'v2/'+owner+'/';
        const keys=new Set();
        if (owner==='device') {
            for (const key of legacy.values()) keys.add(PREFIX+key);
            keys.add('bilingual_culture_history');
            keys.add('safetyPlaybookProgress');
        }
        try {
            for (let i=0;i<localStorage.length;i++) {
                const key=localStorage.key(i);
                if (key?.startsWith(prefix)) keys.add(key);
            }
        } catch { return false; }
        let ok=true;
        for (const key of keys) if (!safeStorage.remove(key)) ok=false;
        return ok;
    }

    function refreshPanel(id, reset=false) {
        const panel=panelFor(id);
        if (!panel?._x_dataStack || !window.Alpine?.$data) return;
        const model=window.Alpine.$data(panel);
        if ('history' in model) {
            const rows=loadToolHistory(id);
            if (['fintechplan','unbundle','lineage','dumbpipecost'].includes(id))
                model.history=rows.at(-1)?.data?.history || [];
            else model.history=rows;
            if (id==='culture') model.renderChart?.();
        }
        if (!reset) return;
        window.RunReview?.reset?.(panel);
        if (model.result && typeof model.result==='object') model.result=null;
        if (model.showingResults) model.showingResults=false;
        const notice=panel.querySelector('.report-origin');
        if (notice) { notice.textContent=''; notice.hidden=true; }
    }

    function refreshAll() {
        for (const id of legacy.keys()) refreshPanel(id,true);
    }
    window.addEventListener?.('storage', event=>{
        if (event.key===null) return refreshAll();
        if (!event.key?.startsWith(PREFIX) && event.key!=='bilingual_culture_history' && event.key!=='safetyPlaybookProgress') return;
        for (const id of legacy.keys()) {
            if (panelFor(id)?._x_dataStack && (event.key===localKey(id) ||
                (id==='safetyplan' && event.key===progressKey()))) refreshPanel(id,event.newValue===null);
        }
    });

    // ─────────────────────────────────────────────────────────────
    // safeStorage — a localStorage wrapper that never throws.
    // Reads/writes can throw in storage-restricted contexts (sandboxed
    // iframes, strict privacy modes, quota exceeded). These helpers swallow
    // those errors and return a sensible fallback so a blocked Storage API
    // can never break feature init.
    // ─────────────────────────────────────────────────────────────
    var safeStorage = {
        get: function (key, fallback) {
            try {
                var v = localStorage.getItem(key);
                return v === null ? (fallback === undefined ? null : fallback) : v;
            } catch (e) {
                return fallback === undefined ? null : fallback;
            }
        },
        set: function (key, value) {
            try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
        },
        remove: function (key) {
            try { localStorage.removeItem(key); return true; } catch (e) { return false; }
        },
        getJSON: function (key, fallback) {
            try {
                var raw = localStorage.getItem(key);
                if (raw === null || raw === undefined) return fallback;
                return JSON.parse(raw);
            } catch (e) { return fallback; }
        },
        setJSON: function (key, obj) {
            try { localStorage.setItem(key, JSON.stringify(obj)); return true; } catch (e) { return false; }
        }
    };

    // ─────────────────────────────────────────────────────────────
    // browserSecret — visitors have no account. A random secret kept in this
    // browser proves that a guestbook message or a team score is theirs. No
    // visitor can read it back from the database. Where storage is blocked it
    // lasts until the page closes.
    // ─────────────────────────────────────────────────────────────
    var secrets = {};
    var browserSecret = {
        get: function (key) {
            var secret = safeStorage.get(key) || secrets[key];
            if (!/^[0-9a-f]{32}$/.test(secret || '')) {
                secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (byte) {
                    return byte.toString(16).padStart(2, '0');
                }).join('');
                safeStorage.set(key, secret);
            }
            secrets[key] = secret;
            return secret;
        },
        forget: function (key) {
            delete secrets[key];
            safeStorage.remove(key);
        }
    };

    // Expose globally
    window.safeStorage = safeStorage;
    window.browserSecret = browserSecret;
    // Handle denied site storage separately from a full storage quota.
    try { window.localStorage.getItem('bilingual_theme'); }
    catch (error) {
        if (error.name === 'SecurityError') {
            const notify = () => {
                const bar = document.createElement('div');
                bar.className = 'app-storage-notice';
                bar.setAttribute('role','status');
                bar.textContent = 'Browser storage is blocked. Changes may be lost when you leave. Allow site data to save your progress.';
                document.getElementById('app-content')?.prepend(bar);
            };
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', notify, {once:true});
            else notify();
        }
    }
    window.StorageHelpers = {
        save: saveToolResult,
        load: loadToolHistory,
        loadLatest: function (toolId) {
            var history = loadToolHistory(toolId);
            var latest = history[history.length - 1];
            return latest && latest.data != null ? latest.data : null;
        },
        getTrend: getTrend,
        historyForPrompt, localKey, progressKey, taskFor, isCalculator:id=>legacy.has(id), clearCalculatorHistory, refreshPanel, refreshAll,
        trendArrow: trendArrow,
        trendColor: trendColor,
        clear: clearToolHistory,
        storage: safeStorage,
    };
})();
