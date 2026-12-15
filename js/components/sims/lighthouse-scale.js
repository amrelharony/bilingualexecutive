document.addEventListener('alpine:init', () => {
    Alpine.data('lighthouseScaleComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 6,
        metrics: { totalTeams: 0, avgQuality: 0, execPatience: 100, culturalResistance: 0, budget: 0, trainingSpend: 0 },
        history: [],
        outcome: null,
        teams: [],
        trainingLevels: { Low: 5, Med: 15, High: 25 },
        milestoneHit: false,
        teamCount: 1,
        trainingLevel: 'Med',
        get projectedCost() { return this.teamCount * this.trainingLevels[this.trainingLevel]; },

        start() {
            Alpine.store('gamification').trackToolUse('lighthousescale', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 1;
            this.milestoneHit = false;
            this.teamCount = 1;
            this.trainingLevel = 'Med';
            this.teams = [{ id: 1, name: 'Lighthouse Team', quality: 100, launched: 0 }];
            this.history = [];
            this.outcome = null;
            this.metrics = {
                totalTeams: 1,
                avgQuality: 100,
                execPatience: 100,
                culturalResistance: 2,
                trainingSpend: 0,
                budget: 200
            };
        },

        scaleDecision(newTeams, trainingLevel, draw = Math.random) {
            if (!this.active || this.gameOver || !Object.hasOwn(this.trainingLevels, trainingLevel)) return;
            newTeams = Math.max(0, Math.min(3, parseInt(newTeams) || 0));
            const totalCost = this.trainingLevels[trainingLevel] * newTeams;
            if (totalCost > this.metrics.budget) return false;
            const trainingBonus = trainingLevel === 'High' ? 15 : trainingLevel === 'Med' ? 8 : 0;

            // Cultural resistance grows with total teams
            const totalAfter = this.teams.length + newTeams;
            this.metrics.culturalResistance = totalAfter * 2;

            // Quality degradation for new teams = newTeams * (15 - training_bonus)
            const qualityDegradation = newTeams * (15 - trainingBonus);

            // Exec patience: decays -15/quarter, bonus for milestones
            let patienceDrop = 15;
            let milestoneBonus = 0;
            if (totalAfter >= 5 && !this.milestoneHit) {
                milestoneBonus = 20;
                this.milestoneHit = true;
            }
            if (totalAfter >= 10) milestoneBonus += 10;

            // Patience bonus for scaling activity
            if (newTeams >= 2) patienceDrop -= 5;

            // Budget cost
            this.metrics.budget -= totalCost;
            this.metrics.trainingSpend += totalCost;

            // Add new teams with degraded quality
            const addedTeams = [];
            const qualityRolls = [];
            for (let i = 0; i < newTeams; i++) {
                const baseQ = this.metrics.avgQuality;
                const degradation = 15 - trainingBonus;
                const roll = Math.round(draw() * 6 - 3);
                qualityRolls.push(roll);
                const newQuality = Math.min(100, Math.max(30, baseQ - degradation + roll));
                const team = { id: this.teams.length + 1, name: `Team ${this.teams.length + 1}`, quality: newQuality, launched: this.round };
                this.teams.push(team);
                addedTeams.push(team);
            }

            // Existing teams: quality floor = max(30, quality - culturalResistance/totalTeams + training)
            this.teams.forEach(t => {
                if (addedTeams.includes(t)) return;
                const resistanceDrag = Math.round(this.metrics.culturalResistance / this.teams.length);
                if (!newTeams) t.quality = Math.max(30, t.quality - resistanceDrag);
                else if (trainingLevel === 'High') t.quality = Math.min(100, t.quality + 5 - resistanceDrag);
                else if (trainingLevel === 'Med') t.quality = Math.max(30, t.quality - resistanceDrag + 2);
                else t.quality = Math.max(30, t.quality - 5 - resistanceDrag);
            });

            // Update metrics
            this.metrics.execPatience = Math.max(0, this.metrics.execPatience - patienceDrop + milestoneBonus);
            this.metrics.totalTeams = this.teams.length;
            this.metrics.avgQuality = Math.round(this.teams.reduce((sum, t) => sum + t.quality, 0) / this.teams.length);

            // Quarter events (context-sensitive)
            const events = [
                this.teams.length < 3 ? 'The CTO asks why scaling is so slow. "Our competitors have 15 teams already."' : 'The CTO is cautiously optimistic about scaling progress.',
                this.metrics.avgQuality < 60 ? 'A production incident traces back to a poorly-trained new team. The press picks it up.' : 'A competitor launches a similar initiative. Pressure mounts.',
                this.metrics.execPatience < 40 ? 'The board threatens to bring in McKinsey to "accelerate" your transformation.' : 'The board requests your scaling roadmap for next fiscal year.',
                'An industry analyst publishes a report citing your bank as "behind peers" in digital transformation.',
                this.teams.length > 8 ? 'Cultural resistance peaks. The old guard publishes an anonymous letter questioning the transformation.' : 'The CEO mentions "moving faster" in the all-hands.',
                this.milestoneHit ? 'A key architect from the lighthouse team gets poached by a fintech offering 2x salary.' : 'Talent market tightens. Hiring costs increase 15%.'
            ];

            this.history.push({
                round: this.round,
                newTeams,
                trainingLevel, qualityRolls,
                trainingCost: totalCost,
                avgQuality: this.metrics.avgQuality,
                patience: this.metrics.execPatience,
                resistance: this.metrics.culturalResistance,
                totalTeams: this.teams.length,
                event: events[this.round - 1] || '',
                message: `Q${this.round}: +${newTeams} teams (${trainingLevel} training, $${totalCost}M). Total: ${this.teams.length} teams. Quality: ${this.metrics.avgQuality}%. Patience: ${this.metrics.execPatience}%. Resistance: ${this.metrics.culturalResistance}.`
            });

            // Check fail states
            if (this.metrics.execPatience <= 0) {
                this.endGame('patience');
                return;
            }
            if (this.metrics.avgQuality < 40) {
                this.endGame('quality');
                return;
            }

            this.round++;
            if (this.round > this.maxRounds) {
                this.endGame('complete');
            }
        },

        endGame(reason) {
            const won = this.teams.length >= 10 && this.metrics.avgQuality > 70 && this.metrics.execPatience > 0;
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            let archetype;
            if (this.teams.length >= 10 && this.metrics.avgQuality > 85) archetype = 'Scaling Master';
            else if (this.teams.length >= 12 && this.metrics.avgQuality <= 60) archetype = 'Speed Demon';
            else if (this.teams.length < 6 && this.metrics.avgQuality > 90) archetype = 'Perfectionist';
            else if (won) archetype = 'Balanced Scaler';
            else archetype = 'Struggling Scaler';

            const score = (this.teams.length * 5) + this.metrics.avgQuality + this.metrics.execPatience - this.metrics.culturalResistance;

            const endingDescriptions = {
                patience: `The board lost patience at ${this.metrics.execPatience}%. After ${this.round} quarters with ${this.teams.length} teams, you were replaced by a consultancy. They will scale faster by caring less about quality. Your lighthouse was bright but too few ships followed.`,
                quality: `Quality crashed to ${this.metrics.avgQuality}%. ${this.teams.length} teams are shipping bugs faster than features. A production outage traced to a poorly-trained team makes headlines. The transformation is paused for a "quality reset" that takes 6 months.`,
                complete: won
                    ? `${this.teams.length} teams operating at ${this.metrics.avgQuality}% quality. The lighthouse model worked. Each new team was trained properly and the cultural resistance was managed. The transformation flywheel is spinning.`
                    : this.teams.length < 10
                        ? `Only ${this.teams.length} teams after ${this.maxRounds} quarters. Not enough scale to demonstrate transformation. The board questions whether agile actually works at enterprise scale.`
                        : `${this.teams.length} teams but quality at ${this.metrics.avgQuality}% is below threshold. Quantity without quality is just organized chaos.`
            };

            this.outcome = {
                won, archetype, score, reason,
                totalTeams: this.teams.length,
                avgQuality: this.metrics.avgQuality,
                patience: this.metrics.execPatience,
                resistance: this.metrics.culturalResistance,
                trainingSpend: this.metrics.trainingSpend,
                budgetRemaining: this.metrics.budget,
                endingDescription: endingDescriptions[reason] + ' Training cost $' + this.metrics.trainingSpend + 'M of $200M. Remaining budget $' + this.metrics.budget + 'M.',
                summary: `${archetype}: ${this.teams.length} teams, ${this.metrics.avgQuality}% quality, ${this.metrics.execPatience}% patience. ${won ? 'SUCCESS' : 'FAILURE'}. Score: ${score}.`
            };

            window.StorageHelpers?.save('lighthousescale', {
                won, archetype, score,
                totalTeams: this.teams.length,
                avgQuality: this.metrics.avgQuality,
                patience: this.metrics.execPatience,
                trainingSpend: this.metrics.trainingSpend,
                scalingPath: this.history.map(h => ({ q: h.round, teams: h.newTeams, training: h.trainingLevel }))
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const teamDetails = this.teams.map(t => `${t.name}: Quality ${t.quality}% (launched Q${t.launched})`).join('\n');
            const timeline = this.history.map(h => `${h.message}${h.event ? ' | Event: ' + h.event : ''}`).join('\n');

            return `ACT AS: An Agile Transformation Coach advising on lighthouse-to-fleet scaling.

## SIMULATION REPORT: Lighthouse Scaling
- Archetype: ${this.outcome?.archetype}
- Outcome: ${this.outcome?.won ? 'SUCCESS' : 'FAILURE'} (${this.outcome?.reason})
- Final State: ${this.teams.length} teams, ${this.metrics.avgQuality}% quality, ${this.metrics.execPatience}% exec patience
- Cultural Resistance: ${this.metrics.culturalResistance} (grows with team count)
- Training Investment: $${this.metrics.trainingSpend}M

## TEAM ROSTER:
${teamDetails}

## QUARTER-BY-QUARTER:
${timeline}

## ENDING: ${this.outcome?.endingDescription}

## YOUR COACHING:
1. Analyze the tension between my scaling speed and quality maintenance. Where was the tipping point?
2. Cultural resistance grew to ${this.metrics.culturalResistance}. How should organizations manage the "antibodies" that attack scaling?
3. My training investment was $${this.metrics.trainingSpend}M. Was it enough? What is the optimal training-to-scaling ratio?
4. Give me a specific quarter-by-quarter playbook for scaling from 1 lighthouse to 10+ teams while maintaining >70% quality.`;
        }
    }));
});
