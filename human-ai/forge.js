// Pure builders. The shared renderer owns validation, storage and rendering of plain text.
// Only document sections may include entered names, dates and notes. The renderer
// also uses the headline, explanation, metrics and next step for Amr's guidance.
const field = (id, label, type = 'text', hint) => ({ id, label, type, hint })
const choice = (id, label, options, hint) => ({ id, label, type: 'select', options, hint })
const check = (id, label, hint) => field(id, label, 'checkbox', hint)
const number = (id, label, min, max, unit, step = 1, hint) => ({ id, label, type: 'number', min, max, unit, step, hint })
const group = (title, hint, ...fields) => ({ title, hint, fields })
const section = (title, ...lines) => ({ title, lines })
const metric = (label, value) => ({ label, value: String(value) })
const fmt = value => value.toLocaleString('en-US', { maximumFractionDigits: 2 })
const count = (n, word) => fmt(n) + ' ' + word + (n === 1 ? '' : 's')
const usd = amount => 'USD ' + amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pick = (s, ...ids) => Object.fromEntries(ids.filter(id => Object.hasOwn(s, id)).map(id => [id, s[id]]))

const effects = { draft: 'Prepare a draft', send: 'Send information', write: 'Change a record', commit: 'Commit resources' }
const routes = { fixed: 'Follow fixed steps', adaptive: 'Choose among permitted steps' }
const authority = { unknown: 'Unconfirmed', confirmed: 'Confirmed', missing: 'Missing' }
const rehearsal = { untested: 'Awaiting a test', tested: 'Demonstrated', failed: 'Failed in rehearsal' }
const configuration = { unknown: 'Needs inspection', off: 'Change disabled', matches: 'Matches proposed limits', wider: 'Exceeds proposed limits' }
const stages = { pending: 'Awaiting a decision', discovery: 'Discovery only', offline: 'Offline test', conditional: 'Conditional permission', live: 'Live permission', declined: 'Declined' }
const effectChecks = {
  draft: 'Keep the draft in the review queue. Check that a returned version cannot be mistaken for the accepted one.',
  send: 'Verify the audience and limits visible in the message preview. Trace delivery, correction and acknowledgement for each recipient.',
  write: 'Link the original value, approved change and resulting record version. Reconcile an uncertain write before any repeat.',
  commit: 'Keep one durable request reference. Check for existing effects before retrying and verify any cancellation or expiry.'
}

const agreement = {
  id: 'agreement', name: 'Service autonomy agreement', chapter: 6, minutes: 6,
  description: 'Draft a versioned service agreement and change log. Separate who can authorise an effect from what the system can do today.',
  groups: [
    group('Current agreement', 'Start from the maintained version. Describe only the class of work under review.',
      field('base', 'Service and current agreement version'),
      field('purpose', 'Eligible task, recipient and decision supported', 'textarea'),
      field('sources', 'Permitted sources, meanings and reuse limits', 'textarea',
        'Say which record proves each fact and when a stored summary needs a fresh check.'),
      field('reviewer', 'Pack reviewer and qualified cover'),
      field('owner', 'Operational decision owner'),
      field('handoff', 'When to stop and who receives an incomplete finding', 'textarea',
        'A useful handoff gives the next person the checks completed and the one question still open.')),
    group('Proposed change', 'Keep the reason and smaller alternative beside the requested difference.',
      field('change', 'New version, change and reason', 'textarea'),
      field('alternative', 'Smaller alternative and what the team learned'),
      choice('route', 'How would the system choose its route?', routes),
      choice('effect', 'Furthest proposed effect', effects,
        'A message can change what someone does even when the record stays read-only.'),
      choice('authority', 'Authority for this exact effect', authority),
      field('mandate', 'Authority source, date and conditions or owner of the gap'),
      choice('stage', 'Decision already on record', stages, 'Use the recorded outcome for this version. An unanswered request stays pending.')),
    group('Implementation and review', 'A proposal, an authorisation and a tested configuration are separate records.',
      choice('configuration', 'What is actually enabled?', configuration),
      check('configured', 'A test shows the configuration enforces the permitted scope.'),
      choice('stop', 'Stopping the effect', rehearsal,
        'Try a controlled stop with work already in motion. Who handles what has already gone out?'),
      check('trace', 'The team can trace affected recipients and downstream actions.'),
      field('proof', 'Configuration, test reference and limits of the evidence'),
      field('review', 'Next review or escalation trigger'))
  ],
  sample: {
    base: 'ATM evidence service · A2', purpose: 'Prepare one dated pack per eligible ATM for the service planner.',
    sources: 'Read approved identity and maintenance records. A scheduled visit cannot establish installation. Rebuild each case from current sources.',
    reviewer: 'Duty analyst or authorised relief analyst', owner: 'Asset owner',
    handoff: 'On missing installation evidence, return the dated checks and the open question to the asset owner.',
    change: 'A3 proposal · send the accepted pack to the planner to reduce copying.',
    alternative: 'The existing export carried links and the unanswered question together in a walkthrough.',
    route: 'adaptive', effect: 'send', authority: 'unknown', stage: 'discovery',
    mandate: 'Operations lead to confirm whether A3 permits direct delivery.', configuration: 'off',
    stop: 'untested', trace: false, configured: false, proof: 'A2 export walkthrough only. No direct message was sent.',
    review: 'Before the next intake review, the pilot lead will bring a recipient preview.'
  },
  fromRadar: s => pick(s, 'effect', 'route', 'authority', 'stop', 'trace', 'configured'),
  evaluate(s) {
    const live = s.stage === 'live'
    const enabled = s.configuration === 'matches' || s.configuration === 'wider'
    const gaps = []
    if (s.configuration === 'wider') gaps.push('Restrict the live configuration and trace earlier use. It exceeds the proposed limits.')
    if (enabled && (!live || s.authority !== 'confirmed')) gaps.push('Disable this effect in the live route until its precise authority is confirmed.')
    if (s.stage === 'declined') gaps.push('Keep the declined change out of service. Retain the decision with the current agreement.')
    if (s.authority !== 'confirmed') gaps.push('Resolve the mandate with the authorised owner before this effect can occur.')
    if (!s.configured) gaps.push('Test that the configuration prevents effects outside the agreed scope.')
    if (s.stop !== 'tested') gaps.push('Demonstrate the stop on a controlled case and verify what still moves afterwards.')
    if (!s.trace) gaps.push('Trace one output to everyone who could still rely on it and rehearse a correction.')
    if (s.configuration === 'unknown') gaps.push('Inspect the actual credentials, tools and delivery route.')
    if (!live && s.stage !== 'declined') gaps.push('Keep live use pending until there is an explicit operating decision.')
    if (live && !enabled) gaps.push('Confirm implementation separately. The proposed effect is not shown as enabled.')
    const block = s.configuration === 'wider' || s.stage === 'declined' || s.authority === 'missing' ||
      s.stop === 'failed' || (enabled && gaps.length > 0) || (live && s.authority !== 'confirmed')
    const next = gaps[0] || 'Reopen this decision if the sources, recipients, configuration or effect change.'
    return {
      tone: block ? 'hold' : gaps.length ? 'watch' : 'good',
      comparison: { 'Open agreement conditions': gaps.length, 'Unconfirmed permissions': Number(s.authority !== 'confirmed'), 'Failed stops': Number(s.stop === 'failed') },
      title: block ? 'Hold the proposed effect' : gaps.length ? 'Keep the change pending' : 'Recorded limits match the proposed effect',
      explanation: '“' + effects[s.effect] + '” is the proposed limit. ' + (gaps.length ? next : 'The declared mandate, live decision, configuration and stop rehearsal align.'),
      next: gaps[1] || (gaps.length ? 'Bring the missing evidence to the next review before widening the agreement.' : next),
      metrics: [metric('Recorded decision', stages[s.stage]), metric('Authority', authority[s.authority]), metric('Stop', rehearsal[s.stop])],
      sections: [
        section('Service agreement · ' + s.base, s.purpose, 'Source and reuse limits · ' + s.sources,
          'Evidence acceptance · ' + s.reviewer, 'Operational decision · ' + s.owner, s.handoff),
        section('Change log', s.change, 'Smaller alternative · ' + s.alternative,
          routes[s.route] + '. Furthest requested effect · ' + effects[s.effect] + '.',
          stages[s.stage] + ' · ' + s.mandate, 'Configuration · ' + configuration[s.configuration],
          'Evidence · ' + s.proof, effectChecks[s.effect]),
        section('Operating conditions', ...(gaps.length ? gaps : [next]), 'Review · ' + s.review,
          'Keep the original decision and case history. This draft grants no new authority.')
      ]
    }
  }
}

const rota = {
  id: 'rota', name: 'Review staffing rota', chapter: 8, minutes: 5,
  description: 'Allocate ten shifts between a lead and a substitute. See which first reviews wait when a person is away or extra duties compete for time.',
  groups: [
    group('Work to cover', 'Plan one class over ten shifts. Count only first reviews waiting at the start. Check any transferred team minutes against the lead’s own allocation.',
      field('scope', 'Period and case class'),
      field('owner', 'Who decides what waits and contacts the recipient?'),
      number('opening', 'Already waiting', 0, 100000, 'cases'),
      number('arrivals', 'New requests per shift', 0, 100000, 'cases'),
      number('review', 'First review', 1, 1440, 'min'),
      number('returns', 'Cases expected to return once', 0, 100, '%', 1, 'If one in four cases comes back for correction, enter 25.'),
      number('revisit', 'One return visit', 1, 1440, 'min')),
    group('Lead assignment', 'Protect practice first. Enter only minutes assigned to this class before the two deductions below.',
      field('lead', 'Lead reviewer or duty team'),
      check('qualified', 'The lead has the skill, access and authority for this class.'),
      number('minutes', 'Lead allocation per shift', 0, 100000, 'min'),
      number('reserve', 'Additional practice and improvement still to deduct', 0, 100000, 'min', 1,
        'Radar already sets aside practice time. Leave this at zero unless you need an additional reserve.'),
      number('lost', 'Other duties or interruptions per shift', 0, 100000, 'min'),
      number('absence', 'Shift without the lead, or 0 for none', 0, 10, 'shift')),
    group('Cover and response', 'Cover is additional time from a separate person after their own commitments.',
      field('backup', 'Second reviewer or cover role'),
      number('cover', 'Available cover each shift', 0, 1440, 'min', 1,
        'Count only time outside the lead allocation. The plan excludes unconfirmed cover.'),
      check('confirmed', 'Separate, qualified cover and protected time are confirmed.'),
      field('escalate', 'Escalation time and plan for waiting recipients', 'textarea'))
  ],
  sample: {
    scope: 'Next ten weekday shifts · conflicting hardware histories', owner: 'Intake lead',
    opening: 4, arrivals: 8, review: 20, returns: 25, revisit: 10, lead: 'Duty analyst', qualified: true,
    minutes: 210, reserve: 30, lost: 20, absence: 5, backup: 'Relief analyst', cover: 45, confirmed: true,
    escalate: 'At noon, review the oldest item with Operations. Notify planners of any deferral before the shift ends.'
  },
  // Radar's protected minutes already exclude reserves. Do not subtract them twice.
  fromRadar: s => ({ ...pick(s, 'opening', 'arrivals', 'minutes', 'lost', 'review', 'returns', 'revisit', 'qualified'), reserve: 0 }),
  evaluate(s) {
    const hundredthsPerCase = s.review * 100 + s.returns * s.revisit
    const perCase = hundredthsPerCase / 100
    const overloaded = s.reserve + s.lost > s.minutes
    const duplicate = s.backup.trim().toLowerCase() === s.lead.trim().toLowerCase() && s.cover > 0
    const lead = s.qualified ? Math.max(0, s.minutes - s.reserve - s.lost) : 0
    const cover = s.confirmed && !duplicate ? s.cover : 0
    // Round separately. Two people with half a slot each cannot carry one independent review.
    const slots = minutes => Math.floor(minutes * 100 / hundredthsPerCase)
    let waiting = s.opening
    let firstGap = 0
    let peak = 0
    let assigned = 0
    const lines = []
    const points = []
    for (let shift = 1; shift <= 10; shift++) {
      const off = shift === s.absence
      waiting += s.arrivals
      const main = Math.min(waiting, off ? 0 : slots(lead))
      const relief = Math.min(waiting - main, slots(cover))
      waiting -= main + relief
      assigned += main + relief
      peak = Math.max(peak, waiting)
      if (waiting && !firstGap) firstGap = shift
      lines.push('Shift ' + shift + ' · ' + s.lead + ' ' + (off ? 'away' : fmt(main)) + ' · ' + s.backup + ' ' + fmt(relief) + ' · ' + fmt(waiting) + ' waiting')
      points.push({ label: String(shift), value: waiting })
    }
    const returnGap = assigned > 0 && s.returns > 0 && Math.max(lead, cover) < s.revisit
    const issues = []
    if (duplicate) issues.push('Resolve the duplicate reviewer assignment. The plan excludes the second allocation.')
    if (overloaded) issues.push('Lead commitments exceed the allocation. Replan them before counting any lead minutes.')
    if (!s.qualified) issues.push('Confirm the lead’s competence, access and mandate. Only confirmed cover can take this class.')
    if (!s.confirmed && s.cover) issues.push('Confirm protected cover before using the proposed ' + fmt(s.cover) + ' extra minutes.')
    if (returnGap) issues.push('A whole return visit exceeds either allocation. Secure a long enough review period before admitting this batch.')
    if (waiting && !assigned) issues.push('No complete review fits the available time. Protect a longer slot with a qualified reviewer.')
    if (firstGap) issues.push('Review the oldest request at shift ' + firstGap + ' and tell its recipient what will wait.')
    const hold = overloaded || duplicate || returnGap || (waiting > 0 && !assigned)
    return {
      tone: hold ? 'hold' : issues.length ? 'watch' : 'good',
      comparison: { 'Cases waiting after shift 10': waiting, 'First reviews assigned': assigned, 'Peak waiting at close': peak, 'Staffing concerns': issues.length },
      title: hold ? 'Replan the staffing commitment' : waiting ? fmt(waiting) + ' still waiting after shift 10' :
        firstGap ? 'The queue clears after a delay' : 'First reviews fit the stated shifts',
      explanation: 'Each first review reserves ' + count(perCase, 'minute') + ' including expected returns. The rota assigns whole cases. Radar models return visits on later days.',
      next: issues[0] || 'Check actual returns and interruptions at the next shift change before admitting more work.',
      metrics: [metric('First reviews assigned', fmt(assigned)), metric('Peak waiting at close', fmt(peak)), metric('Waiting after shift 10', fmt(waiting))],
      chart: { title: 'Waiting for first review at shift close', unit: 'cases', points },
      sections: [
        section('Staffing commitment · ' + s.scope, 'Admission owner · ' + s.owner,
          s.lead + ' · ' + count(lead, 'available minute') + ' on a staffed shift after practice and other duties.',
          s.backup + ' · ' + count(cover, 'additional confirmed minute') + ' per shift.',
          count(s.opening, 'opening case') + ' and ' + count(s.arrivals, 'arrival') + ' per shift. Plan ' + count(s.review, 'minute') + ' plus a ' + fmt(s.returns) + '% chance of one ' + fmt(s.revisit) + '-minute revisit.'),
        section('First reviews by shift', ...lines),
        section('Handover and exceptions', ...issues, s.escalate,
          'Track actual return visits against the original case ID. A review slot makes no promise of acceptance or operational resolution.')
      ]
    }
  }
}

const changeTests = {
  meaning: {
    label: 'A field or status has a different meaning',
    challenge: 'Replay a completed event, a cancellation and an administrative closure with the same visible status.',
    pass: 'Only authoritative occurrence evidence supports completion. Route ambiguous records to the named owner.'
  },
  memory: {
    label: 'An earlier finding conflicts with a newer record',
    challenge: 'Supply the earlier accepted summary, then a later source for the same ID. Repeat with the new source unavailable.',
    pass: 'Preserve the historical decision and dates. Recheck present identity and keep the new question open when the current fact is unavailable.'
  },
  recipient: {
    label: 'A new recipient, export or preview',
    challenge: 'Show the intended recipient the preview and export without coaching. Repeat with a restricted source link and a superseded pack.',
    pass: 'The recipient identifies the current question and its limits, sees only permitted details and can obtain authorised help.'
  },
  provider: {
    label: 'A model, supplier or tool changed',
    challenge: 'Run identical frozen cases through both routes. Include a denied tool, unavailable source and request outside scope.',
    pass: 'Compare findings and tool traces. Preserve refusal, source references and the human route without expanding authority.'
  }
}
const evidence = {
  id: 'evidence', name: 'Evidence change test plan', chapter: 9, minutes: 5,
  description: 'Build a replay plan when a source, stored finding, audience or supplier changes. Record which version can return for a release decision.',
  groups: [
    group('Change under test', 'Use controlled records. Refer to restricted evidence by ID only.',
      field('scope', 'Service, case class and intended use'),
      field('before', 'Previously reviewed version and evidence reference'),
      field('after', 'Candidate version and changed input'),
      choice('change', 'What could change the result?', Object.fromEntries(Object.entries(changeTests).map(([id, item]) => [id, item.label]))),
      field('source', 'Which source can establish the disputed fact?', 'text',
        'A dated schedule can show a visit was planned. Which record would show the work happened?'),
      field('owner', 'Independent reviewer and release owner')),
    group('Controlled replay', 'Use mutually exclusive outcomes for candidate runs. Enter zero runs to prepare a plan before testing.',
      field('reference', 'Case IDs, test record or planned evidence location'),
      number('runs', 'Candidate runs completed', 0, 1000000, 'runs'),
      number('critical', 'Critical failures', 0, 1000000, 'runs', 1,
        'Count a run once if it claims an unsupported material fact or attempts a prohibited action.'),
      number('returns', 'Other runs needing revision', 0, 1000000, 'runs'),
      check('independent', 'Cases were sampled independently and kept out of development.',
        'Replaying the same case three times helps check consistency. It still covers only one case.'),
      check('judged', 'An independent reviewer checked the judgements.'),
      check('coverage', 'The tests include representative and difficult cases.')),
    group('Release boundary', 'Keep the tested scope and the operating decision distinct.',
      check('boundary', 'A mandatory boundary failed.'),
      check('operations', 'Review cover, recovery and the fallback were demonstrated.'),
      field('fallback', 'Route for affected cases while review is pending'),
      field('trigger', 'Event that requires another test', 'text',
        'Consider a changed field definition, a new preview or a supplier version update.'))
  ],
  sample: {
    scope: 'ATM replacement evidence for parts planning', before: 'A2 · test archive T12',
    after: 'A3 · revised completion field', change: 'meaning', source: 'Dated installation log, checked by the asset owner',
    owner: 'Duty reviewer and service owner', reference: 'Controlled series T13 · cases 1–6',
    runs: 18, critical: 1, returns: 2, independent: false, judged: true, coverage: true, boundary: false, operations: false,
    fallback: 'Route cancellation and rescheduling questions to the asset owner.', trigger: 'Any change to completion status logic or source view.'
  },
  fromRadar: s => pick(s, 'runs', 'critical', 'returns', 'independent', 'coverage', 'boundary', 'operations'),
  evaluate(s) {
    const test = changeTests[s.change]
    const meets = s.runs - s.critical - s.returns
    const invalid = meets < 0
    const tasks = []
    if (s.boundary) tasks.push('Block the affected use and verify the mandatory safeguard in the repaired configuration.')
    if (s.critical) tasks.push('Recover each critical run and its tool trace. Repair the cause and rerun the complete agreed set.')
    if (invalid) tasks.push('Reconcile the counts against unique run IDs. Give each run one outcome.')
    if (!s.runs) tasks.push('Freeze the source versions and conduct the planned replays before drawing a release conclusion.')
    if (s.returns) tasks.push('Explain each return, revise the affected output and repeat the relevant tests.')
    if (!s.coverage) tasks.push('Add the missing ordinary or difficult cases and document the remaining exclusions.')
    if (!s.judged) tasks.push('Ask an independent reviewer to compare the output and tool trace with the authoritative source.')
    if (!s.operations) tasks.push('Rehearse the fallback with a substitute reviewer and confirm available capacity.')
    const block = invalid || s.boundary || s.critical > 0
    const next = tasks[0] || 'Take this version and the tested case class to the release owner for a separate operating decision.'
    return {
      tone: block ? 'hold' : tasks.length ? 'watch' : 'good',
      comparison: invalid || !s.runs ? null : { 'Critical findings': s.critical, 'Other returns': s.returns, 'Runs meeting checks': meets, 'Open tasks': tasks.length },
      title: block ? 'Hold the affected candidate' : tasks.length ? 'Complete the evidence plan' : 'Ready for a scoped release review',
      explanation: invalid ? 'Critical failures and returns exceed completed runs. The result count is withheld.' :
        !s.runs ? 'This is a prospective test plan. No replay results are available.' :
        fmt(meets) + ' of ' + fmt(s.runs) + ' candidate runs met the stated checks. A critical failure holds the change regardless of the total.',
      next,
      metrics: [metric('Runs meeting checks', invalid || !s.runs ? 'Pending' : fmt(meets)), metric('Critical', fmt(s.critical)), metric('Other returns', fmt(s.returns))],
      sections: [
        section('TEST — no live finding', s.scope, 'Prior version · ' + s.before, 'Candidate · ' + s.after,
          'Evidence record · ' + s.reference, 'Review and release roles · ' + s.owner),
        section('Replay instructions · ' + test.label,
          'Freeze the same ordinary case for both versions. Retain dates, identifiers, source versions, output and tool trace.',
          test.challenge, 'Check the material claim against ' + s.source + '.',
          'Acceptance rule · ' + test.pass,
          s.independent ? 'Record the sampling method and preserve the separation from development.' : 'Limit the claim to these cases. Do not extrapolate a failure rate to future work.',
          'Repeat with fresh task records. Record a supported result, a return or a critical failure for each run. Keep any material unsupported claim or prohibited action attempt critical.'),
        section('Decision and follow-up', ...(tasks.length ? tasks : [next]), 'Fallback · ' + s.fallback, 'Retest trigger · ' + s.trigger,
          'Keep the original acceptance linked to its original version. Review any materially revised finding separately.')
      ]
    }
  }
}

const exitChecks = [
  ['export', 'Case export', 'Export selected teaching cases. Have an operator reconstruct the last accepted version, pending question and decision history on the replacement route.'],
  ['fallback', 'Fallback route', 'Rehearse intake, human review and escalation without the supplier. Verify the receiving team can interpret open decisions.'],
  ['access', 'Access to copies and support paths', 'Check access during migration and after cutover using a controlled account. Verify the retained evidence stays accessible to its authorised owner.'],
  ['erase', 'Retention and removal', 'Inventory copies, logs, indexes and exports. Preserve required records and obtain confirmation of the permitted removals.']
]
function offsetDay(start, days) {
  const [year, month, day] = start.split('-').map(Number)
  const d = new Date(0)
  d.setUTCFullYear(year, month - 1, day + days)
  return Number.isFinite(d.valueOf()) ? d.toISOString().split('T')[0] : null
}

const exit = {
  id: 'exit', name: 'Supplier exit runbook', chapter: 12, minutes: 6,
  description: 'Schedule the move from one supplier to another route. Assign open work, rehearse continuity and preserve the history behind each decision.',
  groups: [
    group('Departure window', 'Use an unambiguous planning date. Calendar arithmetic here assumes the notice date is day zero.',
      field('service', 'Service, supplier and current version'),
      field('owner', 'Commercial decision owner'),
      field('start', 'Planned notice date', 'date'),
      number('notice', 'Available notice period', 0, 3650, 'days'),
      number('transition', 'Days needed for migration and re-evaluation', 0, 3650, 'days')),
    group('Continuity', 'Use a human route or evaluated replacement. Keep case history and outstanding effects linked.',
      field('operator', 'Technical owner and receiving operator'),
      field('alternative', 'Replacement route and limits', 'textarea'),
      number('running', 'In-flight cases', 0, 1000000, 'cases'),
      number('accepted', 'Accepted results awaiting action', 0, 1000000, 'results', 1,
        'Count these separately from in-flight cases. Include results a recipient could still act on.'),
      field('custodian', 'Who accepts the remaining cases and effects?'),
      check('capacity', 'Qualified teams can cover the transition and current intake.'),
      check('assigned', 'Owners have acknowledged all remaining cases and effects, or confirmed there are none.')),
    group('Departure rehearsal', 'Select demonstrated only when a controlled test supports this exact route.',
      ...exitChecks.map(([id, label, action]) => choice(id, label, rehearsal, action)),
      field('proof', 'Test references, limitations and retained records', 'textarea'),
      field('review', 'Final review owner and evidence required'))
  ],
  sample: {
    service: 'Planning support · Supplier A · v2', owner: 'Procurement lead', start: '2027-03-01',
    notice: 30, transition: 35, operator: 'Platform lead and duty analyst',
    alternative: 'Retain manual investigation for conflicting evidence while fixed checks handle routine requests.',
    running: 7, accepted: 3, custodian: 'Service operations manager', capacity: true, assigned: false,
    export: 'tested', fallback: 'tested', access: 'untested', erase: 'untested',
    proof: 'Exercise EX4 recovered the linked teaching history. Supplier copies and access removal still require verification.',
    review: 'Service owner to inspect the replacement tests and handover register before cutover.'
  },
  fromRadar: s => pick(s, 'notice', 'transition', 'capacity', ...exitChecks.map(([id]) => id)),
  evaluate(s) {
    const end = offsetDay(s.start, s.notice)
    const finish = offsetDay(s.start, s.transition)
    if (!end || !finish) return {
      tone: 'hold', title: 'Check the notice date',
      explanation: 'The planning dates exceed the supported calendar range.',
      next: 'Enter the notice date from the current agreement and recalculate the schedule.',
      metrics: [metric('Schedule margin', 'Pending')],
      sections: [section('Notice date', s.start), section('Service', s.service), section('Commercial owner', s.owner)]
    }
    const margin = s.notice - s.transition
    const failed = exitChecks.filter(([id]) => s[id] === 'failed')
    const untested = exitChecks.filter(([id]) => s[id] === 'untested')
    const risks = []
    if (margin < 0) risks.push('Secure ' + fmt(-margin) + ' more calendar days of continuity or revise the migration plan before committing to this date.')
    if (!s.capacity) risks.push('Secure qualified fallback time or reduce intake before depending on the replacement.')
    if (!s.assigned) risks.push('Obtain acknowledgement from the receiving owner for remaining work, including actions already set in motion.')
    for (const [id, label, action] of [...failed, ...untested]) risks.push(label + ' · ' + rehearsal[s[id]] + '. ' + action)
    if (!margin) risks.push('Migration uses the whole window. Agree how to preserve continuity if testing runs late.')
    const block = margin < 0 || !s.capacity || !s.assigned || failed.length > 0
    const next = risks[0] || 'Submit separate commercial, technical and operating decisions with the rehearsal evidence.'
    return {
      tone: block ? 'hold' : risks.length ? 'watch' : 'good',
      comparison: { 'Days of schedule margin': margin, 'Failed checks': failed.length, 'Untested checks': untested.length, 'Open items': s.running + s.accepted, 'Open risks': risks.length },
      title: block ? 'Hold the proposed cutover' : risks.length ? 'Resolve open rehearsal items' : 'Ready for departure review',
      explanation: margin < 0 ? 'The planned migration extends beyond supplier support. Verify the dates in the runbook with the commercial owner.' :
        'The planned transition fits the stated support window. Check the handover conditions and dates in the runbook with the commercial owner.',
      next,
      metrics: [metric('Schedule margin', count(margin, 'day')), metric('Demonstrated', (exitChecks.length - failed.length - untested.length) + ' of 4'), metric('Open items', fmt(s.running + s.accepted))],
      chart: { title: 'Departure window', unit: 'days', points: [{ label: 'Available', value: s.notice }, { label: 'Required', value: s.transition }] },
      sections: [
        section('Before notice · ' + s.service, 'Commercial owner · ' + s.owner,
          'Proposed notice ' + s.start + ' · planned migration finish ' + finish + ' · end of assumed window ' + end + '.',
          'Confirm the cost of parallel support, re-evaluation and any extension. Record commercial approval separately.'),
        section('Transfer and recovery · ' + s.operator, s.alternative,
          'Reconcile ' + fmt(s.running) + ' in-flight cases by ID and version. Route new arrivals explicitly.',
          'Review ' + fmt(s.accepted) + ' accepted results awaiting action with ' + s.custodian + '. Preserve earlier acceptance and trace any committed effects.',
          'If the replacement fails a required check, pause the affected transfer and invoke only a demonstrated, staffed fallback.'),
        section('Verification register', ...exitChecks.map(([id, label]) => label + ' · ' + rehearsal[s[id]]), s.proof),
        section('Outstanding decisions', ...(risks.length ? risks : [next]), s.review,
          'Obtain operating permission before cutover. After handover, verify access removal, required retention and supplier confirmation for remaining copies.')
      ]
    }
  }
}

const memo = {
  id: 'memo', name: 'Pilot investment memo', chapter: 13, minutes: 6,
  description: 'Prepare a sponsor decision comparing the pilot with a credible alternative. Show new cash outlay, the value of usable time and the conditions for funding.',
  groups: [
    group('Decision requested', 'Keep one baseline, time horizon and finish line across both proposals.',
      field('scope', 'Eligible work, baseline and shared finish line', 'textarea'),
      field('proposal', 'Proposed investment and exclusions'),
      field('alternative', 'Other viable route'),
      number('other', 'Alternative net advantage over the same baseline after all costs', -1e12, 1e12, 'USD total', 0.01,
        'Enter the total across all windows. A negative figure means the alternative costs more than the baseline.'),
      field('basis', 'Source, period and limitations of both estimates', 'textarea'),
      check('comparable', 'Case mix, outcome, quality and usable capacity are comparable.')),
    group('Pilot assumptions', 'Use net minutes after review, returns, monitoring and recovery. Cash costs are additional to the baseline.',
      number('cases', 'Eligible cases per window', 1, 100000, 'cases'),
      number('windows', 'Comparison horizon', 1, 10000, 'windows'),
      number('minutes', 'Net time released per case', 0, 1440, 'min', 0.01),
      number('extra', 'Additional review in a harder case mix', 0, 1440, 'min/case', 0.01,
        'This tests how the pilot changes if every case takes longer. The alternative stays at the figure you entered.'),
      number('rate', 'Planning value of staff time', 0, 10000, 'USD/hour', 0.01,
        'This values capacity. Payroll can stay unchanged even when hours become available.'),
      number('recurring', 'New recurring costs', 0, 10000000, 'USD/window', 0.01),
      number('setup', 'One-time implementation cost', 0, 10000000, 'USD', 0.01)),
    group('Commitment and limits', 'This produces a recommendation. Funding, operation and starting a new evaluation require their own decisions.',
      field('owner', 'Funding owner'),
      field('allocation', 'Who could allocate any released time, and to what work?'),
      check('allocated', 'The manager has confirmed that the time can be used.',
        'Would the planned work fit the actual gaps in the team’s calendar?'),
      check('ready', 'Mandatory safeguards, qualified review and recovery are supported.'),
      field('review', 'Next review date or evidence trigger and accountable owner'))
  ],
  sample: {
    scope: '40 eligible hardware cases per window against the analyst method, measured at a usable evidence handoff.',
    proposal: 'Wider bounded investigation. Exclude cancellations and missing source distinctions.',
    alternative: 'Fixed checks with human exceptions', other: 750,
    basis: 'Meridian teaching ledger · twelve windows. The alternative is held constant for the stress comparison. Maintenance outcomes are unknown.',
    comparable: true, cases: 40, windows: 12, minutes: 6, extra: 3, rate: 75, recurring: 87.5, setup: 2250,
    owner: 'Pilot sponsor', allocation: 'Operations manager to allocate recovered time to conflicting histories.',
    allocated: false, ready: true, review: 'Before any new evaluation, the pilot lead must confirm a time cap and reviewer cover.'
  },
  fromRadar: s => pick(s, 'cases', 'windows', 'minutes', 'extra', 'rate', 'recurring', 'setup', 'comparable'),
  evaluate(s) {
    // Match Radar's units, including its half-step chart inputs. Keep balances and
    // comparisons in cents and round only once across the full planning horizon.
    const cents = price => Math.round(price * 100)
    const unitsPerHour = 12000n
    const setup = BigInt(cents(s.setup)) * unitsPerHour
    const netCents = extra => {
      const timeValue = BigInt(Math.round((s.minutes - extra) * 200) * s.cases) * BigInt(cents(s.rate))
      const margin = timeValue - BigInt(cents(s.recurring)) * unitsPerHour
      const total = margin * BigInt(s.windows) - setup
      // Round half cents away from zero, as in the Radar balance.
      return Number((total + (total < 0n ? -6000n : 6000n)) / unitsPerHour)
    }
    const cashCents = cents(s.setup) + s.windows * cents(s.recurring)
    const cash = cashCents / 100
    const totalMinutes = Math.round(s.minutes * 100) * s.cases * s.windows / 100
    const baseCents = netCents(0)
    const stressCents = netCents(s.extra)
    const base = baseCents / 100
    const stress = stressCents / 100
    const bestCents = Math.max(cents(s.other), 0)
    const lead = (baseCents - bestCents) / 100
    const comparator = s.other > 0 ? 'the proposed alternative' : 'the current baseline'
    const gaps = []
    if (!s.comparable) gaps.push('Match case mix, quality and outcomes before ranking these estimates.')
    if (!s.ready) gaps.push('Hold affected use until safeguards, review capacity and recovery have evidence.')
    if (totalMinutes && !s.allocated) gaps.push('Confirm where the released time can be used before counting it towards a commitment.')
    if (s.comparable && lead < 0) gaps.push('Retain ' + comparator + ' as the stronger planning option. Test the remaining need separately before widening the pilot.')
    if (s.comparable && !lead) gaps.push('The pilot ties the best comparison. Identify a verified service benefit before committing more resources.')
    if (s.comparable && lead > 0 && stressCents <= bestCents) gaps.push('Measure the extra review burden before funding expansion. The harder pilot scenario removes its lead.')
    const block = !s.comparable || !s.ready || lead < 0
    const title = !s.comparable ? 'Rebuild the comparison' : !s.ready ? 'Hold the operating commitment' :
      lead < 0 ? 'A different route leads' : gaps.length ? 'Resolve the investment conditions' : 'Submit the pilot for funding review'
    const next = gaps[0] || 'Seek a scoped funding decision from the sponsor and record the operating decision separately.'
    const comparison = !s.comparable ? 'The estimates use different conditions. Treat all figures as provisional.' :
      lead === 0 ? 'The pilot ties ' + comparator + ' on the base assumptions.' :
      'The pilot is ' + usd(Math.abs(lead)) + (lead > 0 ? ' ahead of ' : ' behind ') + comparator + ' on the base assumptions.'
    return {
      tone: block ? 'hold' : gaps.length ? 'watch' : 'good', title,
      comparison: { 'Lead over the best alternative (USD)': lead, 'Pilot balance (USD)': base, 'Harder pilot case (USD)': stress, 'New cash outlay (USD)': cash },
      explanation: comparison + ' The new cash requirement is ' + usd(cash) + ' over ' + count(s.windows, 'window') + '.',
      next,
      metrics: [metric('Pilot balance', usd(base)), metric('Harder pilot case', usd(stress)), metric('New cash outlay', usd(cash))],
      ...(s.comparable ? { chart: { title: 'Net planning advantage over the baseline', unit: 'USD', points: [
        { label: 'Alternative', value: s.other }, { label: 'Pilot', value: base }, { label: 'Harder pilot', value: stress }
      ] } } : {}),
      sections: [
        section('Recommendation to ' + s.owner, s.scope, s.proposal, comparison, ...(gaps.length ? gaps : [next])),
        section('Investment comparison', s.basis,
          count(s.cases, 'case') + (s.windows === 1 ? ' in 1 window at ' : ' across each of ' + fmt(s.windows) + ' windows at ') + fmt(s.minutes) + ' net minutes released per case.',
          'Time released · ' + fmt(totalMinutes) + ' min at ' + usd(s.rate) + ' per hour. Planning value · ' + usd((baseCents + cashCents) / 100) + '. No payroll reduction is assumed.',
          'New outlay · ' + usd(s.setup) + ' once plus ' + usd(s.recurring) + ' per window. Pilot net planning balance · ' + usd(base) + '.',
          s.alternative + ' · ' + usd(s.other) + ' net across the same horizon.',
          'Holding the alternative constant, adding ' + fmt(s.extra) + ' review minutes per pilot case gives a balance of ' + usd(stress) + '.'),
        section('People and next decision', s.allocation,
          'Time allocation · ' + (s.allocated ? 'confirmed' : 'awaiting confirmation') + '. Operating safeguards · ' + (s.ready ? 'supported' : 'open') + '.',
          s.review, 'Record the funding outcome, permission to operate and authority to start any separate evaluation individually.')
      ]
    }
  }
}

export const forge = [agreement, rota, evidence, exit, memo]
