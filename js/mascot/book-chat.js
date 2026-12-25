// Amr's chat engine for The Bilingual Executive.
// Exposes window._BookChat with the interface the mascot expects:
//   matchQuery, getFollowUps, TOPICS, llmReady, llmLoading, serverAvailable,
//   rateLimits, chatHistory, clearHistory, streamChat.
// Strategy: server LLM (/api/chat → OpenClaw gateway) → fallback to local keyword KB.
// No login required; the server enforces rate limits. Adapted from the
// personal-site chatbot-llm.js (KB + scoring + SSE streaming reused verbatim).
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
      return { matches: [{ entry: { cat: 'overview', answer: 'I’m <strong>Amr</strong>, your illustrated companion to <em>The Bilingual Executive</em>. Ask me about a chapter, a framework, or how to use one of the book’s tools.' }, score: 20 }], confidence: 'high', topScore: 20 };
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

  // A short, local rehearsal. Keep the pitch out of server prompts, chat history and device sync.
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
  // SERVER-SIDE STREAMING (primary path → OpenClaw via /api/chat)
  // ═══════════════════════════════════════════════════
  var _serverAvailable = true; // assume up until proven otherwise
  var _rateLimits = { daily: 0, dailyMax: 25, weekly: 0, weeklyMax: 100, monthly: 0, monthlyMax: 300 };
  var _chatHistory = [];
  var MAX_HISTORY = 10;
  var _historyStorageKey = 'bilingual_book_chat_history';
  var _retryAt = 0;
  var _historyVersion = 0;
  var historyExpires = 0, expiryTimer;
  var historyLifetime = 7 * 24 * 60 * 60 * 1000;

  function armExpiry(timestamp) {
    window.clearTimeout?.(expiryTimer);
    historyExpires = timestamp + historyLifetime;
    const remaining = historyExpires - Date.now();
    if (remaining > 0) expiryTimer = window.setTimeout?.(activeHistory, remaining);
  }
  function activeHistory() {
    if (historyExpires && Date.now() >= historyExpires) {
      _chatHistory = [];
      historyExpires = 0;
      // A different tab may have saved a new conversation in the meantime.
      // Never adopt it as part of a previously authorised turn.
      try {
        const raw = localStorage.getItem(_historyStorageKey);
        if (raw && Date.now() - JSON.parse(raw)?.timestamp >= historyLifetime)
          localStorage.removeItem(_historyStorageKey);
      } catch (_) {}
      window.dispatchEvent?.(new Event('amr-chat-expired'));
    }
    return _chatHistory;
  }
  window.addEventListener?.('pageshow', activeHistory);
  window.addEventListener?.('focus', activeHistory);
  window.document?.addEventListener('visibilitychange', activeHistory);

  function _loadHistory() {
    try {
      var stored = localStorage.getItem(_historyStorageKey);
      _chatHistory = [];
      historyExpires = 0;
      if (stored) {
        var parsed = JSON.parse(stored);
        if (parsed && Array.isArray(parsed.messages)) {
          if (!Number.isSafeInteger(parsed.timestamp) || parsed.timestamp>Date.now() || Date.now()-parsed.timestamp>=historyLifetime) {
            localStorage.removeItem(_historyStorageKey);
            return;
          }
          armExpiry(parsed.timestamp);
          _chatHistory = parsed.messages.filter(function (m) {
            return m && (m.role==='user'||m.role==='assistant') && typeof m.content==='string';
          }).slice(-MAX_HISTORY * 2);
        }
      }
    } catch (_) {}
  }

  function _saveHistory() {
    const timestamp=Date.now();
    armExpiry(timestamp);
    try {
      localStorage.setItem(_historyStorageKey, JSON.stringify({ messages: _chatHistory.slice(-MAX_HISTORY * 2), timestamp }));
    } catch (_) {}
  }

  function _clearHistory() {
    _historyVersion++;
    historyExpires = 0;
    _chatHistory = [];
    try { localStorage.removeItem(_historyStorageKey); } catch (_) {}
    window.dispatchEvent?.(new Event('amr-chat-cleared'));
  }
  window.addEventListener?.('storage', function (event) {
    if (event.key===_historyStorageKey && event.newValue!==null) {
      _loadHistory();
      window.dispatchEvent(new Event('amr-chat-updated'));
      return;
    }
    if ((event.key === null || event.key === _historyStorageKey) && event.newValue === null) {
      _historyVersion++;
      historyExpires = 0;
      _chatHistory = [];
      window.dispatchEvent(new Event('amr-chat-cleared'));
    }
  });

  function _parseRateLimitHeaders(headers) {
    _rateLimits = {
      daily: parseInt(headers.get('x-ratelimit-daily') || '0', 10),
      dailyMax: parseInt(headers.get('x-ratelimit-daily-max') || '25', 10),
      weekly: parseInt(headers.get('x-ratelimit-weekly') || '0', 10),
      weeklyMax: parseInt(headers.get('x-ratelimit-weekly-max') || '100', 10),
      monthly: parseInt(headers.get('x-ratelimit-monthly') || '0', 10),
      monthlyMax: parseInt(headers.get('x-ratelimit-monthly-max') || '300', 10)
    };
  }

  function _detectRepetition(text) {
    var tail = text.slice(-80);
    for (var len = 2; len <= 20; len++) {
      var pat = tail.slice(-len);
      if (!/\p{L}/u.test(pat) || pat.indexOf('|') >= 0) continue; // 1,000,000,000,000 and table rows are not loops
      var count = 0;
      for (var i = tail.length - len; i >= 0; i -= len) {
        if (tail.slice(i, i + len) === pat) count++; else break;
      }
      if (count >= 4) return true;
    }
    return false;
  }

  function _trimRepetition(text) {
    var tail = text.slice(-80);
    for (var len = 2; len <= 20; len++) {
      var pat = tail.slice(-len);
      if (!/\p{L}/u.test(pat) || pat.indexOf('|') >= 0) continue; // 1,000,000,000,000 and table rows are not loops
      var count = 0;
      for (var i = tail.length - len; i >= 0; i -= len) {
        if (tail.slice(i, i + len) === pat) count++; else break;
      }
      if (count >= 4) {
        var cutFrom = text.length - (count * len);
        var trimmed = text.slice(0, cutFrom).replace(/\s+$/, '');
        if (trimmed.charAt(trimmed.length - 1) === ',') trimmed = trimmed.slice(0, -1).replace(/\s+$/, '');
        return trimmed + '.';
      }
    }
    return text;
  }

  // Build grounding context from the local KB so the LLM has book facts
  function _buildContext(kbResult) {
    var context = '';
    if (kbResult.matches.length) {
      kbResult.matches.forEach(function (m) {
        context += m.entry.answer.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() + '\n\n';
      });
    }
    return context.trim();
  }

  function _kbFallback(question, onDone) {
    var result = matchQuery(question);
    var html;
    if (result.matches.length) {
      html = result.matches.map(function (m) { return m.entry.answer; }).join('<br><br>');
    } else {
      html = "I don't have a specific answer for that yet. Try asking about the book's <strong>chapters</strong>, <strong>frameworks</strong>, the <strong>Green Light test</strong>, or <strong>who it's for</strong>.";
    }
    // An English question may quote one Arabic word, and an Arabic one may name a long English term. Count words.
    var arabic = (question.match(/[\u0600-\u06ff]+/g) || []).length;
    if (arabic && arabic >= (question.match(/[a-z]+/gi) || []).length && !result.matches.length) {
      html = window.AmrDialogue?.arabicHelp(question) ||
        'الدليل المحلي متاح الآن. جرّب «لخص الكتاب» أو «ارشدني» أو «اعرض آخر نتيجة» داخل الأداة. أعد الاتصال للأسئلة الأخرى.';
    }
    if (onDone) onDone(html, result, { source: 'kb' });
  }

  async function streamServerLLM(question, onChunk, onDone, onError, readingContext, taskHistory, signal) {
    if (signal?.aborted) return;
    var version = _historyVersion;
    var kbResult = matchQuery(question);
    var turns = taskHistory || activeHistory();
    var body = {
      message: question.slice(0, 500),
      history: turns.slice(-MAX_HISTORY),
      context: [readingContext, _buildContext(kbResult)].filter(Boolean).join('\n\n')
    };

    var controller = new AbortController();
    var cancel = function () { controller.abort(); };
    signal?.addEventListener('abort', cancel, {once:true});
    var timeoutId = setTimeout(function () { controller.abort(); }, 35000);

    try {
      var res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      _parseRateLimitHeaders(res.headers);

      if (res.status === 429) { if (onError) onError(new Error('rate_limited')); return; }
      if (res.status === 503 || res.status === 502) { _serverAvailable = false; if (onError) onError(new Error('server_unavailable')); return; }
      if (!res.ok || !res.body) { if (onError) onError(new Error('server_error_' + res.status)); return; }

      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var fullText = '';
      var tokenCount = 0;
      var buffer = '';
      var t0 = performance.now();

      while (true) {
        timeoutId = setTimeout(cancel, 35000);
        var chunk = await reader.read();
        clearTimeout(timeoutId);
        if (signal?.aborted || version !== _historyVersion) return;
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line || line.indexOf('data: ') !== 0) continue;
          var data = line.slice(6);
          if (data === '[DONE]') continue;
          try {
            var parsed = JSON.parse(data);
            var content = parsed.choices && parsed.choices[0] && parsed.choices[0].delta && parsed.choices[0].delta.content;
            if (content) {
              fullText += content;
              tokenCount++;
              if (_detectRepetition(fullText)) { fullText = _trimRepetition(fullText); break; }
              if (onChunk) onChunk(fullText, tokenCount);
            }
          } catch (_) {}
        }
      }

      var elapsed = (performance.now() - t0) / 1000;
      var tokPerSec = elapsed > 0 ? Math.round(tokenCount / elapsed) : 0;

      if (!fullText.trim()) { if (onError) onError(new Error('empty_response')); return; }

      // Another tab may have appended a turn during this stream. Merge with the
      // latest retained history and never write an earlier version after clear.
      if (!taskHistory) {
        _loadHistory();
        if (version !== _historyVersion || signal?.aborted) return;
        turns=_chatHistory;
      }
      turns.push({ role: 'user', content: question }, { role: 'assistant', content: fullText });
      if (turns.length > MAX_HISTORY * 2) turns.splice(0, turns.length - MAX_HISTORY * 2);
      // Result discussions belong to the current task and visit. General book conversations retain their history.
      if (!taskHistory) _saveHistory();

      _serverAvailable = true;
      _retryAt = 0;
      if (onDone) onDone(fullText, kbResult, { tokenCount: tokenCount, tokPerSec: tokPerSec, model: 'OpenClaw', source: 'server' });
    } catch (err) {
      clearTimeout(timeoutId);
      if (signal?.aborted || version !== _historyVersion) return;
      if (onError) onError(err && err.name === 'AbortError' ? new Error('server_timeout') : err);
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener('abort',cancel);
    }
  }

  _loadHistory();

  // ═══════════════════════════════════════════════════
  // PUBLIC API (consumed by mascot-assistant.js)
  // ═══════════════════════════════════════════════════
  window._BookChat = {
    answerParts,
    boardroomRoles: Object.entries(roles).map(([id, {title, focus}]) => ({id, title, focus})),
    rehearse,
    matchQuery: matchQuery,
    getFollowUps: getFollowUps,
    TOPICS: TOPICS,
    get llmReady() { return false; },     // no in-browser LLM in the Book App
    get llmLoading() { return false; },
    get serverAvailable() { return _serverAvailable; },
    get rateLimits() { return _rateLimits; },
    get chatHistory() { return activeHistory(); },
    clearHistory: _clearHistory,
    get canTryOnline() { return _serverAvailable || Date.now() >= _retryAt; },
    reconnect: function () { _retryAt=0; },

    // Primary: server streaming (OpenClaw) → fallback: local KB
    streamChat: async function (question, onChunk, onDone, onError, readingContext, taskHistory, signal, localOnly = false) {
      if (signal?.aborted) return;
      if (!localOnly && (_serverAvailable || Date.now() >= _retryAt)) {
        await streamServerLLM(question, onChunk, onDone, function (err) {
          if (signal?.aborted) return;
          if (err && err.message === 'rate_limited') { if (onError) onError(err); return; }
          _serverAvailable = false;
          _retryAt = Date.now() + 8000;
          _kbFallback(question, onDone);
        }, readingContext, taskHistory, signal);
        return;
      }
      _kbFallback(question, onDone);
    }
  };
})();
