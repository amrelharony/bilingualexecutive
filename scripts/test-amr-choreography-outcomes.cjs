const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
function load(name, context) {
    runInNewContext(readFileSync(join(__dirname,'../js/mascot',name+'.js'),'utf8'),context,{filename:name});
}
const window = { AmrLife:{ mode:'balanced' } };
load('amr-tool-choreography',{window});
load('amr-prop-captions',{window});
const api = window.AmrToolChoreography;
const icons = new Set(('phone coin ticket tape bridge chart scale check card book clock pencil folder lightbulb '+
    'shield flag gear link person search star receipt').split(' '));
const effects = new Set('appear move tap pulse stamp grow shift balance'.split(' '));
function verify(track) {
    assert.equal(track.order.length,track.timing.length);
    assert.equal(track.order.length,track.beats.length);
    assert.ok(track.order.length && track.order.every(i => Number.isInteger(i) && i >= 0 && i < 6));
    assert.ok(track.timing.every(t => Number.isFinite(t) && t > 50));
    assert.ok(track.timing.reduce((sum, t) => sum + t,0) <= 3510);
    assert.ok(track.order[track.still] !== undefined);
    assert.equal(track.loop,-1);
    assert.equal(track.order.length,track.motions.length);
    for (const b of [...track.beats,...track.motions].filter(Boolean)) {
        assert.ok(icons.has(b.icon));
        assert.ok(effects.has(b.action));
        assert.ok(['left','right','center'].includes(b.side));
        assert.ok(b.level >= 0 && b.level <= 1);
        assert.ok(Number.isInteger(b.count) && b.count >= 1 && b.count <= 5);
    }
}
test('Balanced uses the illustrated grip without a verdict or effects for each control on every tool', () => {
    const controls = {
        choice:'press', 'toggle-on':'press', 'toggle-off':'release', text:'write', number:'press',
        slider:'adjust', select:'turn', search:'scan', date:'turn', advance:'turn',
        add:'place', remove:'release', reorder:'sort'
    };
    for (const tool of api.tools) {
        for (const [control,move] of Object.entries(controls)) {
            const plan=api.plan({tool,control,phase:'work'},'tool-input');
            verify(plan);
            assert.ok(plan.motions.some(m=>m?.move===move),tool+' '+control);
            assert.ok(!plan.beats.some(Boolean) && plan.order.every(i=>i<=2));
            assert.ok(plan.timing.reduce((n,t)=>n+t,0)<=965 && plan.order.length<=3);
        }
        const change=api.plan({tool,phase:'changed',staging:{beforeLevel:.2,level:.7}},'tool-result');
        assert.deepEqual(Array.from(change.motions,m=>m.move),['balance','balance','present']);
        assert.deepEqual(Array.from(change.motions.slice(0,2),m=>m.level),[.2,.7]);
        const caution=api.plan({tool,phase:'improved',tone:'caution'},'tool-result');
        assert.equal(caution.motions.at(-1),null);
        assert.equal(caution.finish,'expression@1');
    }
});

test('Field cues read markup, never the typed value, and preserve the intended side of real comparisons', () => {
    const target = (model,type='number',props={})=>({
        tagName:'INPUT',type,getAttribute:key=>key==='x-model.number'?model:null,
        get value(){throw Error('read field contents');},get textContent(){throw Error('read label');}, ...props
    });
    for (const [tool,left,right] of [
        ['expgap','tp.score','tp.benchmark'],['flow','step.work','step.wait'],
        ['vsm','step.workTime','step.waitTime'],['dataslo','ds.targetUptime','ds.actualUptime'],
        ['fintechimmune','c.threatLevel','c.capability'],['sprintcheck','$data.inputs.plannedPts','$data.inputs.completedPts'],
        ['vested','k.current','k.target'],['aivelocity','phase.currentHours','phase.aiAssistedHours'],
        ['twoinbox','bizCandidate[dim]','techCandidate[dim]'],['skillmatrix','inputs.bizSkills[key]','inputs.techSkills[key]'],
        ['embedthreat','t.bankSignal','t.compSignal']
    ]) {
        assert.equal(api.inputCue(tool,target(left)).side,'left',tool);
        assert.equal(api.inputCue(tool,target(right)).side,'right',tool);
    }
    for (const [type,control] of [['text','text'],['search','search'],['checkbox','toggle-off'],['range','slider'],
        ['date','date'],['password',''],['file','']]) {
        const field=target('privateField',type);
        assert.equal(api.controlFor(field),control);
        assert.ok(!JSON.stringify(api.inputCue('roi',field)).includes('privateField'));
    }
    assert.equal(api.controlFor(target('','checkbox',{checked:true})),'toggle-on');
    const tag={tagName:'BUTTON',dataset:{amrChoice:''},getAttribute:k=>({'aria-pressed':'true','data-amr-side':'own'})[k]};
    assert.equal(api.controlFor(tag),'toggle-off');
    const tagCue=api.inputCue('mysteryshop',tag);
    assert.equal(tagCue.action,'shift');
    assert.equal(tagCue.side,'right');
    const range=n=>api.inputCue('flow',target('','range',{min:'-100',max:'100',valueAsNumber:n}));
    assert.deepEqual(range(-79),range(-99));
    assert.deepEqual([-79,0,71].map(n=>range(n).side),['left','center','right']);
});

test('Only real amounts steer a tool comparison, and quiet settings suppress hand cues', () => {
    try {
        for (const [ownScore,rivalScore,side] of [[2,4,'left'],[8,3,'right'],[2,2,'center']]) {
            const staging=api.details('mysteryshop',{result:{ownScore,rivalScore}},{},null,'first');
            const activity={tool:'mysteryshop',phase:'first',staging};
            window.AmrLife.mode='balanced';
            const plan=api.plan(activity,'tool-result');
            assert.equal(plan.motions[0].side,side);
            assert.equal(plan.motions[0].move,'balance');
            for (const mode of ['quiet','professional']) {
                window.AmrLife.mode=mode;
                assert.ok(!api.plan(activity,'tool-result').motions.some(Boolean));
            }
        }
    } finally { window.AmrLife.mode='balanced'; }
});

test('every illustrated tool has a finite, memoized input, correction and result sequence', () => {
    const atlases = readdirSync(join(__dirname,'../assets/companion/tool-actions'))
        .filter(f => f.endsWith('.webp')).map(f=>f.slice(0,-5)).sort();
    assert.equal(api.tools.length,163);
    assert.deepEqual([...api.tools].sort(),atlases);
    assert.deepEqual([...api.tools].sort(),Object.keys(window.AmrPropCaptions).sort());
    const inputs = new Set();
    for (const tool of api.tools) {
        for (const phase of ['start','work','edit','invalid','calculating']) {
            const activity = { tool, phase };
            const plan = api.plan(activity,'tool-input');
            verify(plan);
            assert.equal(api.plan(activity,'tool-input'),plan);
            assert.ok(!plan.order.includes(4));
            assert.ok(plan.order.length <= 3);
            assert.ok(!plan.beats.some(Boolean));
            if (phase === 'start') {
                window.AmrLife.mode='playful';
                const detailed=api.plan(activity,'tool-input');
                verify(detailed);
                inputs.add(JSON.stringify(detailed));
                window.AmrLife.mode='balanced';
            }
        }
        for (const phase of ['first','same','worse','improved','changed','preview']) {
            for (const tone of ['neutral','positive','caution']) {
                const plan = api.plan({tool,phase,tone},'tool-result');
                verify(plan);
                assert.ok(plan.order.length <= 3);
                assert.ok(!plan.beats.some(Boolean));
                assert.ok(!plan.order.includes(5));
                const mayApprove = tone === 'positive' && ['first','improved'].includes(phase);
                assert.equal(plan.order.includes(4),mayApprove);
            }
        }
    }
    assert.equal(inputs.size,api.tools.length);
    assert.equal(api.plan({tool:'future-unlisted-tool'},'tool-input'),null);
    assert.equal(api.plan({tool:'roi'},'idle'),null);
});
test('quiet is still, professional is brief, playful only celebrates confirmed positive outcomes', () => {
    const run = {tool:'roi',tone:'positive',phase:'first'};
    try {
        for (const mode of ['quiet','professional','playful','balanced']) {
            window.AmrLife.mode=mode;
            const track = api.plan(run,'tool-result');
            verify(track);
            if (mode==='quiet') assert.equal(track.order.length,1);
            if (mode==='professional') assert.ok(track.order.length<=2);
            assert.equal(track.beats.some(b=>b?.icon==='star'),mode==='playful');
            assert.ok(!api.plan({...run,preview:true},'tool-result').order.includes(4));
        }
    } finally { window.AmrLife.mode = 'balanced'; }
});
function snapshot(tool, value, unit = '%') {
    return {tool, kind:'result',taskKey:'task-a',fingerprint:tool+value,
        metric:{value,unit,label:'Measure'},tone:'neutral'};
}
test('only changes on comparable tasks and meaningful scales get directional gestures', () => {
    for (const [tool,phase] of [['expgap','improved'],['mysteryshop','improved'],['roi','worse'],
        ['capex','changed'],['stratcompass','changed'],['vendor','changed'],
        ['compdef','improved'],['dataswamp','worse'],['superapp','improved'],['cultural-debt','worse']]) {
        const prev = snapshot(tool,4), now = snapshot(tool,2);
        assert.equal(api.compare(now,prev),phase);
        assert.equal(api.compare(now,now),'same');
        assert.equal(api.compare(now,{...prev,tool:'other'}),'first');
        assert.equal(api.compare(now,{...prev,taskKey:'other'}),'first');
        assert.equal(api.compare(now,{...prev,kind:'decision'}),'changed');
        assert.equal(api.compare(now,snapshot(tool,4,'/5')),'changed');
    }
    assert.equal(api.compare(snapshot('roi',9),snapshot('roi',8)),'improved');
    assert.equal(api.compare(snapshot('mysteryshop',3),snapshot('mysteryshop',2)),'worse');
    assert.equal(api.compare(snapshot('mysteryshop',3.00001),snapshot('mysteryshop',3)),'changed');
});
function sequence(tool,model,phase='first',previous) {
    const staging=api.details(tool,model,null,previous,phase);
    window.AmrLife.mode='playful';
    try {
        const track=api.plan({tool,phase,staging},'tool-result');
        verify(track);
        return track.beats.filter(Boolean);
    } finally { window.AmrLife.mode='balanced'; }
}
test('phone side, grouped taps and point follow the two reported scores', () => {
    const model={ own:{clicks:6},rival:{clicks:2},result:{ownScore:6,rivalScore:2} };
    const cues=sequence('mysteryshop',model);
    assert.ok(cues.some(b=>b.action==='tap' && b.side==='right' && b.count===5));
    assert.ok(cues.some(b=>b.action==='tap' && b.side==='left' && b.count===2));
    assert.equal(cues.find(b=>b.icon==='scale').side,'right');
    model.own.clicks=0;
    model.result.ownScore=1;
    const other=sequence('mysteryshop',model,'improved');
    assert.equal(other.find(b=>b.icon==='scale').side,'left');
    assert.ok(!other.some(b=>b.side==='right' && b.action==='tap'));
    assert.equal(api.inputCue('mysteryshop',{id:'shop-rival-clicks'}).side,'left');
    assert.equal(api.inputCue('mysteryshop',{id:'shop-own-clicks'}).side,'right');
});
test('ROI weighs both sides without inventing payback or investment', () => {
    const model={results:{totalInvestment:205000, annualValue:150000, paybackMonths:16.4}};
    const cues=sequence('roi',model);
    assert.equal(cues.find(b=>b.icon==='scale').side,'left');
    assert.equal(cues.find(b=>b.icon==='clock').side,'right');
    const free=sequence('roi',{results:{totalInvestment:0,annualValue:50,paybackMonths:0}});
    assert.ok(!free.some(b=>b.icon==='clock' || b.icon==='coin' && b.side==='left'));
    assert.equal(free.find(b=>b.icon==='scale').side,'right');
    const never=sequence('roi',{results:{totalInvestment:5,annualValue:0,paybackMonths:'Never'}});
    assert.equal(never.find(b=>b.icon==='clock').level,0);
});
test('ticket sorting preserves review status, bounds large batches and never leaks names or text', () => {
    const analysis=['CapEx','Review','OpEx'].map(type=>({type,ticket:'private name'}));
    const stats={unitCost:1000,totalValue:3000,capexValue:1000,opexValue:1000,reviewValue:1000};
    const cues=sequence('capex',{analysis,stats});
    assert.deepEqual(Array.from(cues,b=>b.icon),['ticket','ticket','search','ticket','receipt']);
    assert.ok(!JSON.stringify(cues).includes('private'));
    for (const phase of ['preview','first','changed','worse']) {
        assert.ok(!sequence('capex',{analysis,stats},phase).some(b=>b.action==='stamp'),phase);
    }
    const many=sequence('capex',{analysis:Array(10000).fill(analysis[0]),
        stats:{...stats,totalValue:1e7,capexValue:1e7,opexValue:0,reviewValue:0}});
    assert.equal(many.length,3);
});
test('a shrinking gap leads to a bridge, previews stay neutral and measuring tape tracks the real index', () => {
    const state={result:{experienceGapIndex:3.6,criticalCount:4}};
    const preview=sequence('expgap',state,'preview');
    assert.equal(preview.find(b=>b.icon==='tape').level,.4);
    assert.ok(!preview.some(b=>b.icon==='bridge'));
    assert.ok(sequence('expgap',state,'improved').some(b=>b.icon==='bridge' && b.action==='grow'));
    assert.ok(!sequence('expgap',state,'worse').some(b=>b.icon==='bridge'));
});

test('trade-offs use the changed simulation measures for that decision and never approve the move', () => {
    const decision=(trust,risk)=>({tool:'fintechattack',taskKey:'same-turn',kind:'decision',
        measures:[{label:'Brand trust',value:trust,unit:''},{label:'Regulatory risk',value:risk,unit:''}]});
    const current=decision(75,20), prior=decision(85,16);
    const staging=api.details('fintechattack',{},current,prior,'changed');
    const track=api.plan({tool:'fintechattack',phase:'changed',tone:'neutral',staging},'tool-result');
    verify(track);
    assert.equal(staging.consequences.length,2);
    assert.equal(staging.consequences[0].icon,'person');
    assert.equal(staging.consequences[0].side,'left');
    assert.equal(staging.consequences[1].icon,'shield');
    assert.equal(staging.consequences[1].side,'right');
    assert.ok(!track.order.includes(4));
    assert.equal(api.details('fintechattack',{},current,{...prior,taskKey:'different'},'changed').consequences.length,0);
});

test('even a better verdict on a mixed trade-off gets no growth chart, stamp or approving face', () => {
    const activity={tool:'national-rails',phase:'improved',tone:'positive',comparison:{tradeoff:true}};
    try {
        for(const mode of ['quiet','professional','balanced','playful']){
            window.AmrLife.mode=mode;
            const plan=api.plan(activity,'tool-result');
            assert.ok(!plan.order.includes(4));
            assert.ok(!plan.beats.some(b=>b && (b.action==='stamp'||b.icon==='star'||b.icon==='chart' && b.action==='grow')));
            for(const tool of api.tools) {
                const changed=api.plan({tool,tone:'positive',phase:'changed'},'tool-result');
                assert.ok(!changed.order.includes(4),tool);
                assert.ok(!changed.beats.some(b=>b?.icon==='chart' && b.action==='grow'),tool);
                const concern=api.plan({tool,tone:'caution',phase:'first'},'tool-result');
                assert.ok(!concern.order.includes(5) && !concern.order.includes(4),tool);
                assert.ok(!concern.beats.some(b=>b?.icon==='check'||b?.action==='stamp'),tool);
            }
        }
    } finally { window.AmrLife.mode='balanced'; }
});
test('an empty glossary lookup only searches, and signed investment comparisons cross zero', () => {
    const lookup=n=>api.details('glossary',{},{kind:'lookup',metric:{label:'Matching entries',value:n,unit:''}});
    assert.ok(lookup(0).scene.every(step=>step.beat.icon==='search'));
    assert.ok(lookup(3).scene.some(step=>step.beat.icon==='book' && step.beat.count===3));
    const returns=api.details('roi',{},snapshot('roi',10),snapshot('roi',-27),'improved');
    assert.ok(returns.beforeLevel < .5 && returns.level > .5);
});

test('the live result stream stages only user actions and never serializes visual cues', () => {
    let clock = 50000, next = 1, covered = false;
    const handlers = {}, pending = new Map(), signals = [];
    const app = {currentTab:'mysteryshop',viewMode:'tools'};
    const model = {journeyName:'private name',own:{clicks:6},rival:{clicks:2}};
    const panel = {
        closest: selector => selector.includes('currentTab') ? panel : null,
        querySelector:()=>null, querySelectorAll:()=>[], getClientRects:()=>[{}]
    };
    const shell={_x_dataStack:[app]};
    const document={hidden:false,addEventListener:(key,handler)=>{handlers[key]=handler;},
        querySelector:key=>key==='.app-shell'?shell:covered && key==='dialog[open]'?{}:null};
    let saved, personal=true;
    const Alpine={$data:node=>node===shell ? app : model, effect: fn=>fn()};
    const win={Alpine,dispatchEvent(){},addEventListener(){},
        RunReview:{decision:()=>({personal,example:!personal}),display(){}},
        AmrResultMemory:{get:()=>saved,save(record){saved=record;return true;}}};
    const env={window:win,Alpine,document,CSS:{escape:v=>v},Event,Date:{now:()=>clock},
        queueMicrotask:fn=>fn(),setTimeout:fn=>{pending.set(++next,fn);return next;},
        clearTimeout:id=>pending.delete(id)};
    function flush(){ for (const [id,fn] of pending) {pending.delete(id);fn();} }
    for (const name of ['amr-outcomes-forge','amr-comparisons','amr-tool-choreography','amr-tool-activity']) load(name,env);
    const stream=win.AmrToolActivity;
    stream.subscribe((pose,activity)=>signals.push({pose,activity}));
    const field = {id:'shop-own-clicks',validity:{valid:true},closest:panel.closest,
        matches:selector=>selector.includes('textarea')};
    function type(inputType='insertText') {
        handlers.input({type:'input',target:field,inputType});
        return signals.at(-1).activity;
    }
    const start=type();
    assert.equal(start.phase,'start');
    assert.equal(type(),start);
    clock += 650;
    assert.equal(type('deleteContentBackward').phase,'edit');
    clock += 500;
    type();
    clock += 500;
    assert.equal(type().phase,'work');
    field.validity.valid=false;
    field.validity.valueMissing=true;
    type();flush();
    assert.equal(signals.at(-1).pose,null);
    field.validity.valueMissing=false;
    type();flush();
    assert.equal(signals.at(-1).activity.phase,'invalid');
    field.validity.valid=true;
    function run(clicks) {
        handlers.submit({target:panel});
        const ready=stream.resultFor(panel);
        model.own.clicks=clicks;
        model.result={ownScore:clicks, rivalScore:2, delta:clicks-2, ratio:clicks / 2,driver:'More clicks'};
        ready();flush();
        return signals.at(-1).activity;
    }
    assert.equal(run(6).phase,'first');
    personal=false;
    assert.equal(run(8).phase,'preview');
    assert.equal(saved.snapshot.metric.value,3);
    personal=true;
    const improved=run(4);
    assert.equal(improved.phase,'improved');
    assert.equal(improved.tone,'caution');
    assert.ok(improved.staging.scene.length>0);
    assert.ok(!JSON.stringify(improved.staging).includes('private'));
    assert.ok(!Object.hasOwn(saved,'staging'));
    assert.ok(!Object.hasOwn(stream.lastOutcome(),'staging'));
    assert.equal(stream.lastOutcome().phase,'improved');
    assert.equal(run(4).phase,'same');
    assert.equal(signals.at(-1).pose,null);
    assert.equal(run(6).phase,'worse');
    const received=signals.length;
    covered=true;
    run(4);
    assert.equal(saved.snapshot.metric.value,2);
    assert.equal(stream.lastOutcome().phase,'improved');
    assert.equal(signals.length,received);
    covered=false;
    stream.subscribe(()=>assert.fail('A completed result from behind a dialog cannot replay on close'));
});

test('without the director, each tool holds its own prop without a loop or implied verdict',()=>{
    const w={};
    const env={window:w,URL,document:{baseURI:'https://example.test/',addEventListener(){}},
        matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver:class{}};
    runInNewContext(readFileSync(join(__dirname,'../js/mascot/amr-props.js'),'utf8'),env);
    const source=readFileSync(join(__dirname,'../js/mascot/amr-art.js'),'utf8');
    runInNewContext(source.replace('window.AmrArt = {','window.track=propTrack;window.clips=clips;window.AmrArt = {'),env);
    for(const kind of ['tool-input','tool-result']) {
        const fallback=w.clips.get(kind);
        // Without a tool to show he reads along, or looks at what came out.
        assert.equal(fallback.loop,kind==='tool-input'?0:-1);
        assert.match(fallback.cells[0].file,/^motion\/(watch-typing|good-result)$/);
        for(const tool of api.tools)for(const tone of ['positive','neutral','caution']) {
            const track=w.track(tool,kind,tone,{tool,tone});
            assert.equal(track.loop,-1);
            assert.equal(track.cells.length,1);
            assert.equal(track.cells[track.still].frame,'prop-'+tool+'-touch');
        }
    }
});
