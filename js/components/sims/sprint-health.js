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
            
            const timeElapsedPct = (i.day / 10);
            const idealCompletion = totalScope * timeElapsedPct;
            
            const delta = i.completedPts - idealCompletion;
            const driftPct = totalScope === 0 ? 0 : (delta / totalScope) * 100;

            const creepPct = (i.addedPts / i.plannedPts) * 100;

            // 4. PROBABILITY ENGINE (Weighted Score 0-100)
            // Weights: Velocity (40%), Mood (30%), Creep (20%), Blockers (10%)
            
            let velocityScore = 100;
            if (driftPct < 0) velocityScore = Math.max(0, 100 - (Math.abs(driftPct) * 2)); // Penalty for being behind
            
            let moodScore = i.mood * 10;
            
            let creepScore = Math.max(0, 100 - (creepPct * 2)); // Penalty for adding scope
            
            let blockerScore = [100, 50, 0][Number(i.blockers)];

            // Weighted Average
            const probability = (velocityScore * 0.4) + (moodScore * 0.3) + (creepScore * 0.2) + (blockerScore * 0.1);

            // 5. DIAGNOSIS
            let weather = "Sunny";
            let color = "text-green-400";
            let prescription = "Stay the course. Protect the team from interference.";

            if (probability < 40) {
                weather = "Hurricane";
                color = "text-red-500";
                prescription = "EMERGENCY: Descope immediately. Cut 30% of the backlog today.";
            } else if (probability < 70) {
                weather = "Turbulence";
                color = "text-orange-400";
                prescription = "Risk of carry-over. Focus on finishing 'In Progress' before starting new.";
            } else if (creepPct > 10) {
                weather = "Foggy";
                color = "text-yellow-400";
                prescription = "Scope Creep detected. Reject any new requests.";
            }

            this.analysis = {
                inputs: i,
                score: Math.round(probability),
                weather,
                color,
                prescription,
                drift: Math.round(driftPct),
                creep: Math.round(creepPct),
                completionRate: totalScope === 0 ? 0 : Math.round((i.completedPts / totalScope) * 100)
            };
        },

        // --- ADVANCED PROMPT GENERATOR ---
        generateStandupPrompt() {
            if (!this.analysis) return "Run diagnostics first.";
            const a = this.analysis;
            const i = a.inputs;

            return `ACT AS: An Agile Coach and Crisis Manager.

## THE SPRINT DIAGNOSTIC REPORT
I have run a health check on the current sprint (Day ${i.day}/10).
- **Success Probability:** ${a.score}% (${a.weather})
- **Velocity Drift:** ${a.drift > 0 ? "+" : ""}${a.drift}% vs Ideal Trend.
- **Scope Creep:** ${a.creep}% added work.
- **Team Morale:** ${i.mood}/10.
- **Blocker Status:** ${i.blockers === 2 ? "CRITICAL STOP" : (i.blockers === 1 ? "Drag" : "Clear")}.

## THE PRESCRIPTION
"${a.prescription}"

## YOUR MISSION
Write a **"Standup Intervention Script"** for tomorrow morning.
1. **The Reality Check:** Use the measured completion rate of ${a.completionRate}% and the ideal ${i.day * 10}% for day ${i.day}. Describe the gap without blaming the team.
2. **The Hard Choice:** A specific question to ask the Product Owner about what to cut *today* to save the sprint goal.
3. **The Morale Boost:** A 1-sentence rally cry acknowledging the hard work despite the ${a.weather} conditions.

TONE: Urgent, supportive, data-driven.`;
        }
    }));
});
