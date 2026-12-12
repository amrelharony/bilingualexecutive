'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const source=readFileSync(join(__dirname,'..','js/mascot/amr-character.js'),'utf8');
const win={};
runInNewContext(source,{window:win});
const {score,language,visemes,speechClock}=win.AmrCharacter;
const shapes=t=>Array.from(visemes(t),s=>s[0]);

test('speech uses English phones, individual acronym names, Arabic vowel marks and consonant length',()=>{
    assert.equal(language('أين النتيجة؟'),'ar-EG');
    assert.equal(language('Review your result.'),'en-US');
    assert.deepEqual(shapes('through'),[3,1,2,0]);
    assert.deepEqual(shapes('boom'),[0,2,0,0]);
    assert.deepEqual(shapes('meet'),[0,3,1,0]);
    assert.deepEqual(shapes('بُ'),[0,2,0]);
    assert.deepEqual(shapes('بِ'),[0,3,0]);
    assert.deepEqual(shapes('بَ'),[0,1,0]);
    assert.ok(score('مّ').duration>score('م').duration);
    assert.ok(score('ROI').duration>score('roi').duration);
    assert.ok(score('١٠٪').beats.length>score('١٠').beats.length);
    assert.equal(score('12.5%').beats.some(b=>b.cue==='pause'),false);
});
test('word offsets refer to unmodified UTF-16 text and punctuation makes a closed-mouth pause',()=>{
    const text='📈 ROI, مَرْحَبًا؟ Next!';
    const plan=score(text);
    assert.deepEqual(Array.from(plan.words,w=>text.slice(w.index,w.end)),['ROI','مَرْحَبًا','Next']);
    const gaps=plan.beats.filter(b=>b.cue==='pause');
    assert.equal(gaps.length,3);
    assert.ok(gaps.every(b=>b.shape===0 && b.ms>=180));
    assert.ok(plan.beats.some(b=>b.cue==='question'));
    assert.ok(plan.beats.some(b=>b.cue==='emphasis'));
});
test('Lip articulation distinguishes closures, teeth, vowels and rounded consonants across both languages',()=>{
    const mouths=t=>Array.from(new Set(score(t).beats.map(b=>b.mouth)));
    const all=mouths('Meet our team, we think your profits should grow. عَمْرُو فِي شَارِعِ ثُمَّ السُّوقُ');
    assert.deepEqual(all.sort(),['bite','dental','open','oval','part','press','pucker','rest','round','wide']);
    for(const [a,b,mouth] of [['face','فِي','bite'],['team','تِ','part'],['ship','شُ','pucker'],
        ['big','بَ','press'],['this','ثَ','dental']]) {
        assert.ok(mouths(a).includes(mouth),a);
        assert.ok(mouths(b).includes(mouth),b);
    }
    const text='النتيجة تحسنت على الاستثمار';
    const plan=score(text);
    assert.deepEqual(Array.from(plan.words,w=>text.slice(w.index,w.end)),text.split(' '));
    assert.deepEqual(mouths('النتيجة'),mouths('اَلنَّتِيجَة'));
    assert.notDeepEqual(mouths('فِي'),mouths('فُي'));
});
test('Completed speech can calibrate the next line independently of pauses and rate',()=>{
    for(const text of ['Read your result now','هل تحسنت النتيجة']) {
        const plan=score(text),clock=speechClock(plan,0,1.25);
        clock.pause(100);assert.equal(clock.completed(1000),undefined);
        clock.resume(1100);
        const pace=clock.completed(1000+plan.duration);
        assert.ok(pace>1 && pace<1.25);
        const adapted=speechClock(plan,0,1.25,pace);
        assert.ok(adapted.sample(0).delay>speechClock(plan,0,1.25).sample(0).delay);
        assert.equal(adapted.completed(plan.duration*20),undefined);
    }
    assert.equal(speechClock(score('Stop'),0).completed(240),undefined);
});
test('with no boundaries the full line plays once, then closes without spinning or accumulating drift',()=>{
    const plan=score('Meet your team. Book time.');
    const clock=speechClock(plan,400,1.5);
    for(const beat of plan.beats) {
        const frame=clock.sample(400+(beat.at+1)/1.5);
        assert.equal(frame.shape,beat.shape);
        assert.equal(frame.cue,beat.cue);
    }
    assert.equal(clock.sample(13000).shape,0);
    assert.equal(clock.sample(13000).delay,0);
});
test('sparse boundaries anchor the remaining line, reject stale events, and recover after an OS pause',()=>{
    const utterance='Boom meet one team';
    const plan=score(utterance),clock=speechClock(plan,0);
    assert.ok(clock.boundary({name:'word',charIndex:0,elapsedTime:0},0));
    assert.equal(clock.sample(plan.words[2].at+1).shape,2);
    assert.ok(clock.boundary({name:'word',charIndex:utterance.indexOf('one'),elapsedTime:1.35},1350));
    assert.equal(clock.sample(1350).shape,2);
    const calibrated=clock.sample(1350).delay;
    assert.ok(calibrated>49);
    assert.equal(clock.boundary({name:'word',charIndex:0},1360),false);
    assert.equal(clock.boundary({name:'word',charIndex:-1},1360),false);
    assert.equal(clock.boundary({name:'word',charIndex:utterance.length},1360),false);
    assert.equal(clock.boundary({name:'sentence',charIndex:utterance.indexOf('one')},1360),false);
    const expected=clock.sample(1360);
    clock.pause(1360);
    clock.pause(1600);
    assert.equal(clock.sample(6100).delay,0);
    assert.equal(clock.sample(6100).shape,0);
    assert.equal(clock.boundary({name:'word',charIndex:utterance.indexOf('team')},6100),false);
    clock.resume(9300);
    assert.deepEqual(clock.sample(9300),expected);
    assert.ok(clock.boundary({name:'word',charIndex:utterance.indexOf('team')},9480));
    assert.equal(clock.sample(9480).delay,calibrated);
});
test('an interrupted or reduced-motion portrait cannot be restarted by a late atlas callback',()=>{
    const callbacks=[],painted=[];
    const window={performance:{now:()=>200},AmrArt:{paint(sprite,pose,done){
        painted.push(pose);sprite.dataset.pose=pose;
        if (done) callbacks.push(done);
    }}};
    let reduced=false;
    const matchMedia=()=>({matches:reduced});
    runInNewContext(source,{window,document:{hidden:false},matchMedia,clearTimeout});
    const api=window.AmrCharacter,actor={isConnected:true,dataset:{}};
    api.speak(actor,true,'Please wait');
    api.speak(actor,false);
    callbacks[0]();
    api.speechEvent(actor,'resume');
    reduced=true;
    api.speak(actor,true,'لا تحرك');
    assert.deepEqual(painted,['speaking','at-rest']);
    window.AmrLife={mode:'quiet'};
    reduced=false;
    api.speak(actor,true,'Still quiet');
    assert.equal(callbacks.length,1);
});
