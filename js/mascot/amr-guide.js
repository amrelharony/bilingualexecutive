/* Interactive guide. Demos point at live controls but only run the disposable
   What If models. Decision notes leave this browser only on explicit transfer. */
(() => {
    'use strict';
    const tidy = (s,n=180) => typeof s==='string' ? s.replace(/\s+/g,' ').trim().slice(0,n) : '';
    const number = n => n.toLocaleString('en-US',n && Math.abs(n)<.001 ? {maximumSignificantDigits:3} : {maximumFractionDigits:3});
    const day = (plus=0) => {
        const d=new Date();
        d.setDate(d.getDate()+plus);
        return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    };
    const shortDate = stamp => new Date(stamp).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    const showMetric = m => {
        if (!m) return '';
        const n=Number.isFinite(m.value) ? number(m.value) : '';
        const unit=m.unit || '';
        const value=!n ? m.category || 'Unavailable' : unit.startsWith('$') ?
            (m.value<0?'−$':'$')+number(Math.abs(m.value))+unit.slice(1) : n+unit;
        return m.label+' '+value;
    };
    function intent(text) {
        const q=tidy(text,500).toLowerCase();
        // A mentioned or declined command is not permission to open a panel.
        if (/\b(?:refus\w*|declin\w*|reject\w*|never|not|without|avoid|stop|cancel|instead of|rather than|what if|what happens|what would happen|suppose|imagine|if i|if you|when i say)\b|n['’]t\b|["“”«»]|(?:^|\s)['‘][^'’]+['’]/.test(q)) return null;
        if (/\b(teach (amr|you)|teach[- ]?back|test my (understanding|knowledge)|challenge me|quiz me|let me explain)\b/.test(q)) return 'teach';
        if (/\b(decision (log|journal|memory|notes?)|review my decisions?|why did (i|we) (choose|decide)|remember (this|my|our) decision|log (a|my|this) decision|follow up on)\b/.test(q)) return 'decisions';
        if (/\b(skill(s)? (profile|map)|my (strengths|weaknesses|patterns|leadership style)|practice profile|how do i lead)\b/.test(q)) return 'profile';
        if (/\b(show (your|the) (math|work)|explain (my |these |the |this )?(numbers?|math|calculations?|score)|how (did|do|was|is) .{0,35}(calculated?|computed?|score|number)|break down (the|my|this) (score|numbers?|result))\b/.test(q)) return 'numbers';
        if (/\b(show me how|give me a tour|guide me|walk me through|walkthrough|guided (tour|demo)|demo(nstrate)?( the| this| how| a)?|contradictions?|mixed signals|conflicting (results|assumptions)|what am i missing)\b/.test(q)) return 'guide';
        return null;
    }

    // A transparent, local rubric. No model infers ability or personality from
    // a verdict. Only completed practice checks contribute to the profile.
    const lessons = [
        ['lost applications','Customers leave the app before submitting. Which step would you change first?','What if the extra step prevents duplicate applications?',/onboard|applic|customer|journey|friction|click|screen|conversion|drop.?off|complet|abandon|form field/],
        ['late data','Two reports disagree about yesterday’s balances. How would you trace the difference?','What would you do if both refreshes succeeded?',/balanc|data|report|source|refresh|lineage|fresh|field/],
        ['unreported risk','A team reports green every week and misses release. What would you change?','How could you check whether people still fear reporting delays?',/team|delay|risk|blame|speak|safety|report|green|release/],
        ['slow delivery','A team finishes more tickets but customers wait longer. Where would you look?','What if cutting review time increases rework?',/ticket|review|work|queue|wait|handoff|deliver|cycle|flow|release/],
        ['the cost of control','A new review adds cost and days of waiting. How would you test its value?','Which safeguard must remain in place if the review changes?',/review|control|risk|cost|compliance|guardrail|approval|audit/],
        ['product ownership','A supplier runs a critical product. Who should own its next change, and why?','How would you test whether your team can take over?',/supplier|vendor|product|ownership|team|contract|depend/],
        ['a pilot investment','A pilot promises a high return. What evidence would justify expanding it?','What happens if only half the expected users adopt it?',/pilot|return|revenue|saving|adoption|benefit|roi|investment|cost|user/],
        ['a board briefing','The board has one minute. How would you explain why a technical change matters?','What decision would you ask the board to make today?',/board|cost|risk|benefit|revenue|decision|customer|saving|executive/],
        ['a lending decision','Loan decisions take too long. Which bottleneck would you tackle at Meridian?','How would you catch a rise in incorrect approvals?',/loan|application|approv|meridian|lend|queue|wait|borrow/],
        ['automation limits','An AI assistant is fast but sometimes wrong. What can it safely handle?','Who should stop it, and what would trigger that decision?',/\bai\b|automation|model|assistant|error|review|human|accuracy|wrong/]
    ];
    const criteria = [
        ['Name the issue','Tie your answer to a detail in the case.'],
        ['Show evidence','Connect a number and its unit, or a specific observation, to the issue.'],
        ['Choose an action','Say what you would change or test.',/\b(test|try|pilot|run|split|remove|reduce|stop|add|set|change|trace|assign|start|introduce|cut|review|check|verify|delay|increase|decrease|replace|switch|audit|automate|ask|keep|build|train|escalate|simplify|shorten|pause|limit|redesign|compare|instrument)\b/i],
        ['Protect against a downside','Describe when you would stop or change course.',/\b(if|unless|risk|trade.?off|but|while|however|guardrail|except|threshold|otherwise|until|rollback|worse|constraint|harm)\b/i],
        ['Plan a review','Name an owner and when to revisit the decision.']
    ];
    const levels=['First pass','Trade-offs','Leadership review'];
    // Check a proposal against the specific case. Ignore a risk being named,
    // a negative example or a condition, rather than penalising a safeguard.
    const probes=[
        [/\b(increase|raise|worsen|add|adding|double)\b.{0,30}\b(friction|clicks?|screens?|steps?|drop.?offs?|abandonment)\b/,
            'More steps could worsen abandonment. What would the extra step protect, and how will you compare completion rates?'],
        [/\b(ignore|hide|discard|delete|overwrite)\b.{0,28}\b(difference|records?|report|data|balance|source|mismatch|discrepancy)\b/,
            'Removing the discrepancy hides its source. Trace the two balances to a matching account and reporting time first.'],
        [/\b(punish|blame|fire|penalize|silence)\b.{0,24}\b(team|staff|messenger|people|reporter|employee|engineers?)\b|\bhide\b.{0,24}\b(risk|delay|issue)\b/,
            'That could discourage reporting. How would you surface the first delay without punishing the person raising it?'],
        [/\b(add|increase|double|extend)\b.{0,25}\b(wait(ing)?|queues?|handoffs?|delays?)\b/,
            'More waiting may slow the release. Which time saving offsets the delay, and how would you measure end-to-end time?'],
        [/\b(skip|bypass|remove|abolish|disable)\b.{0,15}\b(all|required|mandatory|regulatory)\b.{0,15}\b(checks?|controls?|reviews?|approvals?)\b/,
            'Which checks must remain? Test a smaller change that preserves the required review.'],
        [/\b(give|leave|hand|assign)\b.{0,22}\b(all|sole|full|exclusive)\b.{0,30}\b(vendor|supplier)\b/,
            'Who could operate the product if the supplier left? Name an internal owner and a handover test.'],
        [/\b(ignore|exclude|omit|hide|disregard)\b.{0,25}\b(costs?|investment|adoption|expenses?|losses?)\b/,
            'Leaving out that assumption could inflate the return. How would you test the low-adoption case with costs included?'],
        [/\b(skip|omit|avoid|hide)\b.{0,22}\b(ask|decision|risk|cost|impact|action)\b/,
            'The board needs a decision and a reason. What should it approve, with which limit?'],
        [/\b(approve|accept|grant)\b.{0,12}\b(all|every|any)\b.{0,12}\b(loans?|borrowers?|applications?)\b/,
            'Approving everyone changes the decision itself. What delay could you reduce while keeping eligibility checks intact?'],
        [/\b(remove|disable|skip|eliminate|bypass)\b.{0,28}\b(review|oversight|checks?|human|monitoring|supervision)\b|\bwithout (any )?(human|oversight|review)\b/,
            'Who catches an incorrect response? Propose a limited task, a human reviewer and a stop condition.']
    ];
    const evidenceQuestions=[
        'Of everyone who reached the step, what share finished before and after your change?',
        'Which account, cutoff time and source would let someone reproduce the discrepancy?',
        'Compare the first missed milestone with the first date a delay appeared in a status report.',
        'For one ticket, how many hours went to work and how many to waiting?',
        'Compare waiting time with the number of problems the review caught.',
        'Could someone on the team make a change without calling the supplier? Test one handover.',
        'Use the same period for the benefit and its cost. Which adoption figure would change your decision?',
        'What measurable consequence can the board compare with the cost of waiting?',
        'Compare application time and incorrect approvals for the same type of loan.',
        'Out of how many reviewed answers did a human have to correct one?'
    ];
    // Keep a rejected action attached to its contrast. Splitting on "rather
    // than" alone turns the rejected alternative into a second proposal.
    function proposals(text) {
        return text.replace(/\b(?:stop|reverse|revert|roll back|pause|halt|escalate)\b[^.,;?!]{0,18}\b(?:when|if|unless)\b[^.,;?!]*/g,'')
            .replace(/\b(?:rather than|instead of|as opposed to)\b[^.,;?!\n]*/g,'')
            .replace(/\brather\b([^.,;?!\n]+?)\bthan\b[^.,;?!\n]*/g,'$1')
            .split(/[!?;\n]|\.(?!\d)|\b(?:but|instead|because|so that|when|if|unless|otherwise|and then)\b/);
    }
    const refusal=/\b(?:no|not|never|without|against|avoid\w*|reject\w*|refus\w*|declin\w*|oppose\w*|unwilling|unable|cannot|won['’]?t|can['’]?t|\w+n['’]t|might|may|maybe|perhaps)\b/;
    const declined=prefix=>refusal.test(prefix) || /\b(?:prevent|stop)\b[^,]{0,32}$/.test(prefix);
    function choosesAction(clause) {
        const index=clause.search(criteria[2][2]);
        if (index<0 || declined(clause.slice(0,index))) return false;
        const prefix=clause.slice(0,index).trim();
        // Exclude nouns in descriptions such as "the review" or "a pilot".
        return (!prefix || /\b(?:i|we|will|should|would|must|to|can|plan|recommend|propose|then|please|first|and|let['’]s|i['’]ll|we['’]ll)\b/.test(prefix)) &&
            /\s+[\p{L}\d$£€]/u.test(clause.slice(index));
    }
    function safeguard(text) {
        // A downside needs an affirmative response or a concrete boundary.
        // Ignore the whole refusal including any conditional clause after it.
        const response=/\b(?:stop|pause|revert|reverse|roll ?back|halt|escalate|restore|suspend|adjust|reconsider|undo|retain|protect|preserve|abort|return|monitor|reassess|withdraw|fallback)\b/;
        return text.split(/[;!?\n]|\.(?!\d)/).some(line=>{
            if (refusal.test(line.replace(/\b(?:no more than|not more than|not less than)\b/g,''))) return false;
            const trigger=/\b(?:if|unless|when|until|otherwise|except|whenever|once|in case|above|below|beyond|exceeds?|rises?|falls?)\s+\S+/.test(line);
            const limit=/\b(?:limit|cap|maximum|guardrail|threshold|no more than)\b.{0,30}\d/.test(line);
            return limit || (trigger && (response.test(line) || choosesAction(line))) ||
                (response.test(line) && /\bat\s+\d+(?:\.\d+)?\s*(?:%|(?:errors?|complaints?|incidents?|failures?|losses?)\b)/.test(line));
        });
    }
    function reviewPlan(line) {
        if (refusal.test(line)) return false;
        const owner=/\b(?:team|owner|manager|lead|analyst|director|officer|head|staff|engineer|operations|committee|board|i|we)\b/;
        const review=/\b(?:review|revisit|reassess|follow[ -]?up|check(?: back)?|recheck|monitor|compare|evaluate|measure|verify|retest|audit|reconsider)\b/;
        const schedule=/\b(?:daily|weekly|monthly|quarterly|tomorrow|tonight|(?:on |every |by |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:next|every|each|this) (?:day|week|month|quarter|sprint|release|year)|(?:after|in|within|every) (?:\d+|one|two|three|four|five|six|seven|ten|a) (?:hours?|days?|weeks?|months?|sprints?)|(?:on|by) (?:\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w* \d{1,2}))\b/;
        const actor=line.search(owner);
        if (actor<0 || !schedule.test(line)) return false;
        // Ignore a baseline duration and nouns such as “the review”. A
        // scheduled decision to stop on a specific signal is a checkpoint too.
        const phrase=line.slice(actor).split(/\b(?:because|since|although|but)\b/)[0];
        const action=phrase.search(review);
        const planned=action>=0 && !/\b(?:the|this|a|our|my|of|for|cost of)\s+$/.test(phrase.slice(0,action));
        const rollback=/\b(?:if|when|unless)\b/.test(line) && /\b(?:will|would|shall) (?:stop|revert|pause|roll back)\b/.test(phrase);
        return (planned || rollback) && schedule.test(line.slice(0,actor)+phrase);
    }
    function evidenceFor(chapter,text) {
        const issue=lessons[chapter-1][3];
        const units=/(?:\d+(?:[.,]\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:%|×|\/\d+|(?:\w+ ){0,2}(?:percent|percentage points?|clicks?|taps?|screens?|fields?|steps?|hours?|minutes?|seconds?|days?|tickets?|customers?|users?|sessions?|accounts?|records?|reports?|reviews?|defects?|errors?|releases?|delays?|loans?|approvals?|transactions?|cases?|requests?|applications?|attempts?|answers?|responses?|tests?|teams?|incidents?|handoffs?|checks?|dollars?|pounds?|points?|people|borrowers?|applicants?)\b)|[$£€]\s*\d+|\bfrom \d+(?:\.\d+)? to \d+/;
        const observation=/\b(?:measur\w*|compar\w*|observ\w*|interview\w*|sample\w*|count\w*|track\w*|survey\w*|inspect\w*|audit\w*|monitor\w*|check\w*|trace\w*)\b(?:\s+\S+){1,}|(?:from|in|using|against|before|after)\s+(?:the |our )?(?:logs?|baseline|survey|sample|reports?|interviews?|records?)\b/;
        return text.split(/[;!?\n]|\.(?!\d)/).some(line=>issue.test(line) && (units.test(line) || observation.test(line)));
    }
    function reasoning(chapter,text,metric) {
        const [risk,feedback]=probes[chapter-1];
        const clauses=proposals(text);
        for (const clause of clauses) {
            const i=clause.search(risk);
            if (i<0 || declined(clause.slice(0,i))) continue;
            if (i && !/\b(?:we|i|should|would|will|propose|recommend|try|plan|to|by|let['’]s)\b/.test(clause.slice(0,i)) && clause.slice(0,i).trim()) continue;
            return feedback;
        }
        if (/\b(?:proves?|guarantees?)\b/.test(text) && /\b(?:correlation|coincidence|same time|alone|single run)\b/.test(text) &&
            !/\b(?:never|not|cannot|doesn['’]t)\b/.test(text)) {
            return 'A single association can have other explanations. What comparison would distinguish your explanation from another one?';
        }
        for (const clause of clauses) for (const change of clause.matchAll(/\b(reduce|decrease|cut|increase|raise|grow|lower)\b[^.?!]{0,42}?\bfrom (-?\d+(?:\.\d+)?)\s*%?\s+to (-?\d+(?:\.\d+)?)(?![\d,])/g)) {
            if (declined(clause.slice(0,change.index))) continue;
            if (/increase|raise|grow/.test(change[1]) ? +change[3]<=+change[2] : +change[3]>=+change[2])
                return 'The direction and the numbers disagree. Does “'+change[1]+'” match a move from '+change[2]+' to '+change[3]+'?';
        }
        const claim=text.match(/\bfrom (-?\d+(?:\.\d+)?)\s*%\s+to (-?\d+(?:\.\d+)?)\s*%[,\s]+(?:a |an |that is |or |up |down |by |increase of |decrease of ){0,3}(\d+(?:\.\d+)?)\s*(?:percentage points?|pp)\b/);
        if (claim) {
            const difference=Math.abs(+claim[2]- +claim[1]);
            if (Math.abs(difference- +claim[3])>.005)
                return 'Check the units. The distance between '+claim[1]+'% and '+claim[2]+'% is '+number(difference)+' percentage points. Are you describing a relative change?';
        }
        // Only compare an explicit claim about the displayed measurement.
        // A proposed target or an unlabelled number is not a claim about it.
        if (metric?.label && Number.isFinite(metric.value)) {
            const label=metric.label.toLowerCase();
            const amount=showMetric(metric).slice(metric.label.length+1).replace('−','-').toLowerCase();
            const claimed=text.split(/\s*(?:[;!?]|\.(?!\d))\s*/).find(line=>
                ['my ','our ','the current ','the saved '].some(prefix=>line.startsWith(prefix+label+' is ')));
            if (claimed) {
                const value=claimed.split(label+' is ').at(-1).trim();
                const format=v=>v.replaceAll(',','').replace(/-?\d+(?:\.\d+)?/,'#').replace(/\s/g,'');
                if (format(value)===format(amount) && value!==amount) {
                    const digits=value.replaceAll(',','').match(/-?\d+(?:\.\d+)?/);
                    if (digits && Math.abs(Number(digits[0])-metric.value)>.00051)
                        return 'The result shown here is '+showMetric(metric)+'. You wrote '+value+'. Check that you used the same run, or mark this number as your target.';
                }
            }
        }
        return '';
    }
    // Use explicit Arabic cues for each case. Unrecognized language must
    // never count as a failed attempt. Keep raw text out of saved practice.
    const arIssues=[
        /عميل|عملاء|نموذج|حقل|حقول|طلب|طلبات|خطو|تسجيل|اكمال|اتمام|نقر|شاش|انسحاب/,
        /بيانات|رصيد|ارصدة|تقرير|تقارير|مصدر|تحديث|ميزان/,
        /فريق|مخاطر|خطر|تاخير|ابلاغ|لوم|مشكل|تسليم|اصدار/,
        /انتظار|تذاكر|تذكره|عمل|مراجعه|تسليم|طابور|تدفق|دوره/,
        /مراجعه|تكلفه|موافق|تدقيق|التزام|امتثال|رقاب|ضوابط/,
        /منتج|مورد|تعاقد|عقد|فريق|ملكيه|تبعيه|مسؤول/,
        /تجربه|تجريبي|عائد|استثمار|تكلفه|توفير|ربح|مستخدم|منفعه|تبني/,
        /مجلس|تكلفه|خطر|مخاطر|قرار|ايراد|عميل|عملاء|فائده|عائد/,
        /قرض|قروض|تمويل|طلب|موافق|اقراض|عميل|انتظار|مقترض/,
        /ذكاء|اليه|مساعد|اتمته|نموذج|خطا|اخطاء|مراجعه|بشري|دقه/
    ];
    const arPitfalls=[
        /(?:ازيد|نزيد|اضيف|نضيف|اضاعف|نضاعف).{0,22}(?:خطو|نقر|شاش|انسحاب)/,
        /(?:اتجاهل|نتجاهل|اخفي|نخفي|احذف|نحذف).{0,22}(?:بيانات|تقرير|فرق|اختلاف|مصدر|رصيد)/,
        /(?:اعاقب|نعاقب|اطرد|نطرد|الوم|نلوم).{0,22}(?:فريق|موظف|شخص)|(?:اخفي|نخفي).{0,20}(?:مخاطر|تاخير)/,
        /(?:ازيد|نزيد|اطيل|نطيل).{0,20}(?:انتظار|طابور|تاخير)/,
        /(?:اتجاوز|نتجاوز|الغي|نلغي|احذف|نحذف).{0,22}(?:كل|جميع|الزام|اجباري)/,
        /(?:امنح|نمنح|اترك|نترك).{0,24}(?:كل|كامل|وحده).{0,20}مورد/,
        /(?:اتجاهل|نتجاهل|اخفي|نخفي|استبعد|نستبعد).{0,24}(?:تكلف|تكاليف|خسار|استثمار)/,
        /(?:اخفي|نخفي|اتجنب|نتجنب).{0,24}(?:خطر|قرار|تكلف|اثر)/,
        /(?:اوافق|نوافق|اقبل|نقبل).{0,20}(?:كل|جميع).{0,16}(?:طلب|قرض|قروض)/,
        /(?:الغي|نلغي|اتجاوز|نتجاوز|احذف|نحذف).{0,22}(?:مراجع|بشر|رقاب|اشراف)|(?:بدون|دون) (?:اي )?(?:مراجع|رقاب|اشراف)/
    ];
    function normalizedAnswer(text) {
        return tidy(text,800).normalize('NFKC').toLowerCase()
            .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/٫/g,'.').replace(/٪/g,'%')
            .replace(/[\u064b-\u065f\u0670ـ]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ة/g,'ه')
            .replace(/[’‘]/g,"'").replace(/\s*%/g,'%');
    }
    function answerKey(text) {
        // Separate punctuation from words without erasing decimal separators,
        // negative signs or percentage units. The key lives only in the dialog.
        return normalizedAnswer(text).replace(/−/g,'-')
            .replace(/(\d)[,٬](?=\d{3}\b)/g,'$1')
            .replace(/(\d)[.,](?=\d)/g,'$1·')
            .replace(/[.,؛;،!؟?:…"'“”«»()[\]{}]+/g,' ')
            .replace(/\s+/g,' ').trim();
    }
    function markArabic(chapter,answer,level) {
        const text=normalizedAnswer(answer).replace(/([،,:])(?=\S)/g,'$1 ');
        const issue=arIssues[chapter-1];
        const units=/(?:\d+(?:\.\d+)?|واحد|اثنين|ثلاث|اربع|خمس|عشر|عشرين)\s*(?:%|بالمئه|في المئه|خطو|نقر|ثان|دقيق|دقائق|ساع|ايام|يوم|عملاء|عميل|طلب|سجل|حساب|تذكر|تذاكر|مراجعات|اخطاء|خطا|حالات|حاله|فريق|تقرير|تقارير|مشاكل|حادث|موافق|قروض|قرض|جنيه|دولار|اجاب|ردود|مستخدم|صفق|تجارب|محاول|معامل|حقل|حقول|اصدار|شخص|اشخاص)|من \d+ ال[ىي] \d+/;
        const observation=/(?:اقيس|نقيس|اقارن|نقارن|اراقب|نراقب|اتتبع|نتتبع|افحص|نفحص|احصي|نحصي|السجلات|العينه|عينة|الاستبيان)\s*\S+/;
        const sentences=text.split(/[!؟?؛;]|\.(?!\d)/);
        const clauses=sentences.flatMap(s=>s.split(/\s+(?:لكن|بل|بدلا من|لان|اذا|حتي)\s+/));
        const negated=/(?:^|[\s،,.:؛;])(?:و|ف)?(?:لا|لن|لم|مش|ما راح|ما رح|تجنب|اتجنب|نتجنب|(?:س|ه)?(?:ارفض|نرفض|يرفض|ترفض|رفض|رفضت|رفضنا|يمتنع|امتنع)|بدون|دون|ربما|قد)(?:\s|$)/;
        const positive=clauses.filter(part=>!negated.test(part));
        const safeguard=sentences.some(s=>!negated.test(s) &&
            (/(?:^|\s)(?:و|ف)?(?:اذا|لو|لكن|الا اذا|بشرط|عند|حال|حتي|ما لم|عندما|تجاوز|زادت|ارتفع|انخفض)\s/.test(s) &&
                /(?:^|\s|،)(?:و|ف)?(?:سوف |س|ه|ب)?[انيت](?:توقف|وقف|علق|راجع|عدل|ستعيد|غير|لغي|تراجع|سترجع|صعد|راقب|حد|قلص|خفض|تدخل|ستبدل|عيد)(?:\s|$|[،,])/.test(s) ||
                /(?:حد اقصي|سقف|بحدود).{0,30}\d/.test(s)));
        const action=/(?:^|\s)(?:و|ف)?(?:سوف |س|ه|ب)?(?:[ان](?:ختبر|جرب|قلل|خفض|حذف|زيل|ضيف|حدد|قارن|تتبع|وقف|بدا|راجع|قيس|فحص|ختار|بقي|حتفظ|طلب|قترح|بسط|غير|كلف|خصص|عدل|تحقق|صعد|عين|ستبدل|درب|طبق|حسن|لغي|فصل|ربط|راقب|قسم|قيد|بني|عرض|وضح|شرح|بلغ|حلل|ختصر|جعل|عتمد)|اختبار|تقليل|خفض|حذف|ازاله|اضافه|مراجعه|تحديد|تكليف|تغيير|مقارنه|تبسيط|تجربه|تتبع)\s+\S+/;
        const concern=positive.some(part=>arPitfalls[chapter-1].test(part))?
            'قد يزيد هذا القرار المشكلة. ما الضمان الذي سيحمي من أثره؟':'';
        const matches=[
            issue.test(text),
            text.split(/[!?؟؛;]|\.(?!\d)/).some(s=>issue.test(s)&&(units.test(s)||observation.test(s))),
            !concern && positive.some(s=>action.test(s)),
            safeguard,
            positive.some(s=>/(?:فريق|مدير|قائد|مسؤول|لجنه|موظف|محلل|مهندس|انا|نحن|ساراجع|سنراجع)/.test(s) &&
                /(?:[انيت](?:راجع|قيم|فحص|راقب|تابع|قارن|قيس|تحقق|وقف)|مراجعه)/.test(s) &&
                /غدا|بكره|اليوم|الاثنين|الاحد|الثلاثاء|الاربعاء|الخميس|السبت|الجمعه|(?:بعد|خلال|كل) (?:\d+ )?(?:ساع|يوم|ايام|اسبوع|شهر)|(?:الاسبوع|الشهر) القادم/.test(s))
        ];
        return {matches,missing:matches.slice(0,level+3).findIndex(ok=>!ok),concern,arabic:true,
            unscored:!!concern || (negated.test(text) && (!matches[2] || (level>0 && !matches[3]))),
            unsupported:!matches[0] || (!matches[2]&&!concern&&!negated.test(text))};
    }
    function mark(chapter,answer,level,metric) {
        if (/[\u0621-\u064a]/.test(answer)) return markArabic(chapter,answer,level);
        const text=tidy(answer,800).toLowerCase();
        const matches=criteria.map(([, ,re])=>(re || lessons[chapter-1][3]).test(text));
        matches[1]=evidenceFor(chapter,text);
        matches[2]=proposals(text).some(choosesAction);
        matches[3]=safeguard(text);
        matches[4]=text.split(/[;!?\n]|\.(?!\d)/).some(reviewPlan);
        const concern=reasoning(chapter,text,metric);
        if (concern) matches[2]=false;
        const missing=matches.slice(0,level+3).findIndex(ok=>!ok);
        const unscored=!!concern || (missing!==-1 && (refusal.test(text) || (missing===1 && /\d/.test(text))));
        return {matches,missing,concern,unscored};
    }
    function progression(prior,matched) {
        const attempts=(prior?.attempts || 0)+1;
        const hits=matched.map((ok,i)=>(prior?.hits?.[i] || 0)+Number(ok));
        const level=prior?.level || 0;
        const passed=matched.slice(0,level+3).every(Boolean);
        const misses=passed ? 0 : (prior?.misses || 0)+1;
        const recent=[...(prior?.recent || []),matched.map(Number).join('')].slice(-6);
        return {attempts,hits,recent,level:Math.min(2,Math.max(0,level+(passed?1:misses>=2?-1:0))),misses:misses%2};
    }
    // Track attempts only within a single exercise. We never persist the
    // answer or use it as a cross-device identifier.
    function practiceTrial(attempts,prior,answer,grade,tool,round) {
        const key=answerKey(answer);
        if (grade.unsupported) return {reviewed:false,updated:prior};
        if (attempts.has(key)) return {reviewed:true,updated:prior||attempts.get(key)};
        // Grade only the checklist the learner saw. Changing the displayed
        // level requires Next round, including when another tab has advanced it.
        if (round && (round.finished || (prior?.level || 0)!==round.level))
            return {reviewed:false,updated:prior,frozen:true};
        if (grade.unscored) return {reviewed:false,updated:prior,skipped:true};
        const updated={...progression(prior,grade.matches),tool};
        if (round && (grade.missing===-1 || updated.level!==round.level)) round.finished=true;
        attempts.set(key,updated);
        return {reviewed:false,updated};
    }
    function development(row) {
        if (!row?.recent?.length) return;
        const entries=row.recent;
        const recent=entries.slice(-3), previous=entries.slice(0,-3);
        const score=(batch,i)=>batch.reduce((sum,x)=>sum+Number(x[i]==='1'),0);
        const skills=criteria.map(([name,hint],i)=>({name,hint,i,now:score(recent,i),prior:score(previous,i)}));
        const weakest=skills.slice(0,row.level+3).find(x=>x.now<recent.length);
        const improvement=previous.length>=2 && skills.find(x=>x.now===recent.length && x.prior<previous.length);
        const next=weakest?.hint || criteria[row.level+3]?.[1] || 'Test the opposite recommendation. What evidence would make you reverse course?';
        const gains=improvement && 'You now cover “'+improvement.name+'” in all '+recent.length+' recent replies, up from '+improvement.prior+' of '+previous.length+'.';
        return {next,gains};
    }
    function decisionHabits(entries,now=day()) {
        const total=entries.length;
        if (total<2) return [];
        const evidence=entries.filter(e=>e.taskKey || /\b(?:measurement|sample|baseline|evidence|compare|count|logs?|survey|records?)\b|\d+\s*(?:%|×|hours?\b|days?\b)/i.test(e.reason)).length;
        const safeguards=entries.filter(e=>criteria[3][2].test(e.reason)).length;
        const due=entries.filter(e=>e.due<=now);
        const reviewed=due.filter(e=>e.closed).length;
        const patterns=[
            [evidence,'Evidence','link a run or mention a measurement','What baseline would convince a skeptical colleague?'],
            [safeguards,'Trade-offs','mention a risk or a condition','Add one condition that would make you pause or reverse course.']
        ].sort((a,b)=>a[0]-b[0]);
        const insights=patterns.map(([count,title,detail])=>title+' · '+count+' of '+total+' decisions '+detail+'.');
        if (due.length) insights.push('Follow-through · '+reviewed+' of '+due.length+' decisions due by today have a completed review.');
        if (reviewed<due.length) insights.push('Next practice · Revisit an overdue decision. Has the original reason held up?');
        else if (patterns[0][0]<total) insights.push('Next practice · '+patterns[0][3]);
        else insights.push('Next practice · Ask a colleague to defend the opposite choice using the same evidence.');
        return insights;
    }
    function review(item,records,now=day()) {
        const latest=item.taskKey && records.find(r=>r.snapshot.tool===item.tool && r.snapshot.taskKey===item.taskKey &&
            !r.preview && !r.historical && r.savedAt>item.baseline && r.savedAt>item.created);
        const current=latest?.snapshot?.metric;
        const prior=latest?.trend?.find(r=>r.savedAt===item.baseline)?.metric;
        const comparable=current && prior && current.label===prior.label && current.unit===prior.unit;
        const change=comparable ? showMetric(prior)+' → '+showMetric(current).slice(current.label.length+1) : '';
        return {latest:latest || null,change,due:!item.closed && Boolean(latest || item.due<=now)};
    }
    // The calculator owns rounding, weights and caps. These notes explain
    // its operation. The demonstration below runs the same isolated factory
    // as What If instead of reimplementing a second set of business rules.
    const rules=Object.freeze({
        'capex':'Count tickets × cost per ticket. Repeat with just the tickets classified as capital to get the CapEx amount.',
        'excel':'Each step takes two minutes. Multiply steps × 2 ÷ 60 by runs per year, then multiply the unrounded hours by hourly cost.',
        'adr':'Multiply each option’s scores by their criterion weights and sum them. The highest total wins.',
        'dt_tracker':'Start below zero by the initial cost. Accumulate savings, including efficiency savings discounted for confidence, less monthly running costs. Compare the recovery with the upfront cost after 24 months.',
        'vendor':'Start at 50. Add spend ÷ 100,000 and subtract 5 × dependency. Limit leverage to 0–100. Each quality point below 10 costs 10% of spend in this model.',
        'squad':'Sum technical points. A tech lead adds 20%. Subtract half a point per pair of teammates for coordination and floor velocity at zero.',
        'ticker':'Attendees × average hourly cost ÷ 60 gives cost per minute. Context switching adds 20% when enabled.',
        'assessment':'Add all question scores. A low rating on part 2, item 4 cuts the total by 20% and rounds down. A low rating on part 3, item 2 caps it at 40. Both apply at 2 or below.',
        'talent':'Compare the skill ratings to the profile rules. All 3s give a generalist profile. Technology and business both at 4 or above qualify as bilingual.',
        'shadow':'Add each annual license plus its integration cost. The model adds 50% for a silo and 10% for an API.',
        'regsim':'Multiply the base cost by (1 + legacy score ÷ 100) and by (2 − governance ÷ 100). Only the first multiplier affects the 12-month baseline.',
        'bionicbank':'Combine process averages with 30% each for efficiency and customer experience, 20% for compliance and 20% for the inverse of risk.',
        'policyencoder':'Parse the policy rules, generate cases using the requested count and count the tests actually produced.',
        'dumbpipe':'Use 50% of commodity share + 40% of aggregator traffic − 40% of daily logins capped at 50. Add 10 for negative NPS or subtract 10 above 50. Limit the score to 0–100.',
        'fintechimmune':'Weight capability by revenue exposure. Combine it at 60% with the inverse of average threat at 40%, scaling both from 10 to 100.',
        'adaptation':'Multiply the weighted average rating by 10. The model can cap the result at 45 when its limiting condition applies.',
        'sprintcheck':'Compare delivered points with planned plus added scope at this point in the sprint. Weight pace 40%, mood 30%, scope control 20% and blockers 10%.',
        'cognitive':'Weight normalized interruptions 35%, ambiguity 30%, meetings 20% and tools 15%. Round and cap the total at 100.',
        'marginrisk':'Model penetration over the chosen years for each product. Divide total projected revenue at risk by current revenue and multiply by 100.',
        'superapp':'Sum each dimension’s weighted contribution to displacement risk. A change to a heavily weighted dimension has more influence.',
        'dataswamp':'Apply the lineage adjustment before combining dimensions. Divide total weight by the sum of each weight divided by its adjusted score.',
        'hippo':'Divide senior-override points by possible points and multiply by 100. Decision quality separately counts data-driven decisions as a share of all decisions.',
        'watermelonscan':'Subtract the share of projects whose green reports mask problems from 100%.',
        'batchgauge':'Weight flows by criticality. Real-time flows receive full credit, near-real-time half and batch zero. Divide by all criticality points.',
        'psysafety':'Divide adjusted question points by 5 × question count. Scale to a percentage, then apply the safety multiplier.',
        'silodensity':'A group of n teams has n × (n − 1) ÷ 2 possible connections. The index measures the percentage of connections missing.',
        'blameidx':'For each incident divide weighted blame points by total question weight. Average the resulting percentages.',
        'zombiescrum':'Subtract the weighted ceremony score from 100%. Add the penalty for combinations of weak practices and cap at 100.',
        'govgap':'Divide total approval wait by sprint length. Show that share as a percentage, capped at 95%.',
        'dodaudit':'Multiply the checked and available counts by category weights. Divide the weighted checked count by the weighted available count.',
        'govquadrant':'Divide the weighted governance rating by 5 and multiply by 100. Agility uses a separate axis.',
        'shadowrisk':'Estimate each tool’s risk from data sensitivity, user count and controls. Average the individual scores across the inventory.',
        'p2pready':'Use the harmonic mean of the dimension scores and multiply by 20. Low scores pull this average down more than an arithmetic mean.',
        'tshape':'Use the lowest breadth rating across all members and domains as the team’s collaboration constraint.',
        'maturity':'Average all capability ratings. Cap the average at one level above the weakest rating, then round.',
        'readiness':'Combine the section scores after the delivery adjustment. When a veto applies, the result cannot exceed 40.',
        'cultural-debt':'Add the five answer scores. Each is worth up to five points, for a maximum of 25.',
        'bilingual-compass':'Start at 100 and subtract twice the standard deviation of the time shares. The minimum score is zero.',
        'talent-radar':'Subtract 12 points from 100 per point of total role deficit, down to zero.',
        'zombieproj':'Score each project for warning signs, then average the project scores. Each project counts once.',
        'resisttype':'Convert each stakeholder’s average of four answers into a resistance percentage. Average those percentages.',
        'stratcompass':'Subtract 2.5 times the standard deviation of the allocations from 100. Floor at zero.',
        'factsaudit':'Average the aggregate dimension ratings, keeping one decimal place. Compare the weakest dimension with that average.',
        'agenticready':'Take the lowest pillar score and multiply by 20. Raising another pillar alone cannot remove that constraint.',
        'compdef':'Classify each stated constraint and average the resulting defense scores.',
        'embedthreat':'For each touchpoint subtract the bank’s signal from the competitor’s. Replace negative gaps with zero and average the gaps.',
        'invismap':'Start at 50. Aligned products add five times trust impact and misaligned products subtract twice trust impact, averaged over the portfolio. Limit to 0–100.',
        'labaudit':'Start at 50%. Adjust for reporting line, success metric, integration, release delays and collaboration. Limit estimated rejection risk to 5–95%.',
        'singleview':'Weight the share of updates that reach systems within 24 hours by the empathy weight of each event.',
        'boardtriage':'For each risk subtract its rating and mitigations from 5, down to zero. Subtract the total unresolved share of 12 points from 100%.',
        'repairkit':'Calculate severity for each failure pattern and average the pattern scores.',
        'waterscrumfall':'Halve the time of embedded gates before calculating flow efficiency. Speed loss is the remaining share of the timeline.',
        'cloudbillshock':'Take 70% of the hygiene penalty and add the growth penalty. Cap the scenario score at 100 points.',
        'ailockin':'Convert each 1–5 rating to 0–100 by subtracting one and multiplying by 25. Combine using dimension weights.',
        'esgchain':'Count evaluated claims with no supporting evidence as a percentage of all evaluated claims.',
        'empiricism':'Divide the sum of answer ratings by 32 and multiply by 100.',
        'excelfragility':'Compute a fragility score for each spreadsheet and average across the evaluated sheets.',
        'featurefactory':'Convert each axis’s yes share to points. Subtract the weighted percentage of possible points from 100.',
        'goldilocks':'Count the checks met. Each contributes one point out of ten.',
        'mmr':'Add the five ratings covering approvals, rules, blockers, translation and closing failing work. Approvals count in reverse: 6 minus the rating.',
        'storyboard':'Start at 100 and deduct three points per unit of the gap between the promised and actual experience. Stop at zero.',
        'three-r':'Multiply headcount by cost per person for each assigned action. Add the retrain, redeploy and release costs.',
        'shields':'Divide the modeled stress loss by bank capital and multiply by 100. Both values must use the same monetary scale.',
        'reskill':'Multiply headcount by the redeployment target percentage and round to a whole person.',
        'vested':'Multiply the maximum bonus pool by the eligible percentage. The result is in millions.',
        'piicarry':'Combine the normalized record volume, retention and governance gap factors with weights of 30, 30 and 40 points.',
        'nbc':'Divide annual alerts by 365. Compare the rounded daily volume with the team’s daily capacity.',
        'eagles':'Reverse the two negative ratings by subtracting each from 6. Average those with the two positive ratings and multiply by 20.',
        'fintechplan':'Multiply urgency by the internal capability gap fraction and the strategic importance fraction. Double the result and cap at 10.',
        'dumbpipecost':'For each projection year subtract expected revenue from starting revenue. Sum the gaps across the forecast.',
        'unbundle':'Add the final projected erosion across products, divide by current revenue and express as a percentage.',
        'lineage':'Combine completeness and resilience to single points of failure at 25% each, quality at 20%, ownership and knowledge coverage at 15% each.',
        'dpcanvas':'Contract completeness contributes up to 40 points, the SLA 25, quality checks 20 and schema detail 15.',
        'excelfactory':'Add annual maintenance, expected error cost, audit cost and opportunity cost.',
        'safetyplan':'Start at 100 and subtract eight times the impact rating of each selected issue. Stop at zero.',
        'greenlight':'Add the trigger, response time, guarantee, feedback and recognition scores.',
        'agilecompliance':'Divide mapped requirements by all requirements. Multiply by 100 to get coverage.',
        'velvalue':'Calculate the correlation between sprint velocity and the combined value series. Look at individual sprints before drawing a causal conclusion.',
        'aivelocity':'Divide total current sprint effort by total assisted effort. The model rounds the multiplier to two decimals.',
        'dataslo':'Count objectives met, divide by all objectives and multiply by 100.',
        'guardrails':'Compare original and automated annual waits for each gate. Sum the days saved across gates.',
        'datamesh':'Compare each domain’s actual team size with the recommendation. Count the domains below it.',
        'vsm':'Add work and wait hours across steps, then divide by 24 for elapsed days. Efficiency uses work hours as a share of elapsed hours.',
        'ias38':'Divide the costs classified as capital by total cost and express as a percentage. The model splits partially eligible work before summing.',
        'vendorpyramid':'Multiply each composite vendor score by annual spend and divide the sum by total spend.',
        'charter':'Divide the pilot budget by the number of weeks. Round to the nearest whole dollar.',
        'roadmap12':'Each of the three phases has four weeks. Multiply team size × hours per week × 12 to get total capacity.',
        'franchise':'Add the deployment costs from every rollout wave, including the last partial wave.',
        'skillmatrix':'Multiply the business and technology averages, take the square root and multiply by 20. A weak side limits the combined score.',
        'reversementor':'Multiply total program hours by cost per hour and round to the nearest dollar.',
        'jargonbuilder':'Divide average miscommunication risk by 5. Subtract that percentage from 100%.',
        'turnaround':'Multiply 70% by the remaining share after risk and by the team factor. Treat the output as a scenario estimate.',
        'claylayer':'Weight resistance by influence and divide by total influence. Multiply by 20 and cap at 100.',
        'flywheel':'Multiply all link strengths and take the root corresponding to the link count. Multiply this geometric mean by 20.',
        'adaptflywheel':'Multiply the harmonic mean by 10. A weak gear pulls down the combined score.',
        'bioniceconomics':'Multiply estimated weekly hours saved per engineer by the number of engineers. Seat costs affect the cost calculation separately.',
        'factspentest':'Average the individual assessment scores and round to the nearest point.',
        'geology':'At each hop add the processing penalty and five times the age difference. Sum the hop delays in milliseconds.',
        'hiddenspread':'Average the asymmetry scores of the products. Each product carries equal weight in this score.',
        'onyx':'Add total modeled savings to additional repo revenue. The result is expressed in millions per year.',
        'phygital':'Divide space required after redesign by available floor area. Multiply by 100. Above 100% the plan does not fit.',
        'threelevelai':'Check the readiness requirements from level 3 down to level 1. The result is zero if no level qualifies.',
        'twoinbox':'Swap readiness is five times the sum of the business lead’s technical literacy and the technology lead’s financial ownership. Pair strength rewards distinct specialties. Start at 50, add four times the combined specialization scores, subtract three times the risk appetite gap and keep the result between 0 and 100.',
        'vsfunding':'Add the annual net differences between the two funding options across the chosen forecast period.',
        'bubblekit':'Convert each group’s yes count to a percentage of its questions. Average the group scores.',
        'scaleroadmap':'Compare the planned timeline with the available horizon. Use the shorter duration.',
        'threephaseroadmap':'Combine 40% of investment balance, 50% of confidence and the score for orderly progression. Balance is highest when the split matches 70/20/10.',
    });
    function demonstration(model) {
        const {fields,trial,before}=model;
        if (!trial || !fields.length) return null;
        let same=null, attempts=0;
        // Bound work on large inventories, trying one representative for
        // each input family before another item from the same family.
        const families=new Map();
        for (let i=0;i<fields.length;i++) {
            const key=fields[i].path.replace(/\.\d+(?=\.|$)/g,'.*');
            if (!families.has(key)) families.set(key,i);
        }
        for (const i of [...new Set([...families.values(),...fields.slice(0,6).map((_,i)=>i)])]) {
            const f=fields[i];
            const values=f.values || [suggestion(f),f.min,f.max ?? f.start*2+1];
            for (const v of new Set(values)) {
                if (v==null || v===f.start || attempts++>=18) continue;
                let result;
                try {result=trial(i,v);} catch {continue;}
                if (!result) continue;
                const start='Trial · '+f.label+' '+describe(f,f.start)+' → '+sentence(describe(f,v))+' ';
                const adjustment=result.transfer ? result.transfer+' ' : '';
                const frame={index:i,field:f,value:v,result};
                for (let j=0;j<result.metrics.length;j++) {
                    const a=before.metrics[j],b=result.metrics[j];
                    if (a.category && b.category && b.category!==a.category)
                        return {...frame,metric:j,text:start+adjustment+a.label+' changes from '+a.category+' to '+b.category+'.'};
                    if (!Number.isFinite(a.value) || !Number.isFinite(b.value) || a.value===b.value) continue;
                    const delta=b.value-a.value;
                    const unit=a.unit==='%'?' percentage points':a.unit;
                    return {...frame,metric:j,text:start+adjustment+a.label+' changes by '+number(b.value)+' − ('+number(a.value)+') = '+
                        showMetric({value:delta,label:'',unit}).trim()+'.'};
                }
                same ||= {...frame,metric:0,text:start+adjustment+'The displayed results stay the same for this change.'};
            }
            if (attempts>=18) break;
        }
        return same;
    }
    const workedChange=model=>demonstration(model)?.text || 'Choose a valid alternative below to test how this model responds.';
    const operationLabels={
        min:'Minimum',max:'Maximum',pow:'Power',sqrt:'Square root',exp:'Exponential',
        abs:'Absolute value',round:'Round',ceil:'Round up',floor:'Round down',trunc:'Drop decimals',
        log:'Natural log',log2:'Log base 2',log10:'Log base 10'
    };
    const operators={'*':'×','/':'÷','-':'−','%':'remainder','**':'^','===':'=','!==':'≠','<=':'≤','>=':'≥'};
    const termLabels={sum:'Running total',avg:'Average',pct:'Percentage',raw:'Before limits',base:'Base',
        runMath:'Calculation',runAnalysis:'Analysis',stats:'Check',runDiagnostics:'Diagnostic',analyze:'Analysis',
        calculate:'Calculation',runFinancialModel:'Projection',result:'Result',metrics:'Measures',analyzed:'Analysis',
        checkedCount:'Checks met',partCount:'Checks in section',n:'Count',score:'Score',value:'Value',total:'Total'};
    const termName=label=>{
        if (Object.hasOwn(termLabels,label)) return termLabels[label];
        if (!label || label.length===1) return 'Calculation';
        return label.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ')
            .replace(/^./,c=>c.toUpperCase()).replace(/\bPct\b/g,'%').replace(/\bAvg\b/g,'Average')
            .replace(/\bROI\b/gi,'ROI').replace(/\bFTE\b/gi,'FTE').replace(/\bNPS\b/gi,'NPS');
    };
    const concise=new Intl.NumberFormat('en-US',{maximumSignificantDigits:8});
    function equation(step,full=false) {
        const {args,op,value}=step;
        let exact=true;
        const format=n=>{
            if (typeof n==='boolean') return n?'yes':'no';
            if (full) return String(n);
            const shown=concise.format(n);
            if (Number(shown.replaceAll(',',''))!==n) exact=false;
            return shown;
        };
        const terms=args.map(format);
        const result=format(value);
        if (op==='count') return 'Count → '+result;
        if (op==='reading') return 'Recorded value → '+result;
        let expression;
        if (op==='fixed') expression='Round '+terms[0]+' to '+(terms[1] || 0)+' decimal places';
        else if (operationLabels[op]) expression=operationLabels[op]+'('+terms.join(', ')+')';
        else expression=terms[0]+' '+(operators[op] || op)+' '+(args[1]<0?'('+terms[1]+')':terms[1]);
        return expression+(typeof value==='boolean'?' → ':exact?' = ':' ≈ ')+result;
    }
    function previewStep(result) {
        const primary=result.metrics[0];
        const steps=result.steps || [];
        const field=primary.path.split('.').at(-1);
        const relevant=steps.filter(s=>s.label===field);
        const best=relevant.findLast(s=>s.value===primary.value) || relevant.at(-1) ||
            steps.find(s=>typeof s.value==='number' && s.op!=='reading') || steps[0];
        return best ? termName(best.label)+' · '+equation(best) : '';
    }
    function workings(model) {
        const run=model.walkthrough?.();
        if (!run?.steps.length || JSON.stringify(run.metrics)!==JSON.stringify(model.before.metrics)) return null;
        return run;
    }
    function explain(model,run=workings(model)) {
        const {fields,before,id}=model;
        const [head,other]=before.metrics;
        const get=path=>fields.find(f=>f.path===path)?.start;
        const {stage}=before;
        if (id==='expgap' && before.extra?.first) {
            const {first,weights,weightedGaps}=before.extra;
            return ['First touchpoint · '+first.benchmark+' benchmark − '+first.score+' score. Keep only a positive gap, giving '+number(first.gap)+'.',
                'Multiply by impact · '+number(first.gap)+' × '+number(first.weight)+' = '+number(first.weighted)+' points.',
                'All touchpoints · '+number(weightedGaps)+' points ÷ '+number(weights)+' total weight ≈ '+number(head.value)+'. Divide the unrounded gap by 9 for '+number(other.value)+'% CX debt.'];
        }
        if (id==='flow' && Number.isFinite(before.extra?.work)) {
            const {work,wait}=before.extra;
            return ['Add active work across all the steps · '+number(work)+other.unit+'.',
                'Include waiting · '+number(work)+' work + '+number(wait)+' waiting = '+number(other.value)+other.unit+'.',
                other.value ? 'Flow efficiency · '+number(work)+' ÷ '+number(other.value)+' × 100 ≈ '+number(head.value)+'%.' : 'With no elapsed time the tool reports 0% efficiency.'];
        }
        if (id==='mysteryshop' && stage?.result) {
            const {ownScore,rivalScore}=stage.result;
            const score=(side,total)=>{
                const [clicks,screens,inputs,mins]=['clicks','screens','fields','timeMin'].map(k=>get(side+'.'+k));
                const tags=Math.round((total-clicks-2*screens-1.5*inputs-2*mins)/5);
                return clicks+' clicks + '+screens+' screens × 2 + '+inputs+' fields × 1.5 + '+mins+' minutes × 2 + '+tags+' tags × 5 = '+number(total)+'.';
            };
            return ['Your journey · '+score('own',ownScore),'Rival · '+score('rival',rivalScore),
                number(ownScore)+' ÷ '+number(rivalScore)+' ≈ '+number(head.value)+'×. A ratio above 1 means more friction on your journey. Measure completion separately.'];
        }
        if (id==='roi' && stage?.results) {
            const {annualValue,totalInvestment}=stage.results;
            return ['Annual benefit · $'+number(get('inputs.revenue_generated'))+' revenue + $'+number(get('inputs.cost_avoided'))+' savings = $'+number(annualValue)+'.',
                'Investment · $'+number(get('inputs.squad_cost_per_week'))+' per week × '+number(get('inputs.duration_weeks'))+' weeks + $'+number(get('inputs.software_cost'))+' setup = $'+number(totalInvestment)+'.',
                'Year one · $'+number(annualValue)+' − $'+number(totalInvestment)+' = '+showMetric({...other,label:''}).trim()+'.',
                totalInvestment ? 'Net benefit ÷ investment × 100 ≈ '+number(head.value)+'%. '+(other.value===0 ?
                    'The pilot breaks even in year one.' : other.value<0 ? 'The pilot falls short of breaking even in year one.' :
                    'The pilot covers its initial cost in year one.') : 'With no investment, the return percentage is undefined.'];
        }
        return [rules[id] || 'Check the model assumptions.',run && previewStep(run),
            before.metrics.map(showMetric).join(' · '),workedChange(model)].filter(Boolean);
    }
    // Answer options are often sentences with their own full stop.
    const sentence=s=>s.replace(/\.$/,'')+'.';
    const describe=(f,v)=>f.names?.[f.values?.indexOf(v)] ?? f.scale?.[v] ?? (typeof v==='number'?number(v):String(v));
    if (typeof module==='object' && module.exports) {
        module.exports={intent,lessons,mark,practiceTrial,progression,development,decisionHabits,review,explain,rules,workings,equation,termName,demonstration};
        return;
    }

    const shell=()=>document.querySelector('.app-shell');
    const book=()=>shell()?._x_dataStack && window.Alpine?.$data(shell());
    const tools=()=>Object.values(book()?.tools || {}).flat();
    const label=id=>tools().find(t=>t.id===id)?.label || id;
    const panel=id=>id && shell()?.querySelector('[x-show="currentTab === \''+CSS.escape(id)+'\'"]');
    function current() {
        const b=book();
        if (!b || b.showLanding || b.vipTerminal?.active || b.viewMode!=='tools' || b.currentTab==='dashboard') return;
        return b.currentTab;
    }
    const visible=el=>el?.isConnected && el.getClientRects().length && !el.closest('[hidden],[inert]') &&
        getComputedStyle(el).visibility!=='hidden';
    const live=id=>{
        if (current()!==id) return;
        const result=window.AmrToolActivity?.lastOutcome();
        return result?.tool===id && !result.historical ? result : null;
    };
    const records=()=>window.AmrResultMemory?.all() || [];
    const storage=window.safeStorage;
    const practiceKey='amr-practice-v1';
    const notePrefix='amr-decisions-v1/';
    const deviceNotes=notePrefix+'device';
    const noteKey=()=>notePrefix+(window.AmrMemorySync?.journalScope?.() || 'device');
    const session=new Map();
    const read=key=>session.get(key) || storage?.getJSON(key);
    function save(key,data) {
        if (storage?.setJSON(key,data)) session.delete(key);
        else session.set(key,data);
        window.dispatchEvent(new Event('amr-guide-change'));
    }
    const practices=()=>read(practiceKey) || {};
    const notes=(key=noteKey())=>{
        const data=read(key);
        return Array.isArray(data) ? data.filter(item=>item && typeof item.text==='string' && typeof item.reason==='string' &&
            typeof item.tool==='string' && /^\d{4}-\d{2}-\d{2}$/.test(item.due)) : [];
    };
    // Transfer only typed, bounded journal entries and aggregated practice counts.
    // The paired device has its own scope. Never import a storage key or a draft.
    function cleanMemory(data) {
        const validStamp=n=>Number.isSafeInteger(n) && n>=0 && n<=8640000000000000;
        const validTool=id=>typeof id==='string' && /^[a-z0-9_-]{1,64}$/i.test(id) &&
            !!window.AmrCoach?.chapterFor(id);
        const {practice,decisions}=data || {};
        if (!practice || typeof practice!=='object' || Array.isArray(practice) ||
            !Array.isArray(decisions) || decisions.length>2000) return null;
        const safe={decisions:[],practice:{}};
        const seen=new Set();
        for (const d of decisions) {
            if (!d || !validTool(d.tool) || !tidy(d.text) || d.text.length>180 ||
                !tidy(d.reason) || d.reason.length>400 || !validStamp(d.created) || seen.has(d.created) ||
                !validStamp(d.baseline) || (d.closed!=null && !validStamp(d.closed)) ||
                typeof d.taskKey!=='string' || !/^[\w.-]{0,100}$/.test(d.taskKey) ||
                typeof d.due!=='string' || !/^\d{4}-\d\d-\d\d$/.test(d.due) ||
                !Number.isFinite(Date.parse(d.due)) || new Date(d.due).toISOString().slice(0,10)!==d.due ||
                (d.followup!=null && (typeof d.followup!=='string' || d.followup.length>320))) return null;
            seen.add(d.created);
            safe.decisions.push({tool:d.tool,text:tidy(d.text),reason:tidy(d.reason,400),created:d.created,
                due:d.due,taskKey:d.taskKey,baseline:d.baseline,closed:d.closed || null,followup:tidy(d.followup,320)});
        }
        for (const [key,x] of Object.entries(practice)) {
            if (!x || !validTool(x.tool) || String(window.AmrCoach.chapterFor(x.tool))!==key ||
                !Number.isSafeInteger(x.attempts) || x.attempts<1 || x.attempts>1000000 ||
                ![0,1,2].includes(x.level) || ![0,1].includes(x.misses) ||
                !Array.isArray(x.hits) || x.hits.length!==criteria.length ||
                !x.hits.every(n=>Number.isSafeInteger(n) && n>=0 && n<=x.attempts)) return null;
            safe.practice[key]={tool:x.tool,attempts:x.attempts,level:x.level,misses:x.misses,hits:[...x.hits]};
            if (x.recent!==undefined) {
                if (!Array.isArray(x.recent) || x.recent.length>Math.min(6,x.attempts) ||
                    !x.recent.every(s=>typeof s==='string' && /^[01]{5}$/.test(s))) return null;
                safe.practice[key].recent=[...x.recent];
            }
        }
        return safe;
    }
    function exportMemory() {
        // Project both directions. Local storage can include legacy fields that
        // must never enter a file or leave the device on a paired transfer.
        function stored(key,empty) {
            if (session.has(key)) return session.get(key);
            const value=storage?.getJSON(key);
            if (value!==undefined) return value;
            return storage?.get?.(key)==null ? empty : null;
        }
        return cleanMemory({decisions:stored(noteKey(),[]),practice:stored(practiceKey,{})});
    }
    function importMemory(data) {
        const safe=cleanMemory(data);
        const key=noteKey();
        if (!safe || !storage || !exportMemory()) return false;
        const previous=storage.getJSON(practiceKey);
        if (!storage.setJSON(practiceKey,safe.practice)) return false;
        if (!storage.setJSON(key,safe.decisions)) {
            if (previous) storage.setJSON(practiceKey,previous);
            else storage.remove(practiceKey);
            return false;
        }
        session.delete(key);
        session.delete(practiceKey);
        window.dispatchEvent(new Event('amr-guide-change'));
        return true;
    }
    function reviewDue(tool) {
        const items=notes().filter(i=>!i.closed && (!tool || i.tool===tool));
        if (!items.length) return false;
        const recent=records();
        return items.some(i=>review(i,recent).due);
    }
    function guidance(tool,question='') {
        const context={tool,outcome:tool && live(tool)};
        const info=window.AmrCoach.guidance(context,question);
        const chapter=info.track.chapter;
        const practice=practices()[chapter];
        const prefs=window.AmrCoach.preferences();
        const level=practice?.level || 0;
        const title=label(info.id);
        const result=live(info.id);
        if (result?.preview) {
            info.focus=null;
            info.link=null;
        }
        const record=info.focus && !info.focus.preview && !info.focus.otherTask && info.focus.savedAt
            ? info.focus : null;
        return {...info,title,chapter,prefs,level,practice,record,result};
    }
    function example(id,actual=false) {
        try {
            if (actual && !live(id)) return null;
            if (!actual) return window.AmrScenarioModels?.sample?.(id) || window.AmrScenarioModels?.create(id);
            return window.AmrScenarioModels?.create(id,window.Alpine.$data(panel(id)));
        } catch {
            // Some models require a completed selection before a trial is valid.
            return null;
        }
    }
    const fieldSelector='input:not([type=hidden],[type=password],[type=file],[type=submit],[type=button],[type=reset]),select,textarea,[role=radio],button[aria-pressed],[data-amr-choice],[data-sim-choice],[data-sim-option]';
    function controls(id,includePanes=false) {
        return [...(panel(id)?.querySelectorAll(fieldSelector) || [])].filter(el=>!el.disabled &&
            (visible(el) || (includePanes && el.closest('.forge-inputs,.forge-results') && !el.closest('[hidden],[inert]'))) &&
            !el.closest('nav,.run-review,.forge-view-switch,.forge-field-guide,.study-segments,[role=tablist],.radar-page-picker,.radar-page-moves'));
    }
    function fieldName(el) {
        const caption=[...(el?.labels?.[0]?.childNodes || [])].find(n=>n.nodeType===3 && n.textContent.trim())?.textContent;
        return tidy(el?.getAttribute('aria-label') || caption ||
            el?.placeholder || el?.getAttribute('x-model')?.split('.').pop()?.replace(/([a-z])([A-Z])/g,'$1 $2'),55);
    }
    function anticipate(info) {
        const {id,record,track,prefs,level,result}=info;
        if (reviewDue(id)) return ['Check your decision','A review date or a new run is ready. Compare it with the reason you recorded before deciding what to change.','decisions'];
        if (result?.preview) return ['Working with an example','Try changing a single assumption. Keep this run separate from your own measurements.','numbers'];
        if (result && record) {
            if (info.link?.pending) return ['Check the scope','Choose results from the same initiative before comparing their numbers.','numbers'];
            return [record.snapshot.tone==='caution' ? 'Check the weak point' : 'Validate your result',
                record.snapshot.nextStep || track.together,'numbers'];
        }
        if (current()===id) {
            const incomplete=controls(id).find(el=>el.validity && !el.validity.valid);
            if (incomplete) return ['Before you run',(fieldName(incomplete) || 'A field')+' still needs a valid value. Check the format and unit.'];
        }
        if (record) return ['Before your next run','Keep the same task and change one assumption so your saved result is comparable.'];
        const advice=track.steps.find(([key])=>key===id)?.[1];
        const perspective=prefs.perspective==='technology' ? track.technology : track.business;
        return level===2 ? ['Ready for a challenge?',lessons[info.chapter-1][2],'teach'] :
            ['Where to start',advice || (prefs.perspective==='both'?track.together:perspective)];
    }

    // These nodes never enter an Alpine workspace. Guide inputs, even on
    // mobile, cannot count as edits, calculate results or start a simulation.
    const el=(tag,text,cls)=>{
        const node=document.createElement(tag);
        if (cls) node.className=cls;
        if (text!=null) node.textContent=text;
        return node;
    };
    const wrap=(cls,...children)=>{
        const node=el('div',null,cls);
        node.append(...children.filter(Boolean));
        return node;
    };
    const card=(...children)=>wrap('ag-card',...children);
    const row=(...children)=>wrap('ag-row',...children);
    const h=text=>el('h3',text);
    const p=text=>el('p',text);
    const note=text=>el('p',text,'ag-note');
    const eyebrow=text=>el('small',text,'ag-eyebrow');
    const button=(text,fn,cls)=>{
        const b=el('button',text,cls);
        b.type='button';
        b.addEventListener('click',fn);
        return b;
    };
    const labelField=(text,input)=>{
        const caption=el('label',text);
        caption.append(input);
        return caption;
    };
    const status=()=>{
        const out=el('div',null,'ag-status');
        out.setAttribute('role','status');
        return out;
    };
    const option=(value,text)=>Object.assign(el('option',text),{value});
    function sprite(pose,activity) {
        const node=el('span',null,'ag-amr');
        node.setAttribute('aria-hidden','true');
        node.hidden=storage?.get('amr-page-visible')==='false' || !window.AmrArt;
        if (!node.hidden) window.AmrArt.paint(node,pose,null,activity);
        return node;
    }
    function release(node) {
        node.querySelectorAll('.ag-amr').forEach(s=>window.AmrArt?.cancel(s));
    }
    const tabs={guide:'Guide',numbers:'Numbers',teach:'Teach',decisions:'Decisions',profile:'Skills'};
    let active;
    function dialog(id,title,trigger) {
        const d=el('dialog',null,'amr-guide');
        d.id=id;
        d.setAttribute('aria-label',title);
        document.body.append(d);
        const ac=new AbortController();
        const listen=(target,type,fn)=>target?.addEventListener(type,fn,{signal:ac.signal});
        const close=()=>{if (d.open) d.close();};
        const state={d,listen,close};
        active=state;
        listen(window,'amr-sync-scope-change',close);
        d.addEventListener('close',()=>{
            ac.abort();
            release(d);
            d.remove();
            if (active===state) {
                active=null;
                if (trigger?.isConnected && !state.leaving) trigger.focus({preventScroll:true});
            }
        },{once:true});
        return state;
    }
    const selectTool=(id,select)=>{
        const picker=el('select');
        const catalog=tools().sort((a,b)=>a.label.localeCompare(b.label));
        for (const t of catalog) picker.append(option(t.id,t.label));
        picker.value=id;
        picker.addEventListener('change',()=>select(picker.value));
        return labelField('Tool',picker);
    };
    function open(trigger,mode='guide',question='',tool=current()) {
        if (active?.d.open || !window.AmrCoach?.guidance) return;
        if (!Object.hasOwn(tabs,mode)) mode='guide';
        if (/\bonboard|friction/i.test(question) && mode==='guide') tool='mysteryshop';
        const state=dialog('amr-guide','Work with Amr',trigger);
        state.lessons=new Map(); // ephemeral text only for the lifetime of this dialog
        const {d,listen,close}=state;
        let info=guidance(tool,question);
        const title=el('h2','Work with Amr');
        const top=el('header');
        const exit=button('×',close,'ag-close');
        exit.setAttribute('aria-label','Close guide');
        exit.autofocus=true;
        top.append(title,exit);
        const nav=wrap('ag-tabs');
        const content=wrap('ag-content');
        content.tabIndex=-1;
        const journalStamp=()=>JSON.stringify(notes(state.deviceNotes?deviceNotes:noteKey()));
        let journalVersion;
        function render(tab,selected=info.id,initial=false) {
            if (!initial) info=guidance(selected);
            state.updateLesson=null;
            mode=tab;
            release(content);
            content.replaceChildren();
            for (const b of nav.children) b.setAttribute('aria-pressed',String(tabs[mode]===b.textContent));
            if (tab!=='profile') content.append(selectTool(info.id,id=>render(mode,id)));
            if (tab==='guide') overview(content,info,render,state);
            if (tab==='numbers') numbers(content,info,render,state);
            if (tab==='teach') teach(content,info,render,state);
            if (tab==='decisions') {
                decisions(content,info,render,state);
                journalVersion=journalStamp();
            }
            if (tab==='profile') profile(content,info,render);
            content.scrollTop=0;
            if (d.open) content.focus({preventScroll:true});
        }
        for (const [key,name] of Object.entries(tabs)) nav.append(button(name,()=>render(key)));
        d.append(top,nav,content);
        render(mode,info.id,true);
        // A synced replacement can invalidate a comparison already on screen.
        // Leave a pending answer alone when the update is for another tool.
        function refreshEvidence(event) {
            if (!d.open) return;
            const affected=[info.id,...(info.link?.evidence || []).map(r=>r.snapshot.tool)];
            const tool=event.detail?.key?.split('/')[0];
            if (tool && !affected.includes(tool) && mode!=='decisions') return;
            if(state.updateLesson) {
                const next=guidance(info.id);
                state.updateLesson(next.record,event.detail);
                return;
            }
            if (!tool && !event.detail?.removed) {
                const next=guidance(info.id);
                const stamp=i=>JSON.stringify([i.record?.savedAt,i.record?.snapshot?.taskKey,
                    i.link?.evidence.map(r=>[r.savedAt,r.snapshot.taskKey,r.snapshot.fingerprint])]);
                if (stamp(info)===stamp(next)) return;
            }
            if(mode==='decisions')refreshJournal(true);
            else render(mode);
        }
        function refreshJournal(force=false) {
            if(!d.open || mode!=='decisions' || (!force && journalStamp()===journalVersion))return;
            // The composer belongs to the user. Do not copy back any saved
            // entry or a review of a deleted decision.
            const fields=()=>[...content.querySelectorAll('form input:not([type=checkbox]), form textarea')];
            const prior=fields();
            const values=prior.map(field=>field.value);
            const focused=prior.indexOf(document.activeElement);
            const scroll=content.scrollTop;
            render('decisions');
            const next=fields();
            next.forEach((field,i)=>{if(values[i]!==undefined)field.value=values[i];});
            next[focused]?.focus({preventScroll:true});
            content.scrollTop=scroll;
        }
        listen(window,'storage',event=>{
            if(event.key===null || event.key===noteKey() || event.key===deviceNotes)refreshJournal();
        });
        listen(window,'amr-guide-change',()=>queueMicrotask(()=>refreshJournal()));
        const resume=()=>{
            if(!d.open || document.hidden)return;
            refreshJournal();
            refreshEvidence({});
        };
        listen(document,'visibilitychange',resume);
        listen(window,'focus',resume);
        listen(window,'pageshow',resume);
        listen(window,'amr-stored-results-change',refreshEvidence);
        listen(window,'amr-result-memory-change',refreshEvidence);
        const fit=()=>{
            const v=window.visualViewport;
            const keyboard=v && v.scale===1 && window.innerHeight-v.height>100;
            d.classList.toggle('ag-typing',Boolean(keyboard));
            if (keyboard) {
                d.style.setProperty('--ag-top',v.offsetTop+'px');
                d.style.setProperty('--ag-height',v.height+'px');
                if (content.contains(document.activeElement)) document.activeElement.scrollIntoView({block:'nearest'});
            }
        };
        listen(window.visualViewport,'resize',fit);
        listen(window.visualViewport,'scroll',fit);
        listen(window,'hashchange',close);
        d.showModal();
        fit();
    }

    function evidence(info) {
        const {link}=info;
        if (!link) return;
        return window.AmrCoach.comparisonCard(link);
    }
    function related(info,render) {
        const item=card(eyebrow('Related tools'));
        for (const step of info.steps.slice(0,2)) item.append(button(step.label+' →',()=>render('guide',step.tool)),note(step.reason));
        return item;
    }
    function launch(info,state,numeric=false) {
        if (info.locked) return note('This tool requires VIP access. You can practice the chapter case here or choose another tool.');
        const same=info.id===current();
        const text=(same?'Start':'Open tool and start')+(numeric?' number tour':' guided tour');
        return button(text,()=>start(info,state,numeric),'ag-main');
    }
    function overview(content,info,render,state) {
        const [heading,hint,mode]=anticipate(info);
        const {id,track,record,prefs}=info;
        const lead=card(wrap('ag-lead',sprite('key-point'),wrap('ag-stack',eyebrow('Chapter '+info.chapter+' · '+track.name),h(heading),p(hint))),
            mode && button(mode==='decisions'?'Review decision':mode==='teach'?'Try the case':'Show the numbers',()=>render(mode)));
        content.append(lead);
        const field=id===current() && !info.locked && window.AmrTutor?.context();
        if (field) content.append(card(eyebrow('Current field · '+(field.index+1)+' of '+field.total),h(field.field),p(field.hint),
            button('Guide me here',()=>{state.leaving=true; window.AmrTutor.open();},'ag-main')));
        const how=card(h(info.title),p(info.lesson?.question || tidy(tools().find(t=>t.id===id)?.desc) || track.together),
            launch(info,state),!info.locked && note('Amr points to the real controls. Examples run separately. Stop or take over at any step.'));
        if (prefs.depth==='detailed') how.append(note(track.technology),note(track.together));
        content.append(how);
        if (record) content.append(card(eyebrow((info.result?'Current':'Last saved in this tool')+' · '+shortDate(record.savedAt)),
            p(record.snapshot.caption),row(button('Explain result',()=>render('numbers')),button('Log a decision',()=>render('decisions')))));
        const link=evidence(info);
        if (link) lead.after(link);
        content.append(related(info,render));
    }

    function suggestion(f) {
        if (f.values) return f.values.find(v=>v!==f.start) ?? f.start;
        const nudge=f.nudge || Math.max(f.step,Math.round(f.start*.2));
        const dir=f.start+nudge<f.min || f.start+nudge> (f.max ?? Infinity) ? -nudge : nudge;
        return Math.max(f.min,Math.min(f.max ?? Infinity,Number((f.start+dir).toFixed(4))));
    }
    function calculations(result,trial=false) {
        if (!result?.steps?.length) return null;
        const count=result.steps.length;
        const details=el('details',null,'ag-workings');
        const summary=el('summary',(trial?'Trial steps':'Calculation steps')+' · '+number(count)+(result.truncated?'+':''));
        details.append(summary);
        details.addEventListener('toggle',()=>{
            if (!details.open || details.childElementCount>1) return;
            const filter=el('select');
            const groups=new Map();
            const all=result.steps.map((step,i)=>({step,index:i+1}));
            for (const item of all) {
                const name=termName(item.step.label);
                if (!groups.has(name)) groups.set(name,[]);
                groups.get(name).push(item);
            }
            filter.append(option('','All steps'));
            for (const [name,items] of groups) filter.append(option(name,name+' · '+items.length));
            const list=wrap('ag-stack');
            const progress=status();
            const exact=Object.assign(el('input'),{type:'checkbox'});
            const exactLabel=el('label',null,'ag-link');
            exactLabel.append(exact,el('span','Show full precision'));
            const previous=button('Previous',()=>move(-1)),next=button('Next',()=>move(1));
            const limit=10;
            let page=0;
            const controls=row(previous,next);
            function move(delta) {
                page+=delta;
                draw();
                (filter.isConnected?filter:summary).focus({preventScroll:true});
                summary.scrollIntoView({block:'start'});
            }
            function draw() {
                const group=groups.get(filter.value) || all;
                const start=page*limit;
                const slice=group.slice(start,start+limit);
                previous.disabled=page===0;
                next.disabled=start+limit>=group.length;
                controls.hidden=group.length<=limit;
                progress.textContent=(start+1)+'–'+(start+slice.length)+' of '+number(group.length);
                list.replaceChildren(...slice.map(({step,index})=>wrap('ag-stack',
                    eyebrow(index+' · '+termName(step.label)),p(equation(step,exact.checked)))));
            }
            exact.addEventListener('change',draw);
            filter.addEventListener('change',()=>{page=0;draw();});
            const body=wrap('ag-stack',note('These are the operations and checks this calculator ran. Some steps feed supporting measures.'),
                result.truncated && note('Showing the first '+number(count)+' operations for this large calculation.'),
                groups.size>1 && labelField('Find a calculation',filter),
                exactLabel,progress,list,controls,
                h(result.metrics.map(showMetric).join(' · ')));
            details.append(body);
            draw();
        });
        return details;
    }
    // Use one common zero-based scale for both readings. Negative values
    // extend to the left. Category changes and unavailable values stay textual.
    function visual(a,b,names=['Start','Trial']) {
        const graph=wrap('ag-readings',eyebrow(a.label));
        const numbers=Number.isFinite(a.value) && Number.isFinite(b.value) && a.unit===b.unit;
        const lower=numbers?Math.min(0,a.value,b.value):0;
        const span=numbers?Math.max(0,a.value,b.value)-lower:0;
        const zero=span?-lower/span*100:0;
        for (const [name,m] of [[names[0],a],[names[1],b]]) {
            const line=wrap('ag-reading',el('span',name),el('strong',showMetric(m).slice(m.label.length+1)));
            if (numbers) {
                const fill=el('i');
                const rail=wrap('ag-scale',fill);
                rail.setAttribute('aria-hidden','true');
                rail.style.setProperty('--origin',zero+'%');
                const width=span?Math.abs(m.value)/span*100:0;
                fill.style.width=width+'%';
                fill.style.left=Math.max(0,m.value<0?zero-width:zero)+'%';
                fill.style.transformOrigin=m.value<0?'right':'left';
                line.append(rail);
            }
            graph.append(line);
        }
        return graph;
    }
    function sequence(...lines) {
        const list=el('ol',null,'ag-sequence');
        for(const value of lines.filter(Boolean)) list.append(el('li',value));
        return list;
    }
    function boundField(fields,field) {
        if (!field) return;
        const binding=el=>[...el.attributes].find(a=>a.name.startsWith('x-model'))?.value?.replace(/^\$data\./,'');
        const exact=fields.find(el=>binding(el)===field.path);
        if (exact) return exact;
        // An Alpine repeater may expose only the current row on mobile.
        // Require a matching row name as well as the binding suffix.
        const leaf=field.path.split('.').at(-1);
        const name=field.label.split(' · ')[0].toLowerCase();
        return fields.find(el=>binding(el)?.endsWith('.'+leaf) &&
            (fieldName(el).toLowerCase().includes(name) || el.closest('label,fieldset')?.textContent.toLowerCase().includes(name)));
    }
    function comparison(model,index=0,startingValue) {
        const wrapTrial=wrap('ag-stack');
        const select=el('select');
        model.fields.forEach((f,i)=>select.append(option(i,f.label)));
        select.value=String(index);
        const changes=wrap('ag-stack');
        const output=status();
        const detail=wrap('ag-stack');
        function selectField() {
            const i=Number(select.value);
            const f=model.fields[i];
            const next=startingValue ?? suggestion(f);
            startingValue=undefined;
            const editor=el(f.values?'select':'input');
            if (f.values) {
                f.values.forEach((v,k)=>editor.append(option(k,describe(f,v))));
                editor.value=String(f.values.indexOf(next));
            } else {
                editor.type='number';
                editor.inputMode=f.step>=1?'numeric':'decimal';
                editor.min=f.min;
                if (f.max!=null) editor.max=f.max;
                editor.step=f.step>=1?f.step:'any';
                editor.value=next;
            }
            const calculate=()=>{
                const value=f.values?f.values[Number(editor.value)]:editor.valueAsNumber;
                let result;
                detail.replaceChildren();
                if (!f.values && editor.validity.stepMismatch && !editor.validity.rangeOverflow && !editor.validity.rangeUnderflow) {
                    editor.setAttribute('aria-invalid','true');
                    output.textContent=f.step===1 ? (f.label.includes('($)')?'Enter a whole dollar amount.':'Enter a whole number.')
                        : 'Use increments of '+f.step+' starting at '+f.min+'.';
                    return;
                }
                try {result=model.walkthrough?model.walkthrough(i,value):model.trial(i,value);} catch { /* Invalid or incomplete combination. */ }
                editor.setAttribute('aria-invalid',String(!result));
                if (!result) {
                    output.textContent='Choose a valid value'+(f.values?'.':' from '+f.min+(f.max!=null?' to '+f.max:' or higher')+'.');
                    return;
                }
                output.replaceChildren();
                result.metrics.forEach((m,k)=>{
                    const before=model.before.metrics[k];
                    const text=showMetric(before)+' → '+showMetric(m).slice(m.label.length+1);
                    output.append(el('strong',text));
                });
                if (result.transfer) output.append(note(result.transfer));
                const trialSteps=calculations(result,true);
                const changed=result.metrics.findIndex((m,k)=>m.value!==model.before.metrics[k].value || m.category!==model.before.metrics[k].category);
                const at=Math.max(0,changed);
                detail.append(visual(model.before.metrics[at],result.metrics[at]));
                if (trialSteps) detail.append(trialSteps);
                if (model.id==='mysteryshop') {
                    const clicks=Number(result.extra.own);
                    const steps=wrap('ag-journey');
                    steps.setAttribute('aria-hidden','true');
                    for (let j=0;j<Math.min(clicks,12);j++) steps.append(el('i'));
                    output.append(steps,note(number(clicks)+' clicks on your journey · '+number(result.extra.rival)+' on the rival journey.'));
                }
            };
            changes.replaceChildren(labelField('Try instead of '+describe(f,f.start),editor));
            editor.addEventListener('input',calculate);
            calculate();
        }
        select.addEventListener('change',selectField);
        wrapTrial.append(labelField('Change one assumption',select),changes,output,detail);
        selectField();
        return wrapTrial;
    }
    function feedback(id,kind,onFeedback) {
        const progress=window.AmrProgress;
        if (!progress?.feedback || !progress?.helpful) return null;
        const controls=row(note('Useful?'));
        const buttons=[true,false].map(value=>button(value?'Yes':'No',()=>{
            progress.feedback(id,kind,value);
            refresh();
            onFeedback?.(value);
        }));
        const refresh=()=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(progress.helpful(id,kind)===(i===0))));
        controls.classList.add('ag-tutor-feedback');
        controls.setAttribute('role','group');
        controls.setAttribute('aria-label',kind==='field'?'Was this field explanation useful?':'Was this analysis useful?');
        controls.append(...buttons);
        refresh();
        return controls;
    }
    function numbers(content,info,render,state) {
        const {record,result,id,track}=info;
        const model=result && example(id,true);
        const review=result && !info.locked && window.AmrTutor?.result(model);
        if (review) {
            const block=card(eyebrow('What stands out'),h(review.title),p(review.detail));
            block.classList.add('ag-tutor-result');
            const t=review.trial;
            if (t) {
                if (!review.detail.includes(t.text)) block.append(note(t.text));
                block.append(visual(t.from,t.to),note('Isolated trial · your inputs stay unchanged.'));
            }
            if (review.prior) {
                const {from,to,change}=review.prior;
                block.append(eyebrow('Same task · '+change),visual(from,to,['Previous','Now']));
            }
            const rate=feedback(id,'result');
            if (rate) block.append(rate);
            content.append(block);
        }
        if (result && model) {
            const list=el('ol');
            const run=workings(model);
            explain(model,run).forEach(line=>list.append(el('li',line)));
            const inputs=el('details',null,'ag-workings');
            inputs.append(el('summary','Review '+model.fields.length+' adjustable inputs'));
            inputs.addEventListener('toggle',()=>{
                if (!inputs.open || inputs.childElementCount>1) return;
                for (const f of model.fields) inputs.append(wrap('ag-input-value',el('span',f.label),el('strong',describe(f,f.start))));
            });
            content.append(card(eyebrow(result.preview?'Example values':'Current calculation'),h(info.title),list,calculations(run),inputs,
                launch(info,state,true)),card(h('Try a different assumption'),note('This comparison leaves the original run unchanged.'),
                    comparison(model,review?.trial?.index,review?.trial?.value)));
        } else if (record || result) {
            const s=record?.snapshot || result;
            const item=card(eyebrow(record?(result?'Current result':'Last saved in this tool')+' · '+shortDate(record.savedAt):'Example'),
                h(s.caption));
            const metrics=[s.metric,...(s.measures || [])].filter(Boolean);
            for (const m of metrics) item.append(p(showMetric(m)));
            const saved=records().find(r=>record && r.savedAt===record.savedAt && r.snapshot.tool===id && r.snapshot.taskKey===s.taskKey);
            const before=saved?.trend?.at(-1)?.metric;
            if (before && s.metric && before.label===s.metric.label && before.unit===s.metric.unit) {
                const delta=s.metric.value-before.value;
                item.append(note('Previous run · '+showMetric(before)),p('Change · '+number(s.metric.value)+' − '+number(before.value)+' = '+number(delta)+' '+(before.unit==='%'?'percentage points':before.unit)));
            }
            item.append(p(s.nextStep || track.together),
                note(result?'Use the tool’s own output to check this result.':'Saved summaries do not include the original form. Rerun this task to inspect the live inputs.'));
            content.append(item);
        } else content.append(card(h('No run selected'),p('Finish a run here to review your actual result. The tour can show you where to begin.'),launch(info,state)));
        const link=evidence(info);
        if (link) content.append(link);
        if (!model) {
            const sample=!info.locked && example(id);
            if (sample) {
                const list=el('ol');
                const run=workings(sample);
                explain(sample,run).forEach(line=>list.append(el('li',line)));
                content.append(card(eyebrow('Separate example'),list,calculations(run),comparison(sample),note('Only the example changes here.')));
            }
        }
        content.append(row(button('Record a decision',()=>render('decisions')),button('Teach it back',()=>render('teach'))),related(info,render));
    }

    function teach(content,info,render,state) {
        const {chapter,track}=info;
        const [topic,prompt,challenge]=lessons[chapter-1];
        const scope=record=>JSON.stringify([info.id,chapter,record?.snapshot.taskKey||info.result?.taskKey||
            (window.AmrComparisons?.supportsTasks?.(info.id)&&window.AmrTasks?.key(info.id))||'',prompt]);
        let key=scope(info.record);
        const lesson=state.lessons.get(key)||{draft:'',attempts:new Map(),round:{level:info.level,finished:false}};
        const {level}=lesson.round;
        state.lessons.set(key,lesson);
        const heading=wrap('ag-lead',sprite('listen-close'),wrap('ag-stack',eyebrow(levels[level]+' · '+track.name),h('Teach Amr about '+topic),p(prompt)));
        const answer=el('textarea');
        answer.rows=4;
        answer.maxLength=800;
        answer.dir='auto';
        answer.value=lesson.draft;
        answer.placeholder='I would … because … I would check …';
        const feedback=status();
        const task=card(heading);
        const evidence=wrap('ag-stack'),notice=status();
        task.append(evidence,notice);
        let focus=info.record?.snapshot;
        const stamp=r=>JSON.stringify([r?.snapshot.taskKey,r?.runId,r?.savedAt,r?.snapshot.fingerprint]);
        let latest=stamp(info.record);
        function showEvidence(){
            evidence.replaceChildren();
            if(focus)evidence.append(note('You can draw on your '+info.title+' result. '+focus.caption),
                ...(focus.metric ? [p(showMetric(focus.metric))] : []));
        }
        showEvidence();
        state.updateLesson=(record,detail)=>{
            const deleted=detail?.removed && (!detail.key || detail.key===info.id+'/'+focus?.taskKey);
            if(latest===stamp(record)&&!deleted)return;
            latest=stamp(record);
            notice.replaceChildren();
            if(deleted || !record){
                focus=null;
                showEvidence();
                feedback.replaceChildren();
                notice.append(note('The previous result is no longer available. You can still practise with your draft.'));
            }
            if(!record)return;
            const use=()=>{
                focus=record.snapshot;
                state.lessons.delete(key);
                key=scope(record);
                state.lessons.set(key,lesson);
                showEvidence();
                feedback.replaceChildren();
                notice.replaceChildren(note('Using the latest result. Your explanation is unchanged.'));
            };
            if(!answer.value.trim())return use();
            // Do not recreate the answer field or move the caret on sync.
            notice.append(p('A new result is available. Use it for this explanation?'),
                row(button('Use new result',()=>{use();answer.focus({preventScroll:true});}),
                    button(focus?'Keep original':'Continue without result',()=>{
                        notice.replaceChildren();
                        answer.focus({preventScroll:true});
                    })));
        };
        const last=development(info.practice);
        if (last) task.append(note('From your last practice · '+last.next));
        if (info.practice?.recent?.slice(-2).every(s=>s[1]==='0') && info.practice.recent.length>=2)
            task.append(p('Try this evidence check · '+evidenceQuestions[chapter-1]));
        if (level>0) task.append(p(challenge));
        if (level===2) task.append(p('Who owns the next review, and when should they check back?'));
        const check=button('Check my answer',()=>{
            if (tidy(answer.value,800).length<24) {
                feedback.textContent='Write a full sentence about this case so I can check it.';
                answer.focus();
                return;
            }
            const grade=mark(chapter,answer.value,level,focus?.metric);
            const {matches,missing,concern,arabic,unsupported}=grade;
            feedback.dir=arabic?'rtl':'ltr';
            if(unsupported) {
                feedback.textContent='لم أتمكن من تقييم هذه الصياغة بثقة. لم تتغير درجتك. اذكر المشكلة، ودليلًا عليها، وما ستفعله.';
                return;
            }
            const history=practices();
            const {reviewed,updated,frozen,skipped}=practiceTrial(lesson.attempts,history[chapter],answer.value,grade,info.id,lesson.round);
            if (!reviewed && !frozen && !skipped) save(practiceKey,{...history,[chapter]:updated});
            const nextLevel=updated?.level || 0;
            const arCriteria=['اربط إجابتك بالمشكلة','أضف دليلًا أو رقمًا بوحدته','اقترح إجراءً واضحًا','حدد متى ستتوقف أو تغير القرار','حدد المسؤول وموعد المراجعة'];
            const response=concern || (arabic ? (missing===-1?'غطيت كل عناصر التمرين.':arCriteria[missing]):
                missing===-1 ? 'You covered the checklist.' : criteria[missing][1]);
            release(heading);
            heading.firstChild.replaceWith(sprite(missing===-1?'agree':'listen-close'));
            feedback.replaceChildren(h(response));
            const localized=(en,ar)=>arabic?ar:en;
            if (frozen) feedback.append(note(localized(
                'Feedback only. Your progress is unchanged. Choose Next round for the current checklist.',
                'ملاحظات فقط. لم يتغير تقدمك. اختر الجولة التالية لعرض قائمة التحقق الحالية.')));
            else if (skipped) feedback.append(note(localized(
                'Your progress is unchanged. Make the proposed action, evidence and any stop condition explicit.',
                'لم يتغير تقدمك. وضّح الإجراء المقترح والدليل ومتى ستتوقف.')));
            else if(reviewed)feedback.append(note(localized('Already checked. Your progress is unchanged.','راجعت هذه الإجابة من قبل. لم يتغير تقدمك.')));
            if (!matches[1]&&!arabic) feedback.append(p(evidenceQuestions[chapter-1]));
            matches.slice(0,level+3).forEach((ok,i)=>feedback.append(note(localized((ok?'Found · ':'Check · ')+criteria[i][0],
                (ok?'تم · ':'راجع · ')+arCriteria[i]))));
            const change=development(updated);
            if (!arabic&&change?.gains) feedback.append(p(change.gains));
            if(!arabic) feedback.append(p(concern?'Revise the action or explain the trade-off, then check again.':
                missing===-1 ? (level===2?'Could a colleague reproduce your evidence?':challenge) : track.together),
                note('Next practice · '+levels[nextLevel]));
            else feedback.append(note('التمرين التالي · '+['المحاولة الأولى','الموازنة بين الخيارات','مراجعة القيادة'][nextLevel]));
            feedback.append(row(button(localized('Next round','الجولة التالية'),()=>{
                state.lessons.delete(key);render('teach');
            }),button(localized('View skills','عرض المهارات'),()=>render('profile'))));
            if (session.has(practiceKey)) feedback.append(note('Storage unavailable. Practice counts last only for this visit.'));
            answer.blur();
            feedback.scrollIntoView({block:'nearest'});
        },'ag-main');
        answer.addEventListener('input',()=>{
            lesson.draft=answer.value;
            feedback.replaceChildren();
        });
        task.append(labelField('Your explanation',answer),note('Checklist · '+criteria.slice(0,level+3).map(([title])=>title).join(' · ')),
            note('Amr checks for case-specific pitfalls, conflicting numbers and missing reasoning. These checks cannot establish correctness. Only progress counts and checklist marks are saved.'),check,feedback);
        content.append(task);
    }
    function profile(content,info,render) {
        const items=Object.entries(practices()).filter(([key,x])=>lessons[key-1] && Array.isArray(x?.hits) && x.attempts>0);
        const count=items.reduce((sum,[,x])=>sum+x.attempts,0);
        const history=notes();
        const checked=history.filter(item=>item.closed);
        if (history.length) {
            const topics=new Map();
            for (const item of history) {
                const key=window.AmrCoach.chapterFor(item.tool);
                if (key) topics.set(key,(topics.get(key)||0)+1);
            }
            const top=[...topics.entries()].sort((a,b)=>b[1]-a[1])[0];
            const recurring=top && top[1]>=2 && [...topics.values()].filter(n=>n===top[1]).length===1;
            const lead=recurring?'You return to '+lessons[top[0]-1][0]:'Your decision habits';
            const reviewed=checked.length+' of '+history.length+' decisions reviewed.';
            const habits=card(eyebrow('Decision journal'),h(lead),p(reviewed));
            for (const detail of decisionHabits(history)) habits.append(note(detail));
            if (recurring) habits.append(note(top[1]+' entries in chapter '+top[0]+'. '+lessons[top[0]-1][2]));
            if (reviewDue()) habits.append(button('Review pending decisions',()=>render('decisions')));
            content.append(habits);
        }
        const summary=card(eyebrow('Practice profile'),h(count?count+(count===1?' explanation':' explanations')+' checked':'Find your decision style'),
            p('These are patterns in your own practice and decisions. They describe what you mention, without assigning a personality type.'));
        if (count) {
            const hits=criteria.map(([name,hint],i)=>({name,hint,n:items.reduce((sum,[,x])=>sum+x.hits[i],0)})).sort((a,b)=>b.n-a.n);
            const strong=hits.filter(x=>x.n===hits[0].n).map(x=>x.name);
            if (hits[0].n>0) summary.append(h('Most frequent · '+strong.join(' / ')));
            for (const x of hits) {
                const meter=el('progress');
                meter.max=count;
                meter.value=x.n;
                summary.append(labelField(x.name+' · '+x.n+' of '+count,meter));
            }
            summary.append(p(hits.at(-1).n===count?'Try a new chapter and test the approach there.':'Next practice · '+hits.at(-1).hint));
        }
        summary.append(button('Teach Amr',()=>render('teach'),'ag-main'));
        content.append(summary);
        if (items.length) {
            const levelsCard=card(h('Practice by chapter'),note('Cover the checklist to move up. Two incomplete checks ease the next challenge.'));
            for (const [key,x] of items) {
                const t=tools().find(t=>t.id===x.tool);
                if (t) levelsCard.append(button('Ch. '+key+' · '+lessons[key-1][0]+' · '+levels[x.level],()=>render('teach',t.id)));
                const habit=development(x);
                if (habit) levelsCard.append(note([habit.gains,habit.next].filter(Boolean).join(' ')));
            }
            const clear=button('Reset practice totals…',()=>{
                clear.replaceWith(row(button('Confirm reset',()=>{save(practiceKey,{});render('profile');}),button('Cancel',()=>render('profile'))));
            });
            levelsCard.append(clear);
            content.append(levelsCard);
        }
    }

    function decisions(content,info,render,state) {
        const currentKey=noteKey();
        const linked=currentKey!==deviceNotes;
        const archived=linked && state.deviceNotes;
        const key=archived ? deviceNotes : currentKey;
        const recent=archived ? [] : records();
        const entries=notes(key);
        const list=entries.map(i=>{const {due,latest,change}=review(i,recent);return {...i,ready:due,latest,change};});
        const refresh=()=>render('decisions');
        if (linked) {
            const scope=card(h(archived?'Browser-only decisions':'Decisions for this link'),
                note(archived?'These earlier notes stay separate from linked results and transfers.':
                    'Only results sync automatically. Decisions stay on this device unless you send a copy.'));
            if (archived || notes(deviceNotes).length) {
                scope.append(button(archived?'Back to current decisions':'View browser-only decisions',()=>{
                    state.deviceNotes=!archived;
                    refresh();
                }));
            }
            content.append(scope);
        }
        function update(id,patch) {
            if (currentKey!==noteKey()) return;
            save(key,notes(key).flatMap(item=>item.created!==id ? [item] : patch ? [{...item,...patch}] : []));
            refresh();
        }
        const habits=archived ? [] : decisionHabits(entries);
        if (habits.length) content.append(card(h('Review habits'),note(habits.at(-1)),button('See the evidence',()=>render('profile'))));
        const currentRecord=archived ? null : info.record;
        const form=el('form',null,'ag-card');
        const text=Object.assign(el('input'),{type:'text',required:true,maxLength:180,placeholder:'Remove one duplicate field'});
        const reason=Object.assign(el('textarea'),{required:true,rows:2,maxLength:400,placeholder:'What evidence supports it? What would change your mind?'});
        const due=Object.assign(el('input'),{type:'date',required:true,value:day(7),min:day()});
        const attach=Object.assign(el('input'),{type:'checkbox',checked:Boolean(info.result && currentRecord)});
        const add=el('button','Save decision','ag-main');
        add.type='submit';
        const message=status();
        form.append(h('Decision for '+info.title),labelField('What did you choose?',text),labelField('Why?',reason),
            labelField('Review on',due));
        if (currentRecord?.snapshot.taskKey) {
            const link=el('label',null,'ag-link');
            link.append(attach,el('span','Review after the next run of this task · '+shortDate(currentRecord.savedAt)+' · '+currentRecord.snapshot.caption));
            form.append(link);
        }
        form.append(note('Decisions stay here unless you explicitly transfer them. Amr flags a follow-up on the review date or after a new result for the linked task.'),add,message);
        form.addEventListener('submit',event=>{
            event.preventDefault();
            if (!tidy(text.value) || !tidy(reason.value,400)) {message.textContent='Add a decision and a reason.';return;}
            if (archived || key!==noteKey()) return;
            const record=attach.checked && currentRecord;
            const existing=notes(key);
            if (existing.length>=2000) {message.textContent='Export your decisions and remove an older entry to save another.';return;}
            let created=window.AmrMemorySync?.timestamp() || Date.now();
            while (existing.some(row=>row.created===created)) created++;
            const item={tool:info.id,text:tidy(text.value),reason:tidy(reason.value,400),due:due.value,created,
                taskKey:record?.snapshot?.taskKey || '',baseline:record?.savedAt || 0};
            save(key,[item,...existing]);
            refresh();
        });
        const queue=wrap('ag-stack');
        const sorted=list.sort((a,b)=>Number(b.ready)-Number(a.ready) || Number(!!a.closed)-Number(!!b.closed) || b.created-a.created);
        for (const item of sorted) {
            const when=shortDate(item.closed || item.due+'T12:00:00');
            const flag=item.closed?'Reviewed':item.ready?'Ready to review':'Review';
            const block=card(eyebrow(label(item.tool)+' · '+flag+' · '+when),h(item.text),p(item.reason));
            if (!item.closed && item.latest) {
                const s=item.latest.snapshot;
                block.append(h('New run · '+shortDate(item.latest.savedAt)),p(s.caption));
                if (item.change) block.append(p('Since your decision · '+item.change));
                block.append(note(s.nextStep || 'Compare this result with your original reason.'));
            }
            if (!item.closed && item.ready) block.append(p('Does your original reason still hold?'));
            if (item.followup) block.append(note('Review · '+item.followup));
            const controls=row();
            if (!item.closed) {
                const followup=Object.assign(el('textarea'),{rows:2,maxLength:320,placeholder:'Keep, change or reverse? Why?'});
                const reviewForm=card(labelField('Review note',followup),
                    row(button('Finish review',()=>update(item.created,{closed:Date.now(),followup:tidy(followup.value,320)}),'ag-main'),
                        button('Cancel',()=>reviewForm.hidden=true)));
                reviewForm.hidden=true;
                block.append(reviewForm);
                controls.append(button('Review',()=>{reviewForm.hidden=false;followup.focus();}),
                    button('Revisit tool',()=>render('guide',item.tool)));
            } else controls.append(button('Reopen',()=>update(item.created,{closed:null})));
            const remove=button('Delete…',()=>{
                controls.replaceChildren(button('Delete this decision',()=>update(item.created,null)),button('Cancel',refresh));
            });
            controls.append(remove);
            block.append(controls);
            queue.append(block);
        }
        if (session.has(key)) content.append(note('Storage unavailable. Your decisions last only for this visit.'));
        if (list.length) content.append(row(h('Decision log · '+list.length),!archived && button('Add decision',()=>text.focus())),queue);
        if (!archived) content.append(form);
    }

    function walk(info,root,model,numeric) {
        const fields=controls(info.id,true);
        const find=selector=>{
            const choices=[...root.querySelectorAll(selector)];
            // A phone shows one Forge pane at a time, with a switch once there is a
            // result. A report inside an open pane is hidden because it is empty.
            const switchable=el=>{
                const pane=el.closest('.forge-inputs,.forge-results');
                return pane && !visible(pane) && visible(root.querySelector('.forge-view-switch'));
            };
            return choices.find(visible) || choices.find(el=>switchable(el) && !el.closest('[hidden],[inert]'));
        };
        const title=find('h2,h3,h1') || fields[0] || root;
        const submit=find('.shop-primary,[data-forge-run],[data-radar-run],[data-amr-run] button[type=submit],button[data-amr-run],button[type=submit],.forge-primary,.radar-primary') ||
            find('button[data-amr-choice],button[data-sim-choice],button[data-sim-option]');
        const output=find('.shop-verdict strong,.report-origin,.tool-result-summary,.radar-result-note,.sim-model-note,.sim-outcome h3,.radar-report-nav,[id$="-report"] h3,[x-show="result"] h3,[x-show="analysis"] h3');
        const end=(numeric && output) || submit || output || fields.at(-1) || title;
        const steps=[];
        function add(target,heading,body,trial=false,sample='') {
            if (target) steps.push({target,heading,body,trial,sample:numeric?'':sample});
        }
        const lines=model ? explain(model) : [];
        const lesson=info.lesson || {};
        const demo=model && demonstration(model);
        if (info.id==='mysteryshop' && model) {
            if (!numeric) add(find('.shop-journey input'),'Name one task','Use the same start and finish in both apps. The example appears over each control and leaves your inputs intact.',false,'Open a current account');
            add(find('#shop-own-clicks'),'Follow the customer',lines[0],false,String(model.before.extra.own));
            add(find('#shop-rival-clicks'),'Follow the rival journey',lines[1],false,String(model.before.extra.rival));
            add(end,'Compare friction',lines[2]);
        } else if (info.id==='expgap' && model?.before.extra?.first) {
            const score=find('[x-model\\.number="tp.score"]');
            const benchmark=find('[x-model\\.number="tp.benchmark"]');
            add(score || title,'Check the first gap',lines[0]);
            add(benchmark || score || title,'Weight the difference',lines[1]);
            add(end,'Read the experience gap',lines[2]);
        } else if (info.id==='flow' && Number.isFinite(model?.before.extra?.work)) {
            add(find('[x-model="step.work"]') || title,'Add work time',lines[0]);
            add(find('[x-model="step.wait"]') || title,'Add waiting time',lines[1]);
            add(end,'Measure efficiency',lines[2]);
        } else if (info.id==='roi' && model) {
            add(find('#forge-roi-revenue-generated'),'Add up annual benefits',lines[0]);
            add(find('#forge-roi-squad-cost-per-week'),'Price the pilot',lines[1]);
            add(end,'Check the return',lines.slice(2).join(' '));
        } else if (model) {
            const baseline=model.before.metrics[0];
            const primary=demo?.field || model.fields[0];
            const target=boundField(fields,primary);
            const readout=showMetric(baseline);
            add(title,info.title,lesson.question || lines[0]);
            add(target || title,primary.label,'Start with '+sentence(describe(primary,primary.start))+' '+rules[info.id],false,
                target && target.matches('input[type=number]')?describe(primary,primary.start):'');
            const run=workings(model);
            if (run) {
                const select=run.steps.filter(s=>s.label===baseline.path.split('.').at(-1));
                const choices=select.length?select:run.steps;
                const sample=choices.length>3 ? [...choices.slice(0,2),choices.at(-1)] : choices;
                add(output || end,'Follow the calculation',readout+'. Selected steps from the tool’s own calculation.');
                steps.at(-1).draw=()=>sequence(...sample.map(s=>termName(s.label)+' · '+equation(s)));
            } else add(end,'Read the result',readout);
        } else {
            const actions=[...root.querySelectorAll('[data-sim-choice],[data-sim-option],[data-amr-choice],button:not([disabled]),summary')]
                .filter(el=>visible(el) && !el.closest('nav,[role=tablist],.run-review,.amr-scenario-open'));
            const first=fields[0] || actions[0] || title;
            const second=fields[1] || actions.find(n=>n!==first) || end;
            const name=node=>fieldName(node) || (node.matches('button,summary') && tidy(node.textContent,56));
            const a=name(first),b=name(second);
            add(title,info.title,lesson.question || info.track.business);
            add(first,a || 'Start with one case',lesson.rehearsal || info.track.technology);
            if (a) steps.at(-1).draw=()=>sequence(a,b && b!==a?b:'');
            if (second!==first && b && b!==a) add(second,b,lesson.test || info.track.together);
            const latest=info.result || info.record?.snapshot;
            add(output || end,latest?'Review the evidence':'Make a prediction',latest?.caption || lesson.test || info.track.together);
            steps.at(-1).draw=()=>sequence(latest?.nextStep || 'Choose your next move before running the tool.',
                'Take over to try it. This tour never submits a choice.');
        }
        if (model) {
            if (demo) {
                add(boundField(fields,demo.field) || end,'Watch what changes',demo.text);
                steps.at(-1).draw=()=>visual(model.before.metrics[demo.metric],demo.result.metrics[demo.metric]);
            }
            add(end,'Change one assumption',lesson.question || 'Compare the new output with the baseline.',true);
            steps.at(-1).demo=demo;
        }
        add(end,'What would you test next?',lesson.test || info.track.together);
        return steps;
    }

    // Start from the actual field, even when it belongs to a repeated row.
    // A draft gets an isolated example. A confirmed run can be compared
    // against itself without applying the trial to the underlying form.
    function tourFields(trigger,id,root,pick) {
        const tutor=window.AmrTutor;
        if (!tutor || current()!==id || !pick.fields.length || !visible(pick.target)) return false;
        const info=guidance(id);
        if (info.locked || info.id!==id) return false;
        const numeric=!!info.result && !info.result.preview;
        const model=!info.lesson?.rehearsal && example(id,numeric);
        const style=window.AmrBehavior?.personality?.();
        const depth=window.AmrProgress?.experience?.(id);
        const steps=pick.fields.map((target,index)=>({
            target,heading:tutor.fieldTitle(target,index),
            get body() {return tutor.hint(id,target,info.lesson,rules[id],style,depth,window.AmrProgress?.helpful?.(id,'field'));},
            draw(){
                const item=wrap('ag-stack');
                const at=tutor.match(model,target,root);
                const field=model?.fields[at];
                if (field) {
                    const trial=tutor.experiment(model,at,tutor.alternative(field));
                    const details=el('details',null,'ag-workings');
                    details.append(el('summary',numeric?'Try a change here':'Try an example here'));
                    details.addEventListener('toggle',()=>{
                        if (details.open && details.childElementCount===1)
                            details.append(comparison(model,at,trial?.value));
                    });
                    item.append(eyebrow(numeric?'Current calculation':'Separate example'));
                    if (trial) item.append(note(trial.text+' '+trial.transfer),visual(trial.from,trial.to));
                    else item.append(note('Try an alternative to check the effect on this result.'));
                    item.append(details);
                } else {
                    const tip=root.querySelector('.sim-model-note')?.textContent;
                    const prompt=tip || info.lesson?.test || info.track.together;
                    if (prompt && prompt!==this.body) item.append(note(prompt));
                }
                const response=status();
                const useful=feedback(id,'field',liked=>{
                    response.textContent=liked?'I’ll keep this style of explanation.':
                        tutor.hint(id,target,info.lesson,rules[id],style,depth,false);
                    response.scrollIntoView({block:'nearest'});
                });
                if (useful) item.append(useful,response);
                return item;
            }
        }));
        showTour(info,root,model,numeric,{steps,index:pick.index,trigger});
        return true;
    }
    function showTour(info,root,model,numeric,fields) {
        const steps=fields?.steps || walk(info,root,model,numeric);
        const {d,listen,close}=dialog('amr-guide-tour',info.title+' guided tour',fields?.trigger);
        // Forge mounts both panes on phones. Use its own switch so a tour
        // never rebuilds the form, reruns the model or writes the trial value.
        const paneButtons=[...root.querySelectorAll('.forge-view-switch button[aria-controls]')];
        const originalPane=paneButtons.find(button=>button.getAttribute('aria-pressed')==='true');
        // The switch scrolls to its pane a frame after Alpine updates. Go after it.
        const settle=fn=>window.Alpine.nextTick(()=>requestAnimationFrame(()=>requestAnimationFrame(fn)));
        let handoff=false;
        function reveal(target) {
            const pane=target?.closest('.forge-inputs,.forge-results');
            if (!pane || visible(pane)) return false;
            const choice=paneButtons.find(button=>button.getAttribute('aria-controls')===pane.id);
            if (!visible(choice) || choice.getAttribute('aria-pressed')==='true') return false;
            choice.click();
            return true;
        }
        d.addEventListener('close',()=>{
            if (!handoff && current()===info.id && originalPane?.isConnected &&
                    originalPane.getAttribute('aria-pressed')!=='true') originalPane.click();
        },{once:true});
        if (fields) d.classList.add('ag-tutor-fields');
        const ring=wrap('ag-ring');
        ring.setAttribute('aria-hidden','true');
        const heading=el('h2');
        heading.id='ag-step';
        const count=eyebrow('');
        const quit=button('×',close,'ag-close');
        quit.setAttribute('aria-label','Stop guided tour');
        const figure=sprite('tool-'+info.id);
        const top=wrap('ag-tour-lead',figure,wrap('ag-stack',count,heading),quit);
        const body=wrap('ag-step-body');
        let trial;
        const back=button('Back',()=>move(index-1));
        const forward=button('Next',()=>index===steps.length-1?close():move(index+1),'ag-main');
        const takeover=button('Take over',()=>{
            let target=steps[index].target;
            if (steps[index].trial) {
                // Handoff follows the assumption under review, without copying
                // the trial value into the user's live inputs.
                const path=model.fields[Number(trial.querySelector('select').value)]?.path;
                const shop=info.id==='mysteryshop' && path && document.getElementById('shop-'+path.replace('.','-'));
                const exact=boundField(controls(info.id,true),model.fields.find(f=>f.path===path));
                target=(visible(shop) && shop) || exact || controls(info.id)[0] || target;
            }
            const input=target.matches('input,select,textarea,button,summary,[tabindex]') ? target : controls(info.id)[0];
            if (fields && active?.d===d) active.leaving=true;
            handoff=true;
            close();
            const focus=()=>{
                if (!input || current()!==info.id || !visible(input)) return;
                input.focus({preventScroll:true});
                input.scrollIntoView({block:'center',behavior:'instant'});
            };
            if (reveal(input)) settle(focus);
            else focus();
        });
        const actions=wrap('ag-actions',back,takeover,forward);
        const box=wrap('ag-tour-card',top,body,actions);
        box.setAttribute('aria-labelledby','ag-step');
        heading.tabIndex=-1;
        d.append(ring,box);
        let index=0,timer,propTimer;
        const reduced=matchMedia('(prefers-reduced-motion: reduce)');
        function stopGesture() {
            clearTimeout(timer);clearTimeout(propTimer);
            if (d.open && !figure.hidden) window.AmrArt.paint(figure,'tool-'+info.id);
        }
        listen(window,'amr-mode-change',stopGesture);
        listen(document,'visibilitychange',stopGesture);
        listen(reduced,'change',stopGesture);
        function position(align) {
            if (!d.open) return;
            if (current()!==info.id || !root.isConnected) {close();return;}
            const target=steps[index].target;
            if (align && reveal(target)) {
                ring.hidden=true;
                settle(()=>{ if (d.open && target===steps[index].target) position(true); });
                return;
            }
            if (!visible(target)) {ring.hidden=true;return;}
            const vp=window.visualViewport;
            const height=vp?.scale===1 ? vp.height : window.innerHeight;
            const top=vp?.scale===1 ? vp.offsetTop : 0;
            const width=window.innerWidth;
            d.style.setProperty('--ag-height',height+'px');
            d.style.setProperty('--ag-top',top+'px');
            if (align) target.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
            const rect=target.getBoundingClientRect();
            const room=Math.max(rect.left,width-rect.right)-24;
            const wide=(width>=860 || (width>=600 && height<500)) && room>=Math.min(width*.44,400);
            const left=rect.left+rect.width/2<width/2;
            const above=rect.top+rect.height/2<top+height/2;
            box.classList.toggle('ag-top',!above && !wide);
            box.classList.toggle('ag-side',wide);
            box.classList.toggle('ag-left',wide && !left);
            const visibleTop=Math.max(rect.top-top,0);
            const visibleLeft=Math.max(rect.left,0);
            const w=Math.min(rect.right,width)-visibleLeft;
            const h=Math.min(rect.bottom-top,height)-visibleTop;
            const space=above ? height-(rect.bottom-top) : rect.top-top;
            box.style.maxHeight=!wide ? Math.max(height*.42,Math.min(space-22,height*.72))+'px' : '';
            ring.hidden=w<=0 || h<=0;
            Object.assign(ring.style,{left:(visibleLeft-5)+'px',top:(visibleTop-5)+'px',width:(w+10)+'px',height:(h+10)+'px'});
            if (align && !figure.hidden) {
                if (fields && window.AmrLife?.mode==='balanced' && !reduced.matches && !document.hidden) {
                    const towardLeft=rect.left+rect.width/2 < figure.getBoundingClientRect().left+figure.offsetWidth/2;
                    window.AmrArt.paint(figure,'point-'+(towardLeft?'left':'right')+'-'+(wide?'middle':above?'up':'down'));
                    return;
                }
                clearTimeout(timer);
                clearTimeout(propTimer);
                const playful=()=>d.open && !document.hidden && window.AmrLife?.mode==='playful' &&
                    !reduced.matches;
                const point=()=>playful() && window.AmrArt.paint(figure,'point-'+(left?'left':'right')+'-'+(wide?'middle':above?'up':'down'));
                const perform=()=>{
                    if (!playful()) return;
                    const action=steps[index];
                    const showResult=!fields && (action.trial || index>=steps.length-2);
                    const prop=window.AmrToolChoreography;
                    window.AmrArt.paint(figure,showResult?'tool-result':'tool-input',null,
                        {tool:info.id,phase:showResult?'preview':'edit',tone:'neutral',
                            control:fields && prop?.controlFor(action.target),inputCue:fields && prop?.inputCue(info.id,action.target)});
                };
                if (playful()) {
                    window.AmrArt.paint(figure,left?'look-left':'look-right');
                    timer=setTimeout(point,360);
                    propTimer=setTimeout(perform,960);
                }
            }
        }
        function move(n) {
            index=n;
            const item=steps[n];
            ring.textContent=item.sample;
            const last=n===steps.length-1;
            count.textContent=(fields?'Field':numeric && !info.result?.preview?'Your calculation':model?'Example':'Guided tour')+' · '+(n+1)+' of '+steps.length;
            heading.textContent=item.heading;
            body.replaceChildren(p(item.body));
            if (item.draw) body.append(item.draw());
            if (item.trial) {
                trial ||= comparison(model,item.demo?.index,item.demo?.value);
                body.append(trial);
            }
            if (last && !fields) {
                const step=info.steps.find(s=>!s.locked);
                if (step) body.append(note(step.reason),button('Guide me through '+step.label,()=>{
                    close();
                    open(null,'guide','',step.tool);
                }));
                body.append(button('Teach it back',()=>{close();open(null,'teach','',info.id);}));
            }
            back.disabled=!n;
            forward.textContent=last?'Finish':'Next';
            body.scrollTop=0;
            position(true);
            heading.focus({preventScroll:true});
        }
        listen(window,'hashchange',close);
        listen(window,'resize',()=>position(false));
        listen(window.visualViewport,'resize',()=>position(false));
        listen(window.visualViewport,'scroll',()=>position(false));
        const reposition=()=>position(false);
        document.addEventListener('scroll',reposition,true);
        d.addEventListener('close',()=>{clearTimeout(timer);clearTimeout(propTimer);document.removeEventListener('scroll',reposition,true);},{once:true});
        d.showModal();
        move(fields?.index || 0);
    }
    async function start(info,state,numeric) {
        if (info.locked || !state.d.open) return;
        state.leaving=true;
        state.close();
        for (const id of ['amr-coach','amr-office','amr-chat']) document.getElementById(id)?.close();
        const id=info.id;
        const model=example(id,numeric);
        if (current()!==id) book()?.resumeById(id);
        // Allow Alpine to mount the route and finish its own focus changes.
        for (let n=0;n<24;n++) {
            await new Promise(resolve=>setTimeout(resolve,60));
            if (active?.d.open || document.querySelector('dialog[open]')) return;
            if (current()===id && visible(panel(id))) {
                if (n<2) continue;
                showTour(info,panel(id),model,numeric);
                return;
            }
        }
    }
    function practiceLevel(chapter) {
        const progress=practices()[chapter];
        return progress?.attempts>0 && [0,1,2].includes(progress.level) ? progress.level : null;
    }
    window.AmrGuide=Object.freeze({open,intent,reviewDue,practiceLevel,exportMemory,importMemory,visual,tourFields,rule:id=>rules[id],validMemory:data=>!!cleanMemory(data),
        practiceFocus:chapter=>development(practices()[chapter])});
})();
