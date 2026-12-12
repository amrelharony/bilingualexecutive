/* Recognize explicit commands before any network routing. No access to stored tasks. */
(() => {
  'use strict';
  function normalize(text) {
    return String(text).toLowerCase().trim().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065fـ]/g,'')
      .replace(/[?!؟.،]+$/,'').replace(/^(please |لو سمحت |من فضلك )/,'').replace(/\s+/g,' ').trim();
  }
  const arabic = s=>/[\u0600-\u06ff]/.test(s);
  function resultIntent(text) {
    const s=normalize(text);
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
    if (/\b(?:not|never|no|without|avoid|skip|instead of|rather than|stop|cancel)\b|n['’]t\b|["“”‘’]|(?:^|\s)'[^']+'|(?:^|\s)(?:لا|مش|بلاش)\s/.test(s)) return '';
    if (/\b(and then|but|also|first|then|or)\b|[;.!?]\s|\band (?:show|quiz|explain|tell|guide|give|teach)\b/.test(s)) return 'offer';
    // Ask about a feature without taking over the conversation.
    if (/^(what (does|is)|why |when |where |how (?:can|do) i )/.test(s)) return 'offer';
    return intent;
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
