// Each pair supplies an input brief and an interpretation for its own tool.
// Numerical conclusions still come from the component that performed the calculation.
window.forgeFieldGuides = {
    unbundle: [
        'Enter each product’s revenue in the unit on the form. Use percentages for current fintech share, growth and the maximum share it can reach.',
        'Compare the erosion timeline with the product ranking. A large revenue line can lose more money even when its share falls more slowly.'
    ],
    fintechplan: [
        'Choose one competitor and one offer. Rate the urgency and your team’s ability to deliver before estimating the revenue exposed.',
        'Read the recommended response alongside its time to market. Compare build, buy and partner against the time you have to respond.'
    ],
    hiddenspread: [
        'Add each product separately. Enter revenue in millions of dollars and rate how visible the margin is to customers.',
        'Compare exposure across products, then inspect the priority list. Opacity and customer frustration increase vulnerability in this model.'
    ],
    dumbpipecost: [
        'Use a single year for all three income lines and infrastructure costs. Enter 8 for an annual erosion rate of 8%.',
        'The terminal scenario retains 15% of fees, 30% of interchange and 10% of advisory revenue. The erosion rate controls how quickly revenue approaches that level.'
    ],
    piicarry: [
        'Enter records in millions. Use the same portfolio for your encryption, governance and proposed deletion percentages.',
        'Compare the estimated loss before and after deletion. The result depends on your record count, protection assumptions and cost per record.'
    ],
    excel: [
        'Choose one spreadsheet process. Count manual actions in a single run, then choose how often the run repeats.',
        'Each action is modeled at two minutes and a 1% independent error chance. Workload cost uses hours per run, frequency and your analyst rate. Risk exposure uses the selected impact level.'
    ],
    excelfactory: [
        'Count the critical spreadsheets first. Enter weekly work and quarterly incident costs in their own fields.',
        'Compare the three-year costs of keeping the spreadsheets and automating them. Use the annual breakdown to see which assumption matters most.'
    ],
    legacy: [
        'Paste one representative code fragment. Select the audience that will read the explanation.',
        'Use the flagged patterns as review leads. Open the matching lines and verify each finding with the system owner.'
    ],
    geology: [
        'List the systems in request order, from front end to core. Choose the architecture and decade for each layer.',
        'Look for a costly boundary between neighboring systems. Use the proposed isolation layer and roadmap to explore that boundary first.'
    ],
    greenlight: [
        'Name the team and approver. Choose the event that should trigger escalation and the hours allowed for a response.',
        'Read the protocol as a rehearsal. Pick a recent incident and check whether someone could follow the escalation and feedback steps.'
    ],
    safetyplan: [
        'Select the problems your team has observed. For each one, rate both impact and effort on the displayed scale.',
        'Compare the impact and effort of the selected interventions. Choose one the team can try, then review what changed.'
    ],
    agilecompliance: [
        'Select the requirements that apply to the delivery work you want to review.',
        'Follow each selected requirement into its suggested ceremony and evidence. Confirm ownership and applicability with the people responsible.'
    ],
    bioniceconomics: [
        'Use one squad as the baseline. Enter annual costs in thousands of dollars and release frequency per month.',
        'Compare engineering time saved with compliance review time. A release bottleneck can absorb a coding productivity gain.'
    ],
    aivelocity: [
        'For each phase of one sprint, enter hours with and without AI. Keep the same work scope on both sides.',
        'Check which phase accounts for the largest time saving. Annual value depends on the hourly rate, sprint count and tool cost you entered.'
    ],
    velvalue: [
        'Add comparable sprints in order. Record delivery velocity and business outcomes for the same sprint.',
        'Look for sprints where output increased while revenue, satisfaction or savings stayed flat. The comparison describes the history you entered.'
    ],
    guardrails: [
        'Add one approval gate at a time. Include the usual wait, how often it happens and the team affected.',
        'Prioritize a frequent gate with a long wait. Review what the gate checks before adopting the proposed automated control.'
    ],
    canvas: [
        'Name one data product and its owner. Describe the consumer’s job and how fresh the data must be.',
        'Read the preview from the consumer’s perspective. A usable promise tells them when to expect fresh data and whom to contact.'
    ],
    dpcanvas: [
        'Define one product and its consumers. Enter availability, completeness and accuracy targets as percentages.',
        'Review gaps before sharing the generated contract. Verify that an owner can measure each proposed service target.'
    ],
    datacontract: [
        'Name the product, then check each field’s type, owner and rules before compiling the contract.',
        'Inspect any failed readiness checks first. Compare the generated schema and tests with the source fields before exporting.'
    ],
    datamesh: [
        'Create a row per domain. List the products it provides, who consumes them and the service level it can support.',
        'Trace each dependency to a producer and consumer. Start with a dependency whose delivery relies on another team.'
    ],
    lineage: [
        'Add your source and destination nodes first. Then connect the nodes in the direction data travels.',
        'Review the single points of failure alongside their incoming and outgoing connections. Confirm which downstream products would be affected.'
    ],
    dataslo: [
        'Choose an observation window. Enter the target and actual reading for every measure using matching units.',
        'Find the measure furthest outside its target. Freshness measures time, while completeness, accuracy and availability measure percentages.'
    ],
    capex: [
        'Paste the work description as written on the ticket. Include what changed and the purpose of the work.',
        'Review the matching evidence in the ticket. The classification is a starting point for the accounting owner’s assessment.'
    ],
    vsfunding: [
        'Use one annual budget as the baseline. Set the project overheads and the annual cost of each persistent squad.',
        'Compare the two funding models over the same horizon. Revisit the assumed yield improvement and confidence if they drive the difference.'
    ],
    vsm: [
        'Add steps in delivery order. Keep work and waiting time in the same unit across all steps.',
        'Trace the biggest wait or handoff before optimizing a work step. A faster task may have little effect on total elapsed time.'
    ],
    ias38: [
        'Use the same hourly rate for this estimate. Add separate rows for work items that have different kinds of activity.',
        'Review the split by work type, then check the supporting evidence with the accounting owner before classifying costs.'
    ],
    twoinbox: [
        'Name the product and both leads. Rate each person on every dimension using the same scale.',
        'Compare the two profiles for gaps, then inspect the proposed shared responsibilities and exchanged measures.'
    ],
    vendorpyramid: [
        'Create a row per vendor. Use one annual spending period and score each vendor on the same three scales.',
        'Check whether the proposed relationship fits the vendor’s strategic value, risk and current contract.'
    ],
    vested: [
        'Enter contract value in millions. For each performance measure, use the same unit for its current and target values.',
        'Compare the bonus pool, service penalties and savings split. Test what each party receives if an outcome misses its target.'
    ],
    goldilocks: [
        'Choose one candidate pilot. Check a statement only when you have evidence for it.',
        'Use the unmet conditions to plan the next review. A strong total can still conceal a gap in value, feasibility or ecosystem support.'
    ],
    bubblekit: [
        'Name the pilot and sponsor. Select the protections the squad can actually rely on during its pilot.',
        'Read through the generated charter with the sponsor. Assign an owner to a missing protection before relying on it.'
    ],
    shields: [
        'Start with the customer and transaction caps. Enter daily workload for fallback and monthly duration for the parallel run.',
        'Review each shield separately. Exposure, fallback staffing cost and the cost of running two systems describe different trade-offs.'
    ],
    charter: [
        'Define one pilot problem. Add a measure with a target and specify when to expand or stop the pilot.',
        'Read the scale and stop criteria together. The charter should let two reviewers reach the same decision from the same evidence.'
    ],
    roadmap12: [
        'Enter one outcome for the next 12 weeks. Estimate the hours each team member can actually dedicate to it.',
        'Check each phase against the capacity and constraints you entered. Confirm an owner for the first deliverable.'
    ],
    lighthouse: [
        'Check the pilot conditions your team already meets. Leave items open when evidence or ownership is missing.',
        'Use the readiness view to identify an unmet condition. Return to the checklist when you have evidence to mark it complete.'
    ],
    roi: [
        'Enter the one-time pilot costs and one year of expected revenue and savings. Use weeks for both cycle times.',
        'First-year return compares annual benefits with the up-front investment. Payback is the investment divided by one month of expected benefits.'
    ],
    flow: [
        'Pick one time unit. For each step, separate time spent working from time spent waiting.',
        'Efficiency is working time divided by total elapsed time. Start with the step that has the longest wait.'
    ],
    franchise: [
        'Enter the cost of one team and its expected weekly value. Then choose how many teams you want to bring on.',
        'Compare training and ramp-up costs with the value of the scaled teams. Adjust the ramp estimate to test delayed adoption.'
    ],
    scaleroadmap: [
        'Choose your current stage, risk appetite and planning horizon in months.',
        'Review the gate before each expansion. Use its evidence requirements to decide whether the next stage is ready to begin.'
    ],
    turnaround: [
        'Describe the main obstacle in one sentence. Enter the team size, available budget and level of executive support.',
        'Review the earliest phase against your named obstacle. Choose one action you can assign and observe this week.'
    ],
    adr: [
        'Name the choices and criteria. Set each criterion’s importance, then score every choice on the same scale.',
        'The decision combines each score with its criterion weight. Change an uncertain weight and check whether the same option still leads.'
    ],
    skillmatrix: [
        'Rate the same person or team across all business and technical skills.',
        'Compare the two skill groups and find a specific gap. Use one observed task to confirm the rating before choosing development work.'
    ],
    reskill: [
        'Enter the employee population and the share at risk. Use thousands of dollars for the cost per training seat.',
        'Compare the planned cohort, cost per seat and redeployment target. Verify that the selected modules support the intended destination roles.'
    ],
    jargonbuilder: [
        'Enter a technical term, its plain-language meaning and a short example of how someone would use it.',
        'Try the translation with someone outside the technical team. Revise the example if they cannot explain the business consequence.'
    ],
    claylayer: [
        'Pick one management group and state its main objection. Select the resistance behaviors you have actually seen.',
        'Compare the recommended intervention with the objection and influence level. Choose an action that addresses the group’s stated concern.'
    ],
    nbc: [
        'Enter customer count in millions. Select the conversation triggers and estimate churn and false positives as percentages.',
        'Compare modeled retention gains with false positives and customer discomfort. Test the effect of removing a low-confidence trigger.'
    ],
    eagles: [
        'Enter branch staff, the percentage who may volunteer and the teaching hours available per volunteer each year.',
        'Read teaching capacity alongside the measures used to recognize volunteers. Sales pressure changes the purpose of the program.'
    ],
    mmr: [
        'Rate your own recent behavior. Check the endpoints on each question because a higher number has a different meaning on some scales.',
        'Read the weakest shift alongside its first-week action. Use a recent approval, blocker or handoff to choose where to practice.'
    ],
    storyboard: [
        'Add a frame for each step of one journey. Record the dashboard status and customer experience independently.',
        'Find frames where the dashboard and the customer disagree. Use the customer’s description to investigate what the dashboard missed.'
    ],
    reversementor: [
        'Enter the senior and junior participants available for the same period. Choose the topics they will work on together.',
        'Check the pairing plan against the smaller participant group. Review the time commitment before assigning pairs.'
    ],
    memo: [
        'Paste the decision memo with paragraph breaks intact so the review can distinguish narrative from lists.',
        'Locate the decision request first. Use the feedback on structure, jargon and evidence to revise one passage at a time.'
    ],
    policyencoder: [
        'Enter the policy text and choose its class. Specify the precision and number of example tests to generate.',
        'Review the decision rules together with their tests. Check a boundary case with the policy owner before adopting the output.'
    ],
    threelevelai: [
        'Choose one use case. Rate the organization delivering it across the four readiness dimensions.',
        'Compare the proposed starting level with the weakest readiness dimension. Use the phased plan to identify the next prerequisite.'
    ],
    aikillswitch: [
        'Choose the model and decision class. Enter drift, latency and fairness limits using the units shown for each threshold.',
        'Read each trigger with its response. Check who can stop the model, when they must respond and how service can resume.'
    ],
    adaptflywheel: [
        'Rate each capability in the sensing, deciding and executing groups. Use evidence from the same operating period.',
        'Compare the three gears and start with the weakest one. Improving a stronger gear leaves the limiting capability in place.'
    ],
    flywheel: [
        'Add four to six parts of one feedback loop, in order, then rate the links that connect them.',
        'Trace the loop from the weakest link. Check what evidence you could collect to verify that improving it strengthens the next step.'
    ],
    threephaseroadmap: [
        'Enter the investment share for each phase and give each bet a goal and a confidence rating.',
        'Review the balance of investment and confidence across phases. Identify the evidence needed before committing to the least certain bet.'
    ],
    'three-r': [
        'Add each role group and its headcount. Rate the human skills and enter automation exposure on the displayed scale.',
        'Inspect the proposed route for each role group. Discuss the underlying skill and exposure assumptions with the people doing the work.'
    ],
    phygital: [
        'Describe one branch. Enter its floor area, staffing, monthly rent and typical daily footfall, then choose the proposed zones.',
        'Review the workforce changes alongside the proposed use of space. Verify the assumptions with local branch traffic and staffing patterns.'
    ],
    onyx: [
        'Enter daily volume in millions of dollars and settlement time in days. A funding rate of 50 basis points means 0.5% per year.',
        'Volume multiplied by settlement days estimates trapped capital. Applying the annual funding rate estimates the cost of carrying it.'
    ]
};
