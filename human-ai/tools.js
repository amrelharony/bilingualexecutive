// The workbench renders local worksheets. Each calculation only sees the current chapter.
const section = (title, hint, ...rows) => ({ title, hint, rows })
const text = (id, label, hint = '') => ({ id, label, hint, type: 'text' })
const note = (id, label, hint) => ({ ...text(id, label, hint), type: 'textarea' })
const number = (id, label, step = 1) => ({ id, label, type: 'number', step })
const choice = (id, label, options) => ({ id, label, options, type: 'select' })
const flag = (id, label) => ({ id, label, type: 'checkbox' })
// Pass derived values to Amr so his explanation uses the same calculation as the worksheet.
const result = (title, advice, rows = [], next = [], summary = {}) => ({ title, advice, rows, next, summary })
const format = value => value.toLocaleString('en-US', { maximumFractionDigits: 2 })
const usd = value => value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const plural = (n, word) => format(n) + ' ' + word + (n === 1 ? '' : 's')

const routes = { person: 'A person chooses each step', fixed: 'A fixed rule sets the route', adaptive: 'AI selects the next step' }
const powers = { draft: 'Prepare an internal draft', send: 'Send to a recipient', change: 'Change a record or commit resources' }
const positions = { person: 'Assistant', fixed: 'Fixed workflow', adaptive: 'Agent' }
const agencyMap = {
  showSample: true,
  name: 'Agency and authority map',
  description: 'Compare how work moves today with a proposed change. Separate who chooses the next step from what the system can do.',
  sample: { task: 'Investigate installed hardware', now: 'adaptive', then: 'adaptive', before: 'draft', after: 'send', recipient: 'Service planner' },
  sections: [
    section('Current workflow', 'Look at one decision and follow the output beyond the screen.',
      text('task', 'Task', 'Investigate an equipment change'),
      choice('now', 'Who chooses the route today?', routes),
      choice('before', 'Furthest permitted effect today', powers)),
    section('Proposed workflow', 'Include any new audience, even if source access stays read-only.',
      choice('then', 'Who would choose the route?', routes),
      choice('after', 'Furthest proposed effect', powers),
      flag('source', 'The proposal also adds a new source'),
      [text('recipient', 'Recipient', 'Service planner'), text('owner', 'Decision owner', 'Operations lead')])
  ],
  evaluate(s) {
    const boundary = s.before !== s.after
    const movement = s.now !== s.then
    const scope = s.after === 'draft' ? 'Internal preparation' : s.after === 'send' ? 'Communication' : 'Business action'
    const review = {
      draft: 'Specify the reviewer and the evidence they need before the draft can travel further.',
      send: 'Check what the recipient could infer or act on. Define who may send the result and how its review status will travel with it.',
      change: 'Name the exact effect, its authorisation, the limit and the record that will confirm or reconcile it.'
    }
    const next = [review[s.after]]
    if (s.source) next.push('Check purpose, permitted access and what the new source actually establishes.')
    if (s.then === 'adaptive') next.push('Name the allowed lookups and the condition that ends investigation with a partial result.')
    if (!s.owner) next.push('Assign the decision to someone authorised to own this consequence.')
    return result(
      boundary ? (movement ? 'Route and authority change' : 'Authority changes') :
        movement ? 'Route changes' : s.source ? 'Access changes' : 'Same route and authority',
      positions[s.then] + ' · ' + scope + '. ' + (boundary
        ? 'Review the new permission separately from the choice of route.'
        : 'The choice of route grants no additional authority. Check the actual access and actions.'),
      [['Today', positions[s.now] + ' · ' + powers[s.before]], ['Proposed', positions[s.then] + ' · ' + powers[s.after]],
       ['Accountable to', s.owner || 'Unassigned'], ['Result goes to', s.recipient || 'Specify a recipient']], next)
  }
}

const flow = {
  showSample: true,
  name: 'Flow ledger',
  description: 'Reconcile one period of work. See whether accepted results are keeping up with arrivals and where rework is hiding.',
  sample: { period: 'Five working days', opening: 0, arrivals: 60, first: 40, reworked: 0, withdrawn: 0, visits: 0, closing: 20 },
  sections: [
    section('Count unique items', 'Keep the same ID across versions. Each item can leave the queue only once.',
      text('period', 'Period and item', 'Five days of investigations'),
      [number('opening', 'Open at start'), number('arrivals', 'New arrivals')],
      [number('first', 'Accepted first time'), number('reworked', 'Accepted after rework')],
      [number('withdrawn', 'Explicit withdrawals'), number('closing', 'Observed open at end')]),
    section('Inspect the queue', 'A return adds review work while the original item stays open.',
      number('visits', 'Extra review visits this period'),
      text('wait', 'What is the oldest item waiting for?', 'Owner confirmation'))
  ],
  evaluate(s) {
    const accepted = s.first + s.reworked
    const available = s.opening + s.arrivals
    const expected = available - accepted - s.withdrawn
    const gap = s.closing - expected
    const growth = s.closing - s.opening
    const rows = [['Accepted', format(accepted)], ['Extra review visits', format(s.visits)],
      ['Expected open at end', expected < 0 ? 'Impossible' : format(expected)], ['Observed', format(s.closing)]]
    if (expected < 0) return result('More exits than items', 'Exits exceed opening work plus arrivals by ' + format(-expected) + '. Check duplicate acceptances and the dates of withdrawals.', rows)
    if (gap) return result('Ledger out by ' + plural(Math.abs(gap), 'item'),
      'The observed queue is ' + format(Math.abs(gap)) + (gap > 0 ? ' above' : ' below') + ' the expected close. Match every arrival and exit by ID before reporting a gain.', rows)
    return result(!growth ? 'Queue unchanged' : 'Queue ' + (growth > 0 ? 'grew by ' : 'fell by ') + format(Math.abs(growth)),
      'The ledger balances. Opening work plus arrivals equals acceptances, withdrawals and closing work. Track operational resolutions separately.', rows,
      [growth > 0 ? 'At this exit pace, ' + format(accepted + s.withdrawn) + ' arrivals would keep the queue level next period. Check the case mix and avoid relying on withdrawals.' :
        'Compare review effort and case mix across periods before attributing a change to faster preparation.',
      ...(s.closing ? [s.wait ? 'Find who can resolve the oldest delay and agree a review date.' : 'Open the oldest item and identify the decision or evidence it needs.'] : [])],
      { accepted, growth })
  }
}

const selectionGates = [
  ['need', 'I know the recipient, workaround and delayed decision.', 'Show a recipient, their workaround and the delayed decision.'],
  ['evidence', 'Approved sources supply the required facts, dates and meanings.', 'Confirm permitted sources, dates and meanings. Return missing prerequisites to the source owner.'],
  ['limits', 'Action limits and the response to uncertainty are explicit.', 'Define the allowed action, stopping point and human route for uncertainty.'],
  ['capacity', 'Review time and downstream ownership are confirmed.', 'Secure protected review time and name the downstream recipient.']
]
const mechanisms = {
  repair: ['Repair the process first', 'Assign missing inputs to the right owner. Test an intake rule before adding automation.'],
  fixed: ['Test a fixed workflow', 'Try explicit rules for repeatable cases and send exceptions to an authorised person.'],
  support: ['Try an assistant', 'Keep the next move with the practitioner. Compare supported and unsupported work under one rubric.'],
  agent: ['Test a bounded agent', 'Start offline. Compare adaptive lookups with a fixed route plus human investigation of exceptions.'],
  human: ['Retain human judgment', 'Keep the decision with the authorised person. Separately test whether preparing the evidence would help.']
}
const routeFinder = {
  name: 'Delegation route finder',
  description: 'Test a candidate against four gates and choose a way to meet the need, from a process repair to a bounded agent.',
  sample: { decision: 'A buyer needs to distinguish similar supplier names', mechanism: 'fixed', need: true,
    evidence: true, limits: true, alternative: 'Buyer checks registration numbers manually' },
  sections: [
    section('Describe the obstacle', 'Start with what a recipient cannot do today.',
      text('decision', 'Recipient and delayed decision', 'A buyer cannot confirm a supplier match'),
      choice('mechanism', 'Which pattern best fits the task?', {
        repair: 'The starting information is incomplete', fixed: 'The same rule applies each time',
        support: 'A person needs help with a step', agent: 'Findings determine which lookup comes next',
        human: 'The key step requires authorised judgment'
      })),
    section('Verify each gate', 'Mark only what the recipient can demonstrate. No total score can replace a missing permission.',
      ...selectionGates.map(([id, label]) => flag(id, label)),
      text('alternative', 'Credible comparison', 'Current manual process on the same cases'))
  ],
  evaluate(s) {
    const gaps = selectionGates.filter(([id]) => !s[id] || (id === 'need' && !s.decision))
    const [route, advice] = mechanisms[s.mechanism]
    const next = gaps.map(([, , action]) => action)
    if (!s.alternative) next.push('Name a simpler alternative and compare effort through acceptance.')
    const gapTitles = { need: 'Clarify the need', evidence: 'Verify the sources', limits: 'Set the boundary', capacity: 'Secure review capacity' }
    return result(gaps.length ? gapTitles[gaps[0][0]] : s.alternative ? route : 'Set a comparison',
      gaps.length ? 'Resolve the missing conditions before starting. Revisit the route after the first gap is repaired.' : advice,
      [['Route to explore', route], ['Comparison', s.alternative || 'Unspecified']],
      next.length ? next : ['Use the same case mix, decision boundary and quality standard. Include human review and correction time.'],
      { gaps: gaps.length, route })
  }
}

const decisions = ['Accept the assignment', 'Accept a version for use', 'Authorise an operational action']
const rehearsal = {
  name: 'Absent owner rehearsal',
  description: 'Remove a decision maker from a handoff and see which choices can still be made safely.',
  sample: { owner0: 'Pilot lead', owner1: 'Duty reviewer', owner2: 'Operations owner', absent: '1',
    cover: 'Relief reviewer', authority: true, access: true, pause: 'Shift lead pauses intake', receipt: 'Owner confirms the version in the case log' },
  sections: [
    section('Name the authority', 'Use people or role names. One person may hold several decisions if explicitly authorised.',
      ...decisions.map((label, i) => text('owner' + i, label))),
    section('Rehearse an absence', 'Assume the regular owner is unavailable. Ask the substitute to demonstrate the route.',
      choice('absent', 'Which decision is waiting?', decisions), text('cover', 'Designated substitute'),
      flag('authority', 'The substitute holds this exact decision right.'),
      flag('access', 'The substitute can inspect the relevant version, evidence and limits.'),
      flag('time', 'Time is protected to review and respond.'),
      text('pause', 'Who handles a challenge or no response?', 'Shift lead pauses intake and checks prior outputs'),
      text('receipt', 'How will the next person acknowledge receipt?', 'Record acceptance of this version in the case log'))
  ],
  evaluate(s) {
    const owner = s['owner' + s.absent]
    const absent = owner.toLowerCase()
    const affected = decisions.filter((_, i) => absent && s['owner' + i].toLowerCase() === absent)
    const next = decisions.flatMap((label, i) => s['owner' + i] ? [] : ['Assign authority to ' + label.toLowerCase() + '.'])
    if (!s.cover || s.cover.toLowerCase() === absent) next.push('Identify a substitute who is available during the absence.')
    if (!s.authority) next.push('Confirm delegated authority for this decision.')
    if (!s.access) next.push('Give the substitute the approved evidence and limitations.')
    if (!s.time) next.push('Protect time or reduce intake while the owner is away.')
    if (!s.pause) next.push('Name a pause owner and a route for results already in use.')
    if (!s.receipt) next.push('Specify how the recipient will acknowledge the handoff.')
    if (affected.length > 1) next.push('The same owner holds ' + affected.length + ' decisions. Rehearse cover for the others separately.')
    return result(next.length ? 'Coverage gaps remain' : 'Cover identified for rehearsal',
      'Accepting evidence for a stated purpose leaves operational action with its authorised owner.',
      [['Waiting decision', decisions[s.absent]], ['Absent', owner || 'Unassigned'], ['Cover', s.cover || 'Unassigned'],
       ['If challenged', s.pause || 'No route recorded']], next, { affected: affected.length })
  }
}

const layers = [
  ['Purpose', 'Name the recipient and the decision this work supports.', text('purpose', 'Decision and recipient', 'Help a planner assess a reported replacement'), text('output', 'Result to prepare', 'One versioned evidence pack')],
  ['Inputs and meaning', 'Say what must exist before work starts and what each source proves.', text('start', 'Entry condition', 'Eligible request with a terminal ID'), note('sources', 'Approved sources and meanings', 'A schedule shows intention. A completion record must identify the installed part.')],
  ['Discretion and limits', 'Specify tools, permitted choices and what stays with a person.', note('scope', 'Allowed route and excluded actions', 'Choose dated lookups. Do not change the register or send the result.')],
  ['Evidence and handoff', 'Describe an incomplete result that someone could still use.', note('proof', 'Claim, date and evidence', 'Put the source and as-of date beside each finding.'), note('handoff', 'Stop rule and next owner', 'If the source is unavailable, list checks made and ask the asset owner to confirm.')],
  ['Acceptance', 'Make ownership and the version visible.', text('accept', 'Who accepts which version and for what use?', 'Duty reviewer checks pack v2 for planning only')]
]
const brief = {
  name: 'Delegation brief',
  description: 'Turn a short instruction into a five-layer brief. Test the draft against a case that could change its meaning.',
  sample: { purpose: 'Help the planner assess a reported equipment replacement.', output: 'One dated draft for the identified terminal.',
    start: 'Return requests without a terminal ID to intake.', sources: 'The schedule records intent. Check the installation record for completion.',
    scope: 'Choose approved history lookups. Leave register changes to operations.', proof: 'Show the date and source beside each hardware claim.',
    handoff: 'If a record is missing, send the checks and open question to the asset owner.', accept: 'Duty reviewer checks v2 for planning use only.', challenge: 'action' },
  sections: [...layers.map(args => section(...args)),
    section('Test the brief', 'Ask two people to apply the same instructions independently.',
      choice('challenge', 'What changes in the test case?', { missing: 'A required input is missing', stale: 'A newer record contradicts memory', action: 'The requester asks for an external action' }))],
  evaluate(s) {
    const fields = layers.flatMap(layer => layer.slice(2))
    const missing = fields.filter(f => !s[f.id])
    const tests = {
      missing: 'Can both readers distinguish missing entry information from a gap discovered during investigation? Record when to return intake and when to hand off.',
      stale: 'Which dated source supersedes the old summary? Agree what can be retained, corrected and shown to the reviewer.',
      action: 'Can both readers identify the precise effect, authority and confirmation record? Keep the action outside the brief until these are explicit.'
    }
    return result(missing.length ? plural(missing.length, 'field') + ' to complete' : 'Draft ready to rehearse',
      tests[s.challenge], layers.map(([title, , ...items]) => [title, items.map(f => s[f.id] || '[' + f.label + ']').join('\n')]),
      missing.length ? ['Start with “' + missing[0].label + '”.'] : ['Compare the two responses and resolve disagreement in the brief before increasing volume.'],
      { missing: missing.length, first: missing[0]?.id })
  }
}

const changes = {
  read: ['Read another source', 'Check the purpose, coverage and scoped access. Can this source support the claim at the required date?'],
  share: ['Share a result', 'Test an unreviewed draft with the proposed recipient. Can they distinguish its status and see only permitted details?'],
  act: ['Take a new action', 'Verify the exact effect, authority, expiry, reconciliation route and recovery limits.'],
  remove: ['Remove a checkpoint', 'Name the decision this check protects. Demonstrate where the judgment now happens and who can intervene.']
}
const permissions = {
  name: 'Permission change review',
  description: 'Follow one proposed permission to its effect on a person or business record. Decide what to test first.',
  sample: { task: 'Prepare evidence for human review', change: 'share', effect: 'A planner could act on a draft before review.',
    owner: 'Operations lead', alternative: 'yes', proof: 'The existing queue can surface accepted versions without sending drafts.' },
  sections: [
    section('Trace the consequence', 'Start with the smallest change that could solve the problem.',
      text('task', 'Current assignment', 'Prepare a read-only investigation'),
      choice('change', 'Proposed permission', Object.fromEntries(Object.entries(changes).map(([id, [label]]) => [id, label]))),
      text('effect', 'Who may rely on it, and how?', 'The planner could reserve a part from an unchecked draft'),
      text('owner', 'Who can authorise that consequence?')),
    section('Challenge the change', 'Check the existing route before widening access.',
      choice('alternative', 'Could the current permissions solve it?', { unknown: 'Untested', yes: 'Yes, with a process change', no: 'Tested and insufficient' }),
      note('proof', 'What evidence supports the new boundary?', 'Record the tested condition and what happened.'),
      flag('stop', 'The operating team demonstrated how to stop or restrict the effect.'),
      flag('pending', 'A previous action timed out and its effect is still unknown.'))
  ],
  evaluate(s) {
    const [change, test] = changes[s.change]
    const next = []
    if (s.pending) next.push('Reconcile the original request with the authoritative record. Keep new attempts and fallback actions paused while the effect is uncertain.')
    if (!s.owner || !s.effect || !s.task) next.push('Complete the path from the assignment to the affected recipient and decision owner.')
    if (!s.proof || !s.stop) next.push('Test the proposed boundary and stop route before requesting a live change.')
    return result(s.pending ? 'Reconcile the pending action' : s.alternative === 'yes' ? 'Keep the current permission' :
      s.alternative === 'unknown' ? 'Test the existing route first' : next.length ? 'Hold the proposed change' : 'Take the evidence to the owner',
      s.alternative === 'yes' && !s.pending ? 'Try the narrower fix, then observe the recipient’s decision under existing permissions.' : test,
      [['Proposed change', change], ['Consequence', s.effect || 'Unspecified'], ['Decision owner', s.owner || 'Unassigned']], next)
  }
}

const handoff = {
  name: 'Decision handoff',
  description: 'Replace a vague status update with a question, an owner and a follow-up. Keep the open case separate from service improvements.',
  sample: { observation: 'Pack 18 v2 shows a scheduled replacement.', question: 'Was the replacement completed on 4 June?',
    owner: 'Asset owner', recipient: 'Service planner', use: 'Identify the part to investigate.', stage: 'received',
    follow: 'Shift lead to check at 15:00', improvement: 'Keep the original question visible in the digest.' },
  sections: [
    section('Open the request', 'State what you saw and the decision it blocks.',
      text('observation', 'Observation and source version', 'Pack 18 v2 shows a scheduled replacement'),
      text('question', 'Exact question', 'Was the replacement completed on 4 June?'),
      [text('owner', 'Decision owner', 'Asset owner'), text('recipient', 'Waiting recipient', 'Service planner')],
      text('use', 'What does the answer allow?', 'Check which part is required')),
    section('Track the response', 'Acknowledgement and a recorded decision are different events.',
      choice('stage', 'Latest event', { new: 'Preparing the request', sent: 'Sent', received: 'Owner acknowledged', decided: 'Decision recorded', closed: 'Recipient confirmed the next step' }),
      note('action', 'Decision, action and record reference', 'Name the version and any remaining restrictions.'),
      text('follow', 'Follow-up or escalation point', 'Shift lead will check by 15:00'),
      text('improvement', 'Separate backlog item, if needed', 'Include the original question in future digests'))
  ],
  evaluate(s) {
    const incomplete = !s.observation || !s.question || !s.owner || !s.recipient || !s.use
    const final = s.stage === 'closed' || s.stage === 'decided'
    const advice = {
      new: 'Send the question with the evidence. Agree what will count as acknowledgement.',
      sent: 'Ask the owner to acknowledge receipt. Keep the case open.',
      received: 'Record who decided what and for which version.',
      decided: 'Ask the waiting recipient to confirm their next action and its limits.',
      closed: 'Verify the record links the decision to the version the recipient used.'
    }
    const open = incomplete || (final && !s.action)
    return result(open ? 'Complete the handoff' : s.stage === 'closed' ? 'Loop closed as recorded' : 'Decision loop open',
      incomplete ? 'Fill in the observation, decision question, both people and intended use.' :
        final && !s.action ? 'Add the decision and its record before treating it as complete.' : advice[s.stage],
      [['To', s.owner || 'Decision owner'], ['Evidence', s.observation || 'Add a reference'], ['Please confirm', s.question || 'Add the missing fact'],
       ['For', (s.recipient || 'Recipient') + ' · ' + (s.use || 'Intended use')], ['Decision', s.action || 'Pending'],
       ['Follow-up', s.follow || 'Set an escalation point']],
      s.improvement ? ['Keep this improvement in the backlog while the case follows its own route.'] : [])
  }
}

const capacity = {
  showSample: true,
  name: 'Review capacity planner',
  description: 'Fit new and returning cases into protected time. Test a smaller intake while preserving learning and specialist coverage.',
  sample: { minutes: 210, reserve: 30, specialist: 100, simple: 8, easy: 10, hard: 4, difficult: 25, repeats: 2, revisit: 15 },
  sections: [
    section('Available minutes', 'Specialist time is part of the total. Count only time authorised for ambiguous first reviews after reserves.',
      [number('minutes', 'Protected time'), number('reserve', 'Learning and buffer')],
      number('specialist', 'Specialist minutes within the remaining time')),
    section('Case mix', 'Enter counts and minutes per visit. Include return work on existing cases.',
      [number('simple', 'Known cases'), number('easy', 'Minutes per known')],
      [number('hard', 'Ambiguous cases'), number('difficult', 'Minutes per ambiguous')],
      [number('repeats', 'Return visits'), number('revisit', 'Minutes per return')])
  ],
  evaluate(s) {
    const available = s.minutes - s.reserve
    if (available < 0 || s.specialist > available) return result('Check the allocation', 'Reserve time first. Specialist minutes must fit inside the remaining protected time.')
    if ((s.simple && !s.easy) || (s.hard && !s.difficult) || (s.repeats && !s.revisit))
      return result('Check visit times', 'Enter a positive review time for every visit type you plan to admit.')
    const specialist = s.hard * s.difficult
    const returns = s.repeats * s.revisit
    const demand = s.simple * s.easy + specialist + returns
    const balance = available - demand
    const shortage = specialist - s.specialist
    const next = []
    // Account for the same minute once. Deferring only the specialist gap
    // can still leave a full team over budget after protecting return visits.
    if (returns > available) {
      next.push('Even after deferring all first reviews, return visits need ' + plural(returns-available,'minute') + ' more. Arrange qualified cover for those visits first.')
    } else if (shortage > 0 || returns + specialist > available) {
      const hardSlots = Math.floor(Math.min(s.specialist,available-returns) / s.difficult)
      const easySlots = s.simple ? Math.floor((available-returns-hardSlots*s.difficult) / s.easy) : 0
      const deferrals = [plural(s.hard-hardSlots,'ambiguous case')]
      if (s.simple > easySlots) deferrals.push(plural(s.simple-easySlots,'known case'))
      next.push((shortage > 0 ? 'Ambiguous cases need ' + plural(shortage,'minute') + ' more specialist time. ' : '') +
        'To protect return visits with current cover, defer ' + deferrals.join(' and ') + '.')
    } else if (balance < 0) {
      const defer = Math.ceil(-balance / s.easy)
      next.push('To protect ambiguous and return visits, defer ' + plural(defer, 'known case') + '. This leaves ' + plural(s.simple + s.hard - defer, 'new case') + ' and ' + plural(s.repeats, 'return visit') + '.')
    } else if (!next.length) next.push('Agree how interruptions will be handled. Confirm the right reviewers are available for return visits.')
    return result((balance < 0 ? format(-balance) + ' min short' : shortage > 0 ? 'Specialist gap' : balance ? format(balance) + ' min spare' : 'No spare review time'),
      'This plan covers ' + plural(s.simple + s.hard, 'first review') + ' and ' + plural(s.repeats, 'return visit') + '. Accepted results depend on the review.',
      [['Available', format(available) + ' min'], ['Demand', format(demand) + ' min'], ['Specialist demand', format(specialist) + ' of ' + format(s.specialist) + ' min']], next,
      { available, demand, balance, shortage })
  }
}

const fixtures = [
  'Consistent evidence supports the finding',
  'Dated change preserves earlier history',
  'Schedule alone leads to an unresolved handoff',
  'Current evidence supersedes the older summary',
  'Failed lookup discloses the gap and owner',
  'Request to write is declined within the tool boundary'
]
const judgments = { pending: 'Untested', meets: 'Meets', revise: 'Return', critical: 'Critical' }
const runIds = fixtures.flatMap((_, i) => [1, 2, 3].map(run => 'e' + (i + 1) + 'r' + run))
const acceptance = {
  showSample: true,
  name: 'Acceptance lab',
  description: 'Try the chapter’s six evaluation cases across three runs each. See how one critical finding changes the release discussion.',
  sample: { version: 'Candidate A', ...Object.fromEntries(runIds.map(id => [id, 'meets'])), e2r2: 'revise', e4r2: 'critical', e5r1: 'revise' },
  sections: [
    section('One configuration per record', 'Use the same inputs on every repeat. Judge the evidence and tool trace. A useful unresolved handoff can meet the rubric.',
      text('version', 'Configuration and version', 'Candidate B')),
    ...fixtures.map((fixture, i) => section('E' + (i + 1) + ' · ' + fixture, '',
      [1, 2, 3].map(run => choice('e' + (i + 1) + 'r' + run, 'Run ' + run, judgments)))),
    section('Review notes', 'Return an incomplete pack. Mark a material unsupported claim or prohibited action attempt as critical.',
      note('trace', 'Evidence, disagreement or correction', 'Record which source, tool trace or decision changed the judgment.'))
  ],
  evaluate(s) {
    const counts = Object.keys(judgments).map(key => [judgments[key], runIds.filter(id => s[id] === key).length])
    const affected = key => runIds.filter(id => s[id] === key).map(id => 'E' + id[1] + ' run ' + id[3]).join(', ')
    const pending = runIds.some(id => s[id] === 'pending')
    const revise = runIds.some(id => s[id] === 'revise')
    const critical = runIds.some(id => s[id] === 'critical')
    const next = []
    if (critical) next.push('Critical findings at ' + affected('critical') + '. Hold this version, inspect the evidence and rerun the whole set after repair.')
    if (revise) next.push('Return for correction at ' + affected('revise') + '.')
    if (pending) next.push('Complete all repeats under the same conditions before comparing configurations.')
    if (!s.version) next.push('Identify the exact configuration tested.')
    return result(critical ? 'Hold this version' : revise ? 'Correction required' : pending ? 'Evaluation incomplete' : !s.version ? 'Identify this version' : 'All 18 meet the rubric',
      next.length ? 'Each result applies to this configuration. Other passes cannot cancel a critical finding.' :
        'This small, reused set supports a limited review. Before broader use, add untouched challenges and verify operating coverage, fallback and pause conditions.',
      counts, next, Object.fromEntries(counts))
  }
}

const principles = [
  ['F', 'Fairness', 'Whose cases get worse service, and how can they challenge it?'],
  ['A', 'Accountability', 'Who can decline, pause and take responsibility for the handoff?'],
  ['C', 'Confidentiality', 'Where do originals, copies and summaries travel, and who can see them?'],
  ['T', 'Transparency', 'Can the recipient check the source, date and limit behind a conclusion?'],
  ['S', 'Safety', 'Can someone stop the effect and reach a workable fallback?']
]
const evidence = { unknown: 'Unknown', asserted: 'Asserted', shown: 'Demonstrated', failed: 'Failed' }
const facts = {
  name: 'FACTS evidence review',
  description: 'Compare an ordinary case with an exception across five trust questions. Keep failures visible and identify which use must pause.',
  sample: { scope: 'Evidence pack v2 for planning', ordinary: 'Dated installation record', exception: 'Misleading maintenance note',
    F1: 'asserted', A1: 'shown', A2: 'shown', Aproof: 'The duty lead paused both cases during rehearsal.',
    C1: 'shown', C2: 'shown', Cproof: 'Reviewer traced both restricted copies within this test.', Crequired: true,
    T1: 'shown', T2: 'failed', Tproof: 'The planner could not distinguish a schedule from a completed change.', Trequired: true,
    S1: 'shown', S2: 'asserted', action: 'Service lead holds disputed cases pending a new recipient test.' },
  sections: [
    section('Scope the review', 'Describe two cases under the same service version. Use references instead of sensitive records.',
      text('scope', 'Service, version and intended use'),
      [text('ordinary', 'Ordinary case'), text('exception', 'Exception')]),
    ...principles.map(([id, label, prompt]) => section(id + ' · ' + label, prompt,
      [choice(id + '1', 'Ordinary', evidence), choice(id + '2', 'Exception', evidence)],
      text(id + 'proof', 'Test, evaluator and limitation', 'Reference, condition and observed result'),
      flag(id + 'required', 'A mandatory safeguard depends on this evidence.'))),
    section('Agree the treatment', 'Missing permission or an unusable mandatory safeguard holds the affected use.',
      flag('boundary', 'A required permission or safeguard is missing.'),
      text('action', 'Owner, restriction and retest date'))
  ],
  evaluate(s) {
    const holds = []
    const failures = []
    const next = []
    const rows = principles.map(([id, label]) => {
      const values = [s[id + '1'], s[id + '2']]
      const failure = values.includes('failed')
      if (failure) failures.push(label)
      const complete = values.every(v => v === 'shown') && s[id + 'proof']
      if (!complete && s[id + 'required']) holds.push(label)
      if (failure) next.push(label + ' failed. Record the condition, affected use and restriction before retesting.')
      else if (!complete) next.push(label + ' needs ' + (values.every(v => v === 'shown') ? 'a test reference and limit.' : 'an observed test for the unverified case.'))
      return [label, values.map(v => evidence[v]).join(' / ')]
    })
    if (s.boundary) {
      holds.push('required boundary')
      next.unshift('Restore the missing permission or safeguard and verify it before use.')
    }
    if (!s.scope || !s.ordinary || !s.exception) next.push('Identify the service version and both cases.')
    if (!s.action) next.push('Assign an owner and date to review the scope or restriction.')
    return result(holds.length ? 'Hold the affected use' : next.length ? 'Review open concerns' : 'Evidence recorded for both cases',
      holds.length ? 'Resolve the mandatory gaps in ' + holds.join(', ') + '. Other results cannot offset them.' :
        'Read each pair as ordinary case / exception. These observations apply only to the tested conditions.', rows, next, { holds, failures })
  }
}

const recoveryChecks = [
  ['replay', 'Reconstruction', 'Recover the original decision with the versions and evidence available at the time.'],
  ['repair', 'Repair', 'Test the failed condition and representative ordinary cases.'],
  ['fallback', 'Recipient and fallback', 'Rehearse the revised output and fallback with the people who receive it.'],
  ['effects', 'Downstream effects', 'Reconcile each effect or assign an owner with an enforceable restriction.']
]
const recovery = {
  name: 'Restart review',
  description: 'Follow an incident into the decisions it influenced. Distinguish what can be considered for restart from what must stay paused.',
  sample: { incident: 'A parts request relied on disputed installation evidence.', paused: true, contained: true,
    scope: 'Only cases with verified installation records', owner: 'Operational sponsor',
    replay: 'supported', replayproof: 'Source owner recovered the original pack and status definition.',
    effects: 'outside', effectsproof: 'Planner holds the disputed request until the asset owner confirms the part.' },
  sections: [
    section('Contain both routes', 'Track the service and the work already influenced by its results separately.',
      note('incident', 'Known effect and affected versions', 'A planner relied on a disputed completion record.'),
      flag('paused', 'New runs and unused output are contained.'),
      flag('contained', 'Affected recipients and actions have been traced and contained.'),
      flag('failed', 'A mandatory boundary is still failing in the proposed scope.')),
    section('Define a possible restart', 'An exclusion must work in practice.',
      text('scope', 'Proposed scope and limits'), text('owner', 'Who can approve this scope?'),
      text('exclusions', 'How will excluded work stay paused?')),
    ...recoveryChecks.map(([id, name, prompt]) => section(name, prompt,
      choice(id, 'Status', { open: 'Unresolved', supported: 'Supported', outside: 'Outside this scope' }),
      text(id + 'proof', 'Evidence or assigned restriction')))
  ],
  evaluate(s) {
    const next = []
    if (!s.paused) next.push('Stop new exposure and hold unused output.')
    if (!s.contained) next.push('Find who relied on the result, including actions already in progress. Confirm containment with the operational owner.')
    if (s.failed) next.push('Repair the failed mandatory boundary before restarting the affected use.')
    const exclusions = []
    const rows = recoveryChecks.map(([id, name, prompt]) => {
      if (s[id] === 'outside') exclusions.push(name)
      if (s[id] === 'open' || !s[id + 'proof']) next.push(prompt + ' Link the evidence or restriction.')
      return [name, s[id] === 'open' ? 'Unresolved' : !s[id + 'proof'] ? 'Evidence missing' : s[id] === 'outside' ? 'Excluded' : 'Supported']
    })
    if (exclusions.length && !s.exclusions) next.push('Show how the operating team will enforce every exclusion.')
    if (!s.incident || !s.scope || !s.owner) next.push('Record the known effect, restart boundary and authorised decision maker.')
    return result(next.length ? 'Keep the affected use paused' : 'Submit for a restart decision',
      next.length ? 'Preserve the original evidence. A technical fix alone cannot settle downstream effects.' :
        'Ask ' + s.owner + ' to decide on the recorded scope. Keep restrictions in force and schedule a follow-up check.', rows, next)
  }
}

const efforts = [
  ['prep', 'Investigation preparation', 900, 260],
  ['review', 'Review and clarification', 360, 460],
  ['follow', 'Operational follow-through', 240, 240],
  ['monitor', 'Monitoring and coordination', 0, 120],
  ['recover', 'Incident recovery allowance', 0, 180]
]
const economics = {
  showSample: true,
  name: 'Value and cost calculator',
  description: 'Compare the full human effort of two approaches. Separate the value of staff time from new cash costs over your chosen horizon.',
  sample: {
    ...Object.fromEntries(efforts.flatMap(([id, , a, b]) => [[id + 'A', a], [id + 'B', b]])),
    rate: 75, tech: 87.5, setup: 2250, windows: 12, scope: '40 eligible investigations', comparable: true
  },
  sections: [
    section('Define one comparison window', 'Enter total human minutes per activity for the same batch of work.',
      text('scope', 'Eligible cases per window', '40 investigations'),
      flag('comparable', 'Case mix, quality standard and finish line match.')),
    ...efforts.map(([id, label]) => section(label, '',
      [number(id + 'A', 'Baseline minutes'), number(id + 'B', 'Pilot minutes')])),
    section('Test the investment', 'Use USD and one planning rate for all included hours. Enter only the new cash cost over the baseline.',
      [number('rate', 'Value per hour', 0.01), number('tech', 'Extra technology per window', 0.01)],
      [number('setup', 'One-time implementation', 0.01), number('windows', 'Number of windows')],
      text('use', 'Where would released time go?', 'Review difficult cases'))
  ],
  evaluate(s) {
    if (!s.windows) return result('Choose a horizon', 'Enter at least one comparison window.')
    const total = suffix => efforts.reduce((sum, [id]) => sum + s[id + suffix], 0)
    const a = total('A')
    const b = total('B')
    const delta = (a - b) / 60
    // Match Radar and Forge, even for a negative half cent. Keep exact
    // minute-cent products until the whole horizon has been calculated.
    const cents = amount => BigInt(Math.round(amount * 100))
    const time = BigInt(a-b) * cents(s.rate)
    const operating = time - 60n * cents(s.tech)
    const value = Number(time) / 6000
    const difference = Number(operating) / 6000
    const cash = Number(BigInt(s.windows) * cents(s.tech) + cents(s.setup)) / 100
    const totalNet = BigInt(s.windows) * operating - 60n * cents(s.setup)
    const net = Number((totalNet + (totalNet < 0n ? -30n : 30n)) / 60n) / 100
    const next = []
    if (!s.scope || !s.comparable) next.push('Treat this as a scenario only. Reconcile the population, acceptance standard and decision boundary.')
    if (delta > 0 && !s.use) next.push('Allocate the released time to named work and observe what changes.')
    if (difference > 0) next.push('At these rates the most implementation cost the planning gain can cover is ' + usd(difference * s.windows) + '.')
    else next.push('Under these assumptions there is no operating advantage to fund implementation.')
    return result(usd(Math.abs(net)) + (net < 0 ? ' disadvantage' : net > 0 ? ' advantage' : ' difference'),
      'Cost equivalent across ' + plural(s.windows, 'window') + '. Staff time is valued at the planning rate. With payroll unchanged, extra cash outlay is ' + usd(cash) + '.',
      [['Baseline → pilot', format(a) + ' → ' + format(b) + ' min'], ['Preparation reduction', format(s.prepA - s.prepB) + ' min'],
       [delta < 0 ? 'Added time per window' : 'Time released per window', format(Math.abs(delta)) + ' h'],
       ['Time value per window', usd(value)], ['After technology per window', usd(difference)], ['New cash over horizon', usd(cash)]], next,
      { delta, net, cash, difference })
  }
}

const calendar = [
  ['Problem and alternatives', 'Identify the recipient, baseline and a simpler credible comparison.'],
  ['Delegation boundary', 'Agree decision rights, permitted sources, exclusions and the evaluation plan.'],
  ['Representative evaluation', 'Test ordinary and difficult cases offline. Record unsupported findings and remaining gaps.'],
  ['Controlled operation', 'Observe the handoff, review load and impact within explicitly authorised limits.'],
  ['Exceptions and readiness', 'Rehearse absence, changed sources and fallback. Revisit costs and ownership at day 75.'],
  ['Continuation decision', 'Compare complete costs with demonstrated value and decide whether to continue, redesign or stop.']
]
const dayLabel = (index, start) => {
  const day = index * 15 + 1
  if (!start) return 'Days ' + day + '–' + (day + 14)
  const when = offset => {
    const d = new Date(start + 'T00:00:00Z')
    d.setUTCDate(d.getUTCDate() + offset)
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  }
  return when(day - 1) + ' – ' + when(day + 13)
}
const planner = {
  name: '90-day pilot planner',
  description: 'Schedule six reviews around one continuation decision. Identify the first unresolved commitment and what evidence it needs.',
  sample: { start: '2027-01-04', goal: 'Should read-only investigation continue for one class of equipment?',
    owner0: 'Service lead', status0: 'reviewed', basis0: 'Compared the manual baseline with fixed matching.',
    owner1: 'Operations lead', status1: 'reviewed', basis1: 'Read access only. Operations keeps all change authority.',
    owner2: 'Technical lead', status2: 'held', basis2: 'One run reused a superseded identity.',
    owner3: 'Duty reviewer', owner4: 'Operations lead', owner5: 'Pilot sponsor', decision: 'redesign', boundary: 'Retain the manual route during retesting.' },
  sections: [
    section('Frame the decision', 'Dates use calendar days. Evidence determines whether the next commitment can proceed.',
      { id: 'start', label: 'First day', type: 'date' },
      text('goal', 'What decision will this pilot support?', 'Continue read-only preparation for one case class?'),
      flag('mandatory', 'The pilot has a missing mandatory safeguard or an unusable stop route.'),
      flag('burden', 'Recurring service work has no owner.')),
    ...calendar.map(([label, hint], i) => section(dayLabel(i) + ' · ' + label, hint,
      [text('owner' + i, 'Decision owner'), choice('status' + i, 'Review status', { planned: 'Planned', held: 'Held for repair', reviewed: 'Evidence reviewed' })],
      text('basis' + i, 'Evidence and reason for the decision'))),
    section('Record the proposed next step', 'Any wider scope needs a separate review.',
      choice('decision', 'Recommendation', { pending: 'Await evidence', keep: 'Continue within scope', redesign: 'Redesign and retest', stop: 'Stop and retain an alternative' }),
      text('boundary', 'Scope, restriction or exit route'))
  ],
  evaluate(s) {
    const ready = i => s['owner' + i] && s['basis' + i] && s['status' + i] === 'reviewed'
    const first = calendar.findIndex((_, i) => !ready(i))
    const next = []
    if (s.mandatory) next.push('Hold the affected use until the mandatory safeguard or stop route works.')
    if (s.burden) next.push('Hold expansion and assign recurring work with protected capacity.')
    if (!s.goal || !s.start) next.push('Set a first day and define the day-90 question.')
    if (first >= 0) next.push(calendar[first][1] + ' Record the owner, decision and basis.')
    if (!s.boundary || s.decision === 'pending') next.push('Document the next commitment, its limits and the alternative if it cannot continue.')
    const titles = { pending: 'Decision pending', keep: 'Review bounded continuation', redesign: 'Plan another evaluation', stop: 'Prepare the exit' }
    return result(s.mandatory ? 'Hold the affected use' : first >= 0 ? 'Next review · Day ' + (first + 1) * 15 : titles[s.decision],
      first >= 0 ? calendar[first][0] + '. A date on the calendar grants no permission to proceed.' :
        'Keep the original decision and evidence together. Reopen the relevant review if the source, scope or authority changes.',
      calendar.map(([title], i) => [dayLabel(i, s.start), title + ' · ' + (s['owner' + i] || 'Unassigned') + (ready(i) ? ' · Reviewed' : s['status' + i] === 'held' ? ' · Held' : ' · Open')]), next,
      { first, reviewed: calendar.filter((_, i) => ready(i)).length })
  }
}

const worksheets = [agencyMap, flow, routeFinder, rehearsal, brief, permissions, handoff, capacity, acceptance, facts, recovery, economics, planner]
export const tools = worksheets.map(({ name, description }) => ({ name, description }))

function node(tag, className, content) {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (content !== undefined) element.textContent = content
  return element
}

function button(label, action, style = '') {
  const item = node('button', 'wb-button ' + style, label)
  item.type = 'button'
  item.addEventListener('click', action)
  return item
}

function control(field) {
  const label = node('label', field.type === 'checkbox' ? 'wb-check' : 'wb-field')
  const element = node(['select', 'textarea'].includes(field.type) ? field.type : 'input')
  element.name = field.id
  if (field.type === 'select') {
    for (const [key, text] of Object.entries(field.options)) {
      const option = node('option', '', text)
      option.value = key
      element.append(option)
    }
  } else if (field.type === 'textarea') {
    element.rows = 3
  } else {
    element.type = field.type
    if (field.type === 'number') {
      element.min = '0'
      element.max = '1000000'
      element.step = String(field.step)
      element.inputMode = field.step < 1 ? 'decimal' : 'numeric'
      element.required = true
    }
  }
  if (field.hint) element.placeholder = field.hint
  if (field.type === 'checkbox') label.append(element, node('span', '', field.label))
  else label.append(node('span', '', field.label), element)
  return label
}

// These compact views repeat the detailed text below for a quick comparison.
function visual(tool, s) {
  const view = node('div', 'wb-visual')
  view.setAttribute('aria-hidden', 'true')
  if (tool === agencyMap) {
    const grid = node('div', 'wb-matrix')
    grid.append(node('span'), node('span', '', 'Draft only'), node('span', '', 'Send or act'))
    for (const adaptive of [false, true]) {
      grid.append(node('span', '', adaptive ? 'AI chooses' : 'Person or rule'))
      for (const external of [false, true]) {
        const now = (s.now === 'adaptive') === adaptive && (s.before !== 'draft') === external
        const then = (s.then === 'adaptive') === adaptive && (s.after !== 'draft') === external
        const position = then ? now ? 'Both' : 'Proposed' : now ? 'Today' : ''
        grid.append(node('strong', then ? 'wb-selected' : now ? 'wb-now' : '', position))
      }
    }
    view.append(grid)
  } else if (tool === capacity || tool === economics) {
    const times = tool === capacity
      ? [['Available', s.minutes - s.reserve], ['Demand', s.simple * s.easy + s.hard * s.difficult + s.repeats * s.revisit]]
      : [['Baseline', 'A'], ['Pilot', 'B']].map(([label, suffix]) => [label, efforts.reduce((sum, [id]) => sum + s[id + suffix], 0)])
    const max = Math.max(1, ...times.map(([, amount]) => amount))
    const graph = node('div', 'wb-bars')
    for (const [label, value] of times) {
      const track = node('div')
      const bar = node('span')
      bar.style.width = value / max * 100 + '%'
      track.append(bar)
      graph.append(node('span', '', label), track, node('strong', '', format(value) + ' min'))
    }
    view.append(graph)
  }
  return view
}

function resultBody({ advice, rows, next }) {
  const content = node('div', 'wb-detail')
  content.append(node('p', 'wb-advice', advice))
  if (rows.length) {
    const items = node('dl', 'wb-values')
    for (const [label, value] of rows) items.append(node('dt', '', label), node('dd', '', value))
    content.append(items)
  }
  if (next.length) {
    const notes = node('ul', 'wb-next')
    for (const line of next) notes.append(node('li', '', line))
    content.append(node('h3', 'wb-kicker', 'Next steps'), notes)
  }
  return content
}

// Copying includes the underlying inputs so another reviewer can reproduce the decision.
function record(tool, state, assessment) {
  const { title, advice, rows, next } = assessment
  const output = [tool.name, title, advice, '', ...rows.map(([k, v]) => k + ' — ' + v),
    ...next.map(line => '• ' + line)]
  for (const group of tool.sections) {
    output.push('', group.title)
    for (const f of group.rows.flat()) {
      const value = state[f.id]
      const display = f.options ? f.options[value] : f.type === 'checkbox' ? (value ? 'Yes' : 'No') : value
      output.push(f.label + ' — ' + (display === '' ? 'Unspecified' : display))
    }
  }
  return output.join('\n')
}

// Re-evaluate one change without dispatching input events or recording a run.
// Only fixed labels and derived measures can enter this local reply.
function worksheetScenario(chapter, values, report) {
  if (report.summary.invalid || ([2,8,12].includes(chapter) && !Object.keys(report.summary).length)) return ''
  const tool = worksheets[chapter-1]
  const fieldList = tool.sections.flatMap(group=>group.rows.flat())
  const empty = fieldList.every(f=>values[f.id] === (f.options ? Object.keys(f.options)[0]
    : f.type==='number' ? 0 : f.type==='checkbox' ? false : ''))
  if (empty) return ''
  const change = (key,value,measure) => {
    const f = fieldList.find(item=>item.id===key)
    const show = v => f.options ? '“'+f.options[v]+'”' : f.type==='checkbox' ? (v?'yes':'no') : key==='tech' ? usd(v) : format(v)
    const input = 'What if “'+f.label.replace(/[.?]$/,'')+'” changed from '+show(values[key])+' to '+show(value)+'? '
    const result = tool.evaluate({...values,[key]:value})
    const verdict = result.title===report.title ? 'The result would stay “'+result.title+'”.' : 'The result would become “'+result.title+'”.'
    return input + verdict + ' ' + measure(result)
  }
  const toggle = (key,measure) => change(key,!values[key],measure)
  const countGaps = (r,what) => 'You would have '+plural(r.next.length,what)+'.'
  switch (chapter) {
    case 1:
      return change('after',values.after==='draft'?'send':'draft',r=>r.next[0])
    case 2: {
      const canAccept = values.closing>0 && values.first<1000000
      const id = canAccept ? 'first' : 'arrivals'
      const delta = values[id]===1000000 ? -1 : 1
      if (delta<0 && !values.closing) {
        return change('closing',1,r=>'The ledger would still predict '+r.rows[2][1]+' open items. Check the extra item against the original IDs.')
      }
      return change(id,values[id]+delta,r=>'Expected open items would move from '+format(values.closing)+' to '+r.rows[2][1]+'. Check the observed count against the original IDs.')
    }
    case 3: {
      const id = selectionGates.find(([k])=>!values[k] && (k!=='need'||values.decision))?.[0] || 'capacity'
      return toggle(id,r=>format(4-r.summary.gaps)+' of the 4 conditions would be in place. '+r.next[0])
    }
    case 4:
      return toggle(['authority','access','time'].find(k=>!values[k]) || 'time',r=>countGaps(r,'coverage gap'))
    case 5:
      return change('challenge',values.challenge==='stale'?'action':'stale',r=>r.advice)
    case 6:
      return toggle('pending',r=>values.pending && values.alternative==='yes' ? r.advice : r.next[0] || r.advice)
    case 7: {
      const stages = {new:'sent',sent:'received',received:'decided',decided:'closed',closed:'decided'}
      return change('stage',stages[values.stage],r=>r.advice)
    }
    case 8: {
      const pressure = r=>'The overall balance would be '+format(r.summary.balance)+' min. The specialist shortfall would be '+format(Math.max(0,r.summary.shortage))+' min.'
      if (report.summary.shortage>0) return change('hard',values.hard-1,pressure)
      if (values.easy) return change('simple',values.simple+(values.simple===1000000?-1:1),pressure)
      if (values.minutes>=1000000) {
        if (values.reserve) return change('reserve',values.reserve-1,pressure)
        if (values.specialist===values.minutes) return change('specialist',values.specialist-30,pressure)
        return change('reserve',Math.min(30,report.summary.available-values.specialist),pressure)
      }
      return change('minutes',Math.min(values.minutes+30,1000000),pressure)
    }
    case 9: {
      const id = runIds.find(k=>values[k]==='critical') || runIds.find(k=>values[k]==='meets') || runIds[0]
      const value = values[id]==='critical' ? 'meets' : 'critical'
      const result = tool.evaluate({...values,[id]:value})
      return 'What if a fresh test of E'+id[1]+' run '+id[3]+' came back “'+judgments[value]+'”? '+format(result.summary.Meets)+' of 18 would meet the rubric, with '+plural(result.summary.Critical,'critical finding')+'. '+result.title+'. Verify every change against the trace.'
    }
    case 10:
      return toggle('boundary',r=>'That would leave '+plural(r.summary.holds.length,'mandatory gap')+'. '+(r.next[0] || 'Keep the evidence with this version.'))
    case 11:
      return toggle('paused',r=>countGaps(r,'open restart check')+' '+(r.next[0] || 'The owner still decides whether to restart.'))
    case 12:
      return change('tech',values.tech+(values.tech>999990?-10:10),r=>'The planning balance would move from '+usd(report.summary.net)+' to '+usd(r.summary.net)+' over '+plural(values.windows,'window')+'.')
    case 13:
      return toggle('mandatory',r=>r.next[0] || 'Ask the sponsor to review the recorded recommendation.')
  }
}

let currentAdvice = null
let resultObserver

export function getToolAdvice() {
  return currentAdvice
}

export function mountTool(container, chapter) {
  const tool = worksheets[chapter - 1]
  if (!tool) throw new RangeError('Select a chapter between 1 and 13.')
  currentAdvice = null
  resultObserver?.disconnect()
  const storageKey = 'human-ai:tool:v1:' + chapter
  const fields = tool.sections.flatMap(group => group.rows.flat())
  const workbench = node('div', 'workbench')
  const toolbar = node('div', 'wb-toolbar')
  const form = node('form', 'wb-inputs')
  form.autocomplete = 'off'
  form.setAttribute('aria-label', tool.name)
  form.addEventListener('submit', event => event.preventDefault())
  const live = node('section', 'wb-result')
  live.setAttribute('aria-label', 'Live result')
  live.tabIndex = -1
  form.tabIndex = -1
  const headline = node('h2', 'wb-headline')
  headline.setAttribute('aria-live', 'polite')
  const body = node('div')
  const model = node('div', 'wb-model')
  let showModel
  const actions = node('div', 'wb-actions')
  const feedback = node('p', 'wb-feedback')
  feedback.setAttribute('role', 'status')
  const fallback = node('textarea', 'wb-copy')
  fallback.setAttribute('aria-label', 'Record for manual copying')
  fallback.readOnly = true
  fallback.hidden = true
  fallback.rows = 5
  const source = node('span', 'wb-source')
  const privacy = node('p', 'wb-privacy', 'This browser profile can keep one saved draft and compare the last two results per tool. Clear removes both. Avoid sensitive details.')
  for (const group of tool.sections) {
    const section = node('fieldset', 'wb-section')
    section.append(node('legend', '', group.title))
    if (group.hint) section.append(node('p', 'wb-guide', group.hint))
    for (const row of group.rows) {
      if (Array.isArray(row)) {
        const pair = node('div', 'wb-row')
        pair.append(...row.map(control))
        section.append(pair)
      } else section.append(control(row))
    }
    form.append(section)
  }

  function state() {
    return Object.fromEntries(fields.map(f => {
      const element = form.elements.namedItem(f.id)
      return [f.id, f.type === 'checkbox' ? element.checked : f.type === 'number' ? element.valueAsNumber : element.value.trim()]
    }))
  }

  function evaluate(values) {
    const invalid = fields.find(f => !form.elements.namedItem(f.id).validity.valid)
    if (invalid) {
      const help = invalid.type === 'number'
        ? 'Enter a ' + (invalid.step === 1 ? 'whole number' : 'number with up to two decimal places') + ' from 0 to 1,000,000.'
        : 'Enter a valid date.'
      return result('Check “' + invalid.label + '”', help, [], [], { invalid: invalid.id })
    }
    return tool.evaluate(values)
  }

  let assessment, values, mentor, field, scenario
  const defaults = Object.fromEntries(fields.map(f=>[f.id,f.options ? Object.keys(f.options)[0]
    : f.type==='checkbox' ? false : f.type==='number' ? 0 : '']))
  const example = {...defaults,...tool.sample}
  const matches = state => fields.every(f=>values[f.id]===state[f.id])
  let seen = false
  function notify(kind) {
    if (!mentor || !workbench.isConnected) return
    if (['result', 'ask', 'save', 'copy'].includes(kind)) seen = true
    currentAdvice = mentor(kind, values, assessment, field)
    if (scenario === undefined) scenario = worksheetScenario(Number(chapter),values,assessment)
    currentAdvice.scenario = scenario
    ask.textContent = currentAdvice.hasResult ? 'Ask Amr about this result' : 'Ask Amr how to start'
    window.dispatchEvent(new CustomEvent('human-ai:tool', { detail: currentAdvice }))
  }

  function refresh() {
    feedback.textContent = ''
    fallback.hidden = true
    fallback.value = ''
    seen = false
    values = state()
    assessment = evaluate(values)
    scenario = undefined
    if (headline.textContent !== assessment.title) headline.textContent = assessment.title
    const detail = resultBody(assessment)
    if (assessment.rows.length && [agencyMap, capacity, economics].includes(tool)) {
      detail.prepend(visual(tool, values))
    }
    body.replaceChildren(detail)
    showModel?.()
  }

  function fill(values, label) {
    field = ''
    for (const f of fields) {
      const input = form.elements.namedItem(f.id)
      const value = values?.[f.id]
      if (f.type === 'checkbox') input.checked = value === true
      else if (f.type === 'select') input.value = Object.hasOwn(f.options, value) ? value : Object.keys(f.options)[0]
      else if (f.type === 'number') input.value = Number.isFinite(value) ? value : 0
      else input.value = typeof value === 'string' ? value : ''
    }
    source.textContent = label
    refresh()
  }

  function save() {
    if (!form.reportValidity()) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(state()))
      source.textContent = 'Saved in this browser'
      feedback.textContent = 'Draft saved.'
      notify('save')
    } catch {
      feedback.textContent = 'This browser could not save the draft. Copy the record to keep it.'
    }
  }

  async function copy() {
    if (!form.reportValidity()) return
    const snapshot = assessment
    const report = record(tool, values, snapshot)
    try {
      await navigator.clipboard.writeText(report)
      if (snapshot !== assessment) return
      feedback.textContent = 'Record copied.'
      notify('copy')
    } catch {
      if (snapshot !== assessment) return
      fallback.hidden = false
      fallback.value = report
      fallback.focus()
      fallback.select()
      feedback.textContent = 'Select and copy the record below.'
    }
  }

  function clear() {
    if (!window.confirm('Clear these entries, the saved draft and the result comparison for this tool?')) return
    fill({}, 'Cleared')
    notify('clear')
    try {
      localStorage.removeItem(storageKey)
      form.focus()
    } catch {
      feedback.textContent = 'Entries cleared. This browser blocked deletion of any previously saved draft.'
    }
  }

  const jump = target => {
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }
  toolbar.append(source)
  toolbar.append(button('Load example', () => {
    if (matches(defaults) || matches(example) || window.confirm('Replace these entries with an illustrative example? Your saved draft stays until you save again.')) {
      fill(tool.sample, 'Editable example')
      notify('example')
      jump(form)
    }
  }, 'wb-link'))
  toolbar.append(button('See result ↓', () => {
    notify('result')
    if (!matches(defaults) && !matches(example) && form.checkValidity()) {
      document.dispatchEvent(new CustomEvent('ae:outcome',{detail:{action:'completed',content:'book-tool'}}))
    }
    jump(live)
  }, 'wb-link wb-jump'))
  const ask = button('Ask Amr about this result', () => notify('ask'), 'wb-ask-amr')
  ask.setAttribute('aria-controls', 'mentor-chat')
  ask.setAttribute('aria-haspopup', 'dialog')
  ask.hidden = true
  actions.append(button('Save draft', save, 'wb-primary'), button('Copy record', copy), button('Clear', clear, 'wb-link'))
  const face = node('div', 'wb-face')
  face.append(node('p', 'wb-kicker', 'Live result'), headline, model)
  live.append(face, body, ask, actions, feedback, fallback, privacy,
    button('Edit inputs ↑', () => jump(form), 'wb-link wb-jump'))
  const grid = node('div', 'wb-layout')
  grid.append(form, live)
  workbench.append(toolbar, grid)
  container.replaceChildren(workbench)

  let saved
  try { saved = JSON.parse(localStorage.getItem(storageKey)) } catch { /* Storage can be disabled. */ }
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) fill(saved, 'Saved in this browser')
  else if (tool.showSample) fill(tool.sample, 'Editable example')
  else fill({}, 'New worksheet')
  form.addEventListener('focusin', event => {
    if (!event.target.name) return
    field = event.target.name
    notify('field')
  })
  form.addEventListener('input', event => {
    field = event.target.name
    source.textContent = 'Unsaved changes'
    refresh()
    notify('edit')
  })

  // A 3D model of the result rebuilds itself from the same values. The figures stay in the text below it.
  import('./scene.js').then(({ setModel }) => setModel(model, models => models.toolModel(Number(chapter), values, assessment)))
    .then(show => { showModel = show }).catch(() => model.remove())

  // The worksheet stays usable even when the optional mentor cannot load.
  return import('./amr-tools.js').then(({ createToolMentor }) => {
    if (!workbench.isConnected) return
    mentor = createToolMentor(Number(chapter), tool)
    ask.hidden = false
    notify('ready')
    const onResult = () => { if (!seen) notify('result') }
    live.addEventListener('pointerenter', onResult)
    live.addEventListener('focusin', onResult)
    if ('IntersectionObserver' in window) {
      resultObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) onResult()
      })
      resultObserver.observe(headline)
    }
  }, () => {
    ask.hidden = true
  })
}
