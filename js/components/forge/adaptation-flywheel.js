document.addEventListener('alpine:init', () => {
    Alpine.data('adaptationFlywheelComponent', () => ({
        // Tier D #19 — Continuous Adaptation Flywheel Engine
        // Anchored to: Ch.10 Sense → Decide → Execute (specific 3-gear model)
        loading: false,
        calculationTimer: null, result: null, history: [], chartInstance: null,

        gears: {
            sense: {
                dataMesh: 5,           // 1-10 : data mesh maturity
                telemetryRealtime: 4,  // real-time event streaming
                npsStreaming: 3,        // continuous customer feedback
                marketSensors: 5        // competitive intel
            },
            decide: {
                poAuthority: 6,
                cadence: 5,             // weekly/daily sprint review
                boardPulse: 3,           // board-pulse cadence
                killSwitchSpeed: 4       // can stop work fast
            },
            execute: {
                deployFreq: 5,           // deploy frequency
                rollbackTime: 4,         // mean rollback time
                automatedTests: 6,
                onCallReadiness: 6
            }
        },

        // Benchmarks — DBS, Capital One, Nubank scoring
        benchmarks: {
            DBS: { sense: 8, decide: 9, execute: 9 },
            CapitalOne: { sense: 9, decide: 8, execute: 9 },
            Nubank: { sense: 8, decide: 9, execute: 8 },
            Average: { sense: 6, decide: 5, execute: 6 }
        },

        init() { this.history = window.StorageHelpers ? window.StorageHelpers.load('adaptflywheel') : []; },

        calculate() {
            Alpine.store('gamification').trackToolUse('adaptflywheel', 'forge');
            this.result = null;
            const defer = window.ForgeRuns?.scheduler(this) ?? setTimeout;
            defer(() => {
                const senseScore = Math.round(Object.values(this.gears.sense).reduce((s, v) => s + v, 0) / Object.keys(this.gears.sense).length);
                const decideScore = Math.round(Object.values(this.gears.decide).reduce((s, v) => s + v, 0) / Object.keys(this.gears.decide).length);
                const executeScore = Math.round(Object.values(this.gears.execute).reduce((s, v) => s + v, 0) / Object.keys(this.gears.execute).length);

                // Rotation speed = harmonic mean (constrained by weakest gear)
                const harmonic = 3 / ((1 / senseScore) + (1 / decideScore) + (1 / executeScore));
                const rotationSpeed = Math.round(harmonic * 10);

                // Bottleneck identification
                const scores = { sense: senseScore, decide: decideScore, execute: executeScore };
                const bottleneck = Object.keys(scores).reduce((min, k) => scores[k] < scores[min] ? k : min, 'sense');
                const bottleneckScore = scores[bottleneck];

                // Bottleneck actions
                const bottleneckActions = {
                    sense: [
                        'Stand up data mesh — 1 domain at a time, starting with highest-touch (transaction event stream)',
                        'Add real-time NPS sampling at every digital interaction',
                        'Subscribe to competitive signal feeds (App Store reviews, fintech crawls)'
                    ],
                    decide: [
                        'Give Product Owners P&L authority — "Mini-CEO" model (Ch.6)',
                        'Replace monthly steering committee with weekly working-software demo',
                        'Define explicit kill-switch criteria so decisions land in days, not quarters'
                    ],
                    execute: [
                        'Move to trunk-based deployment + feature flags',
                        'Automate the Definition of Done (data lineage + security scan + compliance check)',
                        'Hire/train SRE function for automated rollback under 5 minutes'
                    ]
                };

                let verdict, verdictColor;
                if (rotationSpeed >= 80) { verdict = 'DBS-CLASS FLYWHEEL'; verdictColor = 'text-green-400'; }
                else if (rotationSpeed >= 60) { verdict = 'GOOD ROTATION'; verdictColor = 'text-yellow-400'; }
                else if (rotationSpeed >= 40) { verdict = 'GEAR SLIPPING'; verdictColor = 'text-orange-400'; }
                else { verdict = 'STATIC — Roadmap mindset'; verdictColor = 'text-red-400'; }

                this.result = {
                    senseScore, decideScore, executeScore,
                    rotationSpeed,
                    bottleneck, bottleneckScore,
                    bottleneckActions: bottleneckActions[bottleneck],
                    benchmarks: this.benchmarks,
                    verdict, verdictColor
                };

                this.$nextTick(() => {
                    if (window.ChartHelpers) {
                        const labels = ['Sense (Data)', 'Decide (Strategy)', 'Execute (Agile)'];
                        const values = [senseScore, decideScore, executeScore];
                        const target = [this.benchmarks.DBS.sense, this.benchmarks.DBS.decide, this.benchmarks.DBS.execute];
                        this.chartInstance = window.ChartHelpers.renderRadarChart(
                            'adaptFlywheelRadar', labels, values, target, this.chartInstance,
                            { max: 10, label: 'Your Gears', benchmarkLabel: 'DBS Benchmark' }
                        );
                    }
                });

                if (window.StorageHelpers) { window.StorageHelpers.save('adaptflywheel', { rotationSpeed, verdict }, 10); this.history = window.StorageHelpers.load('adaptflywheel'); }
            }, 600);
        },

        generatePrompt() {
            if (!this.result) return 'Configure gears first.';
            const r = this.result;
            const actions = r.bottleneckActions.map(a => '- ' + a).join('\n');
            return `ACT AS: A retired Chief Transformation Officer reviewing my Continuous Adaptation Flywheel (Ch.10 Sense→Decide→Execute).

## FLYWHEEL DIAGNOSTIC
- **Verdict:** ${r.verdict}
- **Rotation Speed:** ${r.rotationSpeed}/100
- Sense gear: ${r.senseScore}/10
- Decide gear: ${r.decideScore}/10
- Execute gear: ${r.executeScore}/10
- **Bottleneck:** ${r.bottleneck.toUpperCase()} (${r.bottleneckScore}/10)

## BOTTLENECK ACTIONS
${actions}

## BENCHMARKS
- DBS:           Sense ${r.benchmarks.DBS.sense} / Decide ${r.benchmarks.DBS.decide} / Execute ${r.benchmarks.DBS.execute}
- Capital One:   Sense ${r.benchmarks.CapitalOne.sense} / Decide ${r.benchmarks.CapitalOne.decide} / Execute ${r.benchmarks.CapitalOne.execute}
- Nubank:        Sense ${r.benchmarks.Nubank.sense} / Decide ${r.benchmarks.Nubank.decide} / Execute ${r.benchmarks.Nubank.execute}
- Industry Avg:  Sense ${r.benchmarks.Average.sense} / Decide ${r.benchmarks.Average.decide} / Execute ${r.benchmarks.Average.execute}

## YOUR MISSION
1. Diagnose **why** the bottleneck gear is slipping. Is it cultural (Ch.3 Cultural Debt), structural (Ch.6 Project mindset), or technical (Ch.2 Data Swamp)?
2. Reference **DBS Gandalf** (Ch.4): how did they get their Execute gear to 9? What single ritual was most decisive?
3. Identify the **two metrics** I should put on a daily dashboard to know the flywheel is rotating, NOT the traffic-light status report (Ch.3 Watermelon).
4. Recommend the **first 3 Lighthouse pilots** that would un-stick this gear in 90 days. Apply Ch.7 Goldilocks Zone.
5. Map to **Continuous Adaptation Machine** (Ch.10): the future bank has no "done." Translate that into how we change quarterly planning.
6. End with the Ch.10 Bilingual Move: "Replace the project mindset with the adaptation machine." Apply specifically to my bottleneck.

TONE: Senior leader's coach. Diagnostic, then prescriptive.`;
        },

        copyPrompt() {
            const text = this.generatePrompt();
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => _toast('Flywheel review copied.', 'success'));
            Alpine.store('gamification').trackPromptGenerated('forge');
        },

        // ─── UPGRADE: Stock-and-Flow Systems Dynamics (Round 6 #5) ───────────
        // Goes beyond harmonic mean. Models the flywheel as a Forrester-style
        // stock-and-flow system with REINFORCING and BALANCING loops over 24 months.
        // Stocks: Trust (0-100), Capability (0-100), Backlog (units).
        // Demonstrates why "just hire more" doesn't fix a slow flywheel —
        // delays + feedback + bottlenecks create non-linear behaviour.
        showSysDyn: false,
        sysDyn: {
            // Initial stock levels
            initTrust: 60,
            initCapability: 50,
            initBacklog: 80,
            // Inflow rates (per month)
            cooperationRate: 8,    // grows trust per month if delivery happens
            trainingRate: 4,        // grows capability per month
            demandRate: 12,         // new work flowing into backlog per month
            // Outflow rates (per month)
            blameRate: 3,           // erodes trust (Watermelon culture)
            attritionRate: 3,       // erodes capability (talent drain)
            // Throughput multiplier (capability × trust → work done)
            throughputCoefficient: 0.012,
            // Delay (months) between investing and seeing capability gain
            trainingDelay: 3,
            horizon: 24
        },
        sysDynResult: null,

        runSysDyn() {
            const s = this.sysDyn;
            const horizon = parseInt(s.horizon) || 24;
            // Smoothing buffer for delayed training effect
            const trainingBuffer = new Array(parseInt(s.trainingDelay) || 3).fill(parseFloat(s.trainingRate) || 4);
            let trust = parseFloat(s.initTrust) || 50;
            let capability = parseFloat(s.initCapability) || 50;
            let backlog = parseFloat(s.initBacklog) || 50;

            const trajectory = [];
            const events = [];

            for (let m = 0; m <= horizon; m++) {
                // Throughput = capability × (trust/100) × coefficient × backlog
                // (You can't deliver more than you have in backlog)
                const throughput = Math.min(backlog,
                    capability * (trust / 100) * s.throughputCoefficient * backlog);

                // Trust dynamics: REINFORCING. Cooperation × successful_delivery grows trust;
                // blame erodes it. Throughput per month reinforces trust.
                const trustInflow = (parseFloat(s.cooperationRate) || 5) * (throughput / Math.max(1, backlog * 0.1));
                const trustOutflow = parseFloat(s.blameRate) || 3;
                trust = Math.max(0, Math.min(100, trust + trustInflow - trustOutflow));

                // Capability dynamics: training input lags by delay months.
                const incomingTraining = trainingBuffer.shift();
                trainingBuffer.push(parseFloat(s.trainingRate) || 4);
                const attrition = (parseFloat(s.attritionRate) || 3) * (1 + (100 - trust) / 100); // low trust → more attrition
                capability = Math.max(0, Math.min(100, capability + incomingTraining - attrition));

                // Backlog dynamics: BALANCING. Demand inflow vs throughput outflow.
                backlog = Math.max(0, backlog + (parseFloat(s.demandRate) || 10) - throughput);

                trajectory.push({
                    month: m,
                    trust: Math.round(trust * 10) / 10,
                    capability: Math.round(capability * 10) / 10,
                    backlog: Math.round(backlog),
                    throughput: Math.round(throughput * 10) / 10
                });

                // Detect events
                if (m === Math.floor(horizon / 4) && backlog > parseFloat(s.initBacklog) * 1.5) {
                    events.push({ month: m, msg: 'BACKLOG SPIRAL — demand outpacing throughput', sev: 'warn' });
                }
                if (trust < 20 && events.find(e => e.msg.includes('TRUST')) === undefined) {
                    events.push({ month: m, msg: 'TRUST COLLAPSE — Watermelon culture territory', sev: 'crit' });
                }
                if (capability < 20 && events.find(e => e.msg.includes('CAPABILITY')) === undefined) {
                    events.push({ month: m, msg: 'CAPABILITY DRAIN — talent left, can\'t deliver', sev: 'crit' });
                }
            }

            // Steady-state diagnosis
            const finalTrust = trajectory[trajectory.length - 1].trust;
            const finalCap = trajectory[trajectory.length - 1].capability;
            const finalBacklog = trajectory[trajectory.length - 1].backlog;
            const initBacklog = parseFloat(s.initBacklog);

            // Detect dominant loop
            let dominantLoop, dominantLoopColor;
            if (finalTrust > 80 && finalCap > 80 && finalBacklog < initBacklog * 0.5) {
                dominantLoop = 'REINFORCING (virtuous) — trust + capability compound, backlog drains.';
                dominantLoopColor = 'text-green-400';
            } else if (finalBacklog > initBacklog * 2 || finalTrust < 30 || finalCap < 30) {
                dominantLoop = 'BALANCING (vicious) — collapse trajectory: backlog grows, trust/capability drain.';
                dominantLoopColor = 'text-red-400';
            } else if (Math.abs(finalBacklog - initBacklog) < initBacklog * 0.2) {
                dominantLoop = 'EQUILIBRIUM — system is stable but stuck. Increase one driver to break out.';
                dominantLoopColor = 'text-yellow-400';
            } else {
                dominantLoop = 'TRANSIENT — system still moving. Run longer to see steady state.';
                dominantLoopColor = 'text-blue-400';
            }

            // Recommendations
            const recs = [];
            if (finalCap < 50) recs.push('Capability < 50: Increase training rate OR reduce attrition (improve trust as side-effect).');
            if (finalTrust < 50) recs.push('Trust < 50: Watermelon culture present. Cut blame rate before adding capability.');
            if (finalBacklog > initBacklog * 1.5) recs.push('Backlog growing: demand exceeds throughput. Either limit WIP or invest in throughput coefficient (DevOps automation).');
            if (recs.length === 0) recs.push('System is healthy. Maintain current rates and re-measure quarterly.');

            this.sysDynResult = {
                trajectory, events,
                final: { trust: finalTrust, capability: finalCap, backlog: finalBacklog },
                dominantLoop, dominantLoopColor,
                recs, horizon
            };
            _toast(`Stock-flow sim: ${this.sysDynResult.dominantLoop.split(' ')[0]} dominant.`, 'success');
        },

        copySysDyn() {
            if (!this.sysDynResult) return;
            const r = this.sysDynResult;
            const lines = [];
            lines.push('# Adaptation Flywheel — Stock-and-Flow Diagnosis');
            lines.push(`Horizon: ${r.horizon} months · Dominant loop: ${r.dominantLoop}`);
            lines.push('');
            lines.push('## Final Stocks (month ' + r.horizon + ')');
            lines.push(`- Trust: ${r.final.trust}/100`);
            lines.push(`- Capability: ${r.final.capability}/100`);
            lines.push(`- Backlog: ${r.final.backlog} units`);
            lines.push('');
            if (r.events.length > 0) {
                lines.push('## Events Triggered');
                r.events.forEach(e => lines.push(`- M${e.month} [${e.sev.toUpperCase()}]: ${e.msg}`));
                lines.push('');
            }
            lines.push('## Recommendations');
            r.recs.forEach(rec => lines.push(`- ${rec}`));
            lines.push('');
            lines.push('Forrester\'s warning: when stocks are out of balance, adding more flow upstream often makes things worse (delay × feedback). Check the **dominant loop** first.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Stock-flow brief copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        },

        // ─── UPGRADE: Kalman Filter — Gear Speed Estimation (Round 11 #6) ────
        // Daily flywheel measurements are noisy. Kalman filter (1960) optimally
        // fuses (a) the predicted state from previous estimate, (b) the noisy
        // observation. Gives the BEST current estimate + uncertainty bounds.
        // 1-D scalar Kalman:
        //   Predict: x̂⁻ = x̂_{k-1}, P⁻ = P_{k-1} + Q
        //   Update:  K = P⁻/(P⁻ + R)
        //            x̂ = x̂⁻ + K(z - x̂⁻)
        //            P = (1-K) P⁻
        // Q = process noise (how fast true state drifts)
        // R = measurement noise (how unreliable each observation is)
        // Different from stock-flow (state DYNAMICS); this is state ESTIMATION
        // from messy data — the missing piece for a real "decide" loop.
        showKalman: false,
        kalmanSeries: [
            // Synthetic noisy daily measurement of "true rotation speed" (which oscillates around 65)
            // Days: 14 days of measurements
            { day: 1,  observed: 58 },
            { day: 2,  observed: 72 },
            { day: 3,  observed: 61 },
            { day: 4,  observed: 80 },  // outlier
            { day: 5,  observed: 64 },
            { day: 6,  observed: 67 },
            { day: 7,  observed: 55 },
            { day: 8,  observed: 70 },
            { day: 9,  observed: 62 },
            { day: 10, observed: 68 },
            { day: 11, observed: 50 },  // outlier
            { day: 12, observed: 66 },
            { day: 13, observed: 71 },
            { day: 14, observed: 64 }
        ],
        kalman: {
            initialEstimate: 50,    // x̂_0
            initialVariance: 100,   // P_0
            processNoise: 1.0,      // Q (smaller = state changes slowly)
            measurementNoise: 50    // R (larger = observations noisier)
        },
        kalmanResult: null,

        addKalmanObservation() {
            if (this.kalmanSeries.length >= 30) return _toast('Max 30 observations.', 'warning');
            const day = Math.max(0, ...this.kalmanSeries.map(s => s.day)) + 1;
            this.kalmanSeries.push({ day, observed: 65 });
        },
        removeKalmanObservation(day) {
            if (this.kalmanSeries.length <= 5) return;
            this.kalmanSeries = this.kalmanSeries.filter(s => s.day !== day);
        },

        runKalman() {
            const k = this.kalman;
            const Q = parseFloat(k.processNoise) || 1;
            const R = parseFloat(k.measurementNoise) || 50;
            let xHat = parseFloat(k.initialEstimate) || 50;
            let P = parseFloat(k.initialVariance) || 100;

            const trace = [];
            const series = [...this.kalmanSeries].sort((a, b) => a.day - b.day);

            series.forEach(s => {
                const z = parseFloat(s.observed) || 0;
                // Predict
                const xPredicted = xHat;
                const PPredicted = P + Q;
                // Innovation
                const y = z - xPredicted;
                // Kalman gain
                const K = PPredicted / (PPredicted + R);
                // Update
                xHat = xPredicted + K * y;
                P = (1 - K) * PPredicted;

                trace.push({
                    day: s.day,
                    observed: z,
                    predicted: Math.round(xPredicted * 10) / 10,
                    kalmanGain: Math.round(K * 1000) / 1000,
                    estimated: Math.round(xHat * 10) / 10,
                    variance: Math.round(P * 100) / 100,
                    stdDev: Math.round(Math.sqrt(P) * 100) / 100,
                    innovation: Math.round(y * 10) / 10
                });
            });

            // Quality metrics
            const observationVariance = (() => {
                const obs = series.map(s => parseFloat(s.observed));
                const mean = obs.reduce((s, v) => s + v, 0) / obs.length;
                return obs.reduce((s, v) => s + (v - mean) ** 2, 0) / obs.length;
            })();

            const final = trace[trace.length - 1];
            const finalCi95 = { lower: final.estimated - 1.96 * final.stdDev, upper: final.estimated + 1.96 * final.stdDev };

            // Forecast next 5 days (with growing uncertainty)
            let xFcast = final.estimated, pFcast = final.variance;
            const forecast = [];
            for (let h = 1; h <= 5; h++) {
                pFcast += Q; // uncertainty grows without observations
                const sd = Math.sqrt(pFcast);
                forecast.push({
                    day: final.day + h,
                    point: Math.round(xFcast * 10) / 10,
                    lower: Math.round((xFcast - 1.96 * sd) * 10) / 10,
                    upper: Math.round((xFcast + 1.96 * sd) * 10) / 10
                });
            }

            // Verdict
            const noiseReduction = observationVariance > 0 ? Math.round((1 - final.variance / observationVariance) * 100) : 0;
            let verdict, verdictColor;
            if (noiseReduction >= 70) {
                verdict = `EXCELLENT FILTERING — Kalman cut measurement noise by ${noiseReduction}%. Trust the estimate.`;
                verdictColor = 'text-green-400';
            } else if (noiseReduction >= 40) {
                verdict = `MODERATE FILTERING — ${noiseReduction}% noise reduction. Reasonable signal.`;
                verdictColor = 'text-yellow-400';
            } else {
                verdict = `WEAK FILTERING — only ${noiseReduction}% noise reduction. Q/R ratio may be off.`;
                verdictColor = 'text-orange-400';
            }

            this.kalmanResult = {
                trace, finalEstimate: final.estimated, finalStdDev: final.stdDev,
                finalCi95: { lower: Math.round(finalCi95.lower * 10) / 10, upper: Math.round(finalCi95.upper * 10) / 10 },
                forecast, observationVariance: Math.round(observationVariance * 10) / 10,
                noiseReduction,
                Q, R,
                verdict, verdictColor
            };
            _toast(`Kalman: estimate ${final.estimated} ± ${(final.stdDev * 1.96).toFixed(1)} (95% CI). Filtered ${noiseReduction}% of noise.`, 'success');
        },

        copyKalman() {
            if (!this.kalmanResult) return;
            const r = this.kalmanResult;
            const lines = [];
            lines.push('# Flywheel Speed — Kalman Filter Estimation');
            lines.push(`Verdict: ${r.verdict}`);
            lines.push(`Q (process noise) = ${r.Q} · R (measurement noise) = ${r.R}`);
            lines.push('');
            lines.push('## Final State Estimate');
            lines.push(`- **Best estimate of true gear speed: ${r.finalEstimate} ± ${r.finalStdDev}**`);
            lines.push(`- 95% confidence interval: [${r.finalCi95.lower}, ${r.finalCi95.upper}]`);
            lines.push(`- Raw observation variance: ${r.observationVariance}`);
            lines.push(`- Noise reduction: ${r.noiseReduction}%`);
            lines.push('');
            lines.push('## Filter Trace (last 5 days)');
            lines.push('| Day | Observed | Estimated | K-gain | σ |');
            lines.push('|---|---|---|---|---|');
            r.trace.slice(-5).forEach(t => {
                lines.push(`| ${t.day} | ${t.observed} | ${t.estimated} | ${t.kalmanGain} | ${t.stdDev} |`);
            });
            lines.push('');
            lines.push('## 5-Day Forecast (95% PI)');
            r.forecast.forEach(f => lines.push(`- Day ${f.day}: [${f.lower}, ${f.upper}] center ${f.point}`));
            lines.push('');
            lines.push('**Kalman insight (Rudolf Kálmán, 1960):** the gain K balances trust in prediction vs measurement. K → 0 means the model is more reliable than the sensor; K → 1 means the sensor dominates. Adjust Q/R to match your real-world noise.');
            const text = lines.join('\n');
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(
                    () => _toast('Kalman brief copied.', 'success'),
                    () => _toast('Copy failed.', 'warning')
                );
            }
        }
    }));
});
