import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

function model(name,expose='') {
  const src=readFileSync(new URL('../human-ai/'+name+'.js',import.meta.url),'utf8')
  return import('data:text/javascript;base64,'+Buffer.from(src+'\n'+expose).toString('base64'))
}
const {worksheets,worksheetScenario}=await model('tools','export { worksheets,worksheetScenario }')
const {createToolMentor}=await model('amr-tools')
const {labMemory,fieldPrompt,labScenario}=await model('labs','export { labMemory,fieldPrompt,labScenario }')
const {radar}=await model('radar')
const {forge}=await model('forge')

function scenario(n,edits={}) {
  const tool=worksheets[n-1]
  const fields=tool.sections.flatMap(g=>g.rows.flat())
  const blank=Object.fromEntries(fields.map(f=>[f.id,f.options ? Object.keys(f.options)[0]
    : f.type==='checkbox' ? false : f.type==='number' ? 0 : '']))
  const data={...blank,...tool.sample,...edits}
  const mentor=createToolMentor(n,tool)
  const report=tool.evaluate(data)
  return {report,answer:mentor('edit',data,report),blank:mentor('ready',blank,tool.evaluate(blank))}
}

test('Empty worksheets invite a first step. All 13 examples are clearly marked.',()=>{
  for(let i=1;i<=13;i++) {
    const {blank,answer}=scenario(i)
    assert.equal(blank.hasResult,false)
    assert.match(blank.next,/Load example/)
    assert.match(blank.explanation,/start with/)
    assert.equal(blank.pose,'read')
    assert.match(answer.explanation,/^Example/)
    assert.equal(answer.hasResult,true)
  }
})

test('Specialist and total shortages yield a feasible combination of deferrals',()=>{
  const {report,answer}=scenario(8,{specialist:95})
  assert.match(answer.explanation,/5 minutes short.*overall shortfall is 30 minutes/)
  assert.match(report.next[0],/defer 1 ambiguous case and 1 known case/)
  assert.equal(scenario(8,{specialist:95,hard:3,simple:7}).report.title,'5 min spare')
  assert.match(scenario(8,{repeats:13}).answer.next,/return visits need 15 minutes more/)
  assert.match(scenario(8,{repeats:6}).answer.next,/1 ambiguous case and 7 known cases/)
})

test('Chapter 12 and both pricing mini apps agree on positive and negative half cents',()=>{
  const amounts={rate:0.3, windows:1, tech:0, setup:0, prepA:1,prepB:0,
    reviewA:0,reviewB:0,followA:0,followB:0,monitorA:0,monitorB:0,recoverA:0,recoverB:0}
  const {report}=scenario(12,amounts)
  assert.equal(report.title,'$0.01 advantage')
  assert.equal(scenario(12,{...amounts,prepA:0,prepB:1}).report.title,'$0.01 disadvantage')
  const edits={rate:0.3,cases:1,minutes:1,extra:2,recurring:0,setup:0,windows:1}
  for(const app of [radar[4],forge[4]]) {
    const [base,stress]=app.evaluate({...app.sample,...edits}).metrics
    assert.match(base.value,/0\.01$/)
    assert.match(stress.value,/-.*0\.01$/)
  }
})

test('All Radar and Forge controls have prompts and numeric ranges match their schemas',()=>{
  for (const app of [...radar,...forge]) for(const group of app.groups) for(const f of group.fields) {
    const message=fieldPrompt(f,group)
    assert.ok(message.includes(f.label))
    assert.doesNotMatch(message,/NaN|undefined|Infinity/)
    if(f.type==='number') {
      assert.ok(message.includes(f.min.toLocaleString('en-US')))
      assert.ok(message.includes(f.max.toLocaleString('en-US')))
    }
  }
})

test('All ten mini apps compare real outcomes across visits, isolate examples and discard personal details',t=>{
  const store=new Map()
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
  }})
  t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):delete globalThis.localStorage)
  const changes={
    radar:[{rate:600},{arrivals:66},{critical:1},{notice:37},{rate:84}],
    forge:[{stop:'failed'},{arrivals:52},{critical:3},{transition:84},{other:30}]
  }
  for (const [view,apps] of Object.entries({radar,forge})) for(const [i,app] of apps.entries()) {
    const fields=app.groups.flatMap(g=>g.fields)
    const personal=Object.fromEntries(fields.filter(f=>['text','textarea'].includes(f.type)).map(f=>[f.id,'PRIVATE '+f.id]))
    const first=app.evaluate({...app.sample,...personal})
    const next=app.evaluate({...app.sample,...personal,...changes[view][i]})
    const session=labMemory(view,app)
    const before=store.size
    assert.equal(session.record(first,true),'')
    assert.equal(store.size,before)
    assert.equal(session.record(first,false),'')
    assert.equal(store.size,before+1)
    const change=labMemory(view,app).record(next,false)
    assert.match(change,/changed from/,view+' '+app.id)
    assert.doesNotMatch(change,/PRIVATE|undefined|NaN/)
    assert.equal(labMemory(view,app).record(next,false),change)
    assert.equal(labMemory(view,app).record(first,true),'')
    assert.equal(labMemory(view,app).record(next,false),change)
  }
  assert.equal(store.size,10)
  for(const value of store.values()) {
    const {last,previous}=JSON.parse(value)
    assert.ok(last.every(Number.isFinite)&&previous.every(Number.isFinite))
  }
  for(const [view,apps] of Object.entries({radar,forge})) for(const app of apps) labMemory(view,app).clear()
  assert.equal(store.size,0)
})

test('Impossible mini app totals never replace a usable outcome',()=>{
  const bad = (app,edits)=>app.evaluate({...app.sample,...edits})
  assert.ok(!bad(radar[1],{lost:9999}).comparison)
  assert.ok(!bad(radar[2],{critical:50}).comparison)
  assert.ok(!bad(forge[2],{critical:50}).comparison)
  assert.ok(!bad(forge[3],{start:'275760-09-13'}).comparison)
})

test('All 23 what-if replies re-evaluate exactly one change, leave state untouched and exclude private details',()=>{
  function check(app,fields,values,preview) {
    const data=Object.freeze({...values,...Object.fromEntries(fields.filter(f=>['text','textarea'].includes(f.type)).map(f=>[f.id,'PRIVATE']))})
    const evaluate=app.evaluate
    const result=Object.freeze(evaluate(data))
    const original=JSON.stringify(result)
    let calls=0
    app.evaluate=trial=>{
      calls++
      assert.notEqual(data,trial)
      const changed=fields.filter(f=>trial[f.id]!==data[f.id])
      assert.equal(changed.length,1,app.name)
      const field=changed[0]
      if (field.type==='number') {
        assert.ok(trial[field.id]>=(field.min??0))
        assert.ok(trial[field.id]<=(field.max??1000000))
      }
      if (field.options) assert.ok(Object.hasOwn(field.options,trial[field.id]))
      return evaluate(Object.freeze(trial))
    }
    try {
      const answer=preview(data,result)
      assert.match(answer,/^What if /,app.name)
      assert.doesNotMatch(answer,/PRIVATE|2027-03-01|2027-01-04|NaN|undefined|Infinity/)
      assert.equal(calls,1)
      assert.equal(JSON.stringify(result),original)
    } finally { app.evaluate=evaluate }
  }
  for (const [i,app] of worksheets.entries()) {
    const fields=app.sections.flatMap(g=>g.rows.flat())
    const blank=Object.fromEntries(fields.map(f=>[f.id,f.options?Object.keys(f.options)[0]:f.type==='number'?0:f.type==='checkbox'?false:'']))
    assert.equal(worksheetScenario(i+1,blank,app.evaluate(blank)),'')
    check(app,fields,{...blank,...app.sample},(s,r)=>worksheetScenario(i+1,s,r))
  }
  for(const [view,apps] of Object.entries({radar,forge})) for (const app of apps) {
    const fields=app.groups.flatMap(g=>g.fields)
    check(app,fields,app.sample,(s,r)=>labScenario(view,app,s,r))
  }
})

test('What-if guidance respects true results, boundary values and infeasible input',()=>{
  const calculator=worksheets[11]
  assert.match(worksheetScenario(12,calculator.sample,calculator.evaluate(calculator.sample)),/\$300\.00 to \$180\.00/)
  const invalid={...calculator.sample,windows:0}
  assert.equal(worksheetScenario(12,invalid,calculator.evaluate(invalid)),'')
  assert.equal(worksheetScenario(12,invalid,{summary:{invalid:'windows'}}),'')
  for (const [view,apps] of Object.entries({radar,forge})) for (const app of apps) {
    const missing=labScenario(view,app,null,null)
    assert.equal(missing,'')
    for(const bound of ['min','max']) {
      const fields=app.groups.flatMap(g=>g.fields)
      const state={...app.sample,...Object.fromEntries(fields.filter(f=>f.type==='number').map(f=>[f.id,f[bound]]))}
      const outcome=app.evaluate(state)
      const sentence=labScenario(view,app,state,outcome)
      if(!outcome.comparison) assert.equal(sentence,'')
      else assert.match(sentence,/^What if /)
      assert.doesNotMatch(sentence,/NaN|Infinity|undefined/)
    }
  }
})
