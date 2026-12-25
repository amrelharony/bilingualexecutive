const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function create(){
  const window={AmrGuide:{intent:q=>q.includes('quiz me')?'teach':q.includes('show me how')?'guide':null}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/mascot/amr-dialogue.js'),'utf8'),{window});
  return {d:window.AmrDialogue};
}
test('result shortcuts resolve locally in English and Arabic',()=>{
  const {d}=create();
  for(const [key,questions] of Object.entries({
    recall:['Show my last result', 'اعرض آخر نتيجة','آخر نتيجة؟','إيه نتيجة آخر مرة؟','آخر نتيجة كانت إيه؟','ما هي نتيجتي؟'],
    explain:['Explain this result','اشرح لي النتيجة'],
    change:['What changed since my last calculation?','What changed?','إيه اللي اتغير؟','ماذا تغير؟','قارن النتائج','ماذا تغير منذ حسابي الأخير؟'],
    next:['What should I try next?', 'ما هي الخطوة التالية','أعمل إيه دلوقتي؟','الخطوة الجاية ايه؟']
  }))for(const q of questions)assert.equal(d.resultIntent(q),key,q);
  assert.equal(d.resultIntent('What is the book about?'),'');
  assert.match(d.arabicHelp('ما هي الفكرة الرئيسية للكتاب؟'),/البنوك/);
});
test('quoted, negated or compound requests never directly switch into a lesson',()=>{
  const {d}=create();
  for(const q of ['Please do not quiz me. Just explain why the framework matters.',"Don’t quiz me",'What does “quiz me” mean?','No, skip quiz me'])assert.equal(d.guideCommand(q),'');
  assert.equal(d.guideCommand('Quiz me, then explain the answer'),'offer');
  assert.equal(d.guideCommand('Quiz me'),'teach');
  assert.equal(d.guideCommand('Show me how to reduce onboarding friction'),'guide');
  assert.equal(d.guideCommand('ارشدني'),'guide');
  assert.equal(d.guideCommand('إلغاء'),'cancel');
  assert.equal(d.guideCommand('أوقف'),'cancel');
});
test('paired dictated and written result requests have the same private route',()=>{
  const {d}=create();
  for(const [kind,items] of Object.entries({
    change:['كيف تغيّرت نتيجتي؟','كيف تغيرت نتيجتي؟','اتغيرت نتيجتي ازاي؟','نتيجتي اتغيرت ازاي؟',
      'ما الذي تغير في هذه المهمة؟','ممكن تقارن نتائجي؟','How did my result change?','What changed for my task?'],
    recall:['ايه نتيجة آخر تجربة؟','ممكن توريني آخر نتيجة؟','Can you show me my last result?'],
    explain:['اشرح نتيجتي من فضلك','ممكن توضحلي النتيجة؟','ممكن تشرح لي النتيجة؟','Could you please explain my result?']
  })) for(const text of items)assert.equal(d.resultIntent(text),kind,text);
  for(const q of ['Do not explain my result','لا تشرح لي النتيجة','How did my result change the market?']) assert.equal(d.resultIntent(q),'',q);
});
