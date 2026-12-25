document.addEventListener('alpine:init', () => {
    Alpine.data('phygitalBranchComponent', () => ({
        // Tier D #17 — Phygital Branch Designer
        // Anchored to: Ch.10 Apple Store model + Virgin Money Lounge + DBS/OCBC reskilling
        loading: false,
        calculationTimer: null, result: null, history: [], chartInstance: null,

        current: {
            sqFt: 4000,
            tellers: 4,
            atms: 6,
            financialAdvisors: 1,
            rentMonthly: 25000,
            footfallDaily: 80,
            avgTxnVisits: 65,    // % of visits that are routine txn
            advisoryVisits: 20,   // % advisory
            otherVisits: 15
        },

        // Future zones with cost per sqFt and expected lift
        zones: [
            { id: 'concierge',  label: 'Concierge Bar',         sqFt: 200,  capexK: 50,  staff: 2, npsLift: 12, advisoryLift: 5 },
            { id: 'lounge',     label: 'Coffee Lounge / Wifi',  sqFt: 600,  capexK: 80,  staff: 0, npsLift: 8,  footfallLift: 30 },
            { id: 'validation', label: 'Validation Suite',       sqFt: 400,  capexK: 60,  staff: 1, npsLift: 6,  advisoryLift: 8 },
            { id: 'workshop',   label: 'Education Workshop',     sqFt: 500,  capexK: 40,  staff: 1, npsLift: 10, advisoryLift: 4 },
            { id: 'cowork',     label: 'Co-work Space',           sqFt: 800, capexK: 70,  staff: 0, npsLift: 5,  footfallLift: 50 },
            { id: 'piano',      label: 'Community Hub (Virgin)',  sqFt: 1000, capexK: 100, staff: 1, npsLift: 15, footfallLift: 80 },
            { id: 'self_serve', label: 'Self-Serve Pods',         sqFt: 200, capexK: 30,  staff: 0, npsLift: 3,  txnReduce: 30 }
        ],

        selectedZones: ['concierge', 'lounge', 'validation', 'workshop'],

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('phygital') : []; },

        toggleZone(id) {
            if (this.selectedZones.includes(id)) {
                this.selectedZones = this.selectedZones.filter(z => z !== id);
            } else {
                this.selectedZones.push(id);
            }
        },

        calculate() {
            Alpine.store('gamification').trackToolUse('phygital', 'forge');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => {
                const c = this.current;
                if (!(c.sqFt > 0) || !Number.isInteger(c.tellers) || c.tellers < 0) {
                    this.loading = false;
                    return;
                }
                const chosen = this.zones.filter(z => this.selectedZones.includes(z.id));
                const totalRedesignSqFt = chosen.reduce((s, z) => s + z.sqFt, 0);
                const totalCapex = chosen.reduce((s, z) => s + z.capexK, 0);
                const newStaff = chosen.reduce((s, z) => s + z.staff, 0);

                // Floor space utilization
                const utilizationPct = Math.round((totalRedesignSqFt / c.sqFt) * 100);

                // Expected lifts
                const npsLift = chosen.reduce((s, z) => s + (z.npsLift || 0), 0);
                const advisoryLiftPct = chosen.reduce((s, z) => s + (z.advisoryLift || 0), 0);
                const footfallLiftPct = chosen.reduce((s, z) => s + (z.footfallLift || 0), 0);
                const txnReducePct = chosen.reduce((s, z) => s + (z.txnReduce || 0), 0);

                // Workforce pivot — 3 R's (Retrain, Redeploy, Release)
                const oldTellers = c.tellers;
                // The new zones replace two teller stations. Without a redesign, nothing changes.
                const tellersAfter = chosen.length ? Math.max(0, oldTellers - 2) : oldTellers;
                const pivot = chosen.length ? oldTellers : 0;
                const retrain = Math.ceil(pivot * 0.5);
                const redeploy = Math.min(pivot - retrain, Math.ceil(pivot * 0.3));
                const release = pivot - retrain - redeploy;

                // Branch financials projected
                const oldAdvisoryVisitsPerDay = c.footfallDaily * (c.advisoryVisits / 100);
                const newFootfall = c.footfallDaily * (1 + footfallLiftPct / 100);
                const newAdvisoryVisits = newFootfall * Math.min(0.6, (c.advisoryVisits + advisoryLiftPct) / 100);
                const advisoryRevenuePerVisit = 60; // calibrated heuristic
                // Only the extra visits are a gain. The branch already earns the old ones.
                const advisoryAnnualRevenue = Math.round((newAdvisoryVisits - oldAdvisoryVisitsPerDay) * advisoryRevenuePerVisit * 250);

                const tellerSavingsAnnual = (oldTellers - tellersAfter) * 55000; // avg teller cost
                const totalAnnualBenefit = advisoryAnnualRevenue + tellerSavingsAnnual;
                const paybackMonths = totalAnnualBenefit > 0 ? totalCapex * 1000 / (totalAnnualBenefit / 12) : Infinity;

                let verdict, verdictColor;
                if (totalRedesignSqFt > c.sqFt) {
                    verdict = 'INSUFFICIENT SPACE — remove zones or add ' + (totalRedesignSqFt - c.sqFt) + ' sq ft before investing.';
                    verdictColor = 'text-red-400';
                } else if (!chosen.length) {
                    verdict = 'NO REDESIGN YET — choose at least one zone';
                    verdictColor = 'text-orange-400';
                } else if (paybackMonths <= 12 && npsLift >= 25) { verdict = 'STRONG PHYGITAL CASE — Virgin-class'; verdictColor = 'text-green-400'; }
                else if (paybackMonths <= 24 && npsLift >= 15) { verdict = 'BUILDABLE — Apple-Store-Lite'; verdictColor = 'text-yellow-400'; }
                else { verdict = 'EXPERIMENTAL — Pilot one branch first'; verdictColor = 'text-orange-400'; }

                this.result = {
                    chosen, totalRedesignSqFt, totalCapex, newStaff,
                    utilizationPct, npsLift, advisoryLiftPct, footfallLiftPct, txnReducePct,
                    oldTellers, tellersAfter, retrain, redeploy, release,
                    advisoryAnnualRevenue, tellerSavingsAnnual, totalAnnualBenefit,
                    paybackMonths: Number.isFinite(paybackMonths) ? Math.round(paybackMonths) : null, // null: it never pays back
                    verdict, verdictColor
                };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = ['NPS Lift', 'Advisory Visits', 'Footfall', 'Txn Reduction', 'Workforce Pivot'];
                        const values = [
                            Math.min(50, npsLift),
                            Math.min(50, advisoryLiftPct * 2),
                            Math.min(100, footfallLiftPct),
                            Math.min(50, txnReducePct),
                            Math.min(100, (retrain + redeploy) * 25)
                        ];
                        const target = [30, 30, 60, 30, 80];
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'phygitalRadar', labels, values, target, this.chartInstance,
                            { max: 100, label: 'Projected Lift', benchmarkLabel: 'Virgin/Apple Target' }
                        );
                    }
                });

                if (window.StorageHelpers) { window.StorageHelpers.save('phygital', { totalAnnualBenefit, verdict }, 10); this.history = window.StorageHelpers.load('phygital'); }
            }, 600);
        },

        generatePrompt() {
            if (!this.result) return 'Design first.';
            const r = this.result;
            const zoneLines = r.chosen.map(z => `- **${z.label}** | ${z.sqFt} sqFt | $${z.capexK}K CapEx | ${z.staff} staff`).join('\n');
            return `ACT AS: A retail branch transformation lead applying Ch.10 Phygital Pivot (Virgin Money Lounge + Apple Store).

## REDESIGN PROPOSAL
- **Verdict:** ${r.verdict}
- **Total CapEx:** $${r.totalCapex}K
- **Annual Benefit:** $${(r.totalAnnualBenefit / 1000).toFixed(0)}K (advisory uplift $${(r.advisoryAnnualRevenue / 1000).toFixed(0)}K + teller savings $${(r.tellerSavingsAnnual / 1000).toFixed(0)}K)
- **Payback:** ${r.paybackMonths === null ? 'none, the redesign adds no benefit' : r.paybackMonths + ' months'}
- **NPS Lift:** ${r.npsLift} pts
- **Footfall Lift:** ${r.footfallLiftPct}% • **Advisory Lift:** ${r.advisoryLiftPct}%

## ZONES SELECTED
${zoneLines}

## WORKFORCE 3 R'S (Ch.10)
- Retrain: ${r.retrain} tellers → Customer Success / Concierge
- Redeploy: ${r.redeploy} → Advisory / Workshop facilitators
- Release: ${r.release} (with generous transition program)

## YOUR MISSION
1. Reference **Virgin Money Lounges**: they got 3× mortgage conversion lift for Lounge users. How do we replicate that specifically? What is the data instrumentation plan?
2. Apply the **Apple Store concierge model** — design the customer journey from door to advisory engagement. Where are the moments of truth?
3. Identify the **single biggest workforce risk** (teller resentment, advisor burnout, customer confusion). Propose mitigation per Ch.8 Clay Layer pattern.
4. Draft the **first 90-day Lighthouse pilot** — pick one branch, measure 5 outcome metrics, define success.
5. Recommend what NOT to put in the redesign (e.g., gimmicks, tech for tech's sake) — anchor to "Engagement is a vanity metric" from Ch.10 Head of Design archetype.
6. End with the Ch.10 Bilingual Move: "Stop selling transactions; start selling environment." Apply to one specific KPI change for branch managers.

TONE: Real-estate practical, retail-banking grounded.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Phygital plan copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Voronoi Catchment Area Optimizer (Round 7 #4) ──────────
        // Tessellates a city grid by nearest branch — each population center is
        // assigned to its closest branch. Detects (a) under-served areas (no
        // branch nearby), (b) over-served (multiple nearby branches), and
        // (c) which branch to close/relocate for max coverage gain.
        // The math behind "rationalize the branch network" decisions.
        showVoronoi: false,
        gridSize: 20,
        branches: [
            { id: 1, name: 'Downtown Flagship',  x: 6,  y: 6,  type: 'flagship' },
            { id: 2, name: 'Westside Pod',        x: 2,  y: 14, type: 'pod' },
            { id: 3, name: 'Mall Branch',         x: 14, y: 4,  type: 'standard' },
            { id: 4, name: 'East Lounge (Virgin)',x: 16, y: 14, type: 'lounge' },
            { id: 5, name: 'Suburban Standard',   x: 8,  y: 17, type: 'standard' }
        ],
        // Population centers (residential / commercial demand nodes)
        populations: [
            { id: 1, x: 5,  y: 5,  density: 8000 },  // CBD
            { id: 2, x: 3,  y: 15, density: 5500 },  // West residential
            { id: 3, x: 15, y: 3,  density: 4000 },  // Mall area
            { id: 4, x: 17, y: 16, density: 3500 },  // East suburb
            { id: 5, x: 8,  y: 18, density: 6000 },  // South suburb
            { id: 6, x: 18, y: 8,  density: 2500 },  // Industrial east
            { id: 7, x: 10, y: 10, density: 4500 }   // Mid-city
        ],
        voronoiResult: null,

        addBranch() {
            if (this.branches.length >= 10) return _toast('Max 10 branches.', 'warning');
            const id = Math.max(0, ...this.branches.map(b => b.id)) + 1;
            this.branches.push({ id, name: 'New Branch', x: 10, y: 10, type: 'standard' });
        },
        removeBranch(id) {
            if (this.branches.length <= 2) return;
            this.branches = this.branches.filter(b => b.id !== id);
        },
        addPopulation() {
            if (this.populations.length >= 12) return _toast('Max 12 population nodes.', 'warning');
            const id = Math.max(0, ...this.populations.map(p => p.id)) + 1;
            this.populations.push({ id, x: 10, y: 10, density: 3000 });
        },
        removePopulation(id) {
            if (this.populations.length <= 2) return;
            this.populations = this.populations.filter(p => p.id !== id);
        },

        runVoronoi() {
            const N = this.gridSize;
            const branches = this.branches.map(b => ({ ...b, x: parseFloat(b.x), y: parseFloat(b.y) }));
            const pops = this.populations.map(p => ({ ...p, x: parseFloat(p.x), y: parseFloat(p.y), density: parseFloat(p.density) }));
            const totalPopulation = pops.reduce((s, p) => s + p.density, 0);

            // For each grid cell, find nearest branch (Euclidean)
            const tessellation = [];
            const branchCellCount = {};
            const branchPopulation = {};
            branches.forEach(b => { branchCellCount[b.id] = 0; branchPopulation[b.id] = 0; });

            for (let x = 0; x < N; x++) {
                for (let y = 0; y < N; y++) {
                    let minDist = Infinity, nearestId = null;
                    branches.forEach(b => {
                        const d = Math.sqrt((b.x - x) ** 2 + (b.y - y) ** 2);
                        if (d < minDist) { minDist = d; nearestId = b.id; }
                    });
                    branchCellCount[nearestId]++;
                    tessellation.push({ x, y, branchId: nearestId, dist: minDist });
                }
            }

            // For each population, find nearest branch + distance
            const popAssignments = pops.map(p => {
                let minDist = Infinity, nearestId = null;
                branches.forEach(b => {
                    const d = Math.sqrt((b.x - p.x) ** 2 + (b.y - p.y) ** 2);
                    if (d < minDist) { minDist = d; nearestId = b.id; }
                });
                branchPopulation[nearestId] = (branchPopulation[nearestId] || 0) + p.density;
                return { ...p, nearestBranchId: nearestId, dist: minDist };
            });

            // Distance threshold: pop is "under-served" if > 6 grid units away
            const UNDER_SERVED_THRESHOLD = 6;
            const underServed = popAssignments.filter(p => p.dist > UNDER_SERVED_THRESHOLD);
            const underServedPop = underServed.reduce((s, p) => s + p.density, 0);

            // Over-served = branches with very low population assigned (cannibalization)
            const branchSummary = branches.map(b => ({
                ...b,
                cellCount: branchCellCount[b.id],
                population: branchPopulation[b.id] || 0,
                cellPct: Math.round((branchCellCount[b.id] / (N * N)) * 100),
                popPct: totalPopulation > 0 ? Math.round((branchPopulation[b.id] / totalPopulation) * 100) : 0
            })).sort((a, b) => a.population - b.population);

            const lowestBranch = branchSummary[0];
            const cannibalizationFlag = lowestBranch && lowestBranch.population < (totalPopulation / branches.length) * 0.4;

            // Optimal close/relocate: simulate removing each branch and measure under-served increase
            const closureSimulations = branches.map(b => {
                const otherBranches = branches.filter(x => x.id !== b.id);
                let newUnderServed = 0;
                pops.forEach(p => {
                    let minD = Infinity;
                    otherBranches.forEach(ob => {
                        const d = Math.sqrt((ob.x - p.x) ** 2 + (ob.y - p.y) ** 2);
                        if (d < minD) minD = d;
                    });
                    if (minD > UNDER_SERVED_THRESHOLD) newUnderServed += p.density;
                });
                return {
                    branchId: b.id, name: b.name,
                    underServedAfterClose: newUnderServed,
                    deltaUnderServed: newUnderServed - underServedPop,
                    safe: newUnderServed - underServedPop <= 1500
                };
            });
            const safeToClose = closureSimulations.filter(s => s.safe).sort((a, b) => a.deltaUnderServed - b.deltaUnderServed);

            // Verdict
            let verdict, verdictColor;
            const coverageRate = ((totalPopulation - underServedPop) / totalPopulation) * 100;
            if (coverageRate >= 90) {
                verdict = `STRONG NETWORK — ${Math.round(coverageRate)}% population within 6-unit reach`;
                verdictColor = 'text-green-400';
            } else if (coverageRate >= 70) {
                verdict = `MIXED — ${Math.round(coverageRate)}% covered. ${underServed.length} under-served pockets.`;
                verdictColor = 'text-yellow-400';
            } else {
                verdict = `THIN COVERAGE — ${Math.round(coverageRate)}% covered. Add branches or partner with retail.`;
                verdictColor = 'text-red-400';
            }

            this.voronoiResult = {
                tessellation, branchSummary, popAssignments,
                underServed, underServedPop, totalPopulation,
                coverageRate: Math.round(coverageRate * 10) / 10,
                cannibalizationFlag, lowestBranch,
                closureSimulations, safeToClose,
                gridSize: N
            };
            this.voronoiResult.verdict = verdict;
            this.voronoiResult.verdictColor = verdictColor;
            _toast(`Voronoi: ${this.voronoiResult.coverageRate}% population coverage. ${safeToClose.length} branches safe-to-close.`, 'success');
        },

        copyVoronoi() {
            if (!this.voronoiResult) return;
            const r = this.voronoiResult;
            const lines = [];
            lines.push('# Branch Network — Voronoi Catchment Analysis');
            lines.push(`Verdict: ${r.verdict}`);
            lines.push(`Coverage rate: ${r.coverageRate}% within 6-unit (≈3km) reach`);
            lines.push('');
            lines.push('## Branch Catchments');
            r.branchSummary.forEach(b => {
                lines.push(`- **${b.name}** (${b.type}): ${b.population.toLocaleString()} population (${b.popPct}% of demand) · ${b.cellPct}% of map area`);
            });
            lines.push('');
            if (r.underServed.length > 0) {
                lines.push('## Under-Served Pockets');
                r.underServed.forEach(p => lines.push(`- Population node at (${p.x}, ${p.y}): ${p.density.toLocaleString()} people, ${p.dist.toFixed(1)} units from nearest branch`));
                lines.push('');
            }
            if (r.cannibalizationFlag) {
                lines.push(`## ⚠️ Cannibalization Flag`);
                lines.push(`- **${r.lowestBranch.name}** captures only ${r.lowestBranch.population.toLocaleString()} (${r.lowestBranch.popPct}%). Likely cannibalized by neighbors.`);
                lines.push('');
            }
            if (r.safeToClose.length > 0) {
                lines.push('## Safe-to-Close Candidates (low coverage impact)');
                r.safeToClose.slice(0, 3).forEach(s => {
                    lines.push(`- ${s.name}: closing adds only ${s.deltaUnderServed.toLocaleString()} under-served. Redeploy footprint to phygital pilot.`);
                });
                lines.push('');
            }
            lines.push('**Strategic move:** the highest-coverage closure becomes the Lighthouse phygital pilot site. Apply Virgin Money Lounge model to the highest-density catchment.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Voronoi catchment copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
