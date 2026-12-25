document.addEventListener('alpine:init', () => {
    Alpine.data('franchiseScalerComponent', () => ({
        inputs: {
            pilotTeamSize: 8,
            targetTeams: 10,
            trainingTimePerTeam: 4,
            teamCostPerWeek: 16000,
            infraReplicationCost: 50000,
            productivityRamp: 6,
            weeklyValuePerTeam: 25000
        },
        result: null,
        loading: false,
        calculationTimer: null,
        chartInstance: null,

        calculate() {
            Alpine.store('gamification').trackToolUse('franchise', 'forge');
            Alpine.store('gamification').trackCalculation('Franchise Scaler');

            if (!this.inputs.targetTeams || this.inputs.targetTeams < 2) return _toast('Need at least 2 target teams.', 'warning');

            this.result = null;

            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => this.runMath(), 600);
        },

        runMath() {
            const i = this.inputs;
            const pilotSize = parseInt(i.pilotTeamSize, 10) || 8;
            const targetTeams = parseInt(i.targetTeams, 10) || 10;
            const trainingWeeks = Number(i.trainingTimePerTeam) || 4;
            const teamCost = Number(i.teamCostPerWeek);
            const infraCost = Number(i.infraReplicationCost);
            const rampWeeks = Number(i.productivityRamp) || 6;
            const weeklyValue = Number(i.weeklyValuePerTeam);

            // --- Waves of 3 teams ---
            const waveSize = 3;
            const totalWaves = Math.ceil(targetTeams / waveSize);

            // --- Productivity curve: ramp from 30% to 100% over rampWeeks ---
            const productivityCurve = (weekInRamp) => {
                if (weekInRamp >= rampWeeks) return 1.0;
                return 0.3 + (0.7 * (weekInRamp / rampWeeks));
            };

            const waves = [];
            let cumulativeWeeks = 0;
            let teamsDeployed = 0;

            for (let w = 0; w < totalWaves; w++) {
                const teamsInWave = Math.min(waveSize, targetTeams - teamsDeployed);
                const waveStart = cumulativeWeeks;
                const waveTrainingEnd = Number((waveStart + trainingWeeks).toFixed(2));
                const waveFullProductivity = Number((waveTrainingEnd + rampWeeks).toFixed(2));

                // Train-the-trainer: wave 2+ uses graduates as trainers, reducing training cost by 30%
                const isTrainerAssisted = w >= 1;
                const trainingCostMultiplier = isTrainerAssisted ? 0.7 : 1.0;

                // Ramp productivity loss = weeks x (1 - productivity_curve) x team_cost
                let rampProductivityLoss = 0;
                for (let rw = 0; rw < rampWeeks; rw++) {
                    rampProductivityLoss += Math.min(1, rampWeeks - rw) * (1 - productivityCurve(rw)) * teamCost * teamsInWave;
                }

                const waveTrainingCost = teamsInWave * trainingWeeks * teamCost * trainingCostMultiplier;
                const waveInfraCost = teamsInWave * infraCost;
                const waveTotalCost = waveTrainingCost + waveInfraCost + rampProductivityLoss;

                waves.push({
                    wave: w + 1,
                    teams: teamsInWave,
                    startWeek: waveStart,
                    trainingEndWeek: waveTrainingEnd,
                    fullProductivityWeek: waveFullProductivity,
                    isTrainerAssisted,
                    trainingCost: Math.round(waveTrainingCost),
                    infraCost: Math.round(waveInfraCost),
                    rampLoss: Math.round(rampProductivityLoss),
                    totalCost: Math.round(waveTotalCost)
                });

                teamsDeployed += teamsInWave;
                cumulativeWeeks = waveTrainingEnd;
            }

            const totalTimeline = waves[waves.length - 1].fullProductivityWeek;
            const totalCost = waves.reduce((s, w) => s + w.totalCost, 0);
            const totalFTE = targetTeams * pilotSize;

            // --- Break-even: cumulative value > cumulative cost by quarter ---
            const quarterData = [];
            let cumulativeCost = 0;
            let cumulativeValue = 0;
            let breakEvenQuarter = null;

            for (let q = 1; q <= 12; q++) {
                const qStartWeek = (q - 1) * 13;
                const qEndWeek = q * 13;

                let qCost = 0;
                let qValue = 0;

                waves.forEach(w => {
                    if (w.startWeek < qEndWeek && w.trainingEndWeek > qStartWeek) {
                        const overlapWeeks = Math.min(w.trainingEndWeek, qEndWeek) - Math.max(w.startWeek, qStartWeek);
                        if (overlapWeeks > 0) qCost += (w.trainingCost / trainingWeeks) * overlapWeeks;
                    }
                    if (w.startWeek >= qStartWeek && w.startWeek < qEndWeek) {
                        qCost += w.infraCost;
                    }
                    if (w.trainingEndWeek < qEndWeek && w.fullProductivityWeek > qStartWeek) {
                        const rampOverlap = Math.min(w.fullProductivityWeek, qEndWeek) - Math.max(w.trainingEndWeek, qStartWeek);
                        qCost += (w.rampLoss / rampWeeks) * rampOverlap;
                    }
                });

                for (let week = qStartWeek; week < qEndWeek; week++) {
                    let activeTeamValue = 0;
                    waves.forEach(w => {
                        if (week >= w.fullProductivityWeek) {
                            activeTeamValue += w.teams * weeklyValue;
                        } else if (week >= w.trainingEndWeek) {
                            const rampWeek = week - w.trainingEndWeek;
                            activeTeamValue += w.teams * weeklyValue * productivityCurve(rampWeek);
                        }
                    });
                    qValue += activeTeamValue;
                }

                cumulativeCost += qCost;
                cumulativeValue += qValue;

                quarterData.push({
                    quarter: `Q${q}`,
                    cost: Math.round(cumulativeCost),
                    value: Math.round(cumulativeValue)
                });

                if (weeklyValue > 0 && !breakEvenQuarter && cumulativeValue >= cumulativeCost) {
                    breakEvenQuarter = q;
                }
            }

            // --- Train-the-trainer savings ---
            const trainerSavings = waves.filter(w => w.isTrainerAssisted)
                .reduce((s, w) => s + (w.trainingCost / 0.7 * 0.3), 0);

            this.result = {
                totalTimeline,
                totalWaves,
                totalFTE,
                totalCost,
                breakEvenQuarter: weeklyValue === 0 ? 'No return' : totalCost === 0 ? 'No investment' : breakEvenQuarter || 'Beyond Q12',
                waves,
                quarterData,
                trainerSavings: Math.round(trainerSavings),
                weeklyValue
            };

            this.renderCharts();

            if (window.StorageHelpers) {
                window.StorageHelpers.save('franchiseScaler', {
                    inputs: { ...this.inputs },
                    result: {
                        totalCost: this.result.totalCost,
                        breakEvenQuarter: this.result.breakEvenQuarter,
                        totalWaves: this.result.totalWaves,
                        trainerSavings: this.result.trainerSavings
                    },
                    timestamp: Date.now()
                });
            }
        },

        renderCharts() {
            if (!window.ChartHelpers) return;

            const qLabels = this.result.quarterData.map(q => q.quarter);
            const lineData = {
                labels: qLabels,
                datasets: [
                    {
                        label: 'Cumulative Cost ($)',
                        data: this.result.quarterData.map(q => q.cost),
                        borderColor: 'rgba(239, 68, 68, 1)',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        fill: true
                    },
                    {
                        label: 'Cumulative Value ($)',
                        data: this.result.quarterData.map(q => q.value),
                        borderColor: 'rgba(34, 197, 94, 1)',
                        backgroundColor: 'rgba(34, 197, 94, 0.1)',
                        fill: true
                    }
                ]
            };

            this.$nextTick(() => {
                const canvas = document.getElementById('franchise-chart');
                if (canvas) {
                    if (this.chartInstance) this.chartInstance.destroy();
                    this.chartInstance = window.ChartHelpers.line(canvas, lineData, 'Cost vs Value Over Quarters');
                }
            });
        },

        generatePrompt() {
            if (!this.result) return 'Calculate first.';
            const r = this.result;
            const i = this.inputs;

            const waveText = r.waves.map(w =>
                `Wave ${w.wave}: ${w.teams} teams | Weeks ${w.startWeek}-${w.trainingEndWeek} (training${w.isTrainerAssisted ? ', trainer-assisted -30% cost' : ''}) | Full productivity: Week ${w.fullProductivityWeek} | Cost: $${w.totalCost.toLocaleString()} (Training: $${w.trainingCost.toLocaleString()} + Infra: $${w.infraCost.toLocaleString()} + Ramp Loss: $${w.rampLoss.toLocaleString()})`
            ).join('\n');

            return `ACT AS: A Franchise Operations Strategist and Transformation Program Director.

## FRANCHISE SCALING MODEL
- **Pilot Team Size:** ${i.pilotTeamSize} people
- **Target Teams:** ${i.targetTeams} (in waves of 3)
- **Total FTE at Scale:** ${r.totalFTE}
- **Training Time:** ${i.trainingTimePerTeam} weeks/team
- **Productivity Ramp:** ${i.productivityRamp} weeks (30% to 100% curve)

## FINANCIAL MODEL
- **Total Investment:** $${r.totalCost.toLocaleString()}
- **Break-even Quarter:** ${r.breakEvenQuarter}
- **Train-the-Trainer Savings:** $${r.trainerSavings.toLocaleString()}
- **Weekly Value per Team at Full Productivity:** $${r.weeklyValue.toLocaleString()}

## WAVE BREAKDOWN (with ramp_productivity_loss)
${waveText}

## TRAIN-THE-TRAINER MODEL
Wave 1 graduates become trainers for Wave 2+, reducing training cost by 30%.
Total savings from trainer-assisted waves: $${r.trainerSavings.toLocaleString()}

## YOUR MISSION
1. **Wave Strategy:** Is waves-of-3 optimal? Model waves-of-2 and waves-of-5 and compare total cost and timeline.
2. **Productivity Curve:** My ramp assumes linear 30%-100%. Is S-curve more realistic? How would that change break-even?
3. **Train-the-Trainer Risk:** What if Wave 1 graduates are poor trainers? Design a certification gate.
4. **Rollback Criteria:** If a wave fails, what metrics trigger rollback vs. remediation?
5. **Cost Optimization:** Identify where to cut 20% without sacrificing team readiness.

TONE: Operational excellence, franchise playbook style. Think McDonald's systems thinking.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => _toast('Prompt copied!', 'success')).catch(() => _toast('Copy failed.', 'warning'));
            }
        },

        reset() {
            window.ForgeRuns?.cancel(this);
            this.inputs = { pilotTeamSize: 8, targetTeams: 10, trainingTimePerTeam: 4, teamCostPerWeek: 16000, infraReplicationCost: 50000, productivityRamp: 6, weeklyValuePerTeam: 25000 };
            this.result = null;
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        }
    }));
});
