// Ch.4 — Sprint completion forecasting
document.addEventListener('alpine:init', () => {
    Alpine.data('sprintHealthComponent', () => ({
        inputs: {
            day: 5,           // Current day (1-10)
            plannedPts: 40,   // Committed points
            completedPts: 10, // Done so far
            addedPts: 0,      // Scope creep
            blockers: 1,      // 0=None, 1=Minor, 2=Major
            mood: 7           // 1-10 Team Morale
        },
        analysis: null,
        loading: false,

        calculate() {
            Alpine.store('gamification').trackToolUse('sprintcheck', 'sims');
            Alpine.store('gamification').trackCalculation('Sprint Health');
            this.runDiagnostics();
        },

        runDiagnostics() {
            const i = { ...this.inputs };
            const bounds = { day:[1,10], plannedPts:[1,Infinity], completedPts:[0,Infinity], addedPts:[0,Infinity], mood:[1,10], blockers:[0,2] };
            if (Object.entries(bounds).some(([key,[lo,hi]]) => {
                const n = Number(i[key]);
                return i[key] == null || String(i[key]).trim() === '' || !Number.isSafeInteger(n) || n < lo || n > hi;
            })) {
                this.analysis = null;
                return;
            }
            for (const key of Object.keys(bounds)) i[key] = Number(i[key]);
            const totalScope = i.plannedPts + i.addedPts;
            
            if (!Number.isSafeInteger(totalScope)) { this.analysis = null; return; }
            const complete = i.completedPts >= totalScope;
            const timeElapsedPct = (i.day / 10);
            const idealCompletion = totalScope * timeElapsedPct;
            
            const delta = i.completedPts - idealCompletion;
            const driftPct = totalScope === 0 ? 0 : (delta / totalScope) * 100;

            const creepPct = (i.addedPts / i.plannedPts) * 100;

            // 4. SPRINT HEALTH (Weighted Score 0-100)
            // Weights: Velocity (40%), Mood (30%), Creep (20%), Blockers (10%)
            
            let velocityScore = 100;
            if (driftPct < 0) velocityScore = Math.max(0, 100 - (Math.abs(driftPct) * 2)); // Penalty for being behind
            
            let moodScore = i.mood * 10;
            
            let creepScore = Math.max(0, 100 - (creepPct * 2)); // Penalty for adding scope
            
            let blockerScore = [100, 50, 0][Number(i.blockers)];

            // Weighted Average
            const health = (velocityScore * 0.4) + (moodScore * 0.3) + (creepScore * 0.2) + (blockerScore * 0.1);

            // 5. DIAGNOSIS
            let weather = "Sunny";
            let color = "text-green-400";
            let prescription = "Stay the course. Protect the team from interference.";

            if (complete) {
                weather = 'Delivered';
                const extra = i.completedPts - totalScope;
                const scope = i.addedPts === i.plannedPts ? 'Scope doubled.' : i.addedPts ? 'Scope grew by ' + i.addedPts + (i.addedPts === 1 ? ' point.' : ' points.') : 'Scope was unchanged.';
                prescription = totalScope + ' of ' + totalScope + ' points delivered. ' + scope +
                    (extra ? ' Check the ' + extra + (extra === 1 ? ' additional point' : ' additional points') + ' against the recorded scope.' : '') +
                    ' Review workload and blockers with the team.';
            } else if (health < 40) {
                weather = "Hurricane";
                color = "text-red-500";
                prescription = "Review the blockers with your team and decide what can still be delivered.";
            } else if (health < 70) {
                weather = "Turbulence";
                color = "text-orange-400";
                prescription = "Risk of carry-over. Focus on finishing 'In Progress' before starting new.";
            } else if (creepPct > 10) {
                weather = "Foggy";
                color = "text-yellow-400";
                prescription = "Scope Creep detected. Reject any new requests.";
            }

            this.analysis = {
                inputs: i, totalScope, complete,
                score: Math.round(health),
                weather,
                color,
                prescription,
                drift: Math.round(driftPct),
                creep: Math.round(creepPct),
                completionRate: complete ? 100 : Math.min(99, Math.round((i.completedPts / totalScope) * 100))
            };
        },

        // --- ADVANCED PROMPT GENERATOR ---
        generateStandupPrompt() {
            if (!this.analysis) return "Run diagnostics first.";
            const a = this.analysis;
            const i = a.inputs;

            if (a.complete) {
                return "Prepare a brief sprint retrospective for day " + i.day + "/10. " + a.prescription +
                    "\nPlanned points " + i.plannedPts + ", added " + i.addedPts + ", completed " + i.completedPts + "." +
                    "\nTeam morale " + i.mood + "/10. Blocker status " + ["clear","sticky","critical"][i.blockers] + "." +
                    "\nDiscuss the pace, any changes in scope, and what made delivery easier or harder. Agree on one action for next sprint.";
            }
            return `ACT AS: An Agile Coach facilitating a short standup.

## THE SPRINT DIAGNOSTIC REPORT
I have run a health check on the current sprint (Day ${i.day}/10).
- **Health score:** ${a.score}/100 (${a.weather})
- **Velocity Drift:** ${a.drift > 0 ? "+" : ""}${a.drift}% vs Ideal Trend.
- **Scope Creep:** ${a.creep}% added work.
- **Team Morale:** ${i.mood}/10.
- **Blocker Status:** ${i.blockers === 2 ? "CRITICAL STOP" : (i.blockers === 1 ? "Drag" : "Clear")}.

## THE PRESCRIPTION
"${a.prescription}"

## YOUR MISSION
Prepare a brief check-in about the ${a.totalScope - i.completedPts} points still open.
1. **The Reality Check:** Use the measured completion rate of ${a.completionRate}% and the ideal ${i.day * 10}% for day ${i.day}. Describe the gap without blaming the team.
2. **The Hard Choice:** Ask the Product Owner which remaining item to prioritize, taking current blockers into account.
3. **The Morale Boost:** A 1-sentence rally cry acknowledging the hard work despite the ${a.weather} conditions.

TONE: Urgent, supportive, data-driven.`;
        }
    }));
});
