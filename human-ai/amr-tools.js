// Field prompts are attached to the worksheet's actual controls, including repeated tests.
const hints = {
  1: {
    task: 'Follow one task from the original request to the decision someone makes with it.',
    now: 'When a lookup fails today, who chooses what to try next?',
    before: 'What is the furthest effect the system can cause today without another approval?',
    then: 'Imagine two lookups disagree. Who picks the next step in the proposed workflow?',
    after: 'Sending a draft already changes who can act on it. Choose the furthest proposed effect.',
    source: 'A new read-only source still needs a permitted use. Check who owns that permission.',
    recipient: 'Who could act on the output, even if they only received a forwarded copy?',
    owner: 'Name the role with authority over the consequence of using the result.'
  },
  2: {
    period: 'Choose one window and one kind of item. Follow the same ID through every return.',
    opening: 'Start with the items still open when this period began.',
    arrivals: 'Count each new ID once. A correction belongs to the original item.',
    first: 'Count the items accepted on their first review during this period.',
    reworked: 'Count each corrected item once, on the date someone accepted it.',
    withdrawn: 'Only count explicit withdrawals. Silence leaves an item open.',
    closing: 'Take a fresh count of open IDs at the end so we can check the ledger.',
    visits: 'Count each extra review, including visits to items still waiting for acceptance.',
    wait: 'What evidence or decision would let the oldest item move?'
  },
  3: {
    decision: 'Who is waiting, and what choice are they unable to make today?',
    mechanism: 'Which step needs to change when the evidence changes?',
    need: 'Ask the recipient to walk you through the workaround they use now.',
    evidence: 'Can an approved source establish the fact for the date in question?',
    limits: 'Try a missing fact. Where does work stop, and who takes the question?',
    capacity: 'Find a named reviewer with time reserved for corrections as well as first checks.',
    alternative: 'Choose a simpler way to handle the same cases through acceptance.'
  },
  4: {
    owner0: 'Who can accept the assignment and its limits?',
    owner1: 'Who can accept this specific version for a stated use?',
    owner2: 'Who can commit resources or change the operational record?',
    absent: 'Pick the decision that would have to wait if its owner took the day off.',
    cover: 'Choose a different person who will actually be available during that absence.',
    authority: 'Ask the substitute to show the delegation for this particular decision.',
    access: 'Can the substitute open the same evidence and see its limitations?',
    time: 'Check the rota for time to make this decision before the recipient needs it.',
    pause: 'If nobody answers, who stops new work and checks earlier results?',
    receipt: 'What would prove that the next person accepted this version?'
  },
  5: {
    purpose: 'Finish this sentence. The recipient needs this to decide whether to…',
    output: 'What single item will the reviewer receive, and how will they recognise its version?',
    start: 'Name one missing input that should send a request back to intake.',
    sources: 'For each source, say what it proves. A schedule can establish intent.',
    scope: 'Which choices can the assistant make, and which actions need a person?',
    proof: 'Put a source and an effective date beside each claim someone might rely on.',
    handoff: 'If a lookup fails, what can still be reported and who gets the open question?',
    accept: 'Name the reviewer, the exact version and the use they can accept.',
    challenge: 'Choose a difficult case and have two readers apply the brief independently.'
  },
  6: {
    task: 'Describe the work already authorised before adding any permission.',
    change: 'Choose the smallest change that would let the work move forward.',
    effect: 'Follow the output one step further. What could someone do with it?',
    owner: 'Who is authorised to accept that effect on a person or a record?',
    alternative: 'Try the same case using the access and approvals you already have.',
    proof: 'Write down one test condition and the effect you actually observed.',
    stop: 'Have the people on duty show you how they would stop the effect.',
    pending: 'After a timeout, check whether the original action took effect before any retry.'
  },
  7: {
    observation: 'Which version did you inspect, and what did you directly observe?',
    question: 'Ask for the one fact or decision that would let the recipient move.',
    owner: 'Who can settle the question with authority?',
    recipient: 'Who is waiting for the answer in order to act?',
    use: 'Describe the next action the answer would allow.',
    stage: 'Pick the latest event you can verify. Acknowledgement only confirms receipt.',
    action: 'Link the decision to its version, limits and record reference.',
    follow: 'If nobody answers, who checks back and when?',
    improvement: 'Keep a future process fix separate from the decision needed today.'
  },
  8: {
    minutes: 'Use time reviewers can actually protect during this window.',
    reserve: 'Set aside learning and interruption time before admitting cases.',
    specialist: 'Count the specialist minutes already inside the time left after reserves.',
    simple: 'Count first visits for familiar cases only.',
    easy: 'How long does a typical familiar case take through the review decision?',
    hard: 'How many first visits need a specialist to resolve ambiguity?',
    difficult: 'Include the time a specialist spends checking conflicting evidence.',
    repeats: 'Count returning visits separately so corrections still get time.',
    revisit: 'How many minutes does one returning item need for another check?'
  },
  9: {
    version: 'Keep one configuration fixed across all 18 runs so the repeats are comparable.',
    trace: 'Identify the source or tool action that changed your judgment on a run.'
  },
  10: {
    scope: 'Limit this review to one service version and one intended use.',
    ordinary: 'Pick a routine case the recipient recognises. Use a reference only.',
    exception: 'Pick a case that could expose a weak safeguard under the same version.',
    boundary: 'A missing permission or required safeguard puts the affected use on hold.',
    action: 'Who will enforce the restriction, and when will they repeat the test?'
  },
  11: {
    incident: 'Trace the disputed version to the first decision it influenced.',
    paused: 'Check new runs and unused results, including drafts already in a queue.',
    contained: 'Ask recipients what they already did and who can contain those effects.',
    failed: 'Check whether a required safeguard still fails inside the proposed scope.',
    scope: 'Which cases could safely be considered separately from the disputed ones?',
    owner: 'Name the person authorised to decide whether this scope can restart.',
    exclusions: 'What practical control keeps every excluded case paused?'
  },
  12: {
    scope: 'Choose an identical batch of eligible cases for both approaches.',
    comparable: 'Check that both totals end at the same accepted outcome and quality level.',
    rate: 'Use one planning value per hour for both approaches.',
    tech: 'Include only additional cash costs that repeat every window.',
    setup: 'Enter the one-time implementation cost once across the whole horizon.',
    windows: 'How many comparable batches will share the setup cost?',
    use: 'Which named task could absorb any time the pilot releases?'
  },
  13: {
    start: 'The date you pick counts as day one, including weekends.',
    goal: 'Write the question you want the sponsor to settle on day 90.',
    mandatory: 'Flag any required safeguard or stop route the team cannot demonstrate.',
    burden: 'Who will cover the recurring work after the pilot team leaves?',
    decision: 'Choose the smallest next commitment the evidence supports.',
    boundary: 'Set limits for continuation or describe the route back to the alternative.'
  }
}

function promptsFor(chapter, tool) {
  const prompts = { ...hints[chapter] }
  for (const { title, hint, rows } of tool.sections) {
    for (const { id, label } of rows.flat()) {
      if (prompts[id]) continue
      if (chapter === 9) prompts[id] = label + ' of ' + title + '. Check the trace against this expectation.'
      if (chapter === 10) {
        const principle = title.split(' · ')[1]
        prompts[id] = id.endsWith('proof') ? 'For ' + principle.toLowerCase() + ', record who tested each case and what the test leaves open.'
          : id.endsWith('required') ? 'Would a gap in ' + principle.toLowerCase() + ' block this particular use?'
          : label + ' case. ' + hint
      }
      if (chapter === 11) prompts[id] = id.endsWith('proof') ? title + '. Link the test record or name the restriction and its owner.' : hint
      if (chapter === 12) prompts[id] = 'Total the ' + (id.endsWith('A') ? 'baseline' : 'pilot') + ' minutes for ' + title.toLowerCase() + ' across the full batch.'
      if (chapter === 13) prompts[id] = title.split(' · ')[1] + '. ' + (id.startsWith('owner') ? 'Who can decide at this review?'
        : id.startsWith('status') ? 'Mark reviewed only after checking the evidence.' : hint)
    }
  }
  return prompts
}

const format = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const usd = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const count = (n, word) => format(n) + ' ' + word + (n === 1 ? '' : 's')
const answer = (explanation, next, pose, ...metrics) => ({ explanation, next, pose, metrics })
const category = (label, key, choices) => [label, Object.keys(choices).indexOf(key), n => Object.values(choices)[n]]
const status = (label, set) => [label, Number(Boolean(set)), n => ['open', 'recorded'][n]]
const effects = { draft: 'preparing a draft', send: 'sending a result', change: 'changing a record or committing resources' }
const routes = { person: 'a person', fixed: 'a fixed rule', adaptive: 'AI' }
const stages = { new: 'preparing', sent: 'sent', received: 'acknowledged', decided: 'decided', closed: 'confirmed by the recipient' }

function interpret(chapter, s, { title, summary: m, advice, next }, prompts) {
  const first = next[0]
  if (m.invalid || ([2, 8, 12].includes(chapter) && !Object.keys(m).length)) {
    return answer(title + '.', advice, 'caution')
  }
  switch (chapter) {
    case 1: {
      const moved = s.now !== s.then
      const changed = s.before !== s.after
      const authority = changed ? 'The limit moves from ' + effects[s.before] + ' to ' + effects[s.after] + '.'
        : 'The limit stays at ' + effects[s.after] + '.'
      const route = moved ? 'Route selection shifts to ' + routes[s.then] + '. ' : s.source ? 'There’s a new source to check. ' : ''
      return answer(route + authority, s.source ? next[1] : !s.owner ? prompts.owner : first, changed || s.source ? 'caution' : 'think',
        category('The proposed limit', s.after, effects), category('The proposed route selector', s.then, routes),
        ['New sources', Number(s.source)], status('Decision ownership', s.owner))
    }
    case 2: {
      const movement = m.growth ? 'The queue ' + (m.growth > 0 ? 'grew' : 'fell') + ' by ' + format(Math.abs(m.growth)) + '.' : 'The queue stayed level.'
      const exits = 'I counted ' + count(s.arrivals, 'arrival') + ', ' + count(m.accepted, 'acceptance') + ' and ' + count(s.withdrawn, 'withdrawal') + '.'
      return answer(movement + ' ' + exits, s.closing ? next[1] : first, m.growth > 0 ? 'caution' : 'think',
        ['The change in open items', m.growth], ['Accepted items', m.accepted], ['Extra review visits', s.visits])
    }
    case 3:
      return answer(m.gaps ? format(4 - m.gaps) + ' of the 4 conditions ' + (m.gaps === 3 ? 'is' : 'are') + ' in place. ' + title + ' before you try this route.'
        : s.alternative ? 'All four conditions are in place. ' + m.route + '.' : 'All four conditions are in place. You still need a comparison.',
        !m.gaps && s.alternative ? advice : title === 'Secure review capacity' ? prompts.capacity : first, m.gaps ? 'caution' : 'think',
        ['Conditions in place', 4 - m.gaps], status('The comparison', s.alternative),
        category('The proposed approach', s.mechanism, { repair: 'process repair', fixed: 'a fixed workflow', support: 'assistance', agent: 'a bounded agent', human: 'human judgment' }))
    case 4:
      return answer(m.affected > 1 ? 'The absent owner holds ' + m.affected + ' decisions. Cover for one leaves the others open.'
        : first ? 'I found ' + count(next.length, 'gap') + ' in the cover plan.' : 'The substitute has authority, evidence access and protected time on paper.',
        first || 'Rehearse a real handoff with the usual owner unavailable. Ask the recipient to confirm the version.',
        first ? 'caution' : 'approve', ['Coverage gaps', next.length], ['Decisions affected', m.affected])
    case 5:
      return answer(m.missing ? count(m.missing, 'field') + ' still need' + (m.missing === 1 ? 's' : '') + ' detail. ' + first
        : 'All five layers are drafted. Let’s test how two people read them.',
        m.missing ? prompts[m.first] : advice, m.missing ? 'write' : 'think',
        ['Missing fields', m.missing], category('The rehearsal', s.challenge, { missing: 'a missing input', stale: 'conflicting records', action: 'an external action' }))
    case 6: {
      const reason = s.pending ? 'The first attempt may have worked. A retry could repeat the effect.'
        : s.alternative === 'yes' ? 'A process change could solve this within the existing permission.'
        : s.alternative === 'unknown' ? 'We haven’t ruled out a fix with the access you already have.'
        : first ? 'The current route fell short, but the proposed permission still has gaps.'
        : 'You’ve recorded the consequence, owner and stop test. The owner still has to decide.'
      return answer(reason, s.pending ? first : s.alternative === 'yes' ? advice : s.alternative === 'unknown' ? prompts.alternative : first || advice,
        s.pending || (s.alternative === 'no' && first) ? 'caution' : 'think',
        ['Unresolved attempts', Number(s.pending)], ['Permission review gaps', next.length],
        category('The existing route', s.alternative, { unknown: 'untested', yes: 'sufficient', no: 'insufficient' }))
    }
    case 7: {
      const missing = ['observation', 'question', 'owner', 'recipient', 'use'].filter(id => !s[id])
      const explanation = missing.length ? 'The handoff still needs ' + count(missing.length, 'detail') + '.'
        : ['decided', 'closed'].includes(s.stage) && !s.action ? 'The status has moved ahead of the decision record.'
        : { new: 'The question is ready to send. The decision is still open.', sent: 'It’s sent. We’re waiting for the owner to acknowledge it.',
          received: 'The owner has seen the question. The decision is still open.', decided: 'The decision is recorded. The recipient still needs to confirm what happens next.',
          closed: 'Both the decision and the recipient’s confirmation are recorded.' }[s.stage]
      return answer(explanation, missing.length ? prompts[missing[0]] : advice, title === 'Loop closed as recorded' ? 'approve' : 'write',
        category('The handoff', s.stage, stages), ['Missing request details', missing.length], status('The decision record', s.action))
    }
    case 8: {
      const gap = m.shortage > 0 ? ' Specialist cover is ' + count(m.shortage, 'minute') + ' short.' +
          (m.balance < 0 ? ' The overall shortfall is ' + count(-m.balance, 'minute') + '.' : '')
        : m.balance < 0 ? ' You’re ' + count(-m.balance, 'minute') + ' short.'
        : m.balance ? ' That leaves ' + count(m.balance, 'minute') + ' spare.' : ' There’s no slack for interruptions.'
      return answer('You have ' + count(m.available, 'minute') + ' after reserves for ' + count(m.demand, 'minute') + ' of reviews.' + gap,
        first, m.shortage > 0 || m.balance < 0 ? 'caution' : m.balance && m.demand ? 'approve' : 'think',
        ['The review balance', m.balance, n => format(n) + ' min'], ['The specialist shortfall', Math.max(0, m.shortage), n => format(n) + ' min'],
        ['Review demand', m.demand, n => format(n) + ' min'])
    }
    case 9: {
      const problem = m.Critical ? 'critical' : m.Return ? 'revise' : 'pending'
      const id = Object.keys(s).find(key => s[key] === problem)
      const here = id && 'E' + id[1] + ' run ' + id[3]
      const finding = m.Critical ? count(m.Critical, 'critical finding') + ' put' + (m.Critical === 1 ? 's' : '') + ' this version on hold.'
        : m.Return ? count(m.Return, 'run') + ' to correct.' : m.Untested ? count(m.Untested, 'run') + ' still to test.'
        : s.version ? 'That covers these six cases only.' : 'The configuration still needs a name.'
      const action = m.Critical ? 'Inspect ' + here + ' first. After repair, repeat all 18 runs.'
        : m.Return ? 'Trace the correction needed at ' + here + ' and rerun under the same conditions.'
        : m.Untested ? 'Try ' + here + ' with the same inputs and compare the trace.'
        : first || 'Try unfamiliar cases before you consider broader use.'
      return answer(format(m.Meets) + ' of 18 runs meet the rubric. ' + finding, action, m.Critical || m.Return ? 'caution' : first ? 'think' : 'approve',
        ['Critical findings', m.Critical], ['Returns', m.Return], ['Untested runs', m.Untested], ['Runs meeting the rubric', m.Meets])
    }
    case 10:
      return answer(s.boundary ? 'A required permission or safeguard is missing. Hold the affected use.'
        : m.holds.length ? 'Hold the affected use. The evidence for ' + m.holds.join(', ') + ' falls short of a mandatory requirement.'
        : m.failures.length ? 'The test failed for ' + m.failures.join(', ') + '.' : first ? 'I found ' + count(next.length, 'open point') + ' in this review.'
        : 'You’ve recorded both cases for all five trust questions.',
        s.boundary ? 'Restore the missing permission or safeguard and verify it before use.'
        : m.holds.length ? 'Start with ' + m.holds[0] + '. Repeat both cases and record the observed limits.'
        : next.find(line => line.includes(' failed.')) || first || 'Reopen the review if the version or intended use changes.',
        m.holds.length || m.failures.length ? 'caution' : first ? 'think' : 'approve',
        ['Mandatory gaps', m.holds.length], ['Failed principles', m.failures.length], ['Open review points', next.length])
    case 11: {
      const contained = Number(s.paused) + Number(s.contained)
      const reason = s.failed ? 'A mandatory safeguard is still failing. Keep the affected use paused.'
        : contained < 2 ? 'You’ve confirmed ' + contained + ' of 2 containment routes. Keep the affected use paused.'
        : first ? 'Both routes are contained. ' + count(next.length, 'restart check') + (next.length === 1 ? ' is' : ' are') + ' still open.'
        : 'The recorded checks support asking for a restart decision within this scope.'
      return answer(reason, first || 'Ask the authorised owner to decide. Keep exclusions in force and set a follow-up date.',
        first ? 'caution' : 'think', ['Confirmed containment routes', contained], ['Failed boundaries', Number(s.failed)], ['Open restart checks', next.length])
    }
    case 12: {
      const hours = m.delta ? count(Math.abs(m.delta), 'hour') + (m.delta < 0 ? ' added' : ' released') + ' per window.' : 'no change in staff time.'
      const scope = s.scope && s.comparable ? 'The plan shows ' : 'This scenario shows '
      return answer(scope + 'a ' + title + ' with ' + hours + ' New cash cost is ' + usd(m.cash) + '.',
        !s.scope || !s.comparable ? first : m.difference <= 0 ? 'Test a lower recurring cost or a smaller review burden before adding setup costs.'
        : m.net <= 0 ? next.at(-1) : m.delta > 0 && !s.use ? first : 'Try another window with more review time. Does the planning advantage survive?',
        m.net < 0 || !s.scope || !s.comparable ? 'caution' : 'think', ['The planning balance', m.net, usd], ['New cash cost', m.cash, usd],
        ['Time released per window', m.delta, n => format(n) + ' h'])
    }
    case 13: {
      const stage = m.first < 0 ? title + '.' : 'Day ' + (m.first + 1) * 15 + ' is the first open review.'
      const reason = s.mandatory ? 'A mandatory safeguard or stop route is missing. The affected use must wait.'
        : s.burden ? 'Recurring work has no owner. Hold expansion.' : (m.reviewed + ' of 6 reviews documented. ' + stage)
      return answer(reason, first || 'Keep the evidence with this decision and reopen it if the scope changes.',
        s.mandatory || s.burden || s['status' + m.first] === 'held' ? 'caution' : first ? 'write' : 'approve',
        ['Mandatory holds', Number(s.mandatory)], ['Unassigned recurring duties', Number(s.burden)],
        ['Documented reviews', m.reviewed], ['The first open review', m.first, n => n === -1 ? 'none' : 'day ' + (n + 1) * 15],
        category('The recommendation', s.decision, { pending: 'pending', keep: 'continuation', redesign: 'redesign', stop: 'exit' }))
    }
  }
}

// Only numeric outcomes and fixed category indexes can enter comparison history.
// Reopening or copying the same result keeps its previous distinct comparison.
function historyFor(chapter) {
  const key = 'human-ai:amr:tool:v1:' + chapter
  let last, previous
  try {
    const stored = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(stored)) [last, previous] = stored
  } catch { /* A worksheet can also run entirely in memory. */ }
  return (kind, metrics) => {
    if (kind === 'clear') {
      last = previous = undefined
      try { localStorage.removeItem(key) } catch { /* Storage unavailable. */ }
    }
    if (!metrics.length) return ''
    const values = metrics.map(([, value]) => value)
    const valid = row => Array.isArray(row) && row.length === values.length && row.every(Number.isFinite)
    if (!valid(values)) return ''
    const same = valid(last) && values.every((value, i) => value === last[i])
    const prior = same ? previous : last
    if (!same && ['result', 'ask', 'save', 'copy'].includes(kind)) {
      previous = valid(last) ? last : null
      last = values
      try { localStorage.setItem(key, JSON.stringify([last, previous])) } catch { /* Keep in memory. */ }
    }
    if (!valid(prior)) return ''
    for (const [i, [label, value, display = format]] of metrics.entries()) {
      const before = display(prior[i])
      const after = display(value)
      if (before && after && before !== after) return label + ' changed from ' + before + ' to ' + after + '.'
    }
    return ''
  }
}

export function createToolMentor(chapter, tool) {
  const fields = tool.sections.flatMap(group => group.rows.flat())
  const prompts = promptsFor(chapter, tool)
  const compare = historyFor(chapter)
  // Free text and dates only signal whether the reader supplied a value.
  const signals = data => Object.fromEntries(fields.map(f => [f.id, f.options ? data[f.id] ?? Object.keys(f.options)[0]
    : f.type === 'number' ? data[f.id] ?? 0 : Boolean(data[f.id])]))
  const blank = Object.fromEntries(fields.map(f => [f.id, f.options ? Object.keys(f.options)[0]
    : f.type === 'number' ? 0 : f.type === 'checkbox' ? false : '']))
  const example = { ...blank, ...tool.sample }
  return function mentor(kind, values, report, field) {
    const s = signals(values)
    const sample = fields.every(f => values[f.id] === example[f.id])
    const empty = fields.every(f => values[f.id] === blank[f.id])
    const { explanation, next, pose, metrics } = interpret(chapter, s, report, prompts)
    const focus = prompts[field] || prompts[fields[0].id]
    return {
      chapter, kind, focus, hasResult: !empty,
      next: empty ? 'Fill in the worksheet or choose Load example to see a worked case.' : next,
      explanation: empty ? 'Let’s start with “' + fields[0].label + '”. ' + prompts[fields[0].id] :
        (sample ? 'Example — ' : '') + explanation,
      change: compare(kind, sample || empty ? [] : metrics),
      pose: empty || kind === 'field' || kind === 'ready' ? 'read' : kind === 'edit' ? 'write' : pose
    }
  }
}
