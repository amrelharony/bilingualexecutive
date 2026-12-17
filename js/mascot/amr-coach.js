/* Private, deterministic coaching. Only saved receipts, published book content
   and the reader's local settings are used here. No draft values or chat log. */
(() => {
    'use strict';
    const profileKey = 'amr-coach-v1';
    const storage = window.safeStorage;
    const app = () => {
        const shell = document.querySelector('.app-shell');
        return shell && window.Alpine?.$data(shell);
    };
    const dateText = stamp => new Date(stamp).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    function localDay(offset = 0) {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    }
    const validDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day));
    const dayText = day => dateText(day + 'T12:00:00');
    const short = (s, max = 180) => typeof s === 'string' ? s.trim().replace(/\s+/g,' ').slice(0,max) : '';
    const pick = (value, options) => options.includes(value) ? value : options[0];
    const audience = ['both','business','technology'];
    const depth = ['standard','brief','detailed'];
    function profile(data) {
        return {
            perspective:pick(data?.perspective, audience),
            depth:pick(data?.depth, depth),
            useStudy:data?.useStudy !== false,
            goal:short(data?.goal),
            commitments:(Array.isArray(data?.commitments) ? data.commitments : [])
                .filter(item => short(item?.text) && validDay(item.due)).slice(0,30)
                .map(item => ({text:short(item.text), due:item.due, done:validDay(item.done) ? item.done : ''}))
        };
    }
    let session;
    const read = () => profile(session || storage?.getJSON(profileKey));
    const changed = () => window.dispatchEvent(new Event('amr-coach-change'));
    function save(patch) {
        const updated = profile({...read(), ...patch});
        const durable = storage?.setJSON(profileKey,updated);
        session = durable ? null : updated;
        changed();
        return !!durable;
    }
    // Called only by the paired transfer after the receiver confirms the preview.
    // Never trust keys or types from a remote profile, even on a paired device.
    function validProfile(data) {
        const validDate = s => validDay(s) && new Date(s).toISOString().slice(0,10)===s;
        return !!data && audience.includes(data.perspective) && depth.includes(data.depth) &&
            typeof data.useStudy==='boolean' && typeof data.goal==='string' && data.goal.length<=180 &&
            Array.isArray(data.commitments) && data.commitments.length<=30 &&
            data.commitments.every(item=>!!short(item?.text) && item.text.length<=180 && validDate(item.due) &&
                (item.done==='' || validDate(item.done)));
    }
    function importProfile(data) {
        if (!validProfile(data)) return false;
        const updated=profile(data);
        if (!storage?.setJSON(profileKey,updated)) return false;
        session=null;
        changed();
        if (dialog?.open) render(section,true);
        return true;
    }
    function preferences() {
        const {depth, perspective} = read();
        return {depth, perspective};
    }
    function setPreferences(patch) {
        return save({...preferences(), ...Object.fromEntries(['depth','perspective']
            .filter(key => patch?.[key]).map(key => [key,patch[key]]))});
    }
    const style = () => window.AmrLife?.mode || 'balanced';
    function setStyle(mode) {
        const control = document.getElementById('amr-style');
        if (!control) return;
        control.value = mode;
        control.dispatchEvent(new Event('change'));
    }
    function progress(prefs) {
        if (!prefs.useStudy) return {chapters:[], frequent:[]};
        const chapters = (app()?.metroMap || []).flatMap(p => p.chapters)
            .filter(c => c.status === 'completed').map(c => c.id);
        const frequent = Object.entries(window.Alpine?.store?.('gamification')?.tools || {})
            .filter(([,row]) => Number.isSafeInteger(row?.uses) && row.uses > 1)
            .map(([tool,row]) => ({tool,uses:row.uses})).sort((a,b) => b.uses - a.uses).slice(0,5);
        return {chapters, frequent};
    }

    // Chapter themes supply the questions for a review, never a score or a
    // threshold. Each tool owns the interpretation of its own measurements.
    const tracks = [
        [1,'customer experience',/customer|friction|onboard|fintech|journey|conversion|experience gap/,
            'fintechimmune compdef expgap marginrisk dumbpipe mysteryshop unbundle fintechplan hiddenspread dumbpipecost omar2015 fintechattack',
            'Which customer step costs the most completions?',
            'Trace one attempt from first tap to confirmation. Where does it stall?',
            'Compare the same task, device and customer segment before and after one change.',
            ['mysteryshop','Count the steps on your journey and a comparable rival journey.'],
            ['expgap','Test whether the wider experience assessment agrees with the walkthrough.'],
            ['flow','Separate work time from time spent waiting.']],
        [2,'data quality',/data quality|spreadsheet|excel|legacy|data product|lineage|data sla/,
            'dataswamp batchgauge singleview silodensity excelfragility esgchain datagov piicarry excel excelfactory legacy geology canvas dpcanvas datacontract datamesh lineage dataslo conway escaperoom silobreaker strangler swampescape',
            'Which decision or customer promise depends on this data?',
            'Trace one field back to the source, its owner and its last successful update.',
            'Agree a freshness or accuracy target with the team that uses the data.',
            ['dataswamp','Check how much effort goes into making one dataset usable.'],
            ['datacontract','Specify who owns each field and how to check it.'],
            ['dataslo','Check whether the service meets the agreed targets.']],
        [3,'team culture',/culture|safety|hippo|resistance|blame|bad news|trust|speak up/,
            'cultural-debt hippo watermelonscan blameidx labaudit culture psysafety greenlight safetyplan andoncord workingsoftware clapforred redscreen bingo resisttype claylayer',
            'Which recent decision would have changed if bad news had surfaced earlier?',
            'Trace the last blocked change. When did the team first see the risk and when did it escalate?',
            'Review that delay with the team, then try one safer way to raise a concern.',
            ['cultural-debt','Use a recent decision to test how easily people can disagree.'],
            ['psysafety','Check whether people feel safe raising a concern.'],
            ['watermelonscan','Compare status reports with what the team saw.'],
            ['greenlight','Design a routine to surface risks earlier.']],
        [4,'delivery',/flow|delivery|agile|sprint|backlog|cycle time|lead time|velocity|handoff/,
            'empiricism dodaudit zombiescrum waterscrumfall featurefactory govgap sprintcheck cognitive squad bioniceconomics aivelocity velvalue ticker flow zombieroom',
            'Which customer outcome should change if delivery improves?',
            'Time one change from request to release. Separate queue time, build time and rework.',
            'Remove one delay and check completion time and quality together.',
            ['flow','Measure time waiting versus time doing work.'],
            ['vsm','Find the handoff with the longest wait.'],
            ['velvalue','Compare delivery speed with a customer outcome.']],
        [5,'oversight and cost',/risk|guardrail|compliance|control|cloud|finops|capex|costs?|regulat/,
            'govquadrant shadowrisk cloudbillshock shadow agilecompliance guardrails capex policyencoder auditgame regsim risksim govtightrope national-rails',
            'What exposure or expense does this control address, and who owns it?',
            'Walk one real request through the checks and list the evidence each step produces.',
            'Measure review time alongside the exceptions caught by the check.',
            ['govquadrant','Compare oversight with the time it takes to make a decision.'],
            ['guardrails','Test a repeatable check against a manual approval.'],
            ['agilecompliance','Look for a gap in the evidence behind the controls.']],
        [6,'product ownership',/funding|ownership|product|vendor|outsource|supplier/,
            'p2pready vsfunding vsm ias38 twoinbox vendor vendorpyramid vested hirefire',
            'Who is accountable for the outcome after the initial budget runs out?',
            'Check the handoff between delivery and support. Who can change and operate the service?',
            'Name one owner and agree the outcome they will review after release.',
            ['p2pready','Check who funds the work and who owns it after launch.'],
            ['twoinbox','Compare the measures used by business and engineering leads.'],
            ['kpi','Write one measurable outcome both leads can own.']],
        [7,'pilot evidence',/pilot|roi|payback|return|scale|transformation|roadmap|adoption|leader/,
            'maturity zombieproj assessment dt_tracker adaptation readiness repairkit goldilocks bubblekit shields charter roadmap12 lighthouse roi franchise scaleroadmap turnaround adr kpi repair bubblesim lighthousescale lighthouseconsole',
            'What would justify funding the next stage? Name one measurable customer benefit.',
            'What is the smallest reversible test, and which dependency could block it?',
            'Agree a success threshold and a stopping condition before expanding the pilot.',
            ['goldilocks','Check if the candidate is small enough for a pilot.'],
            ['roi','Estimate the first-year return and payback under explicit assumptions.'],
            ['charter','Record an owner, a target and a review date.']],
        [8,'executive communication',/board|communication|memo|pitch|skill|executive|jargon|talent/,
            'bilingual-compass talent-radar tshape talent boardroom stratcompass boardtriage stats skillmatrix reskill jargonbuilder nbc eagles mmr storyboard reversementor memo feed glossary translator board library gemba hipposim resistneg bilingual90day roleplay whatif',
            'What decision do you want from the room? State the impact on customers or cost.',
            'Name one technical constraint and show what would change if it were removed.',
            'Put the decision, the trade-off and one measurable outcome in the same sentence.',
            ['translator','Find a business explanation for one technical constraint.'],
            ['memo','Check whether your memo makes the decision clear.'],
            ['board','Prepare one board question and the evidence to answer it.']],
        [9,'case study',/meridian|loan|case study/,
            'meridianday1 instantloanmvp simulator',
            'Which borrower outcome should improve first in this scenario?',
            'Identify one dependency on the lending path and test a smaller change.',
            'Replay one decision and compare the customer outcome and constraints.',
            ['mysteryshop','Measure how many steps a borrower must complete.'],
            ['charter','Describe the smallest lending pilot worth testing.'],
            ['roi','Test whether the pilot assumptions support a rollout.']],
        [10,'adaptation and AI',/\bai\b|automation|agentic|model|adapt|lock.in/,
            'agenticready factsaudit factspentest ailockin invismap superapp embedthreat detector threelevelai aikillswitch adaptflywheel flywheel threephaseroadmap three-r phygital onyx future aria selfdrive bionicbank superbuilder',
            'What decision should stay with a person, and who takes responsibility for mistakes?',
            'Test a failure case. Can the team detect it, stop the workflow and restore service?',
            'Agree an observable stop condition and an escalation owner before increasing autonomy.',
            ['agenticready','Check readiness to delegate a decision.'],
            ['factsaudit','Review the safeguards for the proposed use case.'],
            ['aikillswitch','Define when the system should stop and alert a person.']]
    ].map(([chapter,name,match,tools,business,technology,together,...steps]) =>
        ({chapter,name,match,tools:tools.split(' '),business,technology,together,steps}));
    const trackByTool = new Map(tracks.flatMap(t => t.tools.map(id => [id,t])));
    const byWords = query => tracks.find(track => track.match.test(query.toLowerCase()));
    const labels = {
        mysteryshop:'Mystery-Shop Test', expgap:'Experience Gap', 'cultural-debt':'Cultural Debt Audit',
        culture:'Debt Monitor', flow:'Flow Efficiency', roi:'Pilot ROI', capex:'FinOps Audit', vsm:'Value Stream',
        watermelonscan:'Watermelon Scan', greenlight:'Green Light Kit', velvalue:'Velocity Value',
        goldilocks:'Goldilocks Gate', charter:'Charter Builder', memo:'Six-Page Memo', kpi:'Outcome Gen'
    };
    // Index once per book instance. Lists can contain many tasks per tool.
    let registry, index;
    function catalog() {
        const source = app()?.tools;
        if (!index || source !== registry) {
            registry = source;
            index = new Map(Object.values(source || {}).flat().map(t => [t.id,t]));
        }
        return index;
    }
    const label = id => catalog().get(id)?.label || labels[id] || id;
    function needsAccess(id) {
        const book = app();
        return !book?.isVipMode && Boolean(catalog().get(id)?.vip || book?.tools?.sims?.some(t => t.id === id));
    }
    const localRecords = () => (window.AmrResultMemory?.all() || []).filter(r => trackByTool.has(r.snapshot.tool))
        .sort((a,b) => b.savedAt - a.savedAt);
    const taskName=s=>window.AmrTasks?.label(s.tool,s.taskKey) || '';
    const receiptName=s=>[label(s.tool),taskName(s)].filter(Boolean).join(' · ');
    const headline = r => receiptName(r.snapshot) + ' · ' + short(r.snapshot.caption);
    function recentByTool(records) {
        const latest = new Map();
        for (const r of records) {
            if (!r.preview && !r.snapshot.preview && !latest.has(r.snapshot.tool)) latest.set(r.snapshot.tool,r);
        }
        return latest;
    }
    function challenge(record) {
        return record?.snapshot.tone === 'caution' && record.snapshot.kind === 'result';
    }
    function recurring(record) {
        return challenge(record) && (record.repeated || record.trend?.at?.(-1)?.tone === 'caution');
    }

    // Each tool has a case, a concrete test, and one relevant companion.
    // The optional last field is a rehearsal, never a simulated outcome.
    const cases=Object.freeze({
        "mysteryshop":["expgap","Would removing a tap make onboarding easier?","Check whether the rival omits a required field and compare the same touchpoint."],
        "expgap":["mysteryshop","Which touchpoint deserves attention first?","Walk the journey with the biggest weighted gap and count the extra steps."],
        "roi":["dt_tracker","Can the pilot cover its first year of costs?","Extend the same savings and setup assumptions over two years."],
        "capex":["ias38","What does the accounting stance change?","Compare ticket counts with the hours attached to each classification."],
        "excel":["excelfactory","How much time goes into one spreadsheet process?","Check whether the portfolio also includes repair time and errors."],
        "flow":["vsm","Where does the request spend its time waiting?","Map the same steps in hours and reconcile total elapsed time."],
        "adr":["vendor","Would a different criterion change the winning option?","Check whether the decision weights include supplier dependency."],
        "dt_tracker":["roi","When does the investment recover its cost?","Keep recurring and one-off costs separate when checking year one."],
        "vendor":["vendorpyramid","How much leverage do we have at renewal?","Review the supplier’s importance in the full portfolio."],
        "squad":["sprintcheck","What happens when one more person joins?","Compare the model’s velocity estimate with delivered points and blockers."],
        "ticker":["cognitive","What does one meeting minute cost this group?","Compare paid attendance with the time people lose to context switching."],
        "assessment":["maturity","Could one weak area cap the audit score?","Check the weakest control against the organization’s actual stage."],
        "talent":["skillmatrix","Which strength shapes this profile?","Compare the same person’s business and technology ratings."],
        "shadow":["shadowrisk","How expensive is the disconnected tool?","Separate licensing and integration costs from operational exposure."],
        "regsim":["agilecompliance","How much could better data governance save?","Verify which obligations the implementation actually covers."],
        "bionicbank":["aikillswitch","Which task can safely use more automation?","Define when the team would return that task to a person."],
        "policyencoder":["agilecompliance","How much of the policy do the generated tests cover?","Check one exception against an actual obligation."],
        "dumbpipe":["dumbpipecost","How exposed is the bank to becoming a utility?","Translate the channel mix into a separate income scenario."],
        "fintechimmune":["fintechplan","Which competitor could exploit a capability gap?","Compare that threat with the time needed to respond."],
        "adaptation":["adaptflywheel","Which habit slows adaptation most?","Check whether the weak habit appears in a specific feedback loop."],
        "sprintcheck":["flow","Is the sprint keeping pace with the work added?","Check whether work is still waiting between teams."],
        "cognitive":["ticker","Can reducing meetings free up focus time?","Check the attendance cost of a meeting before removing it."],
        "marginrisk":["unbundle","Which product could lose the most margin?","Match product penetration and forecast years across both projections."],
        "superapp":["embedthreat","Could a platform take over this customer interaction?","Check where a partner already controls distribution."],
        "dataswamp":["lineage","Which data problem consumes the most time?","Trace an affected field from origin to the report."],
        "hippo":["empiricism","Does evidence change who makes the call?","Compare one executive override with the experiment that preceded it."],
        "watermelonscan":["blameidx","Can teams trust a green report?","Look for an incident review that discouraged early warnings."],
        "batchgauge":["geology","What prevents a fresher customer view?","Trace latency through the systems involved."],
        "psysafety":["blameidx","Would someone raise a problem early?","Check what happened to the last person who raised one."],
        "silodensity":["datamesh","Which handoff isolates a department?","Compare domain ownership with the actual dependencies."],
        "blameidx":["psysafety","What happens after a mistake is reported?","Ask whether staff still feel able to surface the next incident."],
        "zombiescrum":["dodaudit","Which routine has stopped serving delivery?","Check whether the ceremony affects what counts as finished."],
        "govgap":["govquadrant","Is oversight keeping pace with delivery?","Compare the weakest review with the governance maturity assessment."],
        "dodaudit":["agilecompliance","What does the team count as done?","Match missing release evidence to obligations in scope."],
        "govquadrant":["govgap","Is governance both effective and workable?","Inspect where the release process still loses time."],
        "shadowrisk":["shadow","Which unmanaged tool deserves attention?","Compare the operational exposure with its yearly cost."],
        "p2pready":["vsfunding","Could this project become a lasting product team?","Check whether funding covers the team beyond a single delivery date."],
        "tshape":["skillmatrix","Can a specialist work across boundaries?","Compare collaboration evidence with the two measured skill areas."],
        "maturity":["assessment","What limits the next stage of maturity?","Inspect the audit for a low score in the same capability."],
        "readiness":["turnaround","Is the organization ready for a major change?","Check how the scenario responds to weaker execution capacity."],
        "cultural-debt":["culture","Which behavior keeps cultural debt in place?","Look for the same signal in the latest team review."],
        "bilingual-compass":["twoinbox","Where is the leadership imbalance?","Check whether both leaders own a measurable part of the other role."],
        "talent-radar":["talent","Does the candidate fit this particular role?","Compare role fit with the broader skill profile."],
        "zombieproj":["vsfunding","Which project should face a funding review?","Compare continued funding with a stable product team."],
        "resisttype":["claylayer","What is driving resistance to the change?","Check whether the objection comes from an influential layer."],
        "stratcompass":["threephaseroadmap","Does the allocation reflect the stated strategy?","Compare the split with the planned order of investment."],
        "factsaudit":["factspentest","What evidence supports the assurance rating?","Repeat the weakest claim in a controlled test."],
        "agenticready":["factspentest","Can the model handle this responsibility?","Check a failure condition before increasing autonomy."],
        "compdef":["agilecompliance","Does the objection refer to a binding obligation?","Check the stated rule against the obligations selected for the release."],
        "embedthreat":["invismap","Who owns the relationship at checkout?","Map what the customer can still see of the bank."],
        "invismap":["superapp","Does bank visibility still earn customer trust?","Compare the trust signal with platform displacement risk."],
        "labaudit":["bubblekit","Could the organization reject the pilot?","Check which pilot protections are missing."],
        "singleview":["dpcanvas","Can one view support a customer decision?","Verify who owns the data and which consumers use it."],
        "boardtriage":["memo","Which board issue needs a decision now?","Check whether the memo states the decision and its trade-off."],
        "repairkit":["zombiescrum","Which delivery habit needs a repair first?","Review the ceremony most closely linked to the diagnosis."],
        "waterscrumfall":["flow","Are approval gates consuming the delivery gain?","Compare gate time with all waiting between request and release."],
        "cloudbillshock":["ailockin","Can spend rise faster than usage?","Check whether provider dependency limits the available alternatives."],
        "ailockin":["vendor","How hard would it be to switch providers?","Compare switching constraints with renewal leverage."],
        "esgchain":["lineage","Can the team defend the reported figure?","Trace an environmental measure to its original source."],
        "empiricism":["hippo","Would a failed experiment change the plan?","Review whether a senior preference overrode a measured outcome."],
        "excelfragility":["excelfactory","Which workbook creates the greatest exposure?","Check its contribution to annual errors and maintenance."],
        "featurefactory":["velvalue","Are releases creating customer value?","Compare delivery pace with the observed benefits."],
        "goldilocks":["charter","Is the pilot small enough to deliver and worth doing?","Check whether the charter names the owner and limits."],
        "mmr":["greenlight","How much time goes to enabling the team?","Check whether the manager removes approval delays."],
        "storyboard":["mysteryshop","Does this story follow an actual customer?","Walk the same journey and verify the hardest step."],
        "three-r":["reskill","Which roles need retraining?","Compare the assignment count with redeployment capacity."],
        "shields":["bubblekit","How much exposure can the pilot tolerate?","Check the operating limits and escalation plan."],
        "reskill":["three-r","How many people need a new role?","Compare the target with the workforce classifications."],
        "vested":["vendor","What performance earns the supplier a bonus?","Compare the incentive with quality and dependency."],
        "piicarry":["lineage","Where does retained personal data create exposure?","Trace which copies still have an owner and purpose."],
        "nbc":["aikillswitch","How many alerts could the team handle each day?","Identify the condition that stops an unreliable alert stream."],
        "eagles":["resisttype","Will the change attract volunteers?","Test the message against the main reason people resist."],
        "fintechplan":["fintechimmune","How urgently does the bank need to respond?","Verify the capability gap against a named competitor."],
        "dumbpipecost":["dumbpipe","How expensive is losing the customer relationship?","Check the share of customer activity controlled by aggregators."],
        "unbundle":["marginrisk","How much revenue could shift to rivals?","Compare the same products and forecast period before discussing margin."],
        "lineage":["dataslo","Can the field be trusted from source to consumer?","Verify a service target against the same data source."],
        "dpcanvas":["lineage","Is this data product ready for publication?","Trace one critical field to a named owner."],
        "excelfactory":["excelfragility","Where does the spreadsheet portfolio lose money?","Inspect the workbook most likely to fail."],
        "safetyplan":["psysafety","Which obstacle keeps people from speaking up?","Compare the planned fix with a team safety measure."],
        "greenlight":["watermelonscan","How quickly can a team escalate bad news?","Check whether the next status report reflects the escalation."],
        "agilecompliance":["dodaudit","Can the release team prove coverage?","Match one obligation to a completed release check."],
        "velvalue":["featurefactory","Do faster sprints produce larger benefits?","Check the difference between a delivered feature and a measured outcome."],
        "aivelocity":["bioniceconomics","Which phase actually saves engineering hours?","Verify whether the savings cover tool and review costs."],
        "dataslo":["lineage","Which service promise did the dataset miss?","Trace the affected field through its upstream dependencies."],
        "guardrails":["flow","How much waiting could an earlier check remove?","Compare the estimate with a measured release cycle."],
        "datamesh":["silodensity","Which domain lacks enough support?","Map the handoffs that cross its team boundary."],
        "vsm":["flow","How many days pass before the customer gets value?","Compare the same work and wait intervals in a common unit."],
        "ias38":["capex","How much work enters the capital estimate?","Compare hours with the ticket-based classification."],
        "vendorpyramid":["vendor","Which provider puts the most value at risk?","Test renewal leverage for the same supplier."],
        "charter":["goldilocks","What weekly budget does the pilot require?","Verify the candidate still meets the pilot selection checks."],
        "roadmap12":["charter","Can the team complete the plan in twelve weeks?","Compare capacity with the pilot’s funded duration."],
        "franchise":["scaleroadmap","What does another rollout wave cost?","Check whether the training and ramp-up period fits the scale plan."],
        "skillmatrix":["twoinbox","Are business and technology skills balanced?","Look for shared decision rights in the same roles."],
        "reversementor":["talent-radar","What does a mentoring cycle cost?","Check whether the pairing closes a real role gap."],
        "jargonbuilder":["memo","Which terms are most likely to cause confusion?","Check the decision memo for those terms."],
        "turnaround":["readiness","How sensitive is recovery to team capacity?","Verify the execution assumption against readiness evidence."],
        "claylayer":["resisttype","Where does influence amplify resistance?","Check the objection before deciding how to engage that layer."],
        "flywheel":["adaptflywheel","Which weak link reduces momentum?","Compare the bottleneck with how fast the team learns."],
        "adaptflywheel":["adaptation","Which gear slows the learning cycle?","Verify the weakest gear against a recent example of adaptation."],
        "bioniceconomics":["aivelocity","Do recovered hours justify the cost?","Verify time saved in each phase of engineering work."],
        "factspentest":["agenticready","Which model check failed under pressure?","Revisit the responsibility assigned to the model."],
        "geology":["batchgauge","Where does latency accumulate?","Compare the slowest hop with the refresh interval."],
        "hiddenspread":["embedthreat","Which product hides the biggest asymmetry?","Check how distribution affects what the customer sees."],
        "onyx":["roi","Do operating savings support the investment?","Match the annual benefits and include setup costs separately."],
        "phygital":["singleview","Does the redesigned space fit the branch?","Check whether a customer can finish the same task across channels."],
        "threelevelai":["agenticready","What level of autonomy is justified?","Inspect the unmet control before promoting the use case."],
        "twoinbox":["skillmatrix","Can both leaders own the shared outcome?","Compare role responsibilities with actual skills."],
        "vsfunding":["zombieproj","Which funding model sustains useful work?","Check whether a team still supports an unproductive project."],
        "bubblekit":["labaudit","Can the pilot survive organizational pressure?","Test the weakest protection against the pilot rejection risks."],
        "scaleroadmap":["franchise","How much of the scale horizon is already committed?","Match the training waves to the available months."],
        "threephaseroadmap":["stratcompass","Are the phases funded in the right order?","Compare the first investment with the strategic allocation."],
        "culture":["cultural-debt","Is the same team problem recurring?","Compare the recurring behavior with the audit’s weak area.","A team flags late approvals twice. Review both observations before changing the process."],
        "datagov":["dataslo","Does a green dashboard mean the data is usable?","Check the promised refresh against the dataset’s actual timestamp.","A report refreshed on time but contains yesterday’s balance. Inspect the freshness measure."],
        "boardroom":["boardtriage","Can four executives agree on a pilot?","Compare the least persuasive version with the board’s priority issue.","Pitch a faster loan decision. Listen for cost, risk, customer and implementation concerns."],
        "detector":["factspentest","Is a confident answer supported by evidence?","Test the same failure mode in the model controls.","Compare a proposed balance with the source value. Inspect any difference before trusting it."],
        "stats":["feed","Did more people visit or just open more pages?","Check a published insight against its own source and period.","Read the metric name and time window before comparing visits and engagement."],
        "feed":["glossary","Can you explain today’s term without the definition?","Look up the term you found hardest to explain.","Read the term, predict the answer and check it against the daily question."],
        "glossary":["translator","What does this term mean to a customer?","Translate the definition into a concrete business benefit.","Find a term related to data. Describe its effect on a real customer interaction."],
        "translator":["memo","Would the board understand the request?","Use the plain-language version in a short decision memo.","Take a term such as technical debt and describe its effect on delivery time."],
        "board":["boardroom","What would a risk executive ask first?","Present the same choice to all four stakeholder perspectives.","Take one cost-saving proposal and prepare a question about its downside."],
        "library":["feed","Which reading answers a decision you face?","Connect a reading to the current daily question.","Pick a theme, open one entry and identify a concept to try at work."],
        "legacy":["strangler","What business behavior is hidden in old code?","Preserve that behavior when planning the first migration.","Use a sample calculation and find the condition that changes its outcome."],
        "canvas":["dpcanvas","Can someone use the product without asking its author?","Check the missing publication requirements.","Sketch a daily balances dataset. Name the consumer, owner and expected freshness."],
        "datacontract":["dataslo","What would catch a broken data delivery?","Compare the test with a measurable service target.","Define a required identifier and inspect the generated test for a missing value."],
        "lighthouse":["goldilocks","Which pilot requirement is still uncertain?","Compare the same candidate against the selection gates.","Imagine digitizing one onboarding step. Check only the conditions you can demonstrate."],
        "kpi":["velvalue","What would change for customers after the release?","Compare the outcome with delivery pace.","Replace “ship a form” with a measurable goal for completed applications."],
        "repair":["repairkit","Which symptom should you tackle first?","Use the diagnostic to test the suspected cause.","Pick one stalled change and distinguish a blocked approval from a missing owner."],
        "memo":["boardtriage","Can a reader find the decision in one minute?","Check the decision against the board’s first priority.","Start with a proposed pilot and a spending limit. Inspect where the memo names the ask."],
        "aikillswitch":["agenticready","Who takes over if the model fails?","Check whether someone is ready to own that handover.","Imagine a sudden rise in incorrect answers. Identify the stop condition and named fallback."],
        "omar2015":["mysteryshop","Can Omar reach the supplier before Friday?","Count how many steps depend on someone else.","Trace the next application step against the discount deadline."],
        "fintechattack":["fintechimmune","Which weakness would a rival target first?","Check the exposed capability in the competitive assessment.","Choose one customer segment. Watch the share change after each move."],
        "conway":["silodensity","Does the organization force unnecessary handoffs?","Check the busiest communication boundary against department isolation.","Map teams responsible for two services that change together."],
        "escaperoom":["excelfragility","Which hidden dependency blocks the escape?","Review who could recover the workbook if its owner left.","Trace a shared workbook from the input to the first broken assumption."],
        "silobreaker":["datamesh","Where should the information travel first?","Check which domain should own the handoff.","Find the source and consumer before choosing a route between departments."],
        "strangler":["legacy","What can move out of the old system first?","Check which legacy rule needs an equivalent test.","Choose one capability and inspect what still depends on the original supplier."],
        "swampescape":["dataswamp","Which clue leads to trustworthy data?","Check which quality problem caused the detour.","Follow the data back to its source before relying on a cleaner-looking report."],
        "national-rails":["dumbpipe","Who owns the payment relationship?","Check whether distribution is shifting to an aggregator.","Compare transaction reach with the number of customers still using your channel."],
        "andoncord":["psysafety","Would you raise the alarm now?","Inspect the effect of the response on the next person who speaks up.","A colleague sees a problem before release. Weigh a public warning against a quiet hint."],
        "workingsoftware":["watermelonscan","Does the status pack match the product?","Check whether the status hides an untested dependency.","At the next checkpoint, compare documentation with a working demonstration."],
        "clapforred":["greenlight","How will the team respond to the first red report?","Review the follow-up and response deadline.","A manager reports a missed target. Consider what your reaction teaches the next speaker."],
        "redscreen":["blameidx","Is the incident response focused on learning?","Compare the response with the language used in incident reviews.","In the first minutes, separate restoring service from finding the cause."],
        "bingo":["culture","Which behavior have you actually seen?","Check whether the behavior appears more than once.","Choose a square you can support with a concrete workplace observation."],
        "zombieroom":["zombiescrum","Which ceremony has lost its purpose?","Inspect the ceremony’s effect on the next release.","Compare a meeting that produces status updates with one that removes a blocker."],
        "auditgame":["dodaudit","Can the team deliver and still show its evidence?","Check which release conditions produce reusable evidence.","Compare collecting proof during work with waiting until the audit."],
        "risksim":["agilecompliance","What evidence would change a go or no-go call?","Check the specific obligation behind the risk.","A release has one open risk. Find the missing evidence before making the decision."],
        "govtightrope":["govgap","Which review deserves more time?","Inspect any gap between control coverage and delivery speed.","Compare the delay from an extra review with the exposure it addresses."],
        "hirefire":["vsfunding","What happens to knowledge between projects?","Review the cost difference across the same period.","Compare restarting a team with retaining it across two funding cycles."],
        "bubblesim":["bubblekit","What protects the pilot from a new request?","Check whether a written protection covers that request.","A sponsor wants extra scope before the first demo. Identify the boundary under pressure."],
        "lighthousescale":["franchise","Can the pilot be repeated in a second team?","Compare the selected wave with training capacity.","Choose a rollout sequence and watch when the first team can train the next."],
        "lighthouseconsole":["charter","Which blocker threatens the demo date?","Compare the remaining work with the agreed pilot limit.","Review the current week and keep one measurable customer outcome in scope."],
        "gemba":["flow","What will you ask on the process walk?","Measure the waiting time on that handoff.","Ask where a real request spent yesterday afternoon. Follow it to the next queue."],
        "hipposim":["hippo","Can evidence change a senior opinion?","Check who made the final call and what evidence mattered.","Choose one observation that could challenge the preferred option."],
        "resistneg":["resisttype","What concern is behind the objection?","Check whether the objection matches the observed resistance pattern.","Restate the other person’s concern before choosing a response."],
        "bilingual90day":["roadmap12","Can the first quarter end in a working demo?","Check the delivery weeks remaining after alignment.","Inspect what the audit revealed before committing to the next phase."],
        "roleplay":["board","How do you answer a skeptical stakeholder?","Match the objection to the stakeholder’s responsibilities.","Ask which constraint matters most before proposing a compromise."],
        "whatif":["risksim","Which assumption could derail the plan?","Use that warning to frame a go or no-go discussion.","Imagine the launch failed. Pick the earliest warning sign you could observe."],
        "meridianday1":["boardtriage","What deserves Sarah’s first hour?","Check the chosen issue against the board’s priorities.","Review the competing demands of a new CDO before choosing where to start."],
        "instantloanmvp":["shields","How small can the loan pilot stay?","Check the exposure limit before expanding the pilot.","Use the current week to weigh a scope request against the demo deadline."],
        "simulator":["turnaround","What needs to change in the first ninety days?","Check the recovery assumptions against the team's capacity.","Choose one measurable intervention and inspect its effect on the next decision."],
        "future":["threephaseroadmap","What does the bank need before the next investment?","Verify that the funding sequence supports it.","Choose a capability for the next period and inspect the trade-off by 2030."],
        "aria":["aikillswitch","Which money decisions need confirmation?","Identify when automation should hand back control.","Test a rule over the simulated month and review a day when the forecast was wrong."],
        "selfdrive":["threelevelai","Which financial action can the system suggest?","Check the oversight required for that level of autonomy.","Compare a recommendation with an automatic action in the simulation."],
        "superbuilder":["superapp","Which service belongs on the platform next?","Compare platform breadth with the risk of displacement.","Choose a use case and decide which customer problem it solves before adding a service."],
    });
    function exercise(id) {
        if (!Object.hasOwn(cases,id)) return null;
        const [tool,question,test,rehearsal]=cases[id];
        return {tool,question,test,rehearsal};
    }
    // Pair specific judgments. A positive rating in a random tool cannot
    // contradict another score. Discard previews, simulation moves and lookups.
    const pairs = [
        ['expgap mysteryshop','cultural-debt culture watermelonscan','Do teams hear about the customer’s delay?',
            'Check whether one extra step was reported and how long the response took.'],
        ['expgap mysteryshop','roi','Does the pilot address the friction?',
            'Check completion on the same journey, then revisit the adoption assumption behind the return.'],
        ['expgap mysteryshop','flow vsm','Where does the delay occur?',
            'Time the customer journey and the internal handoffs separately for the same case.'],
        ['expgap','mysteryshop','Is the gap visible in a single journey?',
            'Repeat the walkthrough for the same channel and customer segment.'],
        ['cultural-debt culture psysafety','greenlight watermelonscan','Can the team trust its status reports?',
            'Compare the date a risk was raised with the first report that showed it.'],
        ['sprintcheck dodaudit empiricism','featurefactory waterscrumfall flow','Is work reaching customers?',
            'Trace one finished item to release and check how many people actually used it.'],
        ['dataswamp lineage','dataslo datagov','Do checks reflect data quality?',
            'Follow one field from its source to a customer decision and compare it with the stated service target.'],
        ['agenticready','factsaudit factspentest detector','Is the team ready for this use case?',
            'Match each readiness claim to evidence from a failure test on the same model.'],
        ['roi','goldilocks lighthouse charter','Is the pilot ready to scale?',
            'Check one dependency behind the projected benefit against the pilot’s readiness evidence.'],
        ['roi','dt_tracker','Do the horizons tell the same story?',
            'Reconcile one-year and two-year assumptions before comparing returns.'],
        ['flow','waterscrumfall vsm','Are approval delays included in the timeline?',
            'Start both clocks at the same request and end at release. Check whether waiting outside a sprint is missing.'],
        ['velvalue sprintcheck','flow govgap','Does sprint progress translate into time saved?',
            'Check the timestamp of the last customer release alongside the sprint report.'],
        ['excelfragility','excel excelfactory','Which spreadsheet is most expensive to operate?',
            'Compare maintenance time and the cost of errors on that sheet over one year.'],
        ['lineage dpcanvas','batchgauge dataswamp','Could faster data still be unreliable?',
            'Check that the most time-sensitive field has an owner and an agreed source.'],
        ['agenticready','ailockin','Could a vendor change interrupt the automation?',
            'Repeat the same case using the alternate provider before increasing automation.'],
        ['aivelocity','bioniceconomics','Do time savings cover additional costs?',
            'Check how many engineers actually use the tools and where they spend the recovered hours.'],
        ['bilingual-compass skillmatrix','twoinbox talent-radar','Does the role match the work?',
            'Compare the responsibilities assigned to the person with one real decision they make.'],
        ['goldilocks','charter bubblekit','Are limits in place for the pilot?',
            'Check that the pilot owner can identify the first stopping condition.'],
        ['agilecompliance','dodaudit govgap','Is a required check missing from the release process?',
            'Choose one obligation and follow it to the evidence attached to a release.'],
        ['stratcompass','vsfunding','Is the funding plan consistent with the work selected?',
            'Verify which teams retain funding across periods and compare their work with the stated priorities.']
    ];
    const checks = [
        ['agenticready','factsaudit','/100','/5',80,'<',3,'Is the system ready for its intended use?','Recheck the weakest assurance area on the same model.'],
        ['agenticready','ailockin','/100','/100',80,'≥',70,'Would automation survive a provider change?','Run the same task through the approved fallback.'],
        ['dpcanvas','piicarry','%','/100',90,'≥',70,'Does the publication review include retention risk?','Check the data product against the same personal data inventory.'],
        ['lineage','dataswamp','/100','/5',80,'<',window.AmrComparisons?.dataSwampThresholds?.poorBelow ?? 3,'Can a traceable source still be costly to use?','Separate field ownership from cleaning time and availability.'],
        ['batchgauge','lineage','%','/100',80,'<',50,'Can you trust the faster refresh?','Trace a newly refreshed value through the transformation steps.'],
        ['psysafety','hippo','/100','/100',80,'≥',70,'Do team members speak freely but have little influence?','Inspect one proposal that challenged a senior preference.'],
        ['watermelonscan','blameidx','%','/100',80,'≥',70,'How do incident reviews affect honest reporting?','Match a reported delay with the review that followed it.'],
        ['greenlight','watermelonscan','/100','%',80,'<',50,'Does the escalation process reach the status report?','Check the first alert against the next published update.'],
        ['safetyplan','psysafety','/100','/100',80,'<',50,'Do written protections match the team’s experience?','Check which obstacle remains after the proposed changes.'],
        ['empiricism','hippo','/100','/100',80,'≥',70,'Who has the final word when evidence disagrees?','Review whether an experiment actually changed a decision.'],
        ['sprintcheck','zombiescrum','/100','/100',80,'≥',70,'Does a good sprint health score hide ineffective meetings?','Trace one meeting decision to shipped work.'],
        ['dodaudit','featurefactory','%','/100',90,'≥',70,'Is the team checking delivery but missing impact?','Review a finished item and its measured customer outcome.'],
        ['dodaudit','zombiescrum','%','/100',90,'≥',70,'Do daily routines support the release checklist?','Follow one release item from planning to acceptance.'],
        ['featurefactory','velvalue','/100','',70,'≥',0.7,'Does measured value improve despite a focus on output?','Check sample size, benefits and time periods before interpreting correlation.'],
        ['govquadrant','govgap','%','/100',80,'≥',60,'Which oversight gap survives a mature process?','Follow a single change through its approvals.'],
        ['agilecompliance','govgap','%','/100',100,'≥',60,'Could control coverage hide a delivery gap?','Match a selected obligation to the day its evidence became available.'],
        ['goldilocks','bubblekit','/10','/100',8,'<',50,'Can a strong pilot withstand scope pressure?','Check who can refuse a change that threatens the pilot.'],
        ['goldilocks','labaudit','/10','%',8,'≥',70,'Will the organization accept this pilot?','Verify the sponsor and handover plan for the same candidate.'],
        ['charter','bubblekit','%','/100',90,'<',50,'Does the signed plan protect delivery?','Test a request that would exceed the agreed scope.'],
        ['talent-radar','tshape','/100','/5',80,'<',3,'Is role fit hiding a collaboration gap?','Confirm both assessments refer to the same role and person.'],
        ['bilingual-compass','twoinbox','/100','/100',80,'<',50,'Does a balanced outlook translate into shared ownership?','Check a decision that required both functions to act.'],
        ['adaptation','adaptflywheel','/100','/100',80,'<',50,'Can strong habits coexist with a slow learning cycle?','Identify which feedback step takes longest.'],
        ['fintechimmune','dumbpipe','/100','/100',80,'≥',70,'Is the bank protected but losing the customer relationship?','Compare the assessed competitor with the channels controlling distribution.'],
        ['compdef','agilecompliance','/100','%',70,'≥',100,'Are obsolete policies delaying work even when obligations are covered?','Verify the cited requirement against the controls in scope.'],
        ['memo','jargonbuilder','/100','/100',80,'<',50,'Does a clear document still contain confusing terms?','Check whether the terminology assessment includes the same memo.']
    ];
    function eligible(r) {
        const s=r?.snapshot;
        if (!s || r.preview || s.preview || !s.caption || !s.taskKey || !Number.isFinite(r.savedAt)) return false;
        return s.kind===(['dpcanvas','charter'].includes(s.tool)?'document':'result');
    }
    function numericalChecks(latest) {
        const candidates=[];
        const check=(left,right,units,inspect,question,test)=>{
            const evidence=[latest.get(left),latest.get(right)];
            if (!evidence.every((r,i)=>eligible(r) &&
                r.snapshot.metric?.unit===units[i] && Number.isFinite(r.snapshot.metric.value))) return;
            const comparison=inspect(...evidence.map(r=>r.snapshot.metric.value));
            if (comparison) candidates.push({mixed:true,question,evidence,test:comparison+' '+test});
        };
        const fmt=n=>n.toLocaleString('en-US',n && Math.abs(n)<.001 ? {maximumSignificantDigits:3} : {maximumFractionDigits:3});
        check('roi','dt_tracker',['%','%'],(a,b)=>Math.sign(a)*Math.sign(b)<0 &&
            'Year one is '+fmt(a)+'% and the two-year result is '+fmt(b)+'%.',
            'When does the investment turn around?',
            'Verify adoption timing, upfront costs and the definition of return before deciding whether the difference makes sense.');
        check('flow','waterscrumfall',['%','%'],(a,b)=>Math.abs(100-a-b)>1 &&
            'Flow implies '+fmt(100-a)+'% waiting, versus '+fmt(b)+'% lost to gates. The gap is '+fmt(Math.abs(100-a-b))+' percentage points.',
            'Do both clocks include the same delays?',
            'If these describe one process, check approval dates and other queue time. Otherwise, keep the timelines separate.');
        check('mysteryshop','expgap',['×',''],(a,b)=>a>1 && b===0 &&
            'The journey costs '+fmt(a)+'× the rival’s friction, while the broader assessment shows no measured gap.',
            'Is this customer journey in the assessment?',
            'Check that the same step, segment and benchmark appear in the touchpoint list.');
        check('sprintcheck','flow',['/100','%'],(a,b)=>a>=80 && b<25 &&
            'Sprint health is '+fmt(a)+'/100, but work occupies just '+fmt(b)+'% of elapsed time.',
            'Is a strong sprint health score masking wait time?',
            'This coaching check flags health scores of at least 80/100 with less than 25% active work. Verify the handoff dates.');
        check('agenticready','factspentest',['/100','/100'],(a,b)=>a>=80 && b<50 &&
            'Readiness is '+fmt(a)+'/100 alongside a control score of '+fmt(b)+'/100.',
            'Are readiness and control checks aligned?',
            'This prompt compares readiness at or above 80 with controls below 50. Repeat both for the same deployment.');
        check('aivelocity','bioniceconomics',['×',' h'],(a,b)=>a>1 && b<=0 &&
            'The productivity model shows '+fmt(a)+'× performance while the economics model saves '+fmt(b)+' hours per week.',
            'Where did the saved time go?',
            'Compare the same engineering group and include time spent checking the output before attributing the difference to adoption.');
        check('dpcanvas','lineage',['%','/100'],(a,b)=>a===100 && b<50 &&
            'The publication checklist is complete, while lineage health is '+fmt(b)+'/100.',
            'Can the owner trace a published field back to its source?',
            'This check pairs a complete canvas with lineage below 50. Check whether the field and owner refer to the same product.');
        check('goldilocks','charter',['/10','%'],(a,b)=>a>=8 && b<50 &&
            'The candidate clears '+fmt(a)+' of 10 selection checks. Charter readiness is '+fmt(b)+'%.',
            'Is a promising pilot ready to start?',
            'At least eight selection checks and less than 50% charter readiness trigger this prompt. Confirm the same sponsor, budget and decision date.');
        check('agilecompliance','dodaudit',['%','%'],(a,b)=>a===100 && b<100 &&
            'The selected obligations show full coverage. The release checklist covers '+fmt(b)+'%.',
            'Do the missing release checks cover a required obligation?',
            'Inspect the missing items against the selected obligations. The two checklists may cover different work.');
        check('psysafety','blameidx',['/100','/100'],(a,b)=>a>=80 && b>=70 &&
            'Safety is '+fmt(a)+'/100 and the blame index is '+fmt(b)+'/100.',
            'Are reported conditions consistent with the incident reviews?',
            'This coaching prompt pairs safety of at least 80 with blame of at least 70. Compare dates, team membership and the response to one incident.');
        check('skillmatrix','twoinbox',['/100','/100'],(a,b)=>a>=80 && b<50 &&
            'The skills score is '+fmt(a)+'/100, yet responsibility sharing scores '+fmt(b)+'/100.',
            'Do the measured skills show up in joint decisions?',
            'This prompt compares a skills score of at least 80 with a KPI swap below 50. Check the same roles and decision rights in both tools.');
        // Coaching prompts, not grading cutoffs. Match both units and show
        // the exact condition that triggered each comparison.
        for (const [a,b,unitA,unitB,limitA,op,limitB,question,test] of checks) {
            check(a,b,[unitA,unitB],(x,y)=>x>=limitA && (op==='<'?y<limitB:y>=limitB) &&
                label(a)+' '+fmt(x)+unitA+' and '+label(b)+' '+fmt(y)+unitB+'.',
                question,test+' This check uses '+label(a)+' ≥ '+limitA+unitA+' and '+label(b)+' '+op+' '+limitB+unitB+'.');
        }
        return candidates;
    }
    function inspectPattern(latest, focus) {
        const specific=numericalChecks(latest).find(o=>!focus || o.evidence.some(r=>r.snapshot.tool===focus));
        if (specific) return {...specific,text:'Mixed signals. '+specific.question,
            caveat:'These figures flag a question and cannot establish a cause. Confirm both dates and the scope before comparing them.'};
        const find = ids => ids.split(' ').map(id => latest.get(id)).filter(r =>
            eligible(r) && r.snapshot.kind === 'result' && ['positive','caution'].includes(r.snapshot.tone))
            .sort((a,b) => Number(b.snapshot.tool === focus) - Number(a.snapshot.tool === focus) ||
                Number(challenge(b)) - Number(challenge(a)) || b.savedAt - a.savedAt)[0];
        const options = [];
        for (const [left,right,question,test] of pairs) {
            const a = find(left), b = find(right);
            if (!a || !b || !(challenge(a) || challenge(b))) continue;
            const mixed = a.snapshot.tone !== b.snapshot.tone;
            const evidence = [a,b];
            if (left.includes('expgap') && right.includes('cultural-debt')) {
                if (challenge(latest.get('roi'))) evidence.push(latest.get('roi'));
                if (latest.get('capex')?.snapshot.kind === 'result') evidence.push(latest.get('capex'));
            }
            const relevant = evidence.some(r => r.snapshot.tool === focus);
            options.push({mixed,question,test,evidence,relevant});
        }
        // Use the authored comparison only for two confirmed, scored
        // assessments. A rehearsal, lookup or simulation choice is not proof.
        for (const tool of latest.keys()) {
            const lesson=exercise(tool);
            if (!lesson || lesson.rehearsal || (focus && tool!==focus && lesson.tool!==focus)) continue;
            const a=find(tool),b=find(lesson.tool);
            if (!a || !b || a.preview || b.preview || a.snapshot.preview || b.snapshot.preview ||
                !(challenge(a) || challenge(b))) continue;
            options.push({mixed:a.snapshot.tone!==b.snapshot.tone,question:lesson.question,test:lesson.test,
                evidence:[a,b],relevant:!!focus});
        }
        const best = options.find(o => o.relevant && o.mixed) || options.find(o => o.relevant)
            || (!focus && (options.find(o => o.mixed) || options[0]));
        if (!best) return null;
        const text = (best.mixed ? 'Mixed signals. ' : 'Related warnings. ') + best.question;
        const caveat = 'Check that the tasks and dates describe the same situation. These results cannot establish a cause.';
        const cost = best.evidence.some(r => r.snapshot.tool === 'capex')
            ? ' CapEx share alone cannot show overspending.' : '';
        return {...best, text, caveat:caveat + cost};
    }
    // A numerical coincidence cannot establish identity across tools. No
    // assessment, recommendation or conclusion leaves this boundary before
    // the reader has checked the actual dated records, including their scope.
    function pattern(latest, focus) {
        const candidate=inspectPattern(latest,focus);
        return candidate ? {pending:true,evidence:candidate.evidence} : null;
    }
    function confirmComparison(chosen) {
        if (!Array.isArray(chosen) || chosen.length<2 || chosen.length>4 || !chosen.every(eligible)) return null;
        const available=localRecords();
        const selected=chosen.map(r=>available.find(a=>eligible(a) && a.snapshot.tool===r.snapshot.tool &&
            a.snapshot.taskKey===r.snapshot.taskKey && a.savedAt===r.savedAt && a.snapshot.fingerprint===r.snapshot.fingerprint));
        if (selected.some(r=>!r)) return null;
        const map=recentByTool(selected);
        if (map.size!==selected.length) return null;
        return inspectPattern(map);
    }
    function comparisonCard(link) {
        const section=element('section',null,'amr-match');
        section.append(element('h3','Same initiative?'),element('p','Choose results from the same project and check the dates before comparing.'));
        const records=localRecords().filter(eligible);
        const selected=[];
        const feedback=element('div');
        feedback.setAttribute('role','status');
        for (const [i,row] of link.evidence.entries()) {
            const options=records.filter(r=>r.snapshot.tool===row.snapshot.tool);
            const field=element('label',label(row.snapshot.tool));
            const menu=element('select');
            for (const [index,r] of options.entries()) {
                const option=element('option',[taskName(r.snapshot),new Date(r.savedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}),r.snapshot.caption].filter(Boolean).join(' · '));
                option.value=String(index);
                option.selected=r.snapshot.taskKey===row.snapshot.taskKey && r.savedAt===row.savedAt;
                menu.append(option);
            }
            const caption=element('p');
            function choose(){
                selected[i]=options[menu.selectedIndex];
                caption.textContent=selected[i]?.snapshot.caption || 'Run unavailable';
                feedback.replaceChildren();
            }
            menu.addEventListener('change',choose);
            choose();
            field.append(menu);
            section.append(field,caption);
        }
        const review=button('Same initiative · Compare',()=>{
            const report=confirmComparison(selected);
            feedback.replaceChildren(...(report ? [element('h3',report.text),element('p',report.test),element('p',report.caveat)]
                : [element('p','No matching warning for these readings. This check covers only the available measures.')]));
            feedback.scrollIntoView({block:'nearest'});
        });
        const dismiss=button('Different projects',()=>{
            section.replaceChildren(element('p','Kept separate. No comparison made.'));
        });
        section.append(review,dismiss,feedback);
        return section;
    }

    function prepare(context = {}, question = '', mode = '') {
        const prefs = read();
        const study = progress(prefs);
        const records = localRecords(), latest = recentByTool(records);
        const normalized = short(question,500).toLowerCase();
        const named = normalized && [...catalog().values()].filter(t => t.label.length >= 5 && normalized.includes(t.label.toLowerCase()))
            .sort((a,b) => b.label.length - a.label.length)[0]?.id;
        const active = context.outcome?.tool || context.tool;
        const id = named || active;
        const live = context.outcome?.tool === id ? context.outcome : null;
        const topic = byWords(normalized);
        const goal = byWords(prefs.goal) || byWords(prefs.commitments.find(i => !i.done)?.text || '');
        const mostRelevant = t => t && [...latest.values()].find(r => trackByTool.get(r.snapshot.tool) === t);
        const priority = records.find(recurring) || records.find(challenge);
        // Never silently use another task as a baseline for an open, edited form.
        const current = live?.caption ? {
            snapshot:live, comparison:live.comparison, savedAt:live.savedAt, preview:live.preview,
            historical:live.historical, otherTask:live.recallScope === 'tool'
        } : null;
        const chapter = tracks.find(t => t.chapter === context.chapter?.id);
        const requested = topic || (mode !== 'progress' && (chapter || goal));
        // A new or older selected task never inherits the most recent other
        // task, including in the guide before the first calculation.
        const baseline=id && window.AmrComparisons?.supportsTasks?.(id) && window.AmrTasks ?
            records.find(r=>r.snapshot.tool===id && r.snapshot.taskKey===window.AmrTasks.key(id)) : latest.get(id);
        const focus = current || (id ? (mode === 'progress' || named ? baseline : null) :
            requested ? mostRelevant(requested) : (mode === 'coach' ? priority : null) || records[0]);
        const selected = id || focus?.snapshot.tool;
        const track = trackByTool.get(selected) || topic || chapter || goal
            || trackByTool.get(study.frequent[0]?.tool) || tracks.find(t => !study.chapters.includes(t.chapter)) || tracks[0];
        const matching = focus && records.find(r=>r.snapshot.tool===selected && r.savedAt===focus.savedAt &&
            r.snapshot.taskKey===focus.snapshot.taskKey && (!live?.runId || live.runId===r.runId) &&
            (!live?.fingerprint || live.fingerprint===r.snapshot.fingerprint));
        // The live caption is intentionally compact. Teach needs the measurement
        // from this exact receipt, never the last calculation in a different task.
        if (matching && current && !current.preview && !current.otherTask) {
            current.snapshot = {...matching.snapshot, ...live};
            current.runId = matching.runId;
        }
        if (matching) latest.set(selected,matching);
        const link = !focus || current?.preview || current?.otherTask || matching?.savedAt !== focus.savedAt ||
            matching?.snapshot.taskKey !== focus.snapshot.taskKey
            ? null : pattern(latest, id || (requested && selected));
        // Lead with validation after a favorable verdict. After a warning,
        // start with diagnosis. Unknown verdicts follow the chapter sequence.
        const sequence = focus?.snapshot.tone === 'positive' && !focus.preview && !focus.otherTask
            ? [...track.steps].reverse() : track.steps;
        const steps = sequence.filter(([tool]) => selected !== tool)
            .map(([tool,reason]) => {
                const locked = needsAccess(tool);
                return {tool,reason,label:label(tool) + (locked ? ' · VIP' : ''),locked,already:latest.has(tool)};
            });
        // Respect explicit feedback within the chapter, after access checks.
        const preference = step => {
            const liked=window.AmrProgress?.helpful(step.tool,'next');
            return liked===false ? 1 : liked===true ? -1 : 0;
        };
        steps.sort((a,b) => Number(a.locked) - Number(b.locked) ||
            preference(a)-preference(b) || Number(a.already) - Number(b.already));
        return {prefs,study,records,latest,focus,track,selected,link,steps,priority};
    }
    function next(context, question = '') {
        return prepare(context,question,'coach').steps[0] || null;
    }
    // Share the book's tool order, permissions and evidence checks with the
    // interactive guide. Explicit questions can override the current panel.
    function guidance(context = {}, question = '') {
        const words = short(question,500).toLowerCase();
        const topic = byWords(words);
        const named = words && [...catalog().values()].filter(tool =>
            tool.label.length >= 4 && words.includes(tool.label.toLowerCase()))
            .sort((a,b) => b.label.length - a.label.length)[0]?.id;
        const alias = /\b(mystery[ -]?shop|onboarding friction)\b/.test(words) ? 'mysteryshop' :
            /\b(two.year|24.month) roi\b/.test(words) ? 'dt_tracker' : /\broi\b/.test(words) ? 'roi' :
            /\b(flow efficiency|flow)\b/.test(words) ? 'flow' : /\b(experience gap|expgap)\b/.test(words) ? 'expgap' : '';
        const conflict = /contradictions?|mixed signals|conflicting (results|assumptions)/.test(words)
            ? pattern(recentByTool(localRecords())) : null;
        const requested = named || alias || conflict?.evidence[0].snapshot.tool || (topic && topic !== trackByTool.get(context.tool) &&
            topic.steps.find(([id]) => !needsAccess(id))?.[0]);
        const ctx = requested && requested !== context.tool ? {tool:requested} : context;
        const first = prepare(ctx,'','coach');
        const id = first.selected || first.track.steps.find(([key]) => !needsAccess(key))?.[0] || 'mysteryshop';
        const {track,steps,link,focus,latest} = prepare({...ctx,tool:id},'','progress');
        const lesson=exercise(id);
        if (lesson) {
            const tool=lesson.tool,locked=needsAccess(tool);
            const n=steps.findIndex(s=>s.tool===tool);
            const partner={tool,label:label(tool)+(locked?' · VIP':''),reason:lesson.test,locked,already:latest.has(tool)};
            if (n>=0) steps.splice(n,1);
            if (locked) steps.push(partner);
            else steps.unshift(partner);
        }
        return {id,track,steps,link,focus,lesson,locked:needsAccess(id)};
    }
    const translations = [
        [/\btechnical debt\b|\btech debt\b/,'Technical debt',
            'Earlier shortcuts can make the next change slower or more expensive.',
            'Find the component that repeatedly needs rework and isolate it behind tests.',
            'Compare the effort for two similar changes before and after the repair.'],
        [/\bslos?\b|service level objective/,'Service level objective',
            'A measurable promise about how often a service should work for customers.',
            'Pick an indicator, a target and a time window, such as successful requests over a month.',
            'Agree which failures count and who responds when the target is missed.'],
        [/\broi\b|return on investment/,'Return on investment',
            'A way to compare net benefit with the amount invested over a stated period.',
            'Check delivery costs, operating effort and the assumptions behind adoption.',
            'Use the same time window for costs and benefits, then test lower adoption.'],
        [/\bapis?\b|application programming interface/,'API',
            'An agreed way for one service to request something from another, such as a balance.',
            'A contract for allowed requests, responses, permissions and errors.',
            'Define what a customer sees if the request fails or arrives late.'],
        [/friction/,'Customer friction',
            'Extra effort a person spends to finish a task.',
            'Measure repeat inputs, retries and waits at each step.',
            'Watch someone complete the journey and time the hardest step.'],
        [/lead time/,'Lead time',
            'How long someone waits from requesting something to receiving it.',
            'Measure elapsed time including queues, reviews, rework and deployment.',
            'Agree the start and end events before comparing teams.']
    ];
    function translate(query) {
        const text = short(query,500).toLowerCase();
        const found = translations.find(([match]) => match.test(text));
        if (found) return found.slice(1);
        const book = app();
        const contains = t => t && text.includes(t.toLowerCase());
        const pair = book?.dictionary?.find(t => contains(t.banker) || contains(t.tech));
        if (pair) return ['Translator',pair.banker,pair.tech,pair.translation];
        const term = book?.glossaryData?.filter(t => contains(t.term.split(' (')[0]))
            .sort((a,b) => b.term.length - a.term.length)[0];
        if (term) return [term.term, 'Which customer decision depends on this concept?', term.def,term.ref];
        return null;
    }
    const views = (which,business,technology,together) => [
        which !== 'technology' && 'Business · ' + business,
        which !== 'business' && 'Technology · ' + technology,
        which === 'both' && 'Together · ' + together
    ].filter(Boolean).join('\n');
    const reviewDue = () => read().commitments.some(item => !item.done && item.due <= localDay());
    function followUp(prefs) {
        const active = prefs.commitments.filter(i => !i.done).sort((a,b) => a.due.localeCompare(b.due))[0];
        if (!active) return '';
        return (active.due <= localDay() ? 'Ready to review' : 'Next commitment') + ' · ' + dayText(active.due) +
            ' · “' + active.text + '”' + (active.due <= localDay() ? ' What changed?' : '');
    }
    function evidence(r) {
        if (r.preview) return 'Example only · ' + headline(r);
        const source = r.otherTask ? 'Another task in this tool' : r.historical === false ? 'Current result' : 'Saved result';
        return source + (r.savedAt ? ' · ' + dateText(r.savedAt) : '') + '\n' + headline(r);
    }
    const lenses = {
        roi:['What adoption level supports the first-year return?', 'Check build effort and monthly running costs against the pilot plan.',
            'Rerun with fewer users and compare payback.'],
        capex:['This is a cost split. You still need actual spending and a budget to assess overruns.',
            'Check how each line item was classified and verify the recurring costs.',
            'Review a disputed item with the finance and engineering owners.'],
        mysteryshop:['Are customers abandoning the journey at the extra step?', 'Count retries and slow screens separately from required actions.',
            'Repeat the same task on both services and check completion as well as taps.'],
        expgap:['Which part of the experience matters most to a returning customer?', 'Trace the step with the widest gap to a wait, failure or extra input.',
            'Repeat the comparison with the same customer segment on the same device.'],
        flow:['How long does the customer wait before receiving value?', 'Compare active time with time in queues, especially at handoffs.',
            'Retest one handoff and compare elapsed time as well as efficiency.']
    };
    function pacing(mode,ask,focus,selected,step) {
        if(!['coach','challenge','explain'].includes(mode))return;
        const ar=/[\u0621-\u064a]/.test(ask);
        const slow=/(?:\b(?:slow down|(?:explain|say|go|repeat|start|walk|speak|talk|show)\b.{0,25}\b(?:slowly|slower)|one (?:small )?step(?: at a time)?|step[ -]by[ -]step|one thing at a time|start over|simpler please)\b|^(?:slower|slowly)\b|بالراحة|ببطء|خطوة (?:بخطوة|واحدة|خطوة)|واحدة واحدة|بهدوء)/.test(ask) &&
            !/\b(?:do not|don['’]t|never) slow\b/.test(ask);
        const discouraged=/\bi(?:['’]m| am| feel| feel like|['’]ve been) (?:so |really |a )?(?:frustrated|overwhelmed|stuck|lost|discouraged|confused|failure|failing|struggling)\b|(?:أنا|انا|حاسس|حاسة) (?:مضغوط|محبط|تايه|متلخبط|مش فاهم|محتار|فاشل)/.test(ask);
        const proud=/\bi(?:['’]m| am| feel) (?:so |really )?(?:proud|pleased|happy|excited)\b|\bi (?:succeeded|did it)\b|(?:أنا|انا) (?:فخور|مبسوط|فرحان)|نجحت/.test(ask);
        if(!slow&&!discouraged&&!proud)return;
        const lead=slow?(ar?'نأخذها خطوة واحدة.':'Let’s take just one step.'):
            discouraged?(ar?'شكرًا لأنك قلت لي. يمكننا البدء بشيء صغير.':'Thanks for telling me. We can start small.'):
            (ar?'سعيد بسماع ذلك.':'I’m glad to hear that.');
        const name=selected?label(selected):step.label;
        const metric=focus?.snapshot?.metric;
        const target=short(metric?.label || '',60);
        const subject=target?target+' · '+name:name;
        const next=proud&&!slow&&!discouraged?
            (ar?'ما الذي ساعدك أكثر في هذه المحاولة؟':'What helped most on this attempt?'):
            mode==='challenge'?
            (ar?'ما الدليل الذي قد يغيّر رأيك بشأن «'+subject+'»؟':'What one observation would change your mind about '+subject+'?'):
            mode==='explain'?
            (ar?'أي جزء من «'+subject+'» تريد أن أشرحه أولاً؟':'Which part of '+subject+' should we unpack first?'):
            focus?(ar?'حدّد افتراضًا واحدًا تريد اختباره في «'+subject+'».':'Pick one assumption behind '+subject+' to check.'):
            (ar?'افتح «'+name+'» وابدأ بالسؤال الأول فقط.':'Start with just the first question in '+name+'.');
        return lead+' '+next;
    }
    function answer(mode, question = '', context = {}) {
        const preferred = preferences();
        const which = pick(context.perspective || preferred.perspective,audience);
        if (mode === 'translate') {
            const words = translate(question);
            if (!words) return 'I couldn’t match that to a book term. Try “SLO”, “technical debt”, “ROI” or “API”, or search the Glossary.';
            return words[0] + '\n' + views(which,...words.slice(1)) +
                (preferred.depth === 'detailed' ? '\nTry using it in a decision. What would the listener do differently?' : '');
        }
        const {prefs,study,records,latest,focus,selected,track,link,steps} = prepare(context,question,mode);
        const brief = prefs.depth === 'brief', detailed = prefs.depth === 'detailed';
        const lines = [];
        const review = followUp(prefs);
        const ask = short(question,500).toLowerCase();
        const wantsCross = /pattern|contradic|across|root cause|conflict|mixed|connection/.test(ask);
        const wantsChange = /progress|trend|change|improv|previous|same|last time/.test(ask);
        const step = steps[0];
        const single=pacing(mode,ask,focus,selected,step);
        if(single)return single;
        // Only react to deliberate practice in this chapter. A shorter
        // requested answer always takes priority over extra coaching.
        const level = window.AmrGuide?.practiceLevel?.(track.chapter);
        if (!brief && mode === 'coach' && !focus?.preview && !review) {
            const focusSkill=window.AmrGuide?.practiceFocus?.(track.chapter);
            if (focusSkill) {
                if (focusSkill.gains) lines.push(focusSkill.gains);
                lines.push('From your last practice · '+focusSkill.next);
            } else if (level === 0) lines.push('Let’s practise one step. Name the person affected and one thing you could observe.');
            else if (level === 1) lines.push('You’ve practised the basics. What would the other team need to see before agreeing?');
            else if (level === 2) lines.push('Take the board’s perspective. Set a limit, choose an owner and give the decision a review date.');
        }
        if (mode === 'progress') {
            const summary=window.AmrProgress?.summary(records);
            if (summary && !brief) lines.push(summary);
            lines.push(review, prefs.goal && 'Goal · ' + prefs.goal,
                records.length ? records.length + ' saved ' + (records.length === 1 ? 'task' : 'tasks') + ' across ' +
                latest.size + (latest.size === 1 ? ' tool.' : ' tools.') : 'No saved results yet. Run a tool with your own values to start a comparison.');
            if (!brief && study.chapters.length) lines.push('Completed chapters · ' + study.chapters.join(', '));
            if (!brief && study.frequent.length) lines.push('Often used · ' + study.frequent.slice(0,3).map(item => label(item.tool)).join(', '));
            const repeated = records.find(recurring);
            if (repeated && !brief) lines.push('Repeated warning · ' + headline(repeated));
        } else if (mode === 'coach') {
            lines.push(review || (prefs.goal && 'Goal · ' + prefs.goal));
        }
        if (focus) {
            lines.push(evidence(focus));
            if (!focus.preview && (mode === 'progress' || detailed || wantsChange)) {
                lines.push(focus.comparison?.summary || 'I need another run of this same task to measure a change.');
            }
            if (focus.preview) lines.push('Run with your own values to save a baseline.');
        } else if (selected) {
            lines.push('I have no confirmed result in view for ' + label(selected) + '. Run it with your own values to check this task.');
        } else if (mode !== 'progress') {
            lines.push('Start with ' + track.name + '. I have no saved result for this topic yet.');
        }
        if (link && (wantsCross || !brief && ['challenge','coach','progress'].includes(mode))) {
            lines.push('Do these results describe the same initiative?',
                ...link.evidence.map(r=>receiptName(r.snapshot)+' · '+dateText(r.savedAt)),
                'Open Insights in What Amr remembers to choose the matching tasks and compare them.');
        } else if (wantsCross && !focus?.preview) {
            lines.push('No comparable pair of saved assessments supports that inference yet.');
        }
        const first = selected && lenses[selected];
        const [business,technology,together] = first || [track.business, track.technology, track.together];
        if (mode === 'challenge') {
            lines.push(level===2 ? 'What would make you stop the rollout, and who can make that call?' :
                'What observation would reverse your decision? Check it against a second source.');
        }
        const alternate = selected && window.AmrProgress?.helpful(selected,'result')===false ?
            exercise(selected)?.test : '';
        if (mode === 'explain' && focus?.snapshot.nextStep) {
            const guide = short(focus.snapshot.nextStep,350);
            lines.push(brief ? guide.match(/^.+?[.!?](?=\s|$)/)?.[0] || guide : guide);
            if (!brief && alternate && alternate!==guide) lines.push('Another check · '+alternate);
        }
        if (mode === 'explain' && !focus) {
            const hint = window.forgeFieldGuides?.[selected]?.[0] || catalog().get(selected)?.desc;
            if (hint) lines.push(short(hint, 260));
        }
        if (mode === 'coach' || detailed || /next|missing|path/.test(ask)) {
            lines.push((step.already ? 'Revisit ' : 'Try ') + step.label + ' · ' + step.reason);
            if (mode==='coach' && !brief && level==null && selected && !review && !focus?.preview) {
                const experience=window.AmrProgress?.experience(selected);
                if (experience==='beginner') lines.push('Start with one example you can verify.');
                if (experience==='practiced') lines.push('Change just one assumption and check what moves.');
                if (experience==='experienced') lines.push('What evidence would overturn your interpretation?');
            }
        }
        if (mode !== 'progress' || detailed || question) lines.push(views(which,business,technology,together));
        if (detailed) {
            lines.push((study.chapters.includes(track.chapter) ? 'Revisit' : 'Explore') + ' Chapter ' + track.chapter +
                ' for practice on ' + track.name + '.');
            if (mode === 'coach' && focus?.snapshot.nextStep) lines.push(alternate || short(focus.snapshot.nextStep, 350));
        }
        return lines.filter(Boolean).join('\n');
    }

    // Build the sheet on demand, keeping all user-supplied text out of HTML.
    const tabs = {profile:'Profile',results:'Results',insights:'Insights',path:'My path'};
    if (window.AmrProgress) tabs.progress='Progress';
    let dialog, body, status, nav, returnTo, section;
    function element(tag, text, className) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text) el.textContent = text;
        return el;
    }
    function button(text, onClick, className) {
        const el = element('button',text,className);
        el.type = 'button';
        el.addEventListener('click',onClick);
        return el;
    }
    const note = text => element('p',text,'coach-note');
    const title = text => element('h3',text);
    function group(...children) {
        const el = element('div',null,'coach-row');
        el.append(...children);
        return el;
    }
    function card(...children) {
        const el = element('section',null,'coach-card');
        el.append(...children);
        return el;
    }
    const message = text => { status.textContent = text; };
    function update(patch) {
        message(save(patch) ? 'Saved on this browser.' : 'Storage unavailable. Changes last for this visit only.');
    }
    const erased = () => window.dispatchEvent(new Event('amr-coach-erased'));
    const selectedTab = () => nav.querySelector('[aria-pressed="true"]');
    function render(key, keep = false) {
        const top = keep ? body.scrollTop : 0;
        section = Object.hasOwn(tabs,key) ? key : 'profile';
        for (const b of nav.children) b.setAttribute('aria-pressed',String(b.dataset.section === section));
        body.replaceChildren();
        if (!keep) message('');
        if (section === 'profile') renderProfile();
        if (section === 'results') renderResults();
        if (section === 'insights') renderInsights();
        if (section === 'path') renderPath();
        if (section === 'progress') renderProgress();
        body.scrollTop = top;
        if (keep) selectedTab().focus({preventScroll:true});
    }
    function confirmAction(label, warning, action) {
        const root = element('div',null,'coach-confirm');
        const start = button(label,() => {
            const no = button('Cancel',() => { root.replaceChildren(start); start.focus(); });
            const yes = button('Confirm deletion',async () => {
                no.disabled = yes.disabled = true;
                try {
                    const ok = await action();
                    if (ok) erased();
                    if (dialog.open) {
                        render(section,true);
                        message(ok ? 'Deleted.' : 'Could not delete. Check the latest saved information and try again.');
                    }
                } catch {
                    message('Could not confirm deletion. Check the connection and review your latest results.');
                    no.disabled = yes.disabled = false;
                }
            },'coach-danger');
            const description = element('p',warning);
            description.setAttribute('role','alert');
            root.replaceChildren(description,group(no,yes));
            no.focus();
        },'coach-danger');
        root.append(start);
        return root;
    }
    function exportData() {
        const prefs = read();
        const journal = window.AmrGuide?.exportMemory();
        if (!journal) {
            message('Could not read all of your decisions and practice. Nothing was exported or removed.');
            return;
        }
        const measure = m => m && typeof m.label==='string' && typeof m.unit==='string' && Number.isFinite(m.value)
            ? {label:m.label,unit:m.unit,value:m.value} : null;
        const result = {
            exportedAt:new Date().toISOString(), profile:prefs, style:style(),
            localProgress:window.AmrProgress?.exportLocal(),
            ...journal,
            study:progress(prefs), history:window.AmrMemorySync?.state().linked ? 'linked cache' : 'browser',
            results:localRecords().map(({snapshot,comparison,savedAt,previousAt,trend}) => ({
                tool:snapshot.tool, name:label(snapshot.tool), savedAt, previousAt, caption:snapshot.caption,
                nextStep:snapshot.nextStep, metric:measure(snapshot.metric), measures:snapshot.measures.map(measure), tone:snapshot.tone,
                change:comparison?.summary,
                trend:Array.isArray(trend) ? trend.slice(-5).filter(v=>Number.isSafeInteger(v?.savedAt) &&
                    ['positive','neutral','caution'].includes(v.tone)).map(v=>({savedAt:v.savedAt,tone:v.tone,metric:measure(v.metric)})) : undefined
            }))
        };
        try {
            const url = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
            const a = element('a');
            a.href = url;
            a.download = 'amr-memory-' + localDay() + '.json';
            dialog.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url),60000);
            message('Requested a JSON download. Keep this file private.');
        } catch { message('This browser could not download a file.'); }
    }
    function field(name, control) {
        const el = element('label',name,'coach-field');
        el.append(control);
        return el;
    }
    function dropdown(name,value,options,apply) {
        const el = element('select');
        for (const [key,text] of Object.entries(options)) {
            const option = element('option',text);
            option.value = key;
            el.append(option);
        }
        el.value = value;
        el.addEventListener('change',() => apply(el.value));
        return field(name,el);
    }
    function textField(value, placeholder) {
        const el = element('textarea');
        el.maxLength = 180;
        el.rows = 2;
        el.value = value;
        el.placeholder = placeholder;
        el.autocomplete = 'off';
        return el;
    }
    function renderProfile() {
        const prefs = read();
        const goal = textField(prefs.goal,'e.g. Reduce onboarding friction');
        const controls = card(title('What are you working on?'),field('My goal',goal),
            group(button('Save goal',() => {
                update({goal:goal.value});
                goal.value = read().goal;
                if (!goal.value) erased();
            },'coach-main'),button('Clear goal',() => {
                update({goal:''});
                goal.value = '';
                erased();
            })),
            note('Amr keeps these settings on this browser unless you choose to transfer them to a paired device.'),
            button('My commitments →',() => render('path')));
        if (window.AmrProgress) controls.append(button('Set a weekly target →',()=>render('progress')));
        const settings = card(title('How Amr responds'),
            dropdown('Explanation depth',prefs.depth,{brief:'Brief',standard:'Standard',detailed:'Detailed'},v => update({depth:v})),
            dropdown('Default perspective',prefs.perspective,{both:'Both perspectives',business:'Business',technology:'Technology'},v => update({perspective:v})));
        if (document.getElementById('amr-style')) {
            settings.append(dropdown('Interaction style',style(),
                {professional:'Professional',balanced:'Balanced',playful:'Playful',quiet:'Quiet'},mode => {
                    setStyle(mode);
                    message(storage?.get('amr-style') === mode ? 'Interaction style saved.' : 'Style changed for this visit.');
                }));
        }
        const study = progress(prefs);
        const studyBlock = element('div',null,'coach-study');
        const use = element('input');
        use.type = 'checkbox';
        use.checked = prefs.useStudy;
        function renderStudy(summary) {
            studyBlock.replaceChildren(note(use.checked
                ? 'Completed chapters · ' + (summary.chapters.join(', ') || 'None yet') : 'Study activity is excluded from coaching.'));
            if (summary.frequent.length) {
                studyBlock.append(note('Often used · ' + summary.frequent.map(t => label(t.tool) + ' (' + t.uses + ')').join(' · ')));
            }
            studyBlock.append(note('Amr reads this from Academy and your activity profile. Turning it off leaves your book progress intact.'));
        }
        use.addEventListener('change',() => {
            update({useStudy:use.checked});
            renderStudy(progress(read()));
            if (!use.checked) erased();
        });
        const studyLabel = element('label','Use chapter progress and tool activity','coach-check');
        studyLabel.prepend(use);
        renderStudy(study);
        const privacy = card(title('Your data'),studyLabel,studyBlock,
            button('Export memory as JSON',exportData),
            note('Includes your profile, decisions and reasons, practice totals, enabled study activity, available results, weekly settings, unfinished tool bookmarks and feedback. It excludes the private link code.'),
            confirmAction('Delete profile…','Remove your goals, commitments, feedback and unfinished tool bookmarks on this browser and reset Amr’s preferences? Results are managed separately.',() => {
                const success = storage?.remove(profileKey);
                const cleared = window.AmrProgress?.reset() ?? true;
                session = null;
                setStyle('balanced');
                changed();
                return success && cleared;
            }));
        if (window.AmrBridge?.open) {
            const transfer=button('Transfer to a paired device',()=>window.AmrBridge.open(transfer,'continuity'));
            privacy.append(transfer,note('Only linked tool results sync automatically. Transfer sends a one-time copy of the categories you choose. Interaction style stays on this browser.'));
        }
        body.append(controls,settings,privacy);
    }
    function visit(id) {
        dialog.close();
        document.getElementById('amr-office')?.close();
        document.getElementById('amr-chat')?.close();
        app()?.resumeById(id);
    }
    function measure(m) {
        if (!m || !Number.isFinite(m.value)) return '';
        const value = m.value.toLocaleString('en',{maximumFractionDigits:3});
        return m.label + ' ' + (m.unit?.startsWith('$') ? '$' + value + m.unit.slice(1) : value + (m.unit || ''));
    }
    function readings(r) {
        const el = element('ol',null,'coach-history');
        const points = Array.isArray(r.trend) ? [...r.trend.slice(-5),{...r.snapshot,savedAt:r.savedAt}] : [];
        for (const point of points) {
            if (!Number.isSafeInteger(point?.savedAt)) continue;
            const when = new Date(point.savedAt).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'});
            const item = element('li',when + ' · ' + (measure(point.metric) || point.tone));
            el.append(item);
        }
        return el;
    }
    function renderResults() {
        const records = localRecords();
        const sync = window.AmrMemorySync;
        const state = sync?.state();
        const linked = state?.linked;
        const summary = card(title(linked ? 'Linked history' : 'This browser'),
            note(records.length ? 'Latest result per task. To correct a result, reopen the tool and rerun the same task with the right inputs.'
                : 'No saved results yet. Use your own values to save a result.'));
        if (linked) {
            summary.append(note('Open a result to delete that task on all linked devices. Offline screens update when they reconnect.'),
                note(state.phase === 'synced' ? 'Up to date at last sync.' : 'Showing this device’s copy. Sync may be incomplete.'));
        }
        body.append(summary);
        const rows = element('div',null,'coach-list');
        for (const r of records) {
            const s = r.snapshot;
            const item = element('details',null,'coach-card');
            const heading = element('summary',receiptName(s));
            heading.append(note(new Date(r.savedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) +
                (r.persisted === false ? ' · This visit' : '')),element('p',s.caption));
            item.append(heading);
            if (r.comparison?.summary) item.append(element('p',r.comparison.summary));
            if (r.trend?.length) item.append(note('Recent readings available here'),readings(r));
            if (s.nextStep) {
                item.append(note(s.nextStep));
                if (window.AmrProgress) item.append(rating(s.tool,'result','Advice for '+label(s.tool)));
            }
            const actions = group(button(needsAccess(s.tool) ? 'Open tool · VIP' : 'Open tool',() => {
                if (!needsAccess(s.tool)) window.AmrTasks?.select(s.tool,s.taskKey);
                visit(s.tool);
            },'coach-main'));
            actions.append(confirmAction(linked?'Delete linked task…':'Delete task…',
                linked?'Delete this result and its calculator history from paired devices when they sync? Other tasks and your journal stay intact.':
                    'Delete this saved result and its earlier calculator readings on this browser?',
                () => linked?sync.forget(r):window.AmrResultMemory.remove(s.tool,s.taskKey,r.savedAt)));
            item.append(actions);
            rows.append(item);
        }
        if (records.length > 6) {
            const search = element('input');
            search.type = 'search';
            search.placeholder = 'Find a tool';
            search.setAttribute('aria-label','Find saved results by tool');
            const count = note('');
            count.setAttribute('role','status');
            search.addEventListener('input',() => {
                let visible = 0;
                [...rows.children].forEach((row,i) => {
                    row.hidden = !receiptName(records[i].snapshot).toLowerCase().includes(search.value.trim().toLowerCase());
                    if (!row.hidden) visible++;
                });
                count.textContent = visible ? visible + ' saved' : 'No matching results.';
            });
            summary.append(search,count);
        }
        if (records.length || linked) body.append(rows,button('Export memory as JSON',exportData),
            confirmAction(linked ? 'Delete all linked results…' : 'Delete all local results…',
                linked ? 'Delete every linked result and its calculator history from paired devices when they sync? Separate unlinked histories stay intact.'
                    : 'Delete Amr’s results and calculator history on this browser, including readings stored by the tools? Your profile and Academy progress stay intact.',
                () => {
                    if (Boolean(sync?.state().linked) !== Boolean(linked)) return false;
                    return linked ? sync.clear() : window.AmrToolActivity?.clearSavedResults();
                }));
    }
    function renderInsights() {
        const {records,latest,priority,steps} = prepare({},'','coach');
        const insight = pattern(latest);
        if (insight) {
            body.append(comparisonCard(insight));
        } else {
            body.append(card(title('Look for a pattern'),
                note('I compare completed assessments using their figures and warnings. I leave simulation choices and lookups out.'),
                note('Try Experience Gap and Mystery-Shop Test on the same journey.')));
        }
        const repeated = records.filter(recurring);
        if (repeated.length) {
            const alerts = card(title('Warnings that returned'),note('The same task was flagged on its last two available readings.'));
            for (const r of repeated.slice(0,5)) alerts.append(element('p',headline(r)),note(dateText(r.savedAt)));
            body.append(alerts);
        }
        const gap = steps.find(s => !s.already);
        const follow = card(title(gap ? 'Missing evidence' : 'Check a result'));
        if (priority) follow.append(element('p',headline(priority)),note(priority.snapshot.nextStep));
        if (gap) follow.append(note('No saved result for ' + gap.label + '. ' + gap.reason),
            button('Try ' + gap.label,() => visit(gap.tool),'coach-main'));
        else follow.append(note('Rerun one task with a single changed assumption and check the difference.'));
        follow.append(button('Explore my path →',() => render('path')));
        body.append(follow);
    }

    function rating(tool,kind,description) {
        const progress=window.AmrProgress;
        const row=group(element('span','Helpful?'));
        row.classList.add('coach-rating');
        row.setAttribute('role','group');
        row.setAttribute('aria-label',description+' · Helpful?');
        const choices=[true,false].map(value=>{
            const toggle=button(value?'Yes':'No',()=>{
                const next=progress.helpful(tool,kind)===value ? null : value;
                const saved=progress.feedback(tool,kind,next);
                refresh();
                message(!saved ? 'Feedback lasts for this visit only.' :
                    next===null ? 'Rating cleared.' : kind==='next' ? 'Amr will use this rating next time he suggests a tool.' :
                    'Rating saved on this browser.');
            });
            row.append(toggle);
            return toggle;
        });
        function refresh() {
            const liked=progress.helpful(tool,kind);
            choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(liked===(i===0))));
        }
        refresh();
        return row;
    }
    function renderProgress() {
        const progress=window.AmrProgress;
        const prefs=read();
        const {weeks,themes,open}=progress.report(localRecords(),tracks);
        const {target,weekly,level,ratings}=progress.exportLocal();
        const current=weeks[0];
        const date=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
        const count=(n,word)=>n+' '+word+(n===1?'':'s');
        function configure(patch) {
            const saved=progress.configure(patch);
            message(saved ? 'Saved on this browser.' : 'Storage unavailable. Changes last for this visit only.');
        }

        const heading=element('h3','This week','progress-heading');
        const link=button(prefs.goal?'Edit goal':'Set a goal',()=>render('profile'));
        const intro=card(group(heading,link));
        intro.classList.add('progress-intro');
        if (prefs.goal) intro.append(element('p',prefs.goal,'coach-evidence'));
        const line=element('p',null,'progress-count');
        const strip=element('div',null,'progress-week');
        const names=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
        strip.setAttribute('role','img');
        const activeDays=names.filter((_,i)=>current.active[i]);
        strip.setAttribute('aria-label',activeDays.length ? 'Days with results · '+activeDays.join(', ') : 'No results this week');
        names.forEach((name,i)=>{
            const day=element('span',name);
            day.append(element('b',current.active[i]?'✓':'·'));
            if (current.active[i]) day.className='progress-active';
            strip.append(day);
        });
        const targetText=note('');
        const days=dropdown('Weekly target',String(target),
            {0:'No target',1:'1 day',2:'2 days',3:'3 days',4:'4 days',5:'5 days',6:'6 days',7:'7 days'},value=>{
                configure({target:Number(value)});
                refresh();
            });
        const opt=element('input');
        opt.type='checkbox';
        opt.checked=weekly;
        const toggle=element('label','Show a weekly summary here and in progress replies','coach-check');
        toggle.prepend(opt);
        const digest=element('p',null,'coach-evidence');
        function refresh() {
            const {target}=progress.exportLocal();
            const n=current.days;
            line.replaceChildren(element('strong',target ? n+' / '+target : String(n)),
                element('span',(target || n!==1 ? 'days' : 'day')+' with saved results'));
            targetText.textContent=target && n>=target ? 'You’ve reached this week’s target.' :
                'Each day counts once. The week starts on Monday.';
            digest.hidden=!opt.checked;
            digest.textContent=opt.checked ? progress.describe(current,weeks[1],target) : '';
        }
        opt.addEventListener('change',()=>{configure({weekly:opt.checked});refresh();});
        refresh();
        intro.append(line,strip,targetText,days,toggle,digest);
        body.append(intro);

        if (open.length) {
            const resume=card(title('Pick up where you left off'),
                note('These bookmarks reopen tools on this browser. Unsaved entries may need to be entered again.'));
            for (const row of open) {
                const dismiss=button('Dismiss',()=>{
                    progress.completed(row.tool);
                    render('progress',true);
                    message(progress.durable ? 'Bookmark removed.' : 'Bookmark hidden for this visit.');
                });
                dismiss.setAttribute('aria-label','Dismiss bookmark for '+label(row.tool));
                resume.append(group(button('Open '+label(row.tool)+(needsAccess(row.tool)?' · VIP':''),()=>visit(row.tool)),
                    note(date(row.at)),dismiss));
            }
            body.append(resume);
        }

        const history=card(title('Last four weeks'));
        const list=element('ol',null,'progress-weeks');
        for (const [i,w] of weeks.entries()) {
            const row=element('li');
            const bar=element('progress');
            bar.max=7;
            bar.value=w.days;
            bar.setAttribute('aria-hidden','true');
            row.append(element('span',i===0?'This week':date(w.from)),bar,element('strong',count(w.days,'day')),
                note(count(w.tools,'tool')));
            list.append(row);
        }
        history.append(list,note('Based on the current history and up to five older readings per task. Older weeks may be incomplete. Searches, examples and mid-simulation choices are excluded.'),
            button('See saved results →',()=>render('results')));
        body.append(history);

        if (themes.length) {
            const concerns=card(title('Warnings worth comparing'),
                note('These tools raised warnings in the same chapter over the last four weeks. Check that the cases are related before drawing conclusions.'));
            for (const t of themes) {
                const item=element('details');
                item.append(element('summary',count(t.tools.length,'tool')+' · '+t.name),
                    element('p',t.tools.map(label).join(' · ')),element('p',t.question),
                    button('Compare evidence →',()=>render('insights')));
                concerns.append(item);
            }
            body.append(concerns);
        }

        const response=card(title('How Amr explains things'),
            dropdown('Experience',level,progress.levels,choice=>configure({level:choice})),
            note('Automatic starts with the basics, adds a practical check after a saved outcome, then asks deeper questions after three different weeks using a tool. Your explanation depth still applies.'));
        if (!prefs.useStudy) response.append(note('Automatic stays at the basics and bookmarks are off while tool activity is disabled in Profile.'));
        if (ratings.length) {
            const list=element('details');
            list.append(element('summary','Your feedback · '+ratings.length),
                note('Tap the selected answer again to clear a rating.'));
            for (const r of ratings) {
                const description=label(r.tool)+' · '+progress.kinds[r.kind];
                const item=element('div',null,'progress-rating');
                item.append(element('strong',description),rating(r.tool,r.kind,description));
                list.append(item);
            }
            response.append(list);
        } else response.append(note('Rate advice in Results or My path. Your ratings will appear here.'));
        response.append(note('Targets, bookmarks, experience settings and ratings stay on this browser. There are no scheduled messages.'),
            confirmAction('Reset progress settings…','Clear the weekly target, summary setting, experience setting, bookmarks and feedback? Your goal, commitments and saved results will stay.',progress.reset));
        body.append(response);
    }


    function renderPath() {
        const {prefs,study,focus,steps,track} = prepare({},'','coach');
        const path = card(title('Practise ' + track.name),note(prefs.goal ? 'Goal · ' + prefs.goal : 'You can set a personal goal in Profile.'));
        if (focus) path.append(element('p',headline(focus),'coach-evidence'));
        const chapter = app()?.metroMap?.flatMap(p => p.chapters).find(c => c.id === track.chapter);
        if (chapter) {
            path.append(note((study.chapters.includes(track.chapter) ? 'Review' : 'Study') +
                ' Chapter ' + chapter.id + ' · ' + chapter.title + (chapter.status === 'locked' ? ' (locked)' : '')));
        }
        for (const [index,step] of steps.entries()) {
            const item = element('div',null,'coach-step');
            const details=group(element('p',step.reason),
                button((step.already ? 'Revisit ' : 'Try ') + step.label,() => visit(step.tool)));
            if (window.AmrProgress) details.append(rating(step.tool,'next','Suggested tool · '+step.label));
            item.append(element('strong',String(index+1)),details);
            path.append(item);
        }
        const commitments = card(title('My commitments'));
        const list = prefs.commitments;
        const apply = items => {
            update({commitments:items});
            render('path',true);
        };
        const edit = element('div',null,'coach-edit');
        function form(index) {
            const value = list[index];
            const text = textField(value?.text || '','Time three onboarding attempts');
            const due = element('input');
            due.type = 'date';
            due.value = value?.due || localDay(7);
            const submit = button(value ? 'Save changes' : 'Add commitment',() => {
                if (!short(text.value)) { message('Write a commitment first.'); text.focus(); return; }
                if (!validDay(due.value)) { message('Choose a review date.'); due.focus(); return; }
                const updated = {text:text.value,due:due.value,done:value?.done || ''};
                if (value) list[index] = updated;
                else list.push(updated);
                apply(list);
            },'coach-main');
            const controls = group(submit);
            if (value) controls.append(button('Cancel',() => form()));
            edit.replaceChildren(field('One action',text),field('Review on',due),controls);
            if (value) text.focus();
            else if (list.length >= 30) edit.replaceChildren(note('Delete a commitment before adding another.'));
        }
        form();
        commitments.append(note('Amr checks in here and in local coaching. No alerts are sent.'));
        for (const [index,item] of list.entries()) {
            const row = element('div',null,'coach-edit');
            const when = item.done ? 'Completed · ' + dayText(item.done) :
                (item.due <= localDay() ? 'Ready to review · ' : 'Review · ') + dayText(item.due);
            row.append(element('strong',item.text),note(when),
                group(button(item.done ? 'Reopen' : 'Mark done',() => {
                    item.done = item.done ? '' : localDay();
                    apply(list);
                }),button('Edit',() => form(index)),
                confirmAction('Delete…','Delete this commitment?',() => save({commitments:list.filter(i => i !== item)}))));
            commitments.append(row);
        }
        commitments.append(edit);
        if (reviewDue()) body.append(commitments,path);
        else body.append(path,commitments);
    }
    // Most phone keyboards shrink only the visual viewport. Reflow the
    // editing surface while leaving browser zoom and native scrolling intact.
    function fit() {
        const viewport = window.visualViewport;
        if (!dialog.open || !viewport) return;
        const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 100;
        dialog.classList.toggle('coach-typing',keyboard);
        if (!keyboard) return;
        dialog.style.setProperty('--coach-height',viewport.height + 'px');
        dialog.style.setProperty('--coach-top',viewport.offsetTop + 'px');
    }
    function init() {
        dialog = element('dialog');
        dialog.id = 'amr-coach';
        dialog.setAttribute('aria-labelledby','amr-coach-title');
        const header = element('header');
        const heading = element('h2','What Amr remembers');
        heading.id = 'amr-coach-title';
        header.append(heading,button('Close',() => dialog.close()));
        nav = element('div',null,'coach-tabs');
        nav.setAttribute('role','group');
        nav.setAttribute('aria-label','Memory views');
        for (const [key,text] of Object.entries(tabs)) {
            const b = button(text,() => render(key));
            b.dataset.section = key;
            nav.append(b);
        }
        body = element('div',null,'coach-body');
        body.tabIndex = 0;
        status = element('p',null,'coach-status');
        status.setAttribute('role','status');
        dialog.append(header,nav,body,status);
        document.body.append(dialog);
        dialog.addEventListener('close',() => {
            if (dialog.open) return;
            body.replaceChildren();
            if (returnTo?.isConnected) returnTo.focus({preventScroll:true});
        });
        window.visualViewport?.addEventListener('resize',fit);
        window.visualViewport?.addEventListener('scroll',fit);
        dialog.addEventListener('keydown',e => { if (e.key === 'Escape') e.stopPropagation(); });
        window.addEventListener('amr-sync-scope-change',() => {
            if (dialog.open) {
                render(section,true);
                message('Your active result history changed.');
            }
        });
        function refreshResults(){
            if(!dialog.open||!['results','insights','path','progress'].includes(section))return;
            const previous=body.querySelector('input[type=search]');
            const query=previous?.value;
            const active=previous&&previous===document.activeElement;
            render(section,true);
            const next=body.querySelector('input[type=search]');
            if(next&&query){next.value=query;next.dispatchEvent(new Event('input'));}
            if(active&&next)next.focus({preventScroll:true});
        }
        window.addEventListener('amr-stored-results-change',refreshResults);
        window.addEventListener('amr-result-memory-change',refreshResults);
        window.addEventListener('storage',e => {
            if (e.key === profileKey || e.key === null) {
                changed();
                if (dialog.open) {
                    render(section,true);
                    message('Your profile changed in another tab.');
                }
            }
        });
    }
    function open(trigger, tab = 'profile') {
        if (!dialog) init();
        if (!dialog.open) returnTo = trigger || document.activeElement;
        render(tab);
        if (!dialog.open) dialog.showModal();
        fit();
        selectedTab().focus({preventScroll:true});
    }
    const chapterFor = id => trackByTool.get(id)?.chapter;
    const calendar = () => read().commitments.filter(item=>!item.done).sort((a,b)=>a.due.localeCompare(b.due));
    window.AmrCoach = Object.freeze({answer,preferences,setPreferences,next,open,reviewDue,guidance,exercise,chapterFor,calendar,
        exportProfile:read,importProfile,validProfile,comparisonCard,confirmComparison});
})();
