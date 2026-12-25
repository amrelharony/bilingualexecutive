// Amr's guide to The Bilingual Executive.
// Exposes window._BookChat: ready-written notes about the book, a search over
// its chapters, follow-up topics and the boardroom rehearsal.
// Every answer is written in this file. Nothing the reader types leaves the page.
(function () {
  'use strict';

  // ═══════════════════════════════════════════════════
  // KNOWLEDGE BASE — The Bilingual Executive
  // (keys = match terms; cat = category for follow-ups; answer = HTML)
  // ═══════════════════════════════════════════════════
  var H = function (s) { return s; }; // answers are trusted HTML literals
  var KB = [
    // ── BOOK OVERVIEW ──
    { keys: ['book', 'overview', 'bilingual executive', 'summary', 'premise', 'thesis'], cat: 'overview', answer: H('<strong>The Bilingual Executive</strong> — <em>How to Build the Agile Bank and Survive the Fintech Tsunami</em>, by Amr Elharony. It\'s a field manual for bank and fintech leaders on closing the gap between <span class="highlight">Bankers</span> and <span class="highlight">Technologists</span>. Its core promise: you don\'t have to choose between <strong>Speed and Control</strong> — you can have both.') },
    { keys: ['bilingual', 'translator', 'two languages', 'balance sheet', 'data schema', 'fluent', 'translation'], cat: 'concept', answer: H('A <strong>Bilingual Executive</strong> is a leader who can read a <span class="highlight">balance sheet and a data schema with equal fluency</span>. The book argues the future belongs to translators who bridge the two tribes — bankers who treat tech as a cost center, and engineers who treat regulation as a nuisance.') },
    { keys: ['digital lipstick', 'transformation theater', 'theater', 'fake', 'dress up', 'costumes'], cat: 'concept', answer: H('The book calls most bank transformations <span class="highlight">"Transformation Theater"</span> — shiny mobile apps ("digital lipstick") plastered over decaying legacy infrastructure. Banks adopt the <em>costumes</em> of the digital age without the <em>capability</em>.') },
    { keys: ['three truths', 'big ideas', 'key ideas', 'core ideas', 'main points'], cat: 'overview', answer: H('Three convictions run through the book: <strong>1)</strong> Data is not a byproduct — it is <span class="highlight">the product</span>. <strong>2)</strong> Agile is not morning stand-ups — it is a <span class="highlight">strategy of empiricism</span>. <strong>3)</strong> Risk is not managed by slowing down — it is managed by <span class="highlight">automated guardrails</span> that let you move fast.') },
    { keys: ['speed', 'control', 'speed and control', 'speed vs control', 'both'], cat: 'concept', answer: H('The central promise: <strong>you do not have to choose between Speed and Control.</strong> Traditional banks think safety means going slow; the book shows how automated guardrails give you both velocity and safety at once.') },

    // ── AUDIENCE / WHY ──
    { keys: ['who', 'audience', 'who for', 'who should read', 'reader', 'reads', 'bankers', 'for whom', 'target'], cat: 'audience', answer: H('It\'s written for <strong>bank and fintech leaders</strong> caught in the middle: executives, transformation leads, delivery/project managers, risk officers, and data & analytics leaders who need to translate between business and technology.') },
    { keys: ['why read', 'why', 'learn', 'takeaway', 'benefit', 'value', 'worth'], cat: 'audience', answer: H('You\'ll learn how to implement the <span class="highlight">Agile Data Governance Matrix</span>, fund <strong>value streams instead of projects</strong>, treat <strong>data as a product</strong>, and lead a bank in the era of Autonomous Finance. It\'s a field manual — read it with a highlighter and a specific problem in mind.') },
    { keys: ['author', 'amr', 'elharony', 'who wrote', 'writer'], cat: 'author', answer: H('<strong>Amr Elharony</strong> — a Delivery Lead & Scrum Master in banking data & analytics, based in Cairo, Egypt. He merges a <span class="highlight">Doctorate in Business Administration</span> with a <span class="highlight">Certified Data Management Professional (CDMP)</span> background, and has spent ~9+ years standing in the middle of the business/technology divide.') },

    // ── STRUCTURE ──
    { keys: ['structure', 'parts', 'how organized', 'layout', 'sections', 'three parts'], cat: 'overview', answer: H('Three parts: <strong>Part 1 — The Burning Platform</strong> (why you\'re stuck, Ch.1–3), <strong>Part 2 — The Framework</strong> (the tools, Ch.4–7), and <strong>Part 3 — Execution</strong> (leadership & the future, Ch.8–10), plus a hands-on <span class="highlight">Toolkit</span>.') },
    { keys: ['chapters', 'chapter list', 'contents', 'table of contents', 'toc', 'how many chapters'], cat: 'chapter', answer: H('Ten chapters: <strong>1)</strong> The Fintech Tsunami · <strong>2)</strong> Data — Millstone or Engine? · <strong>3)</strong> The Cultural Debt · <strong>4)</strong> Beyond Sprints · <strong>5)</strong> Governing the Goldmine · <strong>6)</strong> Project to Product · <strong>7)</strong> The Digital Transformation Playbook · <strong>8)</strong> The New Leader · <strong>9)</strong> Case Study: Meridian Trust · <strong>10)</strong> The Future Bank.') },

    // ── CHAPTERS ──
    { keys: ['chapter 1', 'fintech tsunami', 'tsunami', 'chapter one', 'ch1', 'burning platform'], cat: 'chapter', answer: H('<strong>Ch.1 — The Fintech Tsunami:</strong> the "Universal Bank" fortress is dead, dismantled by fintechs, super-apps, and an approaching wave of <span class="highlight">Agentic AI</span>. The real enemy isn\'t the startup with a shiny app — it\'s the internal war inside your own building.') },
    { keys: ['chapter 2', 'data', 'millstone', 'engine', 'data swamp', 'chapter two', 'ch2'], cat: 'chapter', answer: H('<strong>Ch.2 — Data: Millstone or the Engine?</strong> Most banks sit on a <span class="highlight">Data Swamp</span> — data quality is a business problem, not an IT problem. Includes the Air Canada chatbot case: bad data, not malice, caused the failure.') },
    { keys: ['chapter 3', 'cultural debt', 'culture', 'psychological safety', 'invisible war', 'chapter three', 'ch3'], cat: 'chapter', answer: H('<strong>Ch.3 — The Cultural Debt:</strong> the "Invisible War" between bankers and engineers. They speak different languages, can\'t trust each other, and build committees to protect themselves. The fix starts with <span class="highlight">psychological safety</span>.') },
    { keys: ['chapter 4', 'agile', 'beyond sprints', 'empiricism', 'strategic mindset', 'chapter four', 'ch4'], cat: 'chapter', answer: H('<strong>Ch.4 — Beyond Sprints:</strong> Agile is a <span class="highlight">strategy of empiricism</span>, not a morning ritual. To make teams actually think, you must decouple funding from scope (see Ch.6).') },
    { keys: ['chapter 5', 'governing', 'goldmine', 'governance', 'data contracts', 'data governance', 'chapter five', 'ch5'], cat: 'chapter', answer: H('<strong>Ch.5 — Governing the Goldmine:</strong> Agile Data Governance. Define <span class="highlight">Data Contracts</span> so producers and consumers agree on quality, and govern the goldmine without strangling speed.') },
    { keys: ['chapter 6', 'project to product', 'product', 'flow framework', 'value stream', 'flow', 'chapter six', 'ch6'], cat: 'chapter', answer: H('<strong>Ch.6 — Project to Product:</strong> stop funding temporary projects; fund persistent <span class="highlight">value streams</span> and teams. Uses the <strong>Flow Framework</strong> to organize for fast flow of value.') },
    { keys: ['chapter 7', 'playbook', 'digital transformation', 'lighthouse', 'lighthouse strategy', 'chapter seven', 'ch7'], cat: 'chapter', answer: H('<strong>Ch.7 — The Digital Transformation Playbook:</strong> the <span class="highlight">Lighthouse Strategy</span> — prove value with one beacon project, protected by three shields (Volume Cap, Manual Fallback, Parallel Run) to win regulator trust.') },
    { keys: ['chapter 8', 'new leader', 'leadership', 'digital eagle', 'gemba', 'gemba walk', 'chapter eight', 'ch8'], cat: 'chapter', answer: H('<strong>Ch.8 — The New Leader:</strong> how to <em>be</em> and how to <em>hire</em> the Bilingual Executive. Introduces the <span class="highlight">Digital Eagle</span> (who teaches customers) and the <strong>Gemba Walk</strong> (go see the real work). Change the incentives for middle management.') },
    { keys: ['chapter 9', 'case study', 'meridian', 'meridian trust', 'sarah', 'resurrection', 'chapter nine', 'ch9'], cat: 'chapter', answer: H('<strong>Ch.9 — The Resurrection of Meridian Trust:</strong> a story-driven case study. Sarah inherits a textbook <span class="highlight">Data Swamp</span> and Waterfall disaster, then applies the whole playbook — Gemba Walk, Lighthouse, Data Contracts, value-stream squads — to turn it around.') },
    { keys: ['chapter 10', 'future bank', 'future', 'continuous adaptation', 'autonomous finance', 'aria', 'chapter ten', 'ch10'], cat: 'chapter', answer: H('<strong>Ch.10 — The Future Bank:</strong> a <span class="highlight">Continuous Adaptation Machine</span> built on real-time data, trusted data, API connectivity, and automated compliance — the architecture behind "Aria," the AI agent from the prologue.') },

    // ── KEY FRAMEWORKS / TOOLS ──
    { keys: ['key frameworks', 'frameworks', 'framework'], cat: 'framework', answer: H('The book\'s main frameworks are the <strong>Green Light Test</strong> for choosing a project, the <strong>Lighthouse Strategy</strong> for proving it, the <strong>Agile Data Governance Matrix</strong> and <strong>Data Contracts</strong> for trusted data, and <strong>value streams</strong> for funding lasting teams.') },
    { keys: ['green light', 'goldilocks', 'value test', 'feasibility', 'ecosystem', 'project filter', 'which project'], cat: 'framework', answer: H('The <strong>Green Light Test</strong> is a 10-point Goldilocks-Zone filter in three parts: <span class="highlight">Value</span> (does it matter?), <span class="highlight">Feasibility</span> (can we build it?), and <span class="highlight">Ecosystem</span> (can we protect it?). 10/10 = green light, 8–9 = amber, &lt;8 = red. If you can\'t check all 10, choose a different project.') },
    { keys: ['three risks', 'existential', 'dumb pipe', 'missing bench', 'board risks', 'risks'], cat: 'framework', answer: H('The board must monitor three existential risks: <span class="highlight">Dumb Pipe</span> (you become invisible infrastructure others profit on), <span class="highlight">Data Swamp</span> (your goldmine is unusable), and <span class="highlight">Missing Bench</span> (you lack the talent to adapt).') },
    { keys: ['data as a product', 'data product', 'product thinking', 'data is the product'], cat: 'framework', answer: H('Treat <strong>Data as a Product</strong>: it has owners, consumers, SLAs, and quality contracts — not a byproduct dumped in a warehouse. This is the antidote to the Data Swamp.') },
    { keys: ['data contracts', 'contract', 'sla', 'producer consumer'], cat: 'framework', answer: H('<strong>Data Contracts</strong> are explicit agreements between data producers and consumers on schema, quality, and SLAs. They let governance scale without becoming a bottleneck (Ch.5).') },
    { keys: ['agile data governance', 'governance matrix', 'matrix'], cat: 'framework', answer: H('The <strong>Agile Data Governance Matrix</strong> applies agile principles to governance — enough control to be safe, light enough to stay fast. It\'s the bridge between "the cloud is dangerous" and "ship it now."') },
    { keys: ['value stream', 'value streams', 'fund', 'funding', 'decouple', 'budget'], cat: 'framework', answer: H('Fund <strong>persistent value streams</strong>, not temporary projects. Decoupling funding from scope is what lets agile teams actually use their brains instead of burning down a fixed plan (Ch.4 & 6).') },
    { keys: ['lighthouse', 'shields', 'volume cap', 'manual fallback', 'parallel run', 'regulator', 'waiver'], cat: 'framework', answer: H('The <strong>Lighthouse Strategy</strong> proves value with one high-visibility pilot, protected by three shields to earn a regulator waiver: <span class="highlight">Volume Cap</span> (fiduciary), <span class="highlight">Manual Fallback</span> (compliance), and <span class="highlight">Parallel Run</span> (core-system).') },
    { keys: ['digital eagle', 'eagle', 'teach customers'], cat: 'framework', answer: H('The <strong>Digital Eagle</strong> is the new front-line role: instead of doing the transaction <em>for</em> the customer, they stand next to the customer and teach them how to self-serve (Ch.8).') },
    { keys: ['gemba', 'gemba walk', 'go see'], cat: 'framework', answer: H('A <strong>Gemba Walk</strong> means going to where the real work happens — the basement, the Excel Factory, the queue — to see the truth instead of the slide-deck version of it (Ch.8 & 9).') },

    // ── TOOLKIT / ASSESSMENT ──
    { keys: ['toolkit', 'tools', 'assessment', 'maturity', 'self assessment', 'score', 'diagnostic'], cat: 'toolkit', answer: H('The book\'s <strong>Toolkit</strong> includes a maturity self-assessment scored across three weighted parts: <span class="highlight">Data Velocity & Governance</span> (30%), <span class="highlight">Agile Delivery & Flow</span> (30%), and <span class="highlight">Leadership & Culture</span> (40%) — with a tailored action plan for your score.') },
    { keys: ['app', 'this app', 'companion', 'interactive', 'website', 'site', 'tools app'], cat: 'app', answer: H('This companion app turns the book\'s frameworks into interactive tools — diagnostics (the Radar), builders (the Forge), and simulations — so you can assess your bank\'s maturity and apply the playbook right now.') },

    // ── PRACTICAL ──
    { keys: ['where start', 'start', 'begin', 'first step', 'how to start', 'get started'], cat: 'practical', answer: H('Start by diagnosing your <span class="highlight">cultural debt</span> (Ch.3) and your <span class="highlight">data</span> (Ch.2) before buying more AI tools. Then run the maturity assessment in the Toolkit to find your weakest of the three pillars and focus there.') },
    { keys: ['agentic', 'agentic ai', 'ai agents', 'autonomous', 'autonomous finance'], cat: 'concept', answer: H('The book warns of <strong>Agentic AI</strong> that will negotiate with bank APIs faster than any human committee can approve. Surviving it requires real-time, trusted, well-governed data and an API-first architecture (Ch.10).') }
  ];

  // Light synonym expansion (term → canonical KB keys)
  var SYNONYMS = {
    'writer': ['author'], 'wrote': ['author'],
    'agile': ['agile', 'empiricism'], 'culture': ['cultural debt'],
    'data quality': ['data swamp'], 'governance': ['data governance'],
    'pilot': ['lighthouse'], 'project': ['project to product'],
    'leader': ['leadership'], 'leaders': ['leadership'],
    'who should i read': ['audience'], 'it about': ['overview'], 'about it': ['overview'], 'this about': ['overview'], 'book for': ['audience']
  };

  // ═══════════════════════════════════════════════════
  // KEYWORD MATCHER (reused from the original chatbot)
  // ═══════════════════════════════════════════════════
  var _keyFreq = {};
  KB.forEach(function (e) { e.keys.forEach(function (k) { _keyFreq[k] = (_keyFreq[k] || 0) + 1; }); });
  var _maxFreq = Math.max.apply(null, [1].concat(Object.keys(_keyFreq).map(function (k) { return _keyFreq[k]; })));

  // Words that shape a question without naming its subject.
  var ASKING = /^(?:what|whats|who|whos|whom|why|how|when|where|which|is|are|was|were|be|am|do|does|did|can|could|should|would|will|the|an|this|that|these|those|it|its|and|or|of|in|on|at|to|for|from|with|by|as|if|my|me|we|us|our|you|your|there|about|tell|explain|please|[ai])$/;

  // Whole words, plural allowed, so "chapter 1" is not found in "chapter 10".
  function says(text, phrase) {
    return new RegExp('\\b' + phrase + 's?\\b').test(text);
  }
  // A partial match starts a word, so "is" is not found in "risk".
  function relates(key, w) {
    if (ASKING.test(w)) return false;
    if (w.length < 4) return (' ' + key + ' ').indexOf(' ' + w + ' ') >= 0;
    return (' ' + key).indexOf(' ' + w) >= 0 || (key.length > 3 && w.indexOf(key) === 0);
  }

  function scoreEntry(entry, words, ngrams, q) {
    var score = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w.length < 2) continue;
      for (var j = 0; j < entry.keys.length; j++) {
        var key = entry.keys[j];
        if (key === w) {
          score += 5 * (1 + Math.log(_maxFreq / (_keyFreq[key] || 1)));
        } else if (key.length > 2 && relates(key, w)) {
          score += 2;
        }
      }
    }
    for (var n = 0; n < ngrams.length; n++) {
      var syns = SYNONYMS[ngrams[n]];
      if (syns) {
        for (var s = 0; s < syns.length; s++) {
          if (entry.keys.indexOf(syns[s]) >= 0) { score += 4; break; }
        }
      }
    }
    for (var k2 = 0; k2 < entry.keys.length; k2++) {
      var key2 = entry.keys[k2];
      if (key2.length > 2 && says(q, key2)) score += 6;
    }
    if (entry.cat && says(q, entry.cat)) score += 3;
    return score;
  }

  function rank(q) {
    var words = q.split(/\s+/).filter(function (w) { return w.length >= 2; });
    var ngrams = words.slice();
    for (var i = 0; i < words.length - 1; i++) ngrams.push(words[i] + ' ' + words[i + 1]);
    for (var j = 0; j < words.length - 2; j++) ngrams.push(words[j] + ' ' + words[j + 1] + ' ' + words[j + 2]);

    return KB.map(function (entry) { return { entry: entry, score: scoreEntry(entry, words, ngrams, q) }; })
      .filter(function (s) { return s.score > 0; })
      .sort(function (a, b) { return b.score - a.score; });
  }

  function matchQuery(query) {
    if (!query || !query.trim()) return { matches: [], confidence: 'welcome', topScore: 0 };
    var q = query.toLowerCase().replace(/[?!.,;:'’"؟،؛]/g, '').replace(/ـ/g, ' ').trim();
    if (/^(who are you|what(?:s| is) your name|introduce yourself)$/.test(q)) {
      return { matches: [{ entry: { cat: 'overview', answer: 'I’m <strong>Amr</strong>, your illustrated companion to <em>The Bilingual Executive</em>. Look up a chapter, a framework or one of the book’s tools here, or pick a mode to practise.' }, score: 20 }], confidence: 'high', topScore: 20 };
    }
    // "Who" or "why" can only support a subject the book covers. One loose word is
    // enough when it is the whole subject, or specific, such as "sprints" or "parallel".
    var topic = q.split(/\s+/).filter(function (w) { return !ASKING.test(w); });
    var subject = topic.length ? rank(topic.join(' '))[0] : null;
    var specific = topic.some(function (w) { return w.length > 5 && KB.some(function (e) { return e.keys.some(function (k) { return relates(k, w); }); }); });
    if (topic.length && (!subject || (topic.length > 1 && subject.score <= 2 && !specific))) return { matches: [], confidence: 'low', topScore: 0 };

    var scored = rank(q);
    if (!scored.length || scored[0].score < 8) {
      return { matches: scored.slice(0, 1), confidence: 'low', topScore: scored[0] ? scored[0].score : 0 };
    }
    var topScore = scored[0].score;
    var confidence = topScore >= 15 ? 'high' : 'good';
    var seen = {};
    var matches = [];
    for (var k = 0; k < scored.length; k++) {
      if (matches.length >= 3) break;
      var sig = scored[k].entry.answer.substring(0, 80);
      if (seen[sig]) continue;
      seen[sig] = true;
      matches.push(scored[k]);
    }
    return { matches: matches, confidence: confidence, topScore: topScore };
  }

  // ═══════════════════════════════════════════════════
  // TOPICS & FOLLOW-UPS
  // ═══════════════════════════════════════════════════
  var TOPICS = [
    'What is the book about?',
    'Who should read it?',
    'Key frameworks',
    'The three big ideas',
    'Data as a product',
    'Cultural debt',
    'The Green Light test',
    'The Lighthouse strategy',
    'Chapter list',
    'The Toolkit',
    'About the author'
  ];

  var CAT_FOLLOW_UPS = {
    overview: ['Who should read it?', 'Chapter list', 'Key frameworks', 'About the author'],
    concept: ['The three big ideas', 'Cultural debt', 'Data as a product', 'Chapter list'],
    audience: ['What is the book about?', 'The Toolkit', 'Key frameworks', 'About the author'],
    author: ['What is the book about?', 'Who should read it?', 'Chapter list'],
    chapter: ['Key frameworks', 'Chapter list', 'The Green Light test', 'The Toolkit'],
    framework: ['The Green Light test', 'The Lighthouse strategy', 'Data as a product', 'Chapter list'],
    toolkit: ['What is the book about?', 'Key frameworks', 'Where do I start?'],
    app: ['The Toolkit', 'Key frameworks', 'What is the book about?'],
    practical: ['The Toolkit', 'Cultural debt', 'Key frameworks']
  };

  function getFollowUps(cats) {
    var all = [];
    var seen = {};
    cats.forEach(function (c) {
      (CAT_FOLLOW_UPS[c] || []).forEach(function (f) { if (!seen[f]) { seen[f] = true; all.push(f); } });
    });
    return all.slice(0, 4);
  }

  // A short, local rehearsal. Keep the pitch out of storage and device sync.
  // Each role tests a different pair of decisions, then asks for an accountable next step.
  const roles = {
    cfo: {
      title: 'CFO', focus: 'Value & cost',
      opening: 'What would change for the business, and how would we measure the gain?',
      evidence: /\b(costs?|sav(?:e[ds]?|ings?)|margin|revenue|payback|roi|hours?|fees?|minutes?|retention|profit|conversion|loss(?:es)?)\b/i,
      missing: 'Give me a measurable benefit. How many staff hours or customer minutes could we save?',
      pressure: 'What is the most we should spend to test that claim?',
      safeguard: /\b(budget|spend|cap(?:ped)?|limit|ceiling|maximum|at most|no more than|up to)\b/i,
      example: 'I would test whether we can save 30 staff hours per month.',
      condition: 'Cap the pilot at 5 staff days. Do not approve a wider rollout yet.'
    },
    cto: {
      title: 'CTO', focus: 'Delivery & reliability',
      opening: 'What is the smallest change we can ship, and how will we check that it works?',
      evidence: /\b(test|pilot|release|deploy|endpoint|api|latency|response time|error rate|availability|prototype|integration|build|automate)\b/i,
      missing: 'Choose one pilot release. What error rate or response time would count as success?',
      pressure: 'At what error rate would you roll back, and what could customers use instead?',
      safeguard: /\b(roll ?back|restore|fall ?back|switch back|revert|manual|previous version|disable)\b/i,
      example: 'Pilot one API change with 50 customers and measure response time.',
      condition: 'If errors exceed 1%, roll back and restore the previous version.'
    },
    cro: {
      title: 'CRO', focus: 'Risk & controls',
      opening: 'Who could be harmed if the proposal fails, and how much exposure would we accept?',
      evidence: /\b(customers?|clients?|accounts?|exposure|harm|loss(?:es)?|privacy|fraud|complaints?|risk|breach|transactions?)\b/i,
      missing: 'Set a numerical limit on the customers or transactions exposed during the pilot.',
      pressure: 'How many incidents would trigger a pause, and who would be alerted?',
      safeguard: /\b(pause|stop|freeze|halt|block|alert|escalate|suspend)\b/i,
      example: 'Limit the first trial to 20 volunteer customers who could face a delay.',
      condition: 'Pause and alert Operations if even 1 customer reports a missing payment.'
    },
    coo: {
      title: 'COO', focus: 'Teams & handoffs',
      opening: 'Which step slows the team down, and how large is the delay or backlog?',
      evidence: /\b(queues?|handoffs?|hours?|days?|minutes?|backlog|delays?|steps?|wait|tickets?|cases?|approvals?)\b/i,
      missing: 'Put a number on the queue. How many cases are waiting or how long does each one take?',
      pressure: 'If demand doubles, how much work could the team handle before asking for help?',
      safeguard: /\b(staff|shift|queue|triage|capacity|backup|escalate|cover|overflow|assign|team|cases?)\b/i,
      example: 'The approval queue has 70 cases waiting for manual review.',
      condition: 'Assign a backup reviewer when the queue reaches 90 cases.'
    }
  };
  // Check each commitment on its own. A reference to the year of the
  // project is not a measurement, and refusing a limit is not a safeguard.
  function clauses(text) {
    // Discard quoted or rejected alternatives, never treat them as proposals.
    return text.normalize('NFKC').toLowerCase().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
      .replace(/["“][^"”]*["”]|\b(?:instead of|rather than|as opposed to)\b[^,;.!?\n]*/g,' ')
      .split(/[!;\n]|\.(?!\d)|\b(?:but|instead|however|and then)\b/);
  }
  function committed(line) {
    // "May" is a tentative verb except when it supplies a date.
    const words=line.replace(/\b(?:no more than|no later than|not more than|not less than|not only|do not exceed|(?:in|by|before|on|next|this|\d{1,2}) may|may (?=\d))\b/g,' ');
    return !words.includes('?') && !/\b(?:no|not|never|without|against|reject\w*|refus\w*|declin\w*|avoid\w*|oppose\w*|deny|denied|denies|forbid\w*|fail(?:s|ed)? to|unwilling|unable|unlikely|cannot|won['’]?t|can['’]?t|\w+n['’]t|would rather|might|may|maybe|perhaps|possibly|consider\w*|undecided|unsure|what if|whether we should)\b/i.test(words);
  }
  function measuredCommitment(text, topic) {
    return clauses(text).some(line => {
      if (!committed(line)) return false;
      const claim = line.replace(/\b\d{1,2}(?:st|nd|rd|th)? (?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/g,'')
        .replace(/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/g,'')
        .replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?) \d{1,2}\b/g,'')
        .replace(/\b(?:19|20)\d{2}\b(?!\s*(?:hours?|days?|people|users?|transactions?|customers?|cases?|credits?|dollars?|pounds?|minutes?|%|usd|egp)\b)/g,'')
        .replace(/\b(?:id|reference|version|chapter|page|project|ticket|phase|round|year) (?:#\s*)?\d+\b/g,'');
      return topic.test(claim) && /\d/.test(claim);
    });
  }
  function scheduledOwner(text) {
    return clauses(text).some(line =>
      committed(line) &&
      /\b(owner|owns?|lead|head|manager|officer|director|team|responsible|i will|i['’]ll|we will|we['’]ll)\b/.test(line) &&
      /\b(review\w*|check\w*|monitor\w*|report\w*|bring\w*|revisit\w*|assess\w*|follow up|owns?|responsible|present\w*|meet\w*|decide\w*|sign off|validate\w*|evaluat\w*|audit\w*|return\w*|share\w*|inspect\w*|update\w*)\b/.test(line) &&
      /\b(today|tomorrow|daily|weekly|monthly|(?:mon|tues|wednes|thurs|fri|satur|sun)day|weeks?|days?|months?|jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|jun(e)?|jul(y)?|aug(ust)?|sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?|\d{1,4}[-/.]\d{1,2}|(?:in|by|before|on|next|this|\d{1,2}) may|may (?:\d{1,2}|\d{4}))\b/.test(line));
  }
  function rehearse(roleId, subject) {
    if (!Object.hasOwn(roles, roleId)) throw new RangeError('Unknown boardroom role');
    const role = roles[roleId];
    const checks = [
      {topic:'evidence', test: text => measuredCommitment(text,role.evidence), tip:role.missing, example:role.example},
      {topic:'limit', test: text => measuredCommitment(text,role.safeguard), tip:role.pressure, example:role.condition},
      {topic:'owner and date', test: scheduledOwner,
        tip:'Who will bring us the evidence, and when should we review it?', example:'The operations lead will bring the results back next Friday.'}
    ];
    let round = 0;
    const answers = [];
    let notes = '';
    return {
      title: role.title,
      opening: (subject ? subject + '\n\n' : '') + role.opening,
      get round() { return round + 1; },
      get notes() { return notes; },
      get example() { return checks[round]?.example; },
      get prompt() { return [role.opening,role.pressure,checks[2].tip][round]; },
      get done() { return round >= checks.length; },
      respond(value) {
        if (this.done || !value.trim()) return '';
        const check = checks[round++];
        const answer = value.trim().slice(0, 500);
        const matched = check.test(answer);
        answers.push({check, answer, matched});
        const excerpt = answer.length > 84 ? answer.slice(0, 81) + '…' : answer;
        if (!this.done) {
          const review = matched ? 'I heard a proposed ' + (round === 1 ? 'measure' : 'limit') + ' in “' + excerpt + '”' :
            'One gap in “' + excerpt + '”\n' + check.tip + (round === 2 ? ' Name a number.' : '');
          return review + '\n\n' + (round === 1 ? role.pressure : checks[2].tip);
        }
        const recap = answers.map(({check, answer, matched}) => {
          const label = check.topic[0].toUpperCase() + check.topic.slice(1);
          return label + ' · ' + (matched ? answer : 'Revisit this. ' + check.tip);
        });
        notes = 'Rehearsal notes\n\n' + recap.join('\n\n') + '\n\n' +
          (answers.every(row => row.matched) ? 'I picked up all three cues. Verify the figures and get the owner’s agreement before the meeting.' :
            'Practise the missing details before you bring this proposal to the board.');
        return notes;
      }
    };
  }

  function answerParts(text) {
    const parts = [];
    for (const line of text.trim().split('\n')) {
      const match = line.match(/^(Business|Technology|Together) · (.+)$/);
      if (match) parts.push({title:match[1], copy:match[2]});
      else if (parts.length && !parts.at(-1).title) parts.at(-1).copy += '\n' + line;
      else if (line) parts.push({title:'', copy:line});
    }
    return parts;
  }

  // ═══════════════════════════════════════════════════
  // SEARCH OVER THE CHAPTERS AND THE NOTES ABOVE
  // ═══════════════════════════════════════════════════
  // Words that ask for something without naming it.
  var FILLER = /^(?:find|show|give|get|got|need|want|like|help|search|look|looking|open|read|use|using|make|take|have|has|had|any|some|all|more|most|much|many|best|good|way|ways|into|than|then|so|but|not|instead|between|difference|different|mean|means|called|say|says|said|happen|happens|happened|every|book|books|chapter|chapters|tool|tools|thing|things|im|ive|id|lets|dont|cant|summari[sz]e|explore|explains|covers?|covered|talks?|discuss(?:es)?|deals?|mentions?|describes?|teach(?:es)?)$/;
  var NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  var ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  var NUMBER = '(?:\\d{1,2}|' + NUMBERS.join('|') + ')\\b';
  var ORDINAL = new RegExp('\\b(\\d{1,2}(?=st|nd|rd|th)|' + ORDINALS.join('|') + '|last|final)(?:st|nd|rd|th)? chapter\\b', 'g');
  // "chapter 2", "chapter 2 and 3", "chapters 2 3 5" and "chapters 2 to 5".
  var CHAPTER = new RegExp('\\bchapters(?: (?:and |or |to )?' + NUMBER + ')+|\\bch(?:apter)?s? ?' + NUMBER + '(?: (?:and|or|to|vs|with) ' + NUMBER + ')*', 'g');
  // The introduction Amr gives. These words name nothing in the book.
  var IDENTITY = /^(?:who are you|what(?:s| is) your name|introduce yourself)$/;
  var CONTENTS = /^(?:(?:the|all|all the|list|list of) )?(?:chapters|chapter list|table of contents|contents|toc)$/;

  function fold(text) {
    return String(text || '').normalize('NFKC').toLowerCase().replace(/<[^>]+>/g, ' ').replace(/['’]/g, '')
      .replace(/ـ/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  // "How do I improve data quality?" is a search for "improve data quality".
  // An English term in an Arabic sentence is the part this English book can match.
  function searchWords(query) {
    var words = fold(query).split(' ').filter(Boolean);
    var latin = words.filter(function (w) { return !/[\u0600-\u06ff]/.test(w); });
    if (latin.length) words = latin;
    return words.filter(function (w) { return !ASKING.test(w) && !FILLER.test(w); })
      .map(function (w) { return w.length > 3 ? w.replace(/s$/, '') : w; });
  }
  // A word matches from its start, so "sprint" finds "sprints". A short word matches whole.
  function mentions(text, word) {
    if (word.length < 4) return (' ' + text + ' ').indexOf(' ' + word + ' ') >= 0;
    return (' ' + text).indexOf(' ' + word) >= 0;
  }

  // One way to write a chapter number: “chapters 2-4”, “chapter no. 8”, “الفصل ٨”
  // and “first three chapters” become “chapters 2 to 4”, “chapter 8”, “chapter 8”
  // and “chapters 1 to 3”.
  function plainNumbers(query, last) {
    return fold(String(query || '').replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x660; })
      .replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1 to ').replace(/&/g, ' and '))
      .replace(/\b(?:through|thru|until|till)\b/g, 'to')
      .replace(/(^| )(?:ال)?(?:فصل|فصول)(?= |$)/g, '$1chapter')
      .replace(/\b(ch(?:apters?)?) (?:no|num|number|numbers|رقم) /g, '$1 ')
      .replace(new RegExp('\\b(first|last|final) (' + NUMBER + ') chapters?\\b', 'g'), function (_, side, word) {
        var n = Math.min(Number(word) || NUMBERS.indexOf(word) + 1, last);
        return side === 'first' ? 'chapters 1 to ' + n : 'chapters ' + (last - n + 1) + ' to ' + last;
      });
  }

  // The chapters a search asks for by number, in the order it names them.
  function askedChapters(query, last) {
    var q = plainNumbers(query, last);
    var ids = [];
    var add = function (id) { if (ids.indexOf(id) < 0) ids.push(id); };
    var value = function (word) { return Number(word) || NUMBERS.indexOf(word) + 1; };
    (q.match(CHAPTER) || []).forEach(function (text) {
      var words = text.replace(/^ch(?:apter)?s? ?/, '').split(' ');
      words.forEach(function (word, i) {
        if (!value(word)) return;
        if (words[i - 1] === 'to') for (var id = value(words[i - 2]) + 1; id < value(word); id++) add(id);
        add(value(word));
      });
    });
    q.replace(ORDINAL, function (_, word) {
      add(word === 'last' || word === 'final' ? last : Number(word) || ORDINALS.indexOf(word) + 1);
    });
    return ids;
  }

  function chapterEntry(id) {
    return KB.find(function (entry) { return entry.keys[0] === 'chapter ' + id; });
  }
  // The chapters an entry names itself, such as "(Ch.4 & 6)". None is inferred.
  function chaptersOf(entry) {
    var own = /^chapter (\d+)$/.exec(entry.keys && entry.keys[0]);
    if (own) return [Number(own[1])];
    if (['framework', 'concept', 'practical'].indexOf(entry.cat) < 0) return [];
    var cited = entry.answer.match(/\(Ch\.\d+(?: &(?:amp;)? \d+)?\)/g) || [];
    return cited.join(' ').match(/\d+/g)?.map(Number) || [];
  }
  function asNote(entry) {
    return entry ? { cat: entry.cat, answer: entry.answer, chapters: chaptersOf(entry) } : null;
  }
  // The note behind a suggested topic.
  function note(question) {
    var match = matchQuery(question).matches[0];
    return match ? asNote(match.entry) : null;
  }

  function search(query, chapters) {
    var q = fold(query);
    var words = IDENTITY.test(q) ? [] : searchWords(query);
    var asked = askedChapters(query, (chapters || []).length);
    var rows = (chapters || []).map(function (chapter) {
      var entry = chapterEntry(chapter.id);
      var cited = KB.filter(function (e) { return e !== entry && chaptersOf(e).indexOf(chapter.id) >= 0; });
      var title = fold(chapter.title);
      var keys = [entry].concat(cited).filter(Boolean).map(function (e) { return e.keys.map(fold).join(' '); }).join(' ');
      var text = fold(chapter.desc) + ' ' + fold(entry && entry.answer);
      var named = 0, hits = 0, score = 0;
      words.forEach(function (word) {
        var points = mentions(title, word) ? 10 : mentions(keys, word) ? 5 : mentions(text, word) ? 2 : 0;
        if (points) hits++;
        if (points > 2) named++;
        score += points;
      });
      if (words.length && title.indexOf(words.join(' ')) >= 0) score += 10;
      return { chapter: chapter, hits: hits, named: named, score: score };
    });
    var best = function (list, limit) {
      return list.sort(function (a, b) { return b.hits - a.hits || b.score - a.score; }).slice(0, limit)
        .map(function (row) { return row.chapter; });
    };
    var exact = CONTENTS.test(q) ? rows.map(function (row) { return row.chapter; }) :
      asked.length ? asked.map(function (id) { return (chapters || []).find(function (chapter) { return chapter.id === id; }); }).filter(Boolean) :
      !words.length ? [] : best(rows.filter(function (row) { return row.hits === words.length; }), 3);
    // Offered only when nothing matches every word. One shared word is a coincidence.
    var close = asked.length ? [] : best(rows.filter(function (row) { return row.named && row.hits > 1 && row.hits * 3 >= words.length; }), 2);

    // A note appears when it covers every word, never as a guess. "What is the
    // book about?" names nothing else, so the matcher above decides.
    var found = asked.length ? (asked.length === 1 ? asNote(chapterEntry(asked[0])) : null) : !words.length && matchQuery(q).confidence !== 'low' ? note(q) : null;
    if (words.length && !asked.length) {
      var hit = rank(q).find(function (row) {
        var text = fold(row.entry.keys.join(' ') + ' ' + row.entry.answer);
        return row.score >= 8 && words.every(function (word) { return mentions(text, word); });
      });
      found = hit ? asNote(hit.entry) : null;
      // The note names its own chapters. Another one joins them only when the
      // words are in its title or topics, not somewhere in its text.
      if (found && found.chapters.length) {
        var named = rows.filter(function (row) { return row.named === words.length; }).map(function (row) { return row.chapter; });
        var own = found.chapters.map(function (id) { return (chapters || []).find(function (chapter) { return chapter.id === id; }); }).filter(Boolean);
        exact = own.concat(exact.filter(function (chapter) { return own.indexOf(chapter) < 0 && named.indexOf(chapter) >= 0; })).slice(0, 3);
      }
    }
    return { words: words, asked: asked, note: found, chapters: exact, closeChapters: close };
  }

  // Earlier versions kept the last conversation in this browser for a week.
  // Nothing shows it any more, so remove what is left.
  try { localStorage.removeItem('bilingual_book_chat_history'); } catch (_) {}

  // ═══════════════════════════════════════════════════
  // PUBLIC API (consumed by mascot-assistant.js)
  // ═══════════════════════════════════════════════════
  window._BookChat = {
    answerParts,
    boardroomRoles: Object.entries(roles).map(([id, {title, focus}]) => ({id, title, focus})),
    rehearse,
    matchQuery,
    getFollowUps,
    note,
    chapterNote: id => asNote(chapterEntry(id)),
    search,
    TOPICS
  };
})();
