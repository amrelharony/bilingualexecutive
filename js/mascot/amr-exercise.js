/* Only the user's prior choices travel. Rebuild progress from local scenarios
   in a detached object. Neither preview nor resume calls start/end, stores a
   result, awards points, or executes a method named by the sender. */
(() => {
    'use strict';
    const wizard=['project','who','pain','value'];
    const index=(v,max)=>Number.isInteger(v)&&v>=0&&v<max;
    const answer=v=>typeof v==='string'&&v.length<=524288&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
    function valid(tool,data) {
        if(!data || !Array.isArray(data.choices))return false;
        const {choices,step}=data;
        if(tool==='kpi')return choices.length===4 && index(step-1,4) && Number.isInteger(step) &&
            choices.every(answer) && choices.slice(0,step-1).every(Boolean);
        if(tool==='bionicbank')return step===0 && choices.length===8 && choices.every(v=>index(v,101));
        if(tool!=='omar2015' && tool!=='gemba')return false;
        return choices.length<=10 && index(step,11) &&
            (choices.length===step || choices.length===step+1) && choices.every(v=>index(v,10));
    }
    function capture(tool,a) {
        if(!a)return;
        if(tool==='kpi')return {step:Math.min(4,a.step),choices:wizard.map(k=>a.form[k])};
        if(!a.active||a.gameOver)return;
        if(tool==='bionicbank')return {step:0,choices:a.processes.map(p=>p.aiPercent)};
        if(tool==='gemba')return {step:a.round,choices:a.history.map((h,i)=>
            h.wasBonus?3:a.departments[i].questions.findIndex(q=>q.text===h.question))};
        if(tool==='omar2015')return {step:a.history.length-Number(!!a.feedback),choices:a.history.map((h,i)=>
            a.events[i].choices.findIndex(c=>c.label===h.choiceLabel))};
    }
    function rebuild(tool,a,data) {
        if(!valid(tool,data)||!a)return;
        const {choices,step}=data;
        const patch={active:true,gameOver:false,history:[],outcome:null};
        const endGame=()=>{throw Error('Finished exercises cannot be resumed');};
        if(tool==='kpi') {
            if(a.loading)return;
            const labels=['Output','Customer','Friction','Value'];
            return {patch:{step,form:Object.fromEntries(wizard.map((k,i)=>[k,choices[i]])),generatedPrompt:''},
                summary:'Step '+step+' of 4',details:choices.map((v,i)=>labels[i]+' · '+(v||'Empty'))};
        }
        if(tool==='bionicbank') {
            if(choices.length!==a.processes.length || choices.some((v,i)=>v>a.processes[i].maxAi))return;
            const processes=a.processes.map((p,i)=>({...p,aiPercent:choices[i]}));
            const trial={processes,getProcessMetrics:a.getProcessMetrics};
            a.calculateMetrics.call(trial);
            return {patch:{...patch,round:0,processes,metrics:trial.metrics},summary:'Eight automation settings',
                details:processes.map(p=>p.name+' · '+p.aiPercent+'%')};
        }
        if(tool==='gemba') {
            if(step>=a.departments.length)return;
            const trial={...patch,departments:a.departments,round:0,metrics:{insight:0,trust:50,compoundInsight:0},visitOrder:[],endGame};
            a.loadRound.call(trial);
            for(const [i,v] of choices.entries()) {
                const q=v===3?trial.bonusQuestion:trial.currentDept.questions[v];
                if(!q)return;
                a.processQuestion.call(trial,q);
                if(i<step){trial.round++;a.loadRound.call(trial);}
            }
            const {departments,endGame:unused,...progress}=trial;
            return {patch:progress,summary:'Department '+(step+1)+' of '+departments.length,
                details:trial.history.map(h=>h.dept+' · '+h.question)};
        }
        if(step>=a.events.length)return;
        const trial={...patch,day:0,feedback:null,maxDays:a.maxDays,events:a.events,currentEvent:a.events[0],endGame,focusStep(){},saveVisit(){},
            state:{applicationStage:'NotStarted',stress:30,discountIntactPct:100,documentsReady:false,
                paperBacklog:0,riskAnalystAvailable:false,attemptsLeft:6}};
        for(const [i,v] of choices.entries()){
            const c=trial.currentEvent.choices[v];
            if(!c)return;
            a.applyChoice.call(trial,c);
            if(i<step)a.nextDecision.call(trial);
        }
        const {events,maxDays,endGame:unused,focusStep,saveVisit,...progress}=trial;
        return {patch:progress,summary:'Decision '+(step+1)+' of '+events.length,
            details:trial.history.map(h=>h.choiceLabel)};
    }
    function preview(tool,a,data) {
        try{return rebuild(tool,a,data);}catch{return;}
    }
    function snapshot(tool,a) {
        if(!['kpi','bionicbank','gemba','omar2015'].includes(tool))return;
        try {
            const data=capture(tool,a);
            const result=preview(tool,a,data);
            if(result)return {data,summary:result.summary,details:result.details};
        }catch{/* A different version of an exercise can still send editable fields. */}
    }
    const builtIn={ids:['kpi','bionicbank','gemba','omar2015'],snapshot,preview,valid};
    const forms=typeof document==='undefined'?require('./amr-tool-checkpoints.js'):window.AmrToolCheckpoints;
    const simulations=typeof document==='undefined'?require('./amr-sim-checkpoints.js'):window.AmrSimCheckpoints;
    const byId=new Map();
    for(const group of [builtIn,forms,simulations]){
        for(const id of group?.ids||[])byId.set(id,group);
    }
    const api={
        ids:[...byId.keys()],
        context(tool,panel){
            if(!panel||!byId.has(tool))return;
            if(panel.hasAttribute('x-data')&&!panel._x_dataStack?.length)return;
            return byId.get(tool)===forms?Alpine.$data(panel):panel._x_dataStack?.[0];
        },
        snapshot:(tool,...args)=>byId.get(tool)?.snapshot(tool,...args),
        preview:(tool,...args)=>byId.get(tool)?.preview(tool,...args),
        valid:(tool,data)=>byId.get(tool)?.valid(tool,data)??false,
        same(tool,before,after){
            const compare=byId.get(tool)?.same;
            return compare?compare(tool,before,after):JSON.stringify(before)===JSON.stringify(after);
        },
        apply(a,copy,panel){
            Object.assign(a,copy.patch);
            copy.afterApply?.(a,panel);
        }
    };
    if(typeof document==='undefined')module.exports=api;
    else window.AmrExercise=api;
})();
