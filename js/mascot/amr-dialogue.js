/* Recognize explicit commands before any network routing. No access to stored tasks. */
(() => {
  'use strict';
  function normalize(text) {
    return String(text).toLowerCase().trim().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065fـ]/g,'')
      .replace(/[?!؟.،]+$/,'').replace(/^(please |لو سمحت |من فضلك )/,'').replace(/\s+/g,' ').trim();
  }
  const arabic = s=>/[\u0600-\u06ff]/.test(s);
  function resultIntent(text) {
    // Keep both languages on the same on-device path. Only recognize a
    // complete, affirmative result request, never a fragment inside a draft.
    const s=normalize(text).replace(/[’]/g,"'").replace(/^(?:can|could|would) you (?:please )?|^(?:ممكن|هل يمكنك|هل تستطيع) /,'')
      .replace(/(?:,? please|[،,]? من فضلك|[،,]? لو سمحت|[،,]? بعد اذنك)$/,'')
      .replace(/ (?:for (?:my|this|the current) task|للمهمة (?:دي|الحالية)|في (?:هذه المهمة|المهمة دي|مهمتي))$/,'').trim();
    if (/^(?:(?:كيف|ازاي|هل) (?:اتغيرت|تغيرت|تبدلت|اختلفت) (?:نتيجتي|النتيج[ةه](?: بتاعتي)?)|(?:نتيجتي|النتيج[ةه]) (?:اتغيرت|تغيرت|اختلفت)(?: ازاي)?|(?:ايه|ما) (?:اللي |الذي )?(?:تغير|اتغير|اختلف) في (?:نتيجتي|النتيج[ةه])|(?:قارن|قارن لي) (?:نتيجتي|النتيج[ةه]))(?: (?:عن |من |منذ |بعد |مقارنة ب|ب|مع )?(?:اخر (?:مرة|مره|محاولة|تجربة|حساب|نتيجة)|المرة (?:اللي فاتت|السابقة)|النتيجة السابقة|نتيجتي السابقة))?$/.test(s)) return 'change';
    if (/^(?:what changed (?:in|about) my result|compare (?:my|this) result (?:to|with) (?:my |the )?(?:last|previous) (?:result|run|attempt)|how (?:did|has) my score change[d]?|did my result change)$/.test(s)) return 'change';
    if (/^(?:(?:اشرح|فسر|وضح|تشرح|توضح|تفسر|تلخص|لخص)(?:لي| لي| ليا)? (?:نتيجتي|النتيج[ةه](?: دي| بتاعتي)?|اخر نتيجة)|(?:ايه معنى|ما معنى|ماذا تعني) (?:نتيجتي|النتيج[ةه])|(?:explain|summarize) (?:my|this|the) (?:latest |last )?result(?: to me)?)$/.test(s)) return 'explain';
    if (/^(?:(?:ما (?:هي |كانت )?|ايه |وريني |اعرض(?: لي)? |توريني |هات )?(?:اخر نتيج[ةه]|نتيج[ةه] اخر (?:محاولة|تجربة|حساب)|نتيجتي(?: السابقة| الاخيرة)?)(?: ايه)?|(?:show|tell) me (?:my |the )?(?:latest |last |saved )?result|what (?:is|was) my (?:latest |last |saved )?result)$/.test(s)) return 'recall';
    if (/^(?:(?:تغيرت|اتغيرت|اختلفت) (?:نتيجتي|النتيج[ةه]) (?:ازاي|كيف)|تقارن (?:لي )?(?:النتائج|نتائجي|النتيجتين))$/.test(s)) return 'change';
    if (/^(?:(?:ما هي|ايه|اعرض|وريني|هات) )?(?:نتيجتي|نتيجة اخر مرة|نتيجتي اخر مرة|اخر نتيجة|نتيجة المرة السابقة)(?: كانت ايه| ايه)?$/.test(s)) return 'recall';
    if (/^(?:(?:ماذا|ما الذي) تغير|ايه (?:اللي )?(?:اتغير|تغير|الفرق)) (?:منذ|عن|من|بعد|مقارنة ب) (?:حسابي الاخير|اخر حساب لي|النتيجة السابقة|اخر تجربة|اخر محاولة|الحساب الاخير)$/.test(s)) return 'change';
    if (/^(?:الخطوة (?:الجاية|التالية) ايه|ايه الخطوة (?:التالية|الجايه)|اعمل ايه بعدين|ما التالي|وبعدين)$/.test(s)) return 'next';
    if (/^(explain (my|the|this) result|اشرح( لي|لي)? (النتيجة|النتيجه|نتيجتي|النتيجة دي)|فسر نتيجتي|يعني ايه النتيجة)$/.test(s)) return 'explain';
    if (/^(show (me )?(my |the )?(last |saved )result|what was my last result)( for this task)?$/.test(s) ||
        /^(?:(?:اعرض|هات|وريني|ما هي|ايه|اظهر|عرض) )?(?:اخر (?:نتيجة|نتيجه|نتائجي)|نتيجتي الاخيرة|النتيجة المحفوظة)(?: لي| ليا| للمهمة دي)?$/.test(s)) return 'recall';
    if (/^(what('s| has)? changed|how (did|has) (my|this) result change[d]?)( (since|from|compared (to|with)) (last time|(my |the )?(last|previous) (run|calculation|result|time|attempt|test)))?$/.test(s) ||
        /^(compare (my|the) results|how does this compare to (last time|my last run))$/.test(s) ||
        /^(?:ما (?:الذي )?تغير|ماذا تغير|ايه (?:اللي )?(?:اتغير|تغير|الفرق)|قارن (?:النتائج|النتيجتين|نتائجي))(?: (?:منذ|من|عن) (?:اخر|المرة) (?:مرة|مره|حساب|نتيجة|السابقة|اللي فاتت))?$/.test(s)) return 'change';
    if (/^(what should i (try|do) next|what next|next steps?|ما (?:هي )?الخطوة التالية|ايه (?:الخطوة )?(?:الجاية|اللي بعد كده)|اعمل ايه (?:بعد كده|دلوقتي)|ماذا افعل (?:الان|بعد ذلك))$/.test(s)) return 'next';
    return '';
  }
  function guideCommand(text) {
    const s=normalize(text);
    if (/^(cancel|stop|الغاء|الغي|الغ|توقف|اوقف|وقف|خلاص)(?: الاستماع| الارسال)?$/.test(s)) return 'cancel';
    if (/^(ارشدني|ساعدني خطوة بخطوة|وريني الخطوات|دليل الاداة|اشرح الاداة|اشرح لي الاداة)$/.test(s)) return 'guide';
    if (/^(اختبرني|اسالني|اختبر معلوماتي)$/.test(s)) return 'teach';
    if (/^(اشرح الحسابات|ازاي اتحسبت|كيف تم الحساب)$/.test(s)) return 'numbers';
    if (/^(راجع قراراتي|سجل القرارات|قراراتي)$/.test(s)) return 'decisions';
    const intent=window.AmrGuide?.intent(s);
    if (!intent) return '';
    if (/\b(?:not|never|no|without|avoid|skip|instead of|rather than|stop|cancel|refus\w*|declin\w*|reject\w*|what happens|what if|suppose|imagine|if i|if you)\b|n['’]t\b|["“”«»]|(?:^|\s)['‘][^'’]+['’]|(?:^|\s)(?:لا|مش|بلاش)\s/.test(s)) return '';
    // Do not discard a second request or switch because a question mentions a command.
    if (/\b(?:and|but|also|first|then|or|plus|afterwards|before|after)\b|[;&+]|[.!?,]\s/.test(s)) return 'offer';
    const direct=s.replace(/^(?:(?:can|could|will|would) you |(?:can|may) i |i (?:want|would like) (?:you )?to |let['’]s )?(?:please )?/,'');
    const starts={
      teach:/^(?:quiz me|challenge me|teach (?:you|amr)|teach[- ]?back|test my (?:understanding|knowledge)|let me explain)\b/,
      decisions:/^(?:decision (?:log|journal|memory|notes?)|review my decisions?|why did (?:i|we)|remember (?:this|my|our) decision|log (?:a|my|this) decision|follow up on|show (?:me )?my decision)\b/,
      profile:/^(?:(?:show me |show |open )?(?:skills?|my (?:skills?|strengths|weaknesses|patterns|leadership style)|practice profile)|how do i lead)\b/,
      numbers:/^(?:show (?:your|the) (?:math|work)|explain (?:my |these |the |this )?(?:numbers?|math|calculations?|score)|how (?:did|do|was|is)|break down)\b/,
      guide:/^(?:show me how|give me a tour|guide me|walk me through|walkthrough|guided (?:tour|demo)|demo(?:nstrate)?|(?:any )?contradictions?|mixed signals|conflicting (?:results|assumptions)|what am i missing)\b/
    };
    return starts[intent]?.test(direct) ? intent : 'offer';
  }
  function arabicHelp(text) {
    const s=normalize(text);
    if (/^(ما (?:هي )?(?:الفكرة الرئيسية للكتاب|فكرة الكتاب|الفكرة الاساسية للكتاب)|لخص (?:لي )?الكتاب|الكتاب (?:بيتكلم عن ايه|عن ايه)|عن ماذا يتحدث الكتاب)$/.test(s))
      return 'يدعو الكتاب قادة البنوك إلى فهم لغة الأعمال والتقنية معًا. ابدأ بمشكلة يواجهها العميل، ثم اتفق مع الفريق التقني على تغيير واحد وطريقة لقياس أثره.';
    return '';
  }
  function preview(outcome) {
    if (!outcome || outcome.preview || outcome.recallScope==='tool') return [];
    return [(outcome.historical?'Saved result for this task, current edits excluded. ':'Latest completed result. ')+outcome.caption,
      outcome.comparison?.summary && 'Change since the previous run. '+outcome.comparison.summary,
      outcome.nextStep && 'Suggested step. '+outcome.nextStep].filter(Boolean);
  }
  window.AmrDialogue=Object.freeze({arabic,arabicHelp,resultIntent,guideCommand,preview});
})();
