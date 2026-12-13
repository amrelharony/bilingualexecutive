'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const guide=require('../js/mascot/amr-guide.js');
const fixture=()=>{
    const window={AmrGuide:guide},localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
    for(const file of ['amr-dialogue','book-chat'])runInNewContext(
        readFileSync(join(__dirname,'../js/mascot/'+file+'.js'),'utf8'),{window,localStorage});
    return {commands:window.AmrDialogue,rehearse:window._BookChat.rehearse};
};
const english='I would remove one form field because 20% of customers abandon this step.';
const arabic='سأحذف حقلاً من النموذج لأن ٢٠٪ من العملاء يتركون هذه الخطوة.';

test('Only direct lesson requests switch modes and compound prompts keep an explicit choice',()=>{
    const {commands}=fixture();
    for (const q of ['I refuse to let you quiz me','What happens if I say quiz me?',
        'I decline a guided tour','Can you explain “quiz me”?','Imagine if I said quiz me',
        'I am not asking you to quiz me','Please don’t quiz me','We refused to review my decisions']){
        assert.equal(commands.guideCommand(q),'',q);
    }
    for(const q of ['Quiz me and summarize the book','Quiz me, then explain the answer',
        'Please guide me and open my decisions','Quiz me or explain my numbers']){
        assert.equal(commands.guideCommand(q),'offer',q);
    }
    for (const q of ['Quiz me','Would you please quiz me?','Please quiz me.','اختبرني']) {
        assert.equal(commands.guideCommand(q),'teach',q);
    }
});
test('Boardroom checks all three cues for each role including refusals and uncertainty',()=>{
    const {rehearse}=fixture();
    const examples={
        cfo:['save 30 hours','cap spend at 500 dollars'],
        cto:['test an API for 10 users','roll back at 1% errors'],
        cro:['limit exposure to 20 customers','pause at 1 incident'],
        coo:['reduce the queue to 20 cases','assign backup staff beyond 90 cases']
    };
    for(const [id,[measure,limit]] of Object.entries(examples)){
        for(const prefix of ['The team refuses to','We decline to','We may','We might','We will not','The team is unwilling to']){
            const pitch=rehearse(id);
            pitch.respond(prefix+' '+measure);
            pitch.respond(prefix+' '+limit);
            pitch.respond(prefix+' review it tomorrow');
            assert.equal(pitch.notes.match(/Revisit this/g)?.length,3,id+': '+prefix);
        }
        const happy=rehearse(id);
        happy.respond('We will '+measure);
        happy.respond('We will '+limit);
        happy.respond('The team will review on May 12.');
        assert.match(happy.notes,/all three cues/,id);
    }
    const dates=rehearse('cro');
    dates.respond('Customers met on May 12.');
    dates.respond('Alert the project 12 team.');
    dates.respond('The team may review in June.');
    assert.equal(dates.notes.match(/Revisit this/g)?.length,3);
});
test('Teach rejects declined proposals and withheld safeguards in either language',()=>{
    for(const text of ['The team refuses to remove 2 clicks from the customer application.',
        'We decline to remove two customer steps.','The team may remove 2 unnecessary clicks.',
        'يرفض الفريق حذف حقل من النموذج لأن ٢٠٪ من العملاء يتركون هذه الخطوة.',
        'لن أحذف ٢ من حقول النموذج لتحسين تجربة العملاء.']){
        assert.equal(guide.mark(1,text,0).matches[2],false,text);
    }
    for(const text of [english+' If complaints rise, our team will not stop tomorrow.',
        english+' The team refuses to pause even if complaints rise.',
        arabic+' لن يوقف فريقنا التغيير غداً حتى لو زادت الشكاوى.',
        arabic+' إذا زادت الشكاوى، لن يوقف فريقنا التغيير غداً.']){
        const g=guide.mark(1,text,1);
        assert.equal(g.matches[3],false,text);
        assert.equal(g.missing,3,text);
        const prior={level:1,misses:1};
        const trial=guide.practiceTrial(new Map(),prior,text,g,'mysteryshop',{level:1});
        assert.equal(trial.updated,prior);
    }
    for(const text of [english+' If complaints increase, our team will stop tomorrow.',
        arabic+' إذا زادت الشكاوى، فسيوقف فريقنا التغيير غداً.']){
        assert.equal(guide.mark(1,text,2).missing,-1,text);
    }
});
test('Punctuation edits never double count a trial or erase a changed number',()=>{
    const entries=new Map(),tool='mysteryshop';
    const exercise=(prior,text)=>guide.practiceTrial(entries,prior,text,guide.mark(1,text,0),tool);
    const first=exercise(null,english);
    for(const changed of [english.replace('field','field,'),english.replace('field','field،'),
        english.toUpperCase(),english.replace('20%','20 %'),english.replace('field','“field”')]){
        const replay=exercise(first.updated,changed);
        assert.equal(replay.reviewed,true,changed);
        assert.equal(replay.updated,first.updated);
    }
    const next=exercise(first.updated,english.replace('20%','2.0%'));
    assert.equal(next.reviewed,false);
    assert.equal(exercise(first.updated,english.replace('20%','-20%')).reviewed,false);
    assert.equal(exercise(first.updated,english.replace('20%','20')).reviewed,false);
    const ar=exercise(null,arabic);
    assert.equal(exercise(ar.updated,arabic.replace('النموذج','النموذج،')).reviewed,true);
    assert.doesNotMatch(JSON.stringify(ar.updated),/النموذج|customers|20%/);
});
test('A visible checklist cannot secretly advance, penalize, or overwrite a newer grade',()=>{
    const attempts=new Map(),round={level:0},tool='mysteryshop';
    let saved;
    for(const n of [2,3,4]){
        const answer='I will remove '+n+' unnecessary clicks from the customer application.';
        const trial=guide.practiceTrial(attempts,saved,answer,guide.mark(1,answer,0),tool,round);
        assert.equal(trial.updated.level,1);
        assert.equal(trial.updated.attempts,1);
        if(n>2)assert.equal(trial.frozen,true);
        saved=trial.updated;
    }
    const next=english+' If complaints increase, our team will stop tomorrow.';
    assert.equal(guide.practiceTrial(attempts,saved,next,guide.mark(1,next,0),tool,{level:0}).frozen,true);
    const advanced=guide.practiceTrial(new Map(),saved,next,guide.mark(1,next,1),tool,{level:1});
    assert.equal(advanced.updated.level,2);
    assert.equal(advanced.updated.attempts,2);
});
