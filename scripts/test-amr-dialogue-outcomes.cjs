const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function create(){
  const events={},window={
    dispatchEvent:e=>events[e.type]?.(e), addEventListener:(name,f)=>{events[name]=f;},
    AmrGuide:{intent:q=>q.includes('quiz me')?'teach':q.includes('show me how')?'guide':null}
  };
  let status=200,now=10000;
  const storage=new Map(), requests=[];
  class Clock extends Date {static now(){return now;}}
  const fetch=async(url,options)=>{
    requests.push(JSON.parse(options.body));
    const msg=JSON.stringify({choices:[{delta:{content:'Test answer'}}]});
    return new Response('data: '+msg+'\n\ndata: [DONE]\n\n',{status});
  };
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  for(const name of ['amr-dialogue','book-chat'])vm.runInNewContext(
    fs.readFileSync(path.join(__dirname,'../js/mascot/'+name+'.js'),'utf8'),
    {window,Date:Clock,localStorage,fetch,setTimeout,clearTimeout,Event,performance,AbortController,TextDecoder});
  const chat=window._BookChat;
  async function ask(q,signal,localOnly=false){
    let output;
    await chat.streamChat(q,null,(answer,_,meta)=>output=meta.source,err=>output=err.message,'',undefined,signal,localOnly);
    return output;
  }
  return {chat,d:window.AmrDialogue,storage,requests,ask,events,status:v=>status=v,advance:ms=>now+=ms};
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
test('attachment preview is limited to one eligible result and allowed fields',()=>{
  const {d}=create();
  const record={caption:'Friction 10×',comparison:{summary:'Five fewer clicks'},nextStep:'Try again',raw:'secret',runId:'secret'};
  const data=d.preview(record).join('\n');
  assert.match(data,/Friction/);assert.match(data,/Five fewer/);assert.match(data,/Try again/);assert.doesNotMatch(data,/secret/);
  for (const r of [null,{...record,preview:true},{...record,recallScope:'tool'}])assert.equal(d.preview(r).length,0);
});
test('temporary outage recovers on new question or reconnect, no automatic resend',async()=>{
  const s=create();s.status(503);
  assert.equal(await s.ask('Question A'),'kb');assert.equal(s.chat.canTryOnline,false);
  s.status(200);assert.equal(await s.ask('Question B'),'kb');assert.equal(s.requests.length,1);
  s.advance(8100);assert.equal(await s.ask('Question C'),'server');
  s.status(502);assert.equal(await s.ask('Question D'),'kb');s.chat.reconnect();
  s.status(200);assert.equal(await s.ask('Question E'),'server');
  assert.deepEqual(s.requests.map(r=>r.message),['Question A','Question C','Question D','Question E']);
  s.status(429);assert.equal(await s.ask('Rate limited'),'rate_limited');
});
test('a draft that began in local fallback stays there after connectivity recovers',async()=>{
  const s=create();s.status(503);
  assert.equal(await s.ask('Before the outage'),'kb');
  s.status(200);s.advance(9000);
  assert.equal(s.chat.canTryOnline,true);
  assert.equal(await s.ask('Private draft',undefined,true),'kb');
  assert.equal(await s.ask('New question'),'server');
  assert.deepEqual(s.requests.map(r=>r.message),['Before the outage','New question']);
  assert.doesNotMatch(JSON.stringify(s.requests),/Private draft/);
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
test('cancelled turns and cleared general conversation stay out of subsequent requests',async()=>{
  const s=create(),controller=new AbortController();
  controller.abort();await s.ask('Cancelled',controller.signal);
  assert.equal(s.requests.length,0);
  await s.ask('General question');assert.equal(s.chat.chatHistory.length,2);
  s.events.storage({key:'bilingual_book_chat_history',newValue:null});
  assert.equal(s.chat.chatHistory.length,0);
  await s.ask('New topic');assert.equal(s.requests[1].history.length,0);
});
test('saved chat expires at the seven-day boundary on display, resume and immediately before send',async()=>{
  const key='bilingual_book_chat_history';
  for(const action of ['count','focus','pageshow','send']){
    const s=create();
    await s.ask('Message private to last week');
    s.advance(7*86400000-30000);
    assert.equal(s.chat.chatHistory.length,2);
    s.advance(30000);
    if(action==='count')assert.equal(s.chat.chatHistory.length,0);
    if(action==='focus'||action==='pageshow')s.events[action]();
    if(action!=='send')assert.equal(s.storage.has(key),false);
    await s.ask('A new topic');
    assert.deepEqual(s.requests[1].history,[],action);
    assert.doesNotMatch(s.storage.get(key),/last week/);
    assert.equal(s.chat.chatHistory.length,2);
  }
});
test('an expired tab cannot erase or send a newer history before its storage notification',async()=>{
  const s=create(),key='bilingual_book_chat_history';
  await s.ask('Old private turn');
  s.advance(7*86400000+1);
  s.storage.set(key,JSON.stringify({timestamp:10000+7*86400000,messages:[{role:'user',content:'newer private turn'}]}));
  await s.ask('Now');
  assert.deepEqual(s.requests[1].history,[]);
  assert.match(s.storage.get(key),/newer private turn/);
  assert.doesNotMatch(s.storage.get(key),/Old private turn/);
});
test('history count tracks other tabs and appending a turn keeps their newer messages',async()=>{
  const s=create(),key='bilingual_book_chat_history';
  const store=text=>s.storage.set(key,JSON.stringify({timestamp:10000,messages:[{role:'user',content:text}]}));
  store('saved elsewhere');
  s.events.storage({key,newValue:s.storage.get(key)});
  assert.equal(s.chat.chatHistory[0].content,'saved elsewhere');
  store('newer version');
  await s.ask('An approved question');
  assert.deepEqual(JSON.parse(s.storage.get(key)).messages.map(m=>m.content),
    ['newer version','An approved question','Test answer']);
});
