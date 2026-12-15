document.addEventListener('alpine:init', () => {
    Alpine.data('bubbleSimComponent', () => ({
        active: false,
        gameOver: false,
        round: 0,
        maxRounds: 5,
        metrics: { hp: 100, damageBlocked: 0, damageTaken: 0, shieldsUsed: 0, synergyBonus: 0, politicalFallout: false },
        history: [],
        outcome: null,
        currentAttack: null,
        selectedShield: null,

        attacks: [
            {
                name: 'Budget Committee', damage: 25,
                description: 'The CFO squints at your pilot spend. "Reallocate 40% of your runway to the core banking upgrade. Show me ROI or lose funding."',
                flavor: 'Three VPs are cc\'d. The finance team has already drafted the reallocation memo.',
                escalated: false
            },
            {
                name: 'Bureaucracy', damage: 20,
                description: 'Your team needs a cloud environment. The EARB meets monthly, requires a 47-page assessment, three review rounds, and six stakeholder sign-offs.',
                flavor: 'The EARB chair is on vacation. Next available slot: 8 weeks.',
                escalated: false
            },
            {
                name: 'Scope Creep', damage: 30,
                description: 'The Head of Retail loves your pilot so much she wants it to also handle mortgages, credit cards, branch scheduling, and legacy CRM integration.',
                flavor: 'She already told the CEO it will be done by Q3. Your team exchanges nervous glances.',
                escalated: false
            },
            {
                name: 'Political Attack', damage: 25,
                description: 'The VP of IT Infrastructure tells the CTO your team is "creating shadow IT." He proposes merging your pilot under his department "for alignment."',
                flavor: 'He has been having lunch with the CTO every day this week. Your Slack messages go unread.',
                escalated: false
            },
            {
                name: 'Competing Priority', damage: 20,
                description: 'A regulator announces new open banking requirements. The CEO declares it priority number one. Half your team is "temporarily" reassigned.',
                flavor: '"Temporarily" in enterprise speak means you will never see them again.',
                escalated: false
            }
        ],

        shields: [
            { id: 'exec', name: 'Executive Sponsor', blockPct: 0.80, used: false, description: 'Deploy your C-suite champion. The sponsor intervenes with authority and political capital.', synergy: 'budget' },
            { id: 'budget', name: 'Ring-Fenced Budget', blockPct: 0.70, used: false, description: 'Invoke the pre-approved innovation budget signed off at board level. Cannot be reallocated without board approval.', synergy: 'exec' },
            { id: 'showcase', name: 'Showcase Win', blockPct: 0.60, used: false, description: 'Present a compelling demo with live metrics and customer testimonials. Hard to argue with success.', synergy: null },
            { id: 'data', name: 'Data Evidence', blockPct: 0.50, used: false, description: 'Present hard numbers: cycle time improvements, NPS increases, error rate reductions.', synergy: null },
            { id: 'coach', name: 'Agile Coach', blockPct: 0.40, used: false, description: 'Your transformation coach reframes the threat as an opportunity. Diplomatic but not always forceful.', synergy: null }
        ],

        start() {
            Alpine.store('gamification').trackToolUse('bubblesim', 'sims');
            this.active = true;
            this.gameOver = false;
            this.round = 0;
            this.metrics = { hp: 100, shieldsUsed: 0, damageBlocked: 0, damageTaken: 0, synergyBonus: 0, politicalFallout: false };
            this.history = [];
            this.outcome = null;
            this.selectedShield = null;
            this.shields.forEach(s => s.used = false);

            // Reset attack escalation
            this.attacks.forEach(a => a.escalated = false);
            this.loadRound();
        },

        loadRound() {
            if (this.round >= this.maxRounds) {
                this.endGame();
                return;
            }
            const attack = { ...this.attacks[this.round] };

            // Attack escalation: round 3+ attacks get +5 damage
            if (this.round >= 2) {
                attack.damage += 5;
                attack.escalated = true;
            }

            // Political fallout: if HP < 50 after round 3, future attacks get +10
            if (this.metrics.politicalFallout) {
                attack.damage += 10;
            }

            this.currentAttack = attack;
            this.selectedShield = null;
        },

        deployShield(shieldId) {
            const shield = this.shields.find(s => s.id === shieldId);
            if (!shield || shield.used) return;
            this.selectedShield = shield;
        },

        resolveRound() {
            if (!this.selectedShield) return;

            const attack = this.currentAttack;
            const shield = this.selectedShield;
            shield.used = true;

            // Check synergy bonus: Exec + Budget together = +10% block
            let synergyBonus = 0;
            if (shield.synergy) {
                const partner = this.shields.find(s => s.id === shield.synergy);
                if (partner && partner.used) {
                    synergyBonus = 0.10;
                    this.metrics.synergyBonus++;
                }
            }

            const effectiveBlock = Math.min(1.0, shield.blockPct + synergyBonus);
            const blocked = Math.round(attack.damage * effectiveBlock);
            const taken = attack.damage - blocked;

            this.metrics.hp = Math.max(0, this.metrics.hp - taken);
            this.metrics.shieldsUsed++;
            this.metrics.damageBlocked += blocked;
            this.metrics.damageTaken += taken;

            // Political fallout check
            if (this.round >= 2 && this.metrics.hp < 50 && !this.metrics.politicalFallout) {
                this.metrics.politicalFallout = true;
            }

            let msg = `Round ${this.round + 1}: "${attack.name}" attacks for ${attack.damage} damage${attack.escalated ? ' (escalated)' : ''}. "${shield.name}" blocks ${blocked} (${Math.round(effectiveBlock * 100)}%${synergyBonus > 0 ? ' incl. synergy bonus' : ''}). Damage taken: ${taken}. HP: ${this.metrics.hp}/100.`;

            if (this.metrics.politicalFallout && this.round >= 2) {
                msg += ' POLITICAL FALLOUT: Weakness detected. Future attacks intensified +10.';
            }

            this.history.push({
                round: this.round + 1, attack: attack.name, attackDamage: attack.damage,
                shield: shield.name, blocked, taken, hpAfter: this.metrics.hp,
                escalated: attack.escalated, synergy: synergyBonus > 0, message: msg
            });

            this.round++;
            if (this.metrics.hp <= 0) {
                this.endGame();
            } else {
                this.loadRound();
            }
        },

        skipShield() {
            const attack = this.currentAttack;
            this.metrics.hp = Math.max(0, this.metrics.hp - attack.damage);
            this.metrics.damageTaken += attack.damage;

            if (this.round >= 2 && this.metrics.hp < 50 && !this.metrics.politicalFallout) {
                this.metrics.politicalFallout = true;
            }

            this.history.push({
                round: this.round + 1, attack: attack.name, attackDamage: attack.damage,
                shield: 'None (saved)', blocked: 0, taken: attack.damage, hpAfter: this.metrics.hp,
                escalated: attack.escalated, synergy: false,
                message: `Round ${this.round + 1}: "${attack.name}" attacks for ${attack.damage}. No shield! Full damage. HP: ${this.metrics.hp}/100.`
            });

            this.round++;
            if (this.metrics.hp <= 0) {
                this.endGame();
            } else {
                this.loadRound();
            }
        },

        getAvailableShields() {
            return this.shields.filter(s => !s.used);
        },

        endGame() {
            const won = this.metrics.hp > 0;
            Alpine.store('gamification').trackGameComplete(won);
            this.gameOver = true;

            const efficiency = this.metrics.damageBlocked > 0 ? Math.round((this.metrics.damageBlocked / (this.metrics.damageBlocked + this.metrics.damageTaken)) * 100) : 0;
            const unusedShields = this.shields.filter(s => !s.used).length;
            const score = this.metrics.hp + efficiency + (this.metrics.synergyBonus * 10) + (won ? 50 : 0);

            let archetype;
            if (won && efficiency >= 70 && this.metrics.synergyBonus > 0) archetype = 'Bubble Architect';
            else if (won && this.metrics.hp >= 60) archetype = 'Resilient Defender';
            else if (won && unusedShields >= 2) archetype = 'Strategic Saver';
            else if (won) archetype = 'Survivor';
            else if (this.round <= 3) archetype = 'Early Casualty';
            else archetype = 'Late Collapse';

            const endingDescriptions = {
                'Bubble Architect': 'You deployed shields with surgical precision, leveraging synergies to maximize protection. The innovation bubble is reinforced with institutional support structures. Other teams want to learn your playbook.',
                'Resilient Defender': 'The pilot emerged strong. You absorbed some damage but your strategic shield deployment kept the team healthy. The bubble held firm against the strongest antibodies.',
                'Strategic Saver': 'You conserved shields wisely, accepting some damage early to preserve defenses for bigger threats. A patient strategy that paid off.',
                'Survivor': 'The pilot barely survived. HP is low and the team is bruised, but alive. The bubble held, though it is fragile. One more attack could end everything.',
                'Early Casualty': 'The organizational antibodies overwhelmed your defenses early. Without strong early protection, the pilot never had a chance to prove its value.',
                'Late Collapse': 'You survived the early rounds but ran out of shields when the attacks escalated. The political fallout cascade made the final attacks devastating.'
            };

            this.outcome = {
                won, score, efficiency, archetype, unusedShields,
                hp: this.metrics.hp,
                damageBlocked: this.metrics.damageBlocked,
                damageTaken: this.metrics.damageTaken,
                synergyBonus: this.metrics.synergyBonus,
                politicalFallout: this.metrics.politicalFallout,
                endingDescription: endingDescriptions[archetype],
                summary: `${archetype}: HP ${this.metrics.hp}/100. Blocked ${this.metrics.damageBlocked}, took ${this.metrics.damageTaken}. Efficiency: ${efficiency}%. ${won ? 'PILOT SURVIVED' : 'PILOT KILLED'}. Score: ${score}.`
            };

            window.StorageHelpers?.save('bubblesim', {
                won, archetype, score, efficiency,
                hp: this.metrics.hp,
                shieldOrder: this.history.map(h => h.shield),
                politicalFallout: this.metrics.politicalFallout,
                synergyBonus: this.metrics.synergyBonus
            });
        },

        restart() {
            this.active = false;
            this.gameOver = false;
            this.outcome = null;
        },

        generatePrompt() {
            const battleLog = this.history.map(h => h.message).join('\n');
            const unusedShields = this.shields.filter(s => !s.used).map(s => s.name).join(', ') || 'None';

            return `ACT AS: An Innovation Portfolio Manager coaching a transformation leader.

## SIMULATION REPORT: Innovation Bubble Defense
- Archetype: ${this.outcome?.archetype}
- Outcome: ${this.outcome?.won ? 'PILOT SURVIVED' : 'PILOT KILLED'}
- Final HP: ${this.metrics.hp}/100
- Damage Blocked: ${this.metrics.damageBlocked} | Taken: ${this.metrics.damageTaken}
- Shield Efficiency: ${this.outcome?.efficiency}%
- Synergy Bonuses: ${this.metrics.synergyBonus} (Exec+Budget combo = +10% block)
- Political Fallout Triggered: ${this.metrics.politicalFallout ? 'YES (+10 damage escalation)' : 'No'}
- Unused Shields: ${unusedShields}

## BATTLE LOG:
${battleLog}

## ENDING: ${this.outcome?.endingDescription}

## YOUR COACHING:
1. Analyze my shield sequencing. Which attacks should I have matched with which shields? Why does order matter?
2. The synergy mechanic (Exec+Budget = +10%) represents real organizational dynamics. What other "shield combos" exist in practice?
3. Attack escalation simulates how organizational antibodies intensify over time. How do real transformation leaders prevent the escalation cascade?
4. Give me a framework for building an "innovation immune system" that makes the bubble self-sustaining rather than dependent on external shields.`;
        }
    }));
});
