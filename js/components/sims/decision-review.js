(() => {
    const latestDecision = new WeakMap();
    // These are the simulation's own model fields. Capture them at the decision boundary so
    // capped scores, counter-moves and delayed resolutions match the values the player sees.
    const guides = {
        omar2015: ['Track how each branch visit affects Omar’s stress and the supplier discount.',
            ['day', 'Day'], ['state.stress', 'Stress'], ['remainingDiscount', 'Discount', '%']],
        fintechattack: ['Customer growth, brand trust and regulatory risk can move in different directions after the bank responds.',
            ['metrics.customers', 'Customers'], ['metrics.brandTrust', 'Brand trust'], ['metrics.regulatoryRisk', 'Regulatory risk']],
        conway: ['Add teams and link dependencies. A higher coupling score means more coordination between teams.',
            ['teams.length', 'Teams'], ['metrics.couplingScore', 'Coupling'], ['metrics.velocity', 'Delivery speed']],
        escaperoom: ['Each move can spend health or earn points. The risk on a move is its chance of failure.',
            ['hp', 'Health'], ['score', 'Score'], ['level', 'Level']],
        silobreaker: ['Route each item to its intended department. Opening a blocked route spends political capital.',
            ['metrics.totalRouted', 'Items routed'], ['politicalCapital', 'Political capital'], ['metrics.comboBonus', 'Combo bonus']],
        strangler: ['Check the budget after each quarter. Starting a migration spends money before the capability is ready.',
            ['metrics.budget', 'Budget left', '$M'], ['metrics.migratedCount', 'Migrated capabilities'], ['metrics.vendorCostPaid', 'Vendor fees paid', '$M']],
        swampescape: ['Look for improvements in data quality that the team can afford and sustain.',
            ['metrics.dataQuality', 'Data quality'], ['metrics.teamMorale', 'Team morale'], ['metrics.budget', 'Budget left']],
        'national-rails': ['To become the default channel, reach a claim of 60/100 and at least 25% customer adoption. Check what happens to fee revenue as you move.',
            ['state.defaultChannelClaim', 'Default-channel claim', '/100'], ['state.customerAdoption', 'Customer adoption','%'],
            ['state.apiReadiness', 'API readiness'], ['state.feeRevenue', 'Fee revenue', '$M']],
        andoncord: ['Compare the effect of speaking up on hidden bank risk, your career and the safety of the team.',
            ['metrics.bankRisk', 'Bank risk'], ['metrics.careerTrajectory', 'Career standing'], ['metrics.psychSafety', 'Psychological safety']],
        workingsoftware: ['Compare reported progress with working software. A widening gap means the status report is getting less reliable.',
            ['state.visiblePct', 'Reported progress', '%'], ['state.actualPct', 'Working software', '%'], ['state.qualityScore', 'Quality']],
        clapforred: ['The team learns from your reaction to bad news. Watch whether safety rises and misleading green reports fall.',
            ['culture.psychSafety', 'Psychological safety'], ['culture.greenLightLies', 'Misleading green reports'], ['culture.executiveTrust', 'Executive trust']],
        redscreen: ['Watch whether your incident response preserves team trust and makes the next incident easier to handle.',
            ['metrics.teamTrust', 'Team trust'], ['metrics.morale', 'Morale'], ['metrics.futureResilience', 'Future resilience']],
        bingo: ['Tap a behavior you observe. The culture score counts positive and negative signals. Toxicity is the share of marked behaviors classified as negative.',
            ['metrics.score', 'Culture score'], ['metrics.toxicity', 'Toxicity', '%']],
        zombieroom: ['Identify the broken ceremony, then choose a fix. Hints cost time and perfect rooms add to your score.',
            ['metrics.roomsEscaped', 'Rooms escaped'], ['metrics.totalScore', 'Score'], ['hintsUsed', 'Hints used']],
        auditgame: ['Review how much audit readiness each action buys and what it costs in budget or delivery speed.',
            ['metrics.auditScore', 'Audit readiness'], ['metrics.velocity', 'Delivery speed'], ['metrics.budget', 'Budget left']],
        regsim: ['Run the same regulation twice with different inputs. Legacy debt changes cost and timing. Data governance changes cost and modeled exposure.',
            ['analysis.cost', 'Estimated cost', '$'], ['analysis.exposure', 'Modeled exposure', '$'], ['analysis.timeline', 'Timeline', 'months']],
        risksim: ['Each response changes how much Marcus trusts you and how fast the launch can move. Watch both measures before your next card.',
            ['metrics.trust', 'Trust', '%'], ['metrics.velocity', 'Launch speed', '%'], ['metrics.patience', 'Patience']],
        govtightrope: ['Tighter control and faster innovation compete for attention. Look for decisions that keep both measures viable.',
            ['metrics.innovationSpeed', 'Innovation speed'], ['metrics.riskControl', 'Risk control']],
        hirefire: ['Compare output delivered by the two staffing models over the same quarters. Watch how project-team knowledge carries forward.',
            ['projectMode.cumulativeOutput', 'Project output'], ['productMode.cumulativeOutput', 'Product output'], ['projectMode.knowledge', 'Project knowledge']],
        bubblesim: ['Shields block different threats. Review how much protection you bought before selecting a shield for the next wave.',
            ['metrics.hp', 'Pilot health'], ['metrics.damageBlocked', 'Damage blocked'], ['metrics.damageTaken', 'Damage taken']],
        lighthousescale: ['Compare team growth with team quality and remaining budget. Training affects whether the next wave can sustain the pilot.',
            ['metrics.totalTeams', 'Teams'], ['metrics.avgQuality', 'Average quality', '%'], ['metrics.budget', 'Budget left', '$M']],
        lighthouseconsole: ['Cutting scope can protect a demo. Track how decisions affect scope, team morale and stakeholder trust.',
            ['metrics.scope', 'Scope'], ['metrics.morale', 'Morale'], ['metrics.stakeholderTrust', 'Stakeholder trust']],
        gemba: ['Compare the insight each question reveals with how much the department trusts you afterward.',
            ['metrics.insight', 'Insight'], ['metrics.trust', 'Trust'], ['metrics.compoundInsight', 'Cross-team insight']],
        hipposim: ['Persuasion spends political capital. Compare what each tactic costs with the influence gained for evidence.',
            ['metrics.dataInfluence', 'Influence of data'], ['metrics.politicalCapital', 'Political capital']],
        resistneg: ['Change your approach for each stakeholder. Track how much resistance you reduce and how many negotiations you win.',
            ['metrics.roundsWon', 'Rounds won'], ['metrics.totalReduced', 'Resistance reduced'], ['cumulativeTrust', 'Accumulated trust']],
        bilingual90day: ['Leadership rituals compete for time. Review which actions improved credibility, delivery and the quality of your information.',
            ['metrics.credibility', 'Credibility'], ['metrics.executionVelocity', 'Delivery speed'], ['metrics.signalQuality', 'Signal quality']],
        roleplay: ['A reply can build trust while giving up leverage. Compare both before the stakeholder runs out of patience.',
            ['metrics.trust', 'Trust'], ['metrics.leverage', 'Leverage'], ['metrics.patience', 'Patience']],
        whatif: ['Compare the effect of a strategy on available capital, innovation and business stability.',
            ['metrics.capital', 'Capital'], ['metrics.innovation', 'Innovation'], ['metrics.stability', 'Stability']],
        meridianday1: ['Track what Sarah’s decisions do to her political standing, technology and team morale.',
            ['metrics.political', 'Political capital'], ['metrics.tech', 'Technology'], ['metrics.morale', 'Team morale']],
        instantloanmvp: ['A faster build can increase regulatory scrutiny. Compare progress with customer satisfaction and scrutiny as the pilot develops.',
            ['state.buildProgress', 'Build progress'], ['state.customerSat', 'Customer satisfaction'], ['state.regulatorScrutiny', 'Regulatory scrutiny']],
        simulator: ['The turnaround needs delivery speed and political support. Watch whether the risk taken for each gain is sustainable.',
            ['metrics.politicalCapital', 'Political capital'], ['metrics.velocity', 'Delivery speed'], ['metrics.risk', 'Risk']],
        future: ['The bank keeps operating between events. Compare a crisis decision’s immediate effect on profit, customers and technical debt.',
            ['metrics.profit', 'Profit', '$M'], ['metrics.customers', 'Customers', 'M'], ['metrics.techDebt', 'Technical debt']],
        aria: ['Rules move money from available cash to a destination. The agency score reflects how often money moves automatically relative to alerts.',
            ['outcome.totalVaulted', 'Money allocated', '$'], ['outcome.rulesFired', 'Automatic transfers'], ['outcome.agencyScore', 'Agency score']],
        selfdrive: ['Let the AI act, override it, or set a rule. Compare financial health with the customer’s satisfaction and trust.',
            ['metrics.health', 'Financial health'], ['metrics.satisfaction', 'Customer satisfaction'], ['metrics.trust', 'Trust']],
        bionicbank: ['Change the AI share for one process at a time. Compare the efficiency gain with customer experience and risk.',
            ['metrics.avgEfficiency', 'Efficiency'], ['metrics.avgCx', 'Customer experience'], ['metrics.avgRisk', 'Risk']],
        superbuilder: ['Adding a service costs platform points. Watch whether the new service attracts users and helps them stay.',
            ['metrics.users', 'Users'], ['metrics.retention', 'Retention', '%'], ['platformPoints', 'Platform points']]
    };
    function valueOf(state,key) {
        const value = key.split('.').reduce((obj, prop) => obj?.[prop], state);
        return Number.isFinite(value) ? value : null;
    }
    function decisionStage(id, state, stage) {
        const scene = state.currentScenario || state.currentEvent || state.currentObjection;
        return [id === 'omar2015' ? state.day : stage, scene?.id ?? scene?.title];
    }
    window.BookSimDecision = {
        latestFor: panel => latestDecision.get(panel)?.caption,
        stageFor: panel => latestDecision.get(panel)?.stage,
        currentStageFor(panel, id) {
            const state = Alpine.$data(panel);
            const expression = panel.getAttribute?.('x-sim-stage');
            return decisionStage(id, state, expression ? Alpine.evaluate(panel, expression) : state.gameOver);
        },
        measuresFor(panel,id) {
            const model = Alpine.$data(panel);
            return (guides[id]?.slice(1) || []).flatMap(([key,label,unit = '']) => {
                const value = valueOf(model,key);
                return value === null ? [] : [{label,value,unit}];
            });
        }
    };

    const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
    const display = (value, unit) => {
        const n = number.format(value);
        if (unit === '$' || unit === '$M') return '$' + n + (unit === '$M' ? 'M' : '');
        if (unit === 'months') return n + (value === 1 ? ' month' : ' months');
        return n + (unit || '');
    };

    document.addEventListener('alpine:init', () => {
        Alpine.directive('sim-guide', (panel, { value: id }, { effect, cleanup }) => {
            const [tip, ...metrics] = guides[id];
            const state = Alpine.$data(panel);
            let pending = null, initialAllocation = null, renderQueued = false, disposed = false;
            const guide = el('section', 'sim-decision-guide');
            guide.setAttribute('aria-label', 'Decision guide');
            const hint = el('p', 'sim-model-note', tip);
            const compare = el('button', 'sim-compare');
            compare.type = 'button';
            compare.setAttribute('aria-haspopup', 'dialog');
            const review = el('details', 'sim-path-review');
            const summary = el('summary');
            const history = el('ol', 'sim-path-list');
            history.reversed = true;
            review.append(summary, history);
            guide.append(hint, compare, review);
            const modal = el('dialog', 'sim-compare-dialog');
            const heading = el('h2', '', 'Compare your choices');
            heading.id = 'sim-choices-' + id;
            modal.setAttribute('aria-labelledby', heading.id);
            const close = el('button', 'sim-sheet-close', 'Close');
            close.type = 'button';
            const header = el('header');
            header.append(heading, close);
            const list = el('fieldset');
            list.append(el('legend', 'sr-only', 'Available choices'));
            const apply = el('button', 'sim-sheet-use', 'Use selected choice');
            apply.type = 'button';
            modal.append(header, list, apply);
            panel.append(guide, modal);

            const read = () => metrics.map(([key]) => valueOf(state,key));
            const choices = () => [...panel.querySelectorAll('button[data-sim-choice],button[data-sim-option]')]
                .filter(button => visible(button) && !button.disabled && (button.dataset.simChoice || button.dataset.simOption));
            const firstVisible = selector => [...panel.querySelectorAll(selector)].find(visible);
            const schedule = () => {
                if (renderQueued || disposed) return;
                renderQueued = true;
                Alpine.nextTick(() => requestAnimationFrame(() => {
                    renderQueued = false;
                    if (!disposed) render();
                }));
            };
            function render() {
                if (!visible(panel)) {
                    if (modal.open) modal.close();
                    return;
                }
                const busy = (id === 'regsim' || id === 'escaperoom') && state.loading || id === 'aria' && state.simulating;
                if (pending && !busy) {
                    const after = read();
                    const line = el('li');
                    line.append(el('strong', '', pending.title));
                    const changes = metrics.flatMap(([, label, unit], i) => {
                        if (after[i] === null || after[i] === pending.before[i]) return [];
                        const start = pending.before[i] === null ? '' : display(pending.before[i], unit) + ' → ';
                        return [label + ' ' + start + display(after[i], unit)];
                    });
                    line.append(el('span', '', changes.join(' · ') || 'The tracked measures held steady.'));
                    if (id === 'omar2015') pending.detail = state.history.at(-1)?.msg;
                    if (pending.detail) line.append(el('small', '', pending.detail));
                    history.prepend(line);
                    if (changes.length && !firstVisible('.sim-outcome,.omar-card:has(.omar-benchmark)')) {
                        // Only the simulation's own metric labels and computed numbers
                        // reach the mascot. The decision title may contain a user's team name.
                        latestDecision.set(panel, {caption:changes.slice(0, 2).join(' · '), stage:pending.stage});
                        pending.completed();
                    }
                    pending = null;
                }
                const available = choices();
                const result = firstVisible('.sim-outcome,.omar-card:has(.omar-benchmark)');
                const play = firstVisible('.sim-play,.omar-progress') || (id === 'conway' || id === 'regsim' ? panel : null);
                if (id === 'bionicbank' && play && !initialAllocation) initialAllocation = read();
                const show = result || play;
                guide.hidden = !show;
                if (!show) return;
                compare.hidden = available.length < 2 || !!result;
                compare.textContent = 'Compare choices (' + available.length + ')';
                review.hidden = !history.childElementCount;
                summary.textContent = 'Review your decisions (' + history.childElementCount + ')';
                if (result) {
                    // Keep the original verdict first and the decision evidence within reach.
                    const anchor = [...result.children].find(node => node.matches('p') && visible(node))
                        || [...result.children].find(node => node.matches('h2,h3') && visible(node));
                    if (anchor) {
                        if (anchor.nextElementSibling !== guide) anchor.after(guide);
                    } else if (guide.parentElement !== result) result.append(guide);
                } else if (play && play !== panel) {
                    if (play.previousElementSibling !== guide) play.before(guide);
                } else if (guide.parentElement !== panel || panel.firstElementChild !== guide) {
                    panel.prepend(guide);
                }
            }

            let picked = null;
            compare.addEventListener('click', () => {
                list.querySelectorAll('label').forEach(row => row.remove());
                picked = null;
                apply.disabled = true;
                for (const button of choices()) {
                    const title = button.dataset.simChoice || button.dataset.simOption;
                    const row = el('label');
                    const radio = el('input');
                    radio.type = 'radio';
                    radio.name = 'move-' + id;
                    const content = el('span');
                    content.append(el('strong', '', title));
                    const description = (button.innerText || '').split('\n').map(line => line.trim())
                        .filter(line => line && line.toLowerCase() !== title.toLowerCase()).join(' · ');
                    if (description) content.append(el('small', '', description));
                    radio.addEventListener('change', () => {
                        picked = { button, title };
                        apply.disabled = false;
                    });
                    row.append(radio, content);
                    list.append(row);
                }
                modal.showModal();
            });
            close.addEventListener('click', () => modal.close());
            modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
            apply.addEventListener('click', () => {
                const option = picked;
                modal.close();
                if (!option || !visible(option.button) || option.button.disabled ||
                    (option.button.dataset.simChoice || option.button.dataset.simOption) !== option.title) return;
                option.button.focus({ preventScroll: true });
                option.button.click();
            });

            function capture(event) {
                const button = event.target.closest('button');
                if (!button || modal.contains(button) || guide.contains(button)) return;
                latestDecision.delete(panel);
                const method = (button.getAttribute('@click') || '').replace(/^\$data\./, '').split('(')[0];
                if (['start','reset','replay','restart','startNewGame','selectScenario'].includes(method)) {
                    pending = null;
                    initialAllocation = null;
                    history.replaceChildren();
                    review.open = false;
                }
                // The exact entry uses the normal change/input path; committed game choices use the original button.
                let title = button.dataset.simRecord || button.dataset.simChoice;
                if (id === 'aria' && title && !button.form?.checkValidity()) title = '';
                if (title && title !== 'false' && !button.disabled) {
                    let detail = '';
                    if (id === 'lighthousescale') {
                        const count = panel.querySelector('[x-ref="teamCount"]').value;
                        detail = count + (count === '1' ? ' team' : ' teams') + ' · ' + panel.querySelector('[x-ref="trainingLevel"]').value + ' training';
                    } else if (id === 'bionicbank') {
                        detail = state.processes.map(process => process.name + ' ' + process.aiPercent + '% AI').join(' · ');
                    }
                    // Remember the question being answered before branching advances to the next one.
                    const stage = decisionStage(id, state, lastStage);
                    pending = { title, detail, stage, before: initialAllocation || read(), completed: window.captureBookToolResult(panel) };
                }
                schedule();
            }
            panel.addEventListener('click', capture, true);
            // x-show switches the visible scene on a later paint than the game-state effect.
            const sceneObserver = new MutationObserver(changes => {
                if (changes.some(change => change.target.matches('.sim-play,.sim-outcome,.sim-briefing,.sim-briefing-options'))) schedule();
            });
            sceneObserver.observe(panel, { subtree: true, attributes: true, attributeFilter: ['style'] });
            // The stage expression excludes ticking clocks. Asynchronous calculations refresh once their results arrive.
            let lastStage;
            effect(() => {
                const current = state.currentTab;
                const readStage = panel.getAttribute('x-sim-stage');
                const stage = readStage ? Alpine.evaluate(panel, readStage) : state.gameOver;
                if (id === 'omar2015') { void state.active; void state.gameOver; void state.feedback; }
                if (id === 'regsim' || id === 'escaperoom') void state.loading;
                if (id === 'aria') void state.simulating;
                if (modal.open && (current !== id || stage !== lastStage)) modal.close();
                lastStage = stage;
                schedule();
            });
            cleanup(() => {
                disposed = true;
                sceneObserver.disconnect();
                panel.removeEventListener('click', capture, true);
                if (modal.open) modal.close();
                modal.remove();
                guide.remove();
            });
        });
    });
})();
