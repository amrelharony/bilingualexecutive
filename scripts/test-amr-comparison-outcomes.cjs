const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');

const source = file => readFileSync(join(__dirname, '..', file), 'utf8');
function fixture() {
    const factories = {}, stores = {gamification:{trackToolUse() {}, trackCalculation() {}, trackGameComplete() {}}};
    const Alpine = { $data: node => node.model, directive() {}, data(name, create) { factories[name] = create; }, store: name => stores[name] };
    const window = { Alpine };
    const env = { Alpine, window, setTimeout:run => run(), document:{addEventListener(type, run) { run(); }} };
    const load = file => runInNewContext(source(file), env, { filename:file });
    load('js/components/sims/decision-review.js');
    for (const script of ['amr-outcomes-radar','amr-outcomes-forge','amr-outcomes-sims','amr-comparisons']) load('js/mascot/'+script+'.js');
    function panel(model = {}) {
        return { model, querySelectorAll() { return this.final ? [{getClientRects:()=>[1]}] : []; }, querySelector() { return null; } };
    }
    return {window, stores, panel, read(id, node, origin) {
        return window.AmrComparisons.snapshot(id,node,origin,window.AmrOutcomeReaders[id](node,origin));
    }, factory(file,name) {
        load('js/components/'+file+'.js');
        const state = factories[name]();
        state.$nextTick = () => {};
        return panel(state);
    }, compare:window.AmrComparisons.compare};
}

test('every catalog tool can capture a committed receipt and suppress a duplicate', () => {
    const {window,panel,compare} = fixture();
    const app = source('js/app.js');
    const ids = ['radar','forge','sims','academy'].flatMap(group => {
        const catalog = new RegExp('^\\s*'+group+':\\s*\\[([\\s\\S]*?)^\\s*\\][,\\n\\r]','m').exec(app)[1];
        return Array.from(catalog.matchAll(/\{\s*id:\s*'([^']+)'/g), match => match[1]);
    });
    assert.equal(new Set(ids).size, 163);
    assert.equal(ids.filter(window.AmrComparisons.supportsTasks).length,81);
    assert.deepEqual(Object.keys(window.AmrOutcomeReaders).sort(), ids.sort());
    const node = panel(), receipt = {caption:'Completed',tone:'neutral'};
    for (const id of ids) {
        const a = window.AmrComparisons.snapshot(id,node,null,receipt);
        const b = window.AmrComparisons.snapshot(id,node,null,receipt);
        assert.ok(a?.taskKey && a.fingerprint && a.nextStep, id);
        assert.equal(compare(a,b)?.changed, false, id);
        assert.equal(window.AmrComparisons.snapshot(id,node,null,null), null, id);
    }
});

test('private interpolation is absent from new and legacy recommendations',()=>{
    const {window,panel}=fixture();
    const secret='Internal target 4321 and $87K per transaction';
    for (const id of ['shields','fintechplan','piicarry','reskill','nbc','storyboard','talent-radar','flywheel','regsim']) {
        const node=panel({result:{action:secret,rationale:secret}});
        const snapshot=window.AmrComparisons.snapshot(id,node,null,{caption:'25.06%',tone:'neutral'});
        assert.doesNotMatch(JSON.stringify(snapshot),/Internal target|4321|\$87K/);
        const old={snapshot:{...snapshot,nextStep:secret}};
        assert.equal(window.AmrComparisons.safeRecord(old).snapshot.nextStep,snapshot.nextStep);
    }
});

test('real document calculations retain their kind across save and reload and enable all four numeric checks',()=>{
    const {factory,read,window}=fixture();
    window.StorageHelpers={save(){},load:()=>[]};
    const model=(name,id)=>factory('forge/'+name,id+'Component');
    const canvas=model('data-product-canvas','dataProductCanvas');
    const lineage=model('lineage-builder','lineageBuilder');
    const pii=model('pii-cost-of-carry','piiCostOfCarry');
    const gate=model('lighthouse-gate','lighthouseGate');
    const charter=model('charter-builder','charterBuilder');
    const kit=model('bubble-kit','bubbleKit');
    function calc(tool,node) {
        node.model.calculate();
        const snapshot=read(tool,node);
        assert.ok(snapshot?.metric,tool);
        return {snapshot,savedAt:Date.now()};
    }
    const disk=new Map();
    function reload(a,b) {
        disk.clear();
        const load=()=>{
            const window=new EventTarget();
            window.localStorage={get length(){return disk.size;},key:i=>[...disk.keys()][i]};
            window.safeStorage={setJSON:(k,v)=>disk.set(k,JSON.stringify(v)),getJSON:k=>JSON.parse(disk.get(k)||'null')};
            for(const name of ['amr-result-memory','amr-coach']) runInNewContext(source('js/mascot/'+name+'.js'),{window,document:{querySelector:()=>null}});
            return window;
        };
        const first=load();
        for (const r of [a,b]) assert.ok(first.AmrResultMemory.save(r));
        const {AmrCoach:coach}=load();
        const link=coach.guidance({tool:a.snapshot.tool}).link;
        return link && coach.confirmComparison(link.evidence);
    }
    Object.assign(canvas.model.inputs,{productName:'Test',domainOwner:'Analytics',consumers:'Branch',
        schema:'a\nb\nc\nd\ne\nf\ng\nh',qualityChecks:'a;b;c;d'});
    const ready=calc('dpcanvas',canvas);
    assert.equal(ready.snapshot.kind,'document');
    assert.equal(ready.snapshot.metric.value,100);
    for (const n of lineage.model.inputs.nodes) Object.assign(n,{owner:'',qualityScore:1});
    const poor=calc('lineage',lineage);
    Object.assign(pii.model.portfolio,{piiRecordsM:100,retentionYears:15,encryptedPct:1,governedPct:1});
    const toxic=calc('piicarry',pii);
    for (const k of Object.keys(gate.model.checks)) gate.model.checks[k]=true;
    const approved=calc('goldilocks',gate);
    for (const g of kit.model.protections) for (const item of g.items) item.value='no';
    const weak=calc('bubblekit',kit);
    charter.model.charter.teamComposition.push('Executive Sponsor','QA Engineer');
    const signed=calc('charter',charter);
    assert.equal(signed.snapshot.kind,'document');
    charter.model.charter.teamComposition=[];
    const incomplete=calc('charter',charter);
    for(const [a,b] of [[ready,poor],[ready,toxic],[approved,incomplete],[signed,weak]]) {
        assert.ok(reload(a,b)?.mixed,JSON.stringify([a,b]));
        assert.equal(reload(a,{...b,preview:true}),null);
    }
    canvas.model.inputs.qualityChecks='';
    const draft=calc('dpcanvas',canvas);
    for(const [a,b] of [[draft,poor],[draft,toxic],[approved,signed],[incomplete,weak]]) assert.equal(reload(a,b),null);
});

test('Mystery Shop compares the same named journey and banks, using actual friction and advice', () => {
    const {factory,read,compare} = fixture();
    const node = factory('forge/mystery-shop','mysteryShopComponent');
    const model = node.model;
    model.journeyName = 'Private card application';
    model.own.name = 'Private bank';
    model.rival.name = 'Private competitor';
    model.rival.clicks = 2;
    const run = clicks => { model.own.clicks = clicks; model.calculate(); return read('mysteryshop',node); };
    const four = run(8), two = run(4);
    assert.equal(compare(four,two).cue,'Friction 4× → 2×');
    assert.match(compare(four,two).summary,/2× the friction/);
    assert.equal(two.tone,'caution');
    const parity = run(2);
    assert.notEqual(parity.nextStep,four.nextStep);
    assert.equal(parity.nextStep,model.result.action);
    assert.equal(compare(parity,run(2)).changed,false);
    assert.doesNotMatch(JSON.stringify(two),/private/i);
    model.journeyName = 'Private second journey';
    assert.equal(compare(two,run(4)),null);
    model.journeyName = 'Private card application';
    model.rival.name = 'Another competitor';
    assert.equal(compare(two,run(4)),null);
    model.rival.clicks = 0;
    assert.equal(run(4),null);
});

test('an updated compiled contract with the same number of fields changes its document fingerprint only', () => {
    const {panel,read,compare} = fixture();
    const contract = panel({contract:{productName:'Private payments'},result:{summary:{fieldCount:2},fields:['private_a','private_b'],generatedAt:'first'}});
    const first = read('datacontract',contract);
    contract.model.result = {generatedAt:'next', fields:['private_a','private_b'],summary:{fieldCount:2}};
    assert.equal(compare(first,read('datacontract',contract)).changed,false);
    contract.model.result.fields[1] = 'private_c';
    const second = read('datacontract',contract);
    const change = compare(first,second);
    assert.match(change.summary,/document changed.*Contract fields stayed at 2/i);
    assert.doesNotMatch(JSON.stringify([first,second,change]),/private/i);
    contract.model.contract.productName = 'Other product';
    assert.equal(compare(first,read('datacontract',contract)),null);
});

test('the real contract compiler recognizes changed artifacts with an unchanged field total', () => {
    const {factory,read,compare} = fixture();
    const node = factory('forge/data-contract-compiler','dataContractCompilerComponent');
    node.model.compile();
    const first = read('datacontract',node);
    node.model.compile();
    assert.equal(compare(first,read('datacontract',node)).changed,false);
    node.model.fields[1].name = 'private_changed_column';
    node.model.compile();
    const second = read('datacontract',node);
    assert.equal(second.metric.value,first.metric.value);
    assert.match(compare(first,second).summary,/document changed/i);
    assert.doesNotMatch(JSON.stringify(second),/private_changed_column/);
});

test('lower risk keeps the reported verdict, and equal primary metrics retain changes in the breakdown', () => {
    const {panel,read,compare} = fixture();
    const node = panel({result:{verdict:'FALLING BEHIND',verdictColor:'text-orange-400',experienceGapIndex:6,criticalCount:3}});
    const six = read('expgap',node);
    Object.assign(node.model.result,{verdict:'CATCHING UP',verdictColor:'text-yellow-400',experienceGapIndex:3});
    const three = read('expgap',node);
    assert.equal(three.metric.label,'Gap index');
    assert.equal(three.tone,'caution');
    assert.match(compare(six,three).summary,/fell from 6 to 3.*CATCHING UP/);
    node.model.result.criticalCount = 2;
    assert.match(compare(three,read('expgap',node)).summary,/report details changed.*stayed at 3/i);
});

test('measurements retain denominators and a zero-investment ROI never becomes zero percent', () => {
    const {panel,read,compare} = fixture();
    const node = panel({result:{healthLabel:'ON TRACK',totalSlosMet:3,totalSlos:4}});
    const four = read('dataslo',node);
    node.model.result.totalSlos = 5;
    const five = read('dataslo',node);
    assert.equal(five.metric.unit,'/5');
    assert.match(compare(four,five).summary,/3\/4.*3\/5/);
    const roi = panel({inputs:{name:'project'},results:{verdict:'NO UP-FRONT INVESTMENT',roiPercent:null}});
    assert.equal(read('roi',roi).metric,null);
});

test('search queries, open definitions, and reporting periods have separate identities', () => {
    const {panel,read,compare,stores,window} = fixture();
    const rows = [{term:'One',ref:'Ch. 1'},{term:'Two',ref:'Ch. 2'}];
    const node = panel({glossarySearch:'First private search', filteredGlossary:rows});
    const first = read('glossary',node);
    node.model.glossarySearch = 'Second private search';
    assert.equal(compare(first,read('glossary',node)),null);
    node.model.glossarySearch = ' First private search ';
    node.model.filteredGlossary = [{term:'Three'},{term:'Four'}];
    assert.match(compare(first,read('glossary',node)).summary,/matching entries changed/i);
    node.model.filteredGlossary = rows;
    const origin = index => ({closest:()=>({open:true,model:{term:rows[index]}})});
    assert.equal(compare(read('glossary',node,origin(0)),read('glossary',node,origin(1))),null);
    stores.visitorStats = {dailyTrend:[{day:'2026-12-08',visitors:5,tool_uses:6},{day:'2026-12-09',visitors:5,tool_uses:6}]};
    const day = {model:{selectedDay:0},querySelector:()=>({getAttribute:()=> 'selectedDay'})};
    const stats = () => window.AmrComparisons.snapshot('stats',node,{closest:()=>day},{caption:'5 visitors · 6 tool uses',tone:'neutral'});
    const d1 = stats();
    day.model.selectedDay = 1;
    assert.equal(compare(d1,stats()),null);
});

test('dictionary, glossary and board guidance responds to empty results and available controls', () => {
    const {panel,read,window} = fixture();
    assert.equal(window.AmrComparisons.isLookup('translator'), true);
    assert.equal(window.AmrComparisons.isLookup('glossary'), true);
    assert.equal(window.AmrComparisons.isLookup('dataswamp'), false);
    const translator = panel({translatorView:'dict',searchQuery:'private unmatched text',filteredDictionary:[]});
    assert.match(read('translator',translator).nextStep,/shorter banking or engineering term.*Clear search/);
    translator.model.filteredBoard = [{tech:'Cloud OPEX'}];
    assert.match(read('translator',translator).nextStep,/Choose Board reporting/);
    translator.model.filteredDictionary = [{banker:'Board Pack',tech:'Dashboard'}];
    assert.match(read('translator',translator).nextStep,/Copy translation/);
    Object.assign(translator.model,{translatorView:'reporting',boardSearch:'private unmatched text',boardFilter:'strategy',filteredBoard:[]});
    assert.match(read('translator',translator).nextStep,/All discussions.*Show all pairings/);
    translator.model.boardFilter = 'all';
    assert.match(read('translator',translator).nextStep,/shorter search term/);
    translator.model.filteredBoard = [{tech:'Delivery',metric:'Time to release'}];
    assert.match(read('translator',translator).nextStep,/Metrics behind this example/);
    const glossary = panel({glossarySearch:'private unmatched text',filteredGlossary:[]});
    assert.match(read('glossary',glossary).nextStep,/shorter term or a chapter number.*Clear search/);
    glossary.model.filteredGlossary.push({term:'MVP',ref:'Chapter 7'});
    assert.match(read('glossary',glossary).nextStep,/Copy definition/);
    const board = panel({agenda:[]});
    assert.match(read('board',board).nextStep,/Add question to agenda/);
    board.model.agenda.push('Question');
    assert.match(read('board',board).nextStep,/Copy agenda/);
});

test('library distinguishes no matches, remaining-items filters and completed books or technology shelves', () => {
    const {factory,read,compare} = fixture();
    const node = factory('shared/library-manager','libraryManagerComponent'), state = node.model;
    assert.match(read('library',node).nextStep,/Mark as read/);
    state.libraryQuery = 'private unmatched text';
    assert.match(read('library',node).nextStep,/broader search.*Show all items/);
    state.showRemaining = true;
    const filtered = read('library',node);
    assert.match(filtered.nextStep,/include completed resources/);
    assert.doesNotMatch(filtered.nextStep,/every book|private/i);
    state.readBooks = state.books.map(book => book.id);
    const allRead = read('library',node);
    assert.match(allRead.nextStep,/every book as read.*Show all items/);
    assert.match(compare(filtered,allRead).summary,/completion status changed.*0 books/i);
    state.view = 'stack';
    state.libraryQuery = '';
    assert.match(read('library',node).nextStep,/Mark as familiar/);
    state.knownTools = state.techStack.map(tool => tool.id);
    assert.match(read('library',node).nextStep,/every tool as familiar.*Show all items/);
    state.showRemaining = false;
    assert.match(read('library',node).nextStep,/every tool as familiar.*Revisit a resource here/);
});

test('risk simulation separates per-round moves from the ending, and reads metrics even under the same verdict', () => {
    const {factory,read,compare,window} = fixture();
    const node = factory('sims/risk-sim','riskSimComponent');
    window.BookSimDecision.latestFor = ()=> 'Trust 35 → 45';
    const move = read('risksim',node);
    node.model.round++;
    assert.equal(compare(move,read('risksim',node)),null);
    node.final = true;
    node.model.endGame();
    const approved = read('risksim',node);
    assert.equal(compare(move,approved),null);
    node.model.metrics.trust = 75;
    node.model.endGame();
    assert.match(compare(approved,read('risksim',node)).summary,/trust rose from 50% to 75%/i);
    node.model.metrics.velocity = 5;
    node.model.endGame();
    const delayed = read('risksim',node);
    assert.notEqual(approved.nextStep,delayed.nextStep);
    assert.match(compare(approved,delayed).summary,/trust rose.*speed fell.*DELAYED/i);
});

test('branching simulation endings include real measured trade-offs and isolate scenarios and originating decisions', () => {
    const {factory,read,compare,window} = fixture();
    const dojo = factory('radar/negotiation-dojo','negotiationDojoComponent');
    dojo.model.start(0);
    dojo.final = true;
    dojo.model.finishGame('win','Confirmed.');
    const first = read('roleplay',dojo);
    dojo.model.metrics.trust += 5;
    assert.match(compare(first,read('roleplay',dojo)).summary,/Trust rose/);
    dojo.model.currentScenario = {id:'different'};
    assert.equal(compare(first,read('roleplay',dojo)),null);
    const game = factory('radar/war-games','warGamesComponent');
    game.model.start(0);
    game.final = true;
    game.model.finishGame('victory','Confirmed.');
    const win = read('whatif',game);
    game.model.metrics.capital = 0;
    game.model.finishGame('bankruptcy','Funds exhausted.');
    const loss = read('whatif',game);
    assert.match(compare(win,loss).summary,/fell.*bankruptcy/i);
    game.final = false;
    window.BookSimDecision.latestFor = ()=> 'Capital 100 → 0';
    window.BookSimDecision.stageFor = ()=> ['before the fork',game.model.currentScenario.id];
    game.getAttribute = () => 'currentNode';
    window.Alpine.evaluate = (panel, field) => panel.model[field];
    const move = read('whatif',game);
    game.model.currentNode = 'different-next-node';
    assert.equal(read('whatif',game).taskKey,move.taskKey);
    assert.notEqual(window.AmrComparisons.taskKeyFor('whatif',game),move.taskKey);
    game.model.currentNode = 'before the fork';
    assert.equal(window.AmrComparisons.taskKeyFor('whatif',game),move.taskKey);
    window.BookSimDecision.stageFor = ()=> 'another question';
    assert.equal(compare(move,read('whatif',game)),null);
});

test('device memory isolates team audits from personal and other team assessments', () => {
    const {window,panel}=fixture();
    const model={selectedIndustry:'Banking',selectedTitle:'Product',teamManager:{activeTeam:null}};
    const node=panel(model), identity=()=>window.AmrComparisons.taskKeyFor('assessment',node);
    const personal=identity();
    model.teamManager.activeTeam={id:'private-team-one'};
    const first=identity();
    model.teamManager.activeTeam={id:'private-team-two'};
    assert.notEqual(first,personal);
    assert.notEqual(first,identity());
    assert.doesNotMatch(first,/private/);
});

test('Bingo compares marks on one board and Conway compares links on the same team roster', () => {
    const {panel,read,compare,window} = fixture();
    window.BookSimDecision.latestFor = ()=> 'Tracked measures updated.';
    const board = panel({board:[{text:'A',selected:false},{text:'B',selected:false}],metrics:{score:0,toxicity:0}});
    const one = read('bingo',board);
    board.model.board[0].selected = true;
    board.model.metrics.score = 10;
    assert.match(compare(one,read('bingo',board)).summary,/Culture score rose/i);
    board.model.board.reverse();
    assert.equal(compare(one,read('bingo',board)),null);
    const team = panel({teams:[{id:1,name:'Private A',type:'squad'},{id:2,name:'Private B',type:'platform'}],
        dependencies:[],metrics:{couplingScore:0,velocity:100}});
    const before = read('conway',team);
    team.model.dependencies.push({from:1,to:2});
    team.model.metrics.couplingScore = 20;
    const linked = read('conway',team);
    assert.match(compare(before,linked).summary,/Coupling rose from 0 to 20/);
    assert.doesNotMatch(JSON.stringify(linked),/Private/);
    team.model.teams[0].name = 'Different team';
    assert.equal(compare(before,read('conway',team)),null);
    assert.equal(compare(one,linked),null);
});

test('authored prescriptions follow the reported diagnosis and never echo user documents', () => {
    const {panel,read} = fixture();
    const node = panel({analysis:{weather:'Hurricane',score:15,color:'text-red-400',prescription:'Descope the backlog today.'},input:'Private user text'});
    assert.equal(read('sprintcheck',node).nextStep,'Descope the backlog today.');
    Object.assign(node.model.analysis,{weather:'Clear',score:90,prescription:'Protect the team from interference.'});
    assert.equal(read('sprintcheck',node).nextStep,'Protect the team from interference.');
    const sb = panel({result:{verdict:'REWORK',authenticity:45,action:'Fix the worst broken frame this sprint: Private user text.'}});
    assert.doesNotMatch(JSON.stringify(read('storyboard',sb)),/Private user text/);
    const wheel = panel({result:{verdict:'WEAK',momentum:20,weakestLink:{strength:1,fromName:'Private source team',toName:'Private receiving team',
        recommendations:['Audit the handoff from Private source team to Private receiving team for friction points.']}}});
    const snapshot = read('flywheel',wheel);
    assert.match(snapshot.nextStep,/lowest-rated handoff/);
    assert.doesNotMatch(snapshot.nextStep,/1\/5/);
    assert.doesNotMatch(JSON.stringify(snapshot),/Private/i);
});

test('Swamp cost changes are compared even when the score stays flat', () => {
    const {window, panel, compare} = fixture();
    function run(teamSize) {
        const data = { teamSize, hoursWasted:8, hourlyRate:75, annualDataTax:teamSize*8*75*52, swampIndex:2.06 };
        return window.AmrComparisons.snapshot('dataswamp',panel({result:data}),null,{caption:'Data swamp · 2.06/5',tone:'warning'});
    }
    const first=run(150), second=run(200);
    const result=compare(first,second);
    assert.match(result.summary,/\+\$1\.56M \(33\.3%\)/);
    assert.match(result.summary,/150 → 200/);
    assert.match(result.summary,/unchanged at 2\.06\/5/);
    assert.match(compare({...first,measures:[]},second).summary,/unavailable/);
    assert.equal(compare(first,first).changed,false);
    assert.equal(compare(first,{...second,taskKey:'other'}),null);
});
