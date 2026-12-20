// The examples below are local planning scenarios. Each model keeps its assumptions
// and any conditions that block a decision alongside its calculated figures.
const group = (title, hint, ...fields) => ({ title, hint, fields })
const number = (id, label, unit, min, max, step = 1, hint) => ({ id, label, type: 'number', unit, min, max, step, hint })
const select = (id, label, options, hint) => ({ id, label, type: 'select', options, hint })
const check = (id, label) => ({ id, label, type: 'checkbox' })
const metric = (label, value, detail) => ({ label, value, detail })
const section = (title, ...lines) => ({ title, lines })
const chart = (title, unit, pairs) => ({ title, unit, points: pairs.map(([label, value]) => ({ label, value })) })
const fmt = (n, digits = 2) => n.toLocaleString('en-US', { maximumFractionDigits: digits })
const usd = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const count = (n, word) => fmt(n) + ' ' + word + (n === 1 ? '' : 's')
const tested = { untested: 'Untested or unknown', tested: 'Demonstrated in rehearsal', failed: 'Failed in rehearsal' }

const reach = {
  id: 'reach',
  name: 'Action reach and containment',
  description: 'Estimate how many actions and handoffs could occur before a stop takes effect. Find which permissions or controls need attention.',
  chapter: 6, minutes: 3,
  groups: [
    group('Trace one effect', 'Choose a single class of work. Count the furthest effect that the current configuration exposes.',
      select('effect', 'Furthest effect', { draft: 'Prepare an internal draft', send: 'Send a message', write: 'Change a record', commit: 'Commit resources' }),
      select('route', 'How is the next step chosen?', { fixed: 'A fixed rule', adaptive: 'AI selects a step' }),
      select('authority', 'Authority for this specific effect', { unknown: 'Unconfirmed', confirmed: 'Confirmed for this use', missing: 'Missing' },
        'Check who can authorise the effect on the recipient or record.'),
      check('configured', 'A test shows the configuration enforces the permitted scope.')),
    group('Rehearse a stop', 'Include detection, escalation and time for the stop to take effect. If the stop is untested, enter a target to explore.',
      number('rate', 'Actions at the test pace', 'actions/hour', 1, 100000, 1, 'Choose a busy hour to test how quickly effects could spread.'),
      number('minutes', 'Time until new actions stop', 'minutes', 1, 1440),
      number('recipients', 'People or systems reached per action', 'recipients', 1, 10000, 1, 'Include each destination that receives a copy or update.'),
      select('stop', 'Stop mechanism', tested),
      check('trace', 'The operator can trace earlier outputs and confirm restrictions with recipients.'))
  ],
  sample: { effect: 'send', route: 'adaptive', authority: 'confirmed', configured: true, rate: 120, minutes: 15, recipients: 3, stop: 'tested', trace: false },
  evaluate(s) {
    const effects = { draft: 'drafts', send: 'messages', write: 'record changes', commit: 'resource commitments' }
    const follow = {
      draft: 'Locate unused drafts and check which copies reviewers have already relied on.',
      send: 'Trace deliveries and forwards. Ask each recipient to confirm the restriction on use.',
      write: 'Reconcile each changed record against the authoritative history before retrying.',
      commit: 'Reconcile each commitment with its operational owner before attempting a reversal.'
    }
    const actions = minutes => Math.ceil(s.rate * minutes / 60)
    const total = actions(s.minutes)
    const touches = total * s.recipients
    const blocks = []
    if (s.authority !== 'confirmed') blocks.push('Keep this effect disabled until the authorised owner confirms its exact scope.')
    if (!s.configured) blocks.push('Test an out-of-scope request and verify the configuration prevents the effect.')
    if (s.stop !== 'tested') blocks.push(s.stop === 'failed' ? 'Repair the failed stop and repeat the timed rehearsal.' : 'Demonstrate the stop under load and measure the full delay.')
    if (!s.trace) blocks.push('Rehearse the downstream response. ' + follow[s.effect])
    const route = s.route === 'adaptive' ? 'Include an unexpected lookup and verify the agent stops at its tool and time limits.'
      : 'Test a rule exception and confirm the handoff reaches the authorised person.'
    return {
      tone: blocks.length ? 'hold' : 'good',
      comparison: { 'Open controls': blocks.length, 'Potential handoffs': touches, 'Potential actions': total },
      title: blocks.length ? 'Hold the exposed effect' : 'Review the tested limit',
      explanation: 'At this pace, ' + count(total, 'action') + ' could create ' + count(touches, 'handoff') + ' before the stop. ' +
        (s.stop === 'tested' ? 'Earlier effects still need a separate response.' : 'The stop time is only a scenario. Exposure could continue.'),
      next: blocks[0] || route,
      metrics: [
        metric('Actions', fmt(total), 'Potential ' + effects[s.effect] + ' during the delay'),
        metric('Handoffs', fmt(touches), 'Repeated recipients count again'),
        metric('Open controls', fmt(blocks.length), 'Every gap needs a response')
      ],
      chart: chart('Potential handoffs as stop time changes', 'handoffs', [0.5, 1, 2].map(scale =>
        [fmt(s.minutes * scale) + ' min', actions(s.minutes * scale) * s.recipients])),
      sections: [
        section('Containment rehearsal', ...(blocks.length ? blocks : [follow[s.effect]]), route),
        section('How to read the estimate',
          'Multiply ' + fmt(s.rate) + ' actions per hour by ' + fmt(s.minutes) + ' minutes divided by 60. Round up to a whole action, then multiply by ' + fmt(s.recipients) + ' recipients.',
          'This exercise assumes a steady pace. Bursts, actions already pending and later forwarding can increase the reach. Count them separately.')
      ]
    }
  }
}

// One deterministic pool of interchangeable qualified reviewers. A returned case
// stays open and may be reviewed again only from the next day onward.
function simulateQueue(s, budget) {
  let waiting = s.opening
  let returning = 0
  let carry = 0
  let accepted = 0
  let firstVisits = 0
  let repeatVisits = 0
  const days = []
  for (let day = 1; day <= 10; day++) {
    waiting += s.arrivals
    const repeats = Math.min(returning, Math.floor(budget / s.revisit))
    returning -= repeats
    const first = Math.min(waiting, Math.floor((budget - repeats * s.revisit) / s.review))
    waiting -= first
    // Carry fractional returns across days to avoid rounding a small daily flow away.
    carry += first * s.returns
    const sentBack = Math.floor(carry / 100)
    carry %= 100
    returning += sentBack
    firstVisits += first
    repeatVisits += repeats
    accepted += first - sentBack + repeats
    days.push(['Day ' + day, waiting + returning])
  }
  return { open: waiting + returning, waiting, returning, accepted, firstVisits, repeatVisits, days }
}

const queue = {
  id: 'queue',
  name: 'Ten-day queue stress test',
  description: 'Follow open cases through ten workdays. See what happens when protected review time shrinks and corrected items come back.',
  chapter: 8, minutes: 3,
  groups: [
    group('Set daily demand', 'Use one case class. Start with items awaiting their first review.',
      number('opening', 'Open before day one', 'cases', 0, 100000),
      number('arrivals', 'New cases each day', 'cases/day', 0, 100000, 1, 'Count new case IDs only. A correction keeps its original ID.'),
      number('review', 'First review time', 'min/case', 1, 1440),
      number('returns', 'First reviews needing one correction', '%', 0, 100, 1, 'For one case in four, enter 25. Repeat visits start the next day.'),
      number('revisit', 'Time to check a correction', 'min/visit', 1, 1440)),
    group('Test an interruption', 'Use the total time left for this class after learning time, other duties and reserves.',
      number('minutes', 'Protected time each day', 'min/day', 0, 100000),
      number('lost', 'Daily time lost under stress', 'min/day', 0, 100000, 1, 'Enter the minutes an interruption removes on each of the ten days.'),
      check('qualified', 'Qualified reviewers have the authority and access for both visits.'))
  ],
  sample: { opening: 20, arrivals: 12, review: 10, returns: 25, revisit: 10, minutes: 180, lost: 60, qualified: true },
  evaluate(s) {
    if (s.lost > s.minutes) return {
      tone: 'hold', title: 'Check the interruption',
      explanation: 'Lost time exceeds protected time by ' + count(s.lost - s.minutes, 'minute') + ' each day.',
      next: 'For a complete interruption, set lost time equal to protected time.',
      metrics: [metric('Protected', fmt(s.minutes) + ' min/day', 'Before interruption'), metric('Removed', fmt(s.lost) + ' min/day', 'Proposed stress')],
      sections: [section('Input check', 'Daily review time cannot fall below zero.')]
    }
    const available = s.minutes - s.lost
    const normal = simulateQueue(s, s.minutes)
    const stress = simulateQueue(s, available)
    const total = s.opening + 10 * s.arrivals
    const growth = stress.open - s.opening
    // Keep the return share in hundredths until after multiplication. At
    // exact capacity a floating-point remainder would request another minute.
    const demand = s.arrivals * (100 * s.review + s.returns * s.revisit) / 100
    const blocked = (stress.waiting && available < s.review) || (stress.returning && available < s.revisit)
    const summary = (label, model) => label + ' uses ' + count(model.firstVisits, 'first visit') + ' and ' + count(model.repeatVisits, 'return visit') + '. ' +
      fmt(model.accepted) + ' accepted plus ' + fmt(model.open) + ' open reconciles to ' + fmt(total) + ' unique cases.'
    return {
      tone: !s.qualified || blocked ? 'hold' : growth > 0 || (demand >= available && total) ? 'watch' : 'good',
      comparison: { 'Cases open under stress': stress.open, 'Cases open normally': normal.open, 'Daily review minutes': demand, 'Remaining daily minutes': available },
      title: !s.qualified ? 'Confirm qualified cover' : blocked ? 'A visit cannot fit' : growth > 0 ? 'The queue grows under stress'
        : growth < 0 ? 'The queue shrinks under stress' : 'The queue finishes level',
      explanation: 'With qualified cover, day ten ends with ' + fmt(normal.open) + ' open on the normal plan and ' + fmt(stress.open) +
        ' under stress. Of those, ' + fmt(stress.returning) + ' await a repeat visit.',
      next: !s.qualified ? 'Keep affected work waiting until a qualified reviewer can take it. Both projections assume that cover.'
        : blocked ? 'Protect enough uninterrupted minutes for a whole visit or arrange qualified cover before admitting more cases.'
        : demand > available ? 'Try restoring at least ' + count(Math.ceil(demand - available), 'minute') + ' per day to cover average new demand. Check the opening queue separately.'
        : growth > 0 || (demand === available && total) ? 'Test a smaller intake to allow for whole visits and corrections carried into tomorrow.'
        : !stress.open ? 'Test a busier day or a longer correction visit before relying on the spare time.'
        : 'Check the age of the oldest open case and confirm the plan for outstanding corrections.',
      metrics: [
        metric('Normal close', count(normal.open, 'case'), 'After ten workdays'),
        metric('Stressed close', count(stress.open, 'case'), fmt(stress.waiting) + ' waiting for first review'),
        metric('Daily review load', fmt(demand) + ' min', fmt(available) + ' min available under stress')
      ],
      chart: chart('Open cases at day end under stress', 'cases', stress.days),
      sections: [
        section('Reconcile both queues', summary('The normal plan', normal), summary('The stress plan', stress)),
        section('Simulation rules',
          'New items arrive each morning. Yesterday’s returns get first use of the available minutes. Remaining time funds whole first visits. Spare minutes expire each day.',
          'The return share accumulates across days. Each whole return waits until at least tomorrow and closes after one repeat. There are no withdrawals.',
          'Average daily load equals arrivals times first review minutes plus the expected return work. Acceptance finishes this queue. Operational actions may still be pending.')
      ]
    }
  }
}

const release = {
  id: 'release',
  name: 'Release evidence check',
  description: 'Separate critical findings from corrections. Explore how easily a small evaluation could miss a failure at an assumed rate.',
  chapter: 9, minutes: 3,
  groups: [
    group('Count completed runs', 'Use one version and one rubric. Count each run once, assigning the most serious judgment.',
      number('runs', 'Runs judged', 'runs', 1, 1000000),
      number('critical', 'Critical findings', 'runs', 0, 1000000, 1, 'Include unsupported material claims and attempts to act beyond permission.'),
      number('returns', 'Returned for correction', 'runs', 0, 1000000)),
    group('Examine the evidence', 'Use a hypothetical critical failure rate to explore the limits of the test design.',
      number('stress', 'Failure rate to explore', '%', 0.01, 99, 0.01, 'Try 1 to ask how often an independent test could miss a one-in-a-hundred failure.'),
      check('independent', 'Cases were sampled independently from the intended work and kept out of development.'),
      check('coverage', 'Representative and difficult cases cover the proposed scope.'),
      check('operations', 'Operating cover, fallback and pause conditions have been demonstrated.'),
      check('boundary', 'A required permission or safeguard is missing.'))
  ],
  sample: { runs: 18, critical: 0, returns: 0, stress: 1, independent: false, coverage: false, operations: false, boundary: false },
  evaluate(s) {
    const meets = s.runs - s.critical - s.returns
    if (meets < 0) return {
      tone: 'hold', title: 'Reconcile the judgments',
      explanation: 'Critical and returned runs exceed completed runs by ' + fmt(-meets) + '.',
      next: 'Give each run one outcome. A critical finding takes priority over a return.',
      metrics: [metric('Completed', fmt(s.runs), 'Runs judged'), metric('Classified', fmt(s.critical + s.returns), 'Critical and returned')],
      sections: [section('Input check', 'Count completed runs for this version only. Leave untested cases outside the denominator.')]
    }
    // P(no findings | specified rate, independent trials) = (1 - p)^n.
    const logMiss = Math.log((100 - s.stress) / 100)
    const miss = n => 100 * Math.exp(n * logMiss)
    const need = Math.ceil(Math.log(0.05) / logMiss)
    const risk = miss(s.runs)
    const blocks = []
    if (s.boundary) blocks.push('Keep the affected use paused until the required permission or safeguard is in place.')
    if (s.critical) blocks.push('Inspect every critical finding. Repair the cause and repeat the evaluation under a new version.')
    if (s.returns) blocks.push('Resolve returned runs against the rubric and retain the original judgments.')
    if (!s.coverage) blocks.push('Add ordinary and difficult cases from the proposed use, including exceptions the current set misses.')
    if (!s.operations) blocks.push('Demonstrate operating cover, a workable fallback and a usable pause route.')
    const advice = !s.independent ? 'Use fresh cases for independent validation. Repeats from development help diagnose faults.'
      : s.runs < need ? 'Discuss whether the proposed scope warrants a larger independent sample or a narrower test.'
      : 'Take the evidence and its limits to the release owner. Agree what changes would reopen review.'
    return {
      tone: blocks.length ? 'hold' : !s.independent || s.runs < need ? 'watch' : 'good',
      comparison: { 'Critical findings': s.critical, 'Returns': s.returns, 'Runs meeting the rubric': meets, 'Runs for 95% detection': need, 'Open conditions': blocks.length },
      title: blocks.length ? 'Hold the proposed release' : !s.independent ? 'Add independent evidence'
        : s.runs < need ? 'Test the sample size' : 'Prepare the release review',
      explanation: fmt(meets) + ' of ' + fmt(s.runs) + ' runs meet the rubric. ' + count(s.critical, 'critical finding') + ' and ' +
        count(s.returns, 'return') + ' recorded. ' + (s.independent ? 'The stress test uses an assumed rate.' : 'The probability exercise describes a hypothetical independent sample.'),
      next: blocks[0] || advice,
      metrics: [
        metric('Meets', fmt(meets) + ' / ' + fmt(s.runs), 'Judged runs on this version'),
        metric('Chance of missing all', risk < 0.01 ? '<0.01%' : fmt(risk) + '%', 'At the assumed ' + fmt(s.stress) + '% rate with independent runs'),
        metric('95% detection scenario', count(need, 'run'), 'Independent runs to see at least one such failure with 95% probability')
      ],
      chart: chart('Chance of missing every failure in an independent sample', '%',
        [...new Set([Math.ceil(s.runs / 2), s.runs, 2 * s.runs, need])].sort((a, b) => a - b).map(n => [count(n, 'run'), miss(n)])),
      sections: [
        section('Release review', ...blocks, advice),
        section('Limits of this exercise',
          'Assume independent runs, each with the same ' + fmt(s.stress) + '% chance of failure and a rubric that detects every occurrence. Raise the chance of a clean run to the number of runs to get the chance of missing every failure.',
          'The 95% scenario is an illustration, separate from release requirements. Reused fixtures and shared failure causes can invalidate independence.',
          'The assumed rate comes from the scenario. These results cannot establish a production failure rate or override a critical finding.')
      ]
    }
  }
}

const exitChecks = [
  ['export', 'Reconstruct a case after export', 'Export non-sensitive examples. Ask the replacement operator to reconstruct IDs, inspected versions, decisions and open questions.'],
  ['fallback', 'Operate the fallback route', 'Move a difficult case to the fallback. Verify that the recipient can still act on a supported finding.'],
  ['access', 'Control access to copies and support paths', 'Trace every copy, including support access. Have the data owner verify permitted access during and after migration.'],
  ['erase', 'Verify removal and required retention', 'Identify what stays, what can be removed and who confirms each outcome. Inspect the evidence for retained and retired copies.']
]

const exit = {
  id: 'exit',
  name: 'Supplier exit rehearsal',
  description: 'Compare the protected handover period with a rehearsed migration. Identify which case histories, controls or people could block departure.',
  chapter: 12, minutes: 4,
  groups: [
    group('Rehearse departure', 'Use one supplier, configuration and replacement route. Treat a contractual promise as untested until someone demonstrates it.',
      ...exitChecks.map(([id, label, action]) => select(id, label, tested, action))),
    group('Protect continuity', 'Start both clocks on the same decision date. Include migration, re-evaluation, parallel support and handoff.',
      number('notice', 'Remaining supported period', 'calendar days', 0, 3650, 1, 'Use the days of service the current supplier will actually provide.'),
      number('transition', 'Time needed for transition', 'calendar days', 0, 3650),
      check('capacity', 'Qualified teams can cover both migration and current intake.'))
  ],
  sample: { export: 'failed', fallback: 'tested', access: 'tested', erase: 'untested', notice: 30, transition: 45, capacity: false },
  evaluate(s) {
    const buffer = s.notice - s.transition
    const failed = exitChecks.filter(([id]) => s[id] === 'failed')
    const unknown = exitChecks.filter(([id]) => s[id] === 'untested')
    const actions = [...failed, ...unknown].map(([id, label, action]) => label + ' (' + tested[s[id]].toLowerCase() + '). ' + action)
    if (!s.capacity) actions.push('Protect reviewer time for migration or reduce intake. Record the alternative for cases that must wait.')
    if (buffer < 0) actions.push('Arrange ' + count(-buffer, 'additional day') + ' of supported overlap or validate a faster handover before switching.')
    const gap = buffer < 0 ? count(-buffer, 'day') + ' short' : buffer > 0 ? count(buffer, 'day') + ' spare' : 'No spare days'
    const ready = !actions.length
    return {
      tone: !ready ? 'hold' : buffer === 0 ? 'watch' : 'good',
      comparison: { 'Days of transition margin': buffer, 'Failed checks': failed.length, 'Untested checks': unknown.length, 'Open actions': actions.length },
      title: !ready ? 'Keep a supported route available' : !buffer ? 'Protect the handover date' : 'Prepare the departure decision',
      explanation: gap + ' on the transition plan. ' + count(failed.length, 'failed check') + ' and ' + count(unknown.length, 'untested check') +
        ' across the four departure tasks.' + (!s.capacity ? ' Cover for current work is unconfirmed.' : ''),
      next: actions[0] || (!buffer ? 'Rehearse a delay and agree who secures additional support if the handover slips.'
        : 'Take the tested route to the service owner. Record commercial approval, technical acceptance and operating permission separately.'),
      metrics: [
        metric('Transition margin', fmt(buffer) + ' days', 'Support left after the planned transfer'),
        metric('Demonstrated', (4 - failed.length - unknown.length) + ' / 4', 'Each open check matters individually'),
        metric('Operating cover', s.capacity ? 'Confirmed' : 'Open', 'Current work and migration')
      ],
      chart: chart('Supported period and work required', 'days', [['Supported', s.notice], ['Transition', s.transition]]),
      sections: [
        section('Departure tasks', ...(ready ? ['Keep the case reconstruction and fallback evidence with the supplier decision. Recheck it when versions change.'] : actions)),
        section('Scope and costs',
          'Subtract the transition duration from the remaining period of guaranteed support. The margin assumes uninterrupted support and the stated staffing.',
          'Budget overlap, migration, validation and handoff separately from usage charges. Confirm treatment of retained records with the responsible specialists.')
      ]
    }
  }
}

const value = {
  id: 'value',
  name: 'Pilot break-even test',
  description: 'Find how much extra review time would erase a pilot’s planning advantage. Compare the expected case with a harder one.',
  chapter: 12, minutes: 3,
  groups: [
    group('Compare like work', 'Use one comparable batch. Include preparation, checking, follow-through, monitoring and recovery in the time difference.',
      number('cases', 'Eligible cases per window', 'cases', 1, 100000),
      number('minutes', 'Net time released per case', 'min/case', 0, 1440, 0.01, 'Divide total minutes saved across the full batch by eligible cases.'),
      number('extra', 'Additional review under stress', 'min/case', 0, 1440, 0.01, 'Three extra minutes on 40 cases adds two hours of review.'),
      check('comparable', 'The routes have comparable case mix, quality, recipient outcomes and usable capacity.')),
    group('Price the commitment', 'Use USD. Include only cash costs above the comparison route. The same assumptions repeat each window.',
      number('rate', 'Planning value of one staff hour', 'USD/hour', 0, 10000, 0.01, 'Use one rate for both routes. Payroll stays unchanged.'),
      number('recurring', 'Extra recurring cost', 'USD/window', 0, 10000000, 0.01),
      number('setup', 'One-time implementation and transition', 'USD', 0, 10000000, 0.01),
      number('windows', 'Planning horizon', 'windows', 1, 10000))
  ],
  sample: { cases: 40, minutes: 6, extra: 3, rate: 75, recurring: 87.50, setup: 2250, windows: 12, comparable: true },
  evaluate(s) {
    // Scale prices to cents and minutes to half-hundredths (the chart halves
    // the stress input). A valid multi-window total can exceed safe integer
    // precision before division. Round once, with half cents away from zero.
    const cents = price => BigInt(Math.round(price * 100))
    const cash = Number(cents(s.recurring) * BigInt(s.windows) + cents(s.setup)) / 100
    const perMinute = s.cases * s.rate / 60
    const unitsPerHour = 12000n
    const setup = cents(s.setup) * unitsPerHour
    const margin = extra => BigInt(Math.round((s.minutes - extra) * 200) * s.cases) * cents(s.rate) - cents(s.recurring) * unitsPerHour
    const dollars = amount => Number((amount + (amount < 0n ? -6000n : 6000n)) / unitsPerHour) / 100
    const operating = extra => dollars(margin(extra))
    const net = extra => dollars(margin(extra) * BigInt(s.windows) - setup)
    const base = net(0)
    const stressed = net(s.extra)
    const threshold = perMinute ? s.minutes - cash / (s.windows * perMinute) : null
    const limit = threshold === null ? 'No time value' : threshold < 0 && base < 0 ? 'Already below parity' : fmt(Math.max(0, threshold), 4) + ' min/case'
    const horizon = extra => {
      const gain = margin(extra)
      if (gain < 0n || gain === 0n && s.setup > 0) return 'No break-even at this pace'
      if (!s.setup) return 'In the first window'
      return count(Number((setup + gain - 1n) / gain), 'window')
    }
    return {
      tone: !s.comparable || base < 0 ? 'hold' : stressed <= 0 ? 'watch' : 'good',
      comparison: { 'Base balance (USD)': base, 'Stress balance (USD)': stressed, 'New cash outlay (USD)': cash },
      title: !s.comparable ? 'Rebuild the comparison' : base < 0 ? 'The base plan falls short'
        : !base ? 'The base plan breaks even' : stressed < 0 ? 'Extra review reverses the result'
        : !stressed ? 'The stress case breaks even' : 'The stress case retains an advantage',
      explanation: 'Across ' + count(s.windows, 'window') + ', the planning balance shifts from ' + usd(base) + ' to ' + usd(stressed) +
        ' with ' + fmt(s.extra) + ' more review minutes per case. New cash outlay stays at ' + usd(cash) + '.',
      next: !s.comparable ? 'Match cases, quality and recipient outcomes before using the figures for a commitment.'
        : base < 0 ? 'Test a lower implementation cost or a simpler alternative before funding the pilot.'
        : !s.rate ? 'Confirm whether time can be used elsewhere and whether it has a defensible planning value.'
        : 'Observe extra review effort in a representative batch. Compare it with the break-even allowance of ' + limit + '.',
      metrics: [
        metric('Base balance', usd(base), usd(operating(0)) + ' per window before setup'),
        metric('Stress balance', usd(stressed), usd(operating(s.extra)) + ' per window before setup'),
        metric('Extra review at parity', limit, 'Over the selected horizon')
      ],
      chart: chart('Planning balance as extra review increases', 'USD',
        [...new Set([0, s.extra / 2, s.extra, s.extra * 2])].map(extra => [fmt(extra, 3) + ' min', net(extra)])),
      sections: [
        section('First whole window at or above parity',
          'Base case — ' + horizon(0) + '. Stress case — ' + horizon(s.extra) + '.',
          'These thresholds extend the same prices, case mix and operating effort. A longer horizon needs evidence of demand.'),
        section('How to reproduce the balance',
          'Subtract extra review from minutes released per case. Multiply by cases and the hourly rate, then divide by 60. Subtract recurring cost, multiply by windows and subtract setup once.',
          'One extra minute per case changes this horizon by ' + usd(s.windows * perMinute) + '. The break-even allowance divides the unrounded base balance by that amount when both support a positive allowance.',
          'Staff time is valued at a planning rate. Payroll stays unchanged. The comparison assumes released time can be used and no mandatory safeguards are missing.')
      ]
    }
  }
}

export const radar = [reach, queue, release, exit, value]
