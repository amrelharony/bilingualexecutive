// js/components/shared/tab-registry.js
// Single source of truth for tab-slug → human-readable label.
// Loaded BEFORE presence.js so the presence store can read from this registry.
//
// To add a new tool: add the slug here AND in app.js's nav arrays. The presence
// activity feed and the live "Switched to X" toasts will pick up the new label
// automatically. Without an entry, presence falls back to the raw slug.
(function () {
    'use strict';

    const TAB_LABELS = {
        // ── Top-level navigation ───────────────────────────────────────────
        dashboard: 'Dashboard', ebook: 'E-Book Reader',

        // ── Forge: calculators, builders, generators ───────────────────────
        kpi: 'Outcome Generator', squad: 'Squad Builder', excel: 'Excel Auditor',
        roi: 'Pilot ROI', vendor: 'Vendor Coach', capex: 'FinOps Audit',
        legacy: 'Legacy Code Scanner', flow: 'Flow Efficiency', adr: 'Decision Log',
        ticker: 'Meeting Tax', fintechplan: 'Response Plan', dumbpipecost: 'Dumb Pipe Cost',
        unbundle: 'Unbundling Calc', lineage: 'Lineage Builder', dpcanvas: 'Data Canvas',
        excelfactory: 'Excel Factory', safetyplan: 'Safety Playbook',
        greenlight: 'Green Light Kit', agilecompliance: 'Compliance Bridge',
        velvalue: 'Velocity Value', aivelocity: 'AI Multiplier', dataslo: 'Data SLO',
        guardrails: 'Guardrail Builder', datamesh: 'Mesh Builder', vsm: 'Value Stream',
        ias38: 'IAS 38 Calc', vendorpyramid: 'Vendor Pyramid', charter: 'Charter Builder',
        roadmap12: '12-Week Plan', franchise: 'Franchise Scaler', skillmatrix: 'Skills Matrix',
        reversementor: 'Reverse Mentor', jargonbuilder: 'Jargon Builder',
        turnaround: '90-Day Plan', claylayer: 'Clay Breaker', flywheel: 'Flywheel Builder',
        aikillswitch: 'AI Kill-Switch', policyencoder: 'Policy-as-Code',
        adaptflywheel: 'Adaptation Flywheel', bioniceconomics: 'Bionic Squad Econ',
        datacontract: 'Data Contract', geology: 'Geology Scanner',
        hiddenspread: 'Hidden Spread Hunter', onyx: 'Onyx Liquidity',
        phygital: 'Phygital Branch', threelevelai: '3-Level AI',
        twoinbox: 'Two-in-a-Box', vsfunding: 'Value Stream Funding',
        bubblekit: 'Bubble Kit', scaleroadmap: 'Scale Roadmap',
        threephaseroadmap: 'Three-Phase Roadmap',

        // ── Forge: Toolkit (Tools A-F + Glossary) and P0 ───────────────────
        readiness:    'Tool A — Readiness',
        goldilocks:   'Tool C — Goldilocks Gate',

        // ── Forge: P1 chapter-framework gap closures ───────────────────────
        mmr:          'MMR Wizard',
        storyboard:   'Storyboard Audit',
        'three-r':    "3 R's Workforce Plan",
        memo:         'Six-Page Memo',
        mysteryshop:  'Mystery-Shop Test',
        shields:      'Sandbox Shields',
        reskill:      'Reskilling Planner',
        vested:       'Vested Outsourcing',
        piicarry:     'PII Cost-of-Carry',

        // ── Forge: P2 enrichment ───────────────────────────────────────────
        nbc:          'Next-Best-Conversation',
        eagles:       'Digital Eagles',

        // ── Radar: scanners, diagnostics, scored assessments ───────────────
        fintechimmune: 'Immune Response', expgap: 'Experience Gap',
        marginrisk: 'Margin Erosion', superapp: 'Super App Risk',
        dataswamp: 'Swamp Detector', hippo: 'HIPPO Index',
        watermelonscan: 'Watermelon Scan', batchgauge: 'Batch Gauge',
        psysafety: 'Psych Safety', silodensity: 'Silo Scanner',
        blameidx: 'Blame Index', zombiescrum: 'Zombie Scrum',
        govgap: 'Gov Velocity Gap', dodaudit: 'DoD Audit',
        govquadrant: 'Gov Quadrant', shadowrisk: 'Shadow IT Deep',
        p2pready: 'P2P Readiness', tshape: 'T-Shape Scan',
        maturity: 'Maturity Level', zombieproj: 'Zombie Projects',
        resisttype: 'Resistance Radar', stratcompass: 'Strategy Compass',
        factsaudit: 'FACTS Audit', agenticready: 'Agentic Ready',
        boardtriage: 'Tool E — Board Triage', repairkit: 'Tool F — Repair Kit',
        waterscrumfall: 'Water-Scrum-Fall', empiricism: 'Empiricism Test',
        cloudbillshock: 'Cloud Bill Shock', ailockin: 'AI Lock-In',
        esgchain: 'ESG Evidence Chain', excelfragility: 'Excel Fragility',
        featurefactory: 'Feature Factory', boardroom: 'Bilingual Boardroom',
        compdef: 'Compliance Defense', embedthreat: 'Embed Threat',
        factspentest: 'FACTS Pen-Test', invismap: 'Invisibility Map',
        labaudit: 'Lab Audit', singleview: 'Single-View Audit',

        // ── Radar: P1 chapter-framework gap closures ───────────────────────
        'cultural-debt':     'Cultural Debt Audit',
        'bilingual-compass': 'Bilingual Compass',
        'talent-radar':      'Agile Talent Radar',

        // ── Sims: turn-based simulators / role-plays ───────────────────────
        simulator: 'Case Study', future: 'Future Bank 2030',
        roleplay: 'Negotiation', whatif: 'War Games', conway: 'Conway Topology',
        dumbpipe: 'Dumb Pipe Calc', shadow: 'Shadow IT', detector: 'AI Detector',
        canvas: 'Canvas', architect: 'Architect', risk: 'Risk Engine',
        bingo: 'Meeting Bingo', cognitive: 'Cognitive Load',
        sprintcheck: 'Sprint Health', adaptation: 'Adaptation Plasticity',
        regsim: 'Regulatory Sim', escaperoom: 'Excel Escape',
        fintechattack: 'Fintech Attack', superbuilder: 'Super App Sim',
        swampescape: 'Swamp Escape', hipposim: 'HIPPO Battle',
        redscreen: 'Red Screen', silobreaker: 'Silo Breaker',
        zombieroom: 'Zombie Room', auditgame: 'Audit Quest',
        govtightrope: 'Gov Tightrope', hirefire: 'Hire-Fire Sim',
        strangler: 'Strangler Sim', lighthousescale: 'Lighthouse Scale',
        bubblesim: 'Bubble Shield', gemba: 'Gemba Walk',
        resistneg: 'Resist Negotiate', meridianday1: 'Meridian Day 1',
        bionicbank: 'Bionic Bank', selfdrive: 'Self-Drive Money',
        instantloanmvp: 'Instant Loan MVP', andoncord: 'Andon Cord',
        aria: 'Aria Builder', bilingual90day: 'Bilingual 90-Day',
        lighthouseconsole: 'Lighthouse Console',

        // ── Sims: P2 enrichment ────────────────────────────────────────────
        omar2015:        'Omar 2015 Sim',
        workingsoftware: 'Working Software Sim',
        clapforred:      'Clap for Red Light',
        'national-rails':'National Rails Sim',

        // ── Academy / shared / library / glossary ──────────────────────────
        translator: 'Translator',  board: 'Board Guide',
        glossary:   'Glossary',    feed: 'Daily Insight',
        library:    'Exec Library',
        team: 'Team',  community: 'Community', resources: 'Resources',
        stats: 'Stats',
        culture: 'Cultural Radar', datagov: 'Data Governance',
        dt_tracker: 'DT Tracker',

        // ── Shared / academy widgets (parent-toolkit-driven tabs) ──────────
        assessment: 'Assessment', talent: 'Talent Matrix',
        matrix: 'Matrix Builder', compass: 'Strategic Compass',
        lighthouse: 'Lighthouse', repair: 'Repair Kit'
    };

    // Expose globally so presence.js (and any other consumer) can read.
    window.TAB_LABELS = TAB_LABELS;

    // Helper: lookup with graceful fallback.
    window.getTabLabel = function (slug) {
        return TAB_LABELS[slug] || slug;
    };
})();
