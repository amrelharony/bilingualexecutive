'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const marker=source('index.html').match(/:style="([^"]+)" title="Today"/)[1];
const position=component=>vm.runInNewContext(marker,{$data:component});

function sprint(){
    let model;
    const Alpine={
        data(name,create){if(name==='sprintHealthComponent')model=create()},
        store:()=>({trackToolUse(){},trackCalculation(){}})
    };
    vm.runInNewContext(source('js/components/sims/sprint-health.js'),{
        Alpine,document:{addEventListener:(_,init)=>init()}
    });
    return model;
}

test('Sprint Check keeps its submitted day, marker and prompt together until Update results',()=>{
    const model=sprint();
    assert.equal(position(model),'left: 0%');
    model.calculate();
    const report=model.generateStandupPrompt();
    assert.match(report,/Day 5\/10/);
    assert.match(report,/completion rate of 25% and the ideal 50% for day 5/);
    assert.notEqual(model.analysis.inputs,model.inputs);
    model.inputs.day=9;
    assert.equal(model.analysis.score,66);
    assert.equal(model.analysis.drift,-25);
    assert.equal(position(model),'left: 50%');
    assert.equal(model.generateStandupPrompt(),report);

    model.calculate();
    assert.equal(model.analysis.score,46);
    assert.equal(model.analysis.drift,-65);
    assert.equal(position(model),'left: 90%');
    assert.match(model.generateStandupPrompt(),/Day 9\/10/);
});

test('Restored numeric strings produce the same report and an invalid resubmission clears the snapshot',()=>{
    const model=sprint();
    Object.assign(model.inputs,{day:'5',mood:'8',blockers:'2'});
    model.calculate();
    Object.assign(model.inputs,{day:'',mood:10,blockers:0,completedPts:40});
    const prompt=model.generateStandupPrompt();
    assert.match(prompt,/Team Morale:\*\* 8\/10/);
    assert.match(prompt,/Blocker Status:\*\* CRITICAL STOP/);
    assert.equal(model.analysis.completionRate,25);
    model.calculate();
    assert.equal(model.analysis,null);
    assert.equal(position(model),'left: 0%');
    assert.equal(model.generateStandupPrompt(),'Run diagnostics first.');
});
