/* Meridian Trust, a local game inspired by Chapter 9. Only an explicit
   confirmation changes the bank. Private receipts stay in the tool store. */
(() => {
    'use strict';
    const M=window.AmrBankModel;
    if (!M || window.AmrBank) return;
    const key='amr-meridian-v1', store=window.safeStorage;
    const tabs=[
        ['bank','Bank','landmark'], ['lab','Plan','sliders'], ['board','Board','users'],
        ['history','Results','chart-line'], ['career','Career','award']
    ];
    const seats=['Strategy','Economics','Engineering','Exposure','People','Experience'];
    const nf=new Intl.NumberFormat('en-US');
    const fmt=n=>nf.format(n);
    const signed=n=>n===0?'0':(n>0?'+':'−')+fmt(Math.abs(n));
    const names=M.names;
    const pct=i=>i===0?'%':'';
    const movement=(i,n)=>signed(n)+(i===0?' pp':'');
    const improved=(i,n)=>n===0?'':(i<3?n>0:n<0)?'mb-good':'mb-bad';
    const chips=(vector)=>vector.map((n,i)=>n?names[i]+' '+movement(i,n):'').filter(Boolean).join(' · ')||'No index change';
    const effects=values=>values.map((v,i)=>v?M.channels[i]+' '+signed(v):'').filter(Boolean).join(' · ');
    const summaryOf=d=>[chips(d.review),effects(d.extra)].filter(Boolean).join(' · ');
    let state,dialog,invoker,content,footer,nav,stage,status,bar,saveStatus;
    let view='bank',person=0,slide=0,from='board',override=false,confirmed=false;
    let localOnly=false,recover=false,currentFile=null;
    let debateTimer=0;
    let votes={},peer={},study=null,archive=-1,alternative=0;
    const occupied=new Map();
    let revision=0,thread=[],draftQuestion='';
    const notifyBoard=()=>window.dispatchEvent(new CustomEvent('amr-bank-board'));
    const boardOpen=()=>!!dialog?.open && (view==='board'||view==='deck')&&!confirmed;
    const privatePrompts=[
        'Ask which customer gain justifies the release risk.',
        'Ask whether the new accounts cover the cost of upkeep.',
        'Ask which dependency the team will retire first.',
        'Agree a threshold for pausing the rollout.',
        'Ask who will handle exceptions when the team is busy.',
        'Check whether people who need help can still finish.'
    ];
    function seatChange(role) {
        delete votes[role];delete peer[role];
        confirmed=override=false;
        if(boardOpen())show(view,true);
        else notifyBoard();
    }
    function reserve(role) {
        if(!M.roles.includes(role)||occupied.has(role))return false;
        occupied.set(role,state.round);
        seatChange(role);return true;
    }
    function release(role) {
        if(!occupied.delete(role))return false;
        seatChange(role);return true;
    }
    function brief(role) {
        const i=M.roles.indexOf(role);
        if(i<0||!occupied.has(role))return null;
        const open=boardOpen();
        const d=M.preview(state,study),v=d.votes[i];
        const last=state.history.at(-1);
        let debrief='';
        if(last&&last.round>=occupied.get(role)) {
            const actual=M.preview({...last,points:last.before},last.study);
            const position=last.ballot[i]?'yes':'no';
            debrief=stamp(last)+' · '+(last.live[i]?'Your vote':'Simulated vote')+' was '+position+'. '+
                actual.votes[i].measure+' '+privatePrompts[i];
        }
        return {open,round:state.round,revision,title:open?M.story(state).title:'',
            proposal:open?[d.selected[0],d.guard[0],d.sideCase?.[0],d.finances.accounts+' completions',signed(d.finances.net)+' net credits'].filter(Boolean).join(' · '):'',
            thread:open?thread.slice():[],
            advice:open?v.measure+' '+privatePrompts[i]+' '+v.reason:'',
            debrief,vote:typeof votes[role]==='boolean'?(votes[role]?'yes':'no'):''};
    }
    function summary() {
        return {...M.career(state),points:{...Object.fromEntries(M.fields.map((f,i)=>[f,state.points[i]]))},
            budget:state.budget,skills:state.skills.slice(),closedTurns:state.round};
    }
    function load() {
        currentFile=store?.get(key)??null;
        let value;
        try { value=M.restore(JSON.parse(currentFile)); } catch { /* Preserve an unreadable save until the player resets it. */ }
        recover=currentFile!==null && !value;
        state=value||M.initial();
        localOnly=!store;
    }
    load();
    function resetBallot() {votes={};peer={};override=confirmed=false;person=0;revision++;thread=[];draftQuestion='';}
    function broadcast() {window.dispatchEvent(new CustomEvent('amr-bank-change',{detail:summary()}));}
    function external() {
        if (localOnly || (store?.get(key)??null)===currentFile) return false;
        load();study=null;resetBallot();archive=-1;
        if (dialog?.open) {show('bank');announce('This bank changed in another tab. Review the current plan.');}
        broadcast();return true;
    }
    function updateSaveStatus() {
        if(!saveStatus)return;
        saveStatus.hidden=!recover&&!localOnly;
        saveStatus.textContent=recover?'This save could not be read. Play temporarily or reset it in Career.':
            localOnly?'Storage unavailable. Progress lasts only until this page closes.':'';
    }
    function save(next,event=false,force=false) {
        if (external()) return false;
        state=next;
        if (!recover || force) {
            const raw=JSON.stringify(next);
            localOnly=!store?.set(key,raw);
            if(!localOnly) {currentFile=raw;recover=false;}
        }
        updateSaveStatus();
        if(event) broadcast();
        return true;
    }
    function transferSummary(data) {
        const valid=M.restore(data);
        if(!valid)return null;
        const {rank,quarter,day}=M.career(valid);
        return {rank,quarter,day,closedTurns:valid.round};
    }
    function importBackup(data) {
        const next=M.restore(data);
        if(!next||external()||!store)return false;
        const raw=JSON.stringify(next);
        if(!store.set(key,raw))return false;
        state=next;currentFile=raw;recover=localOnly=false;
        study=null;archive=-1;resetBallot();
        for(const role of occupied.keys())occupied.set(role,state.round);
        if(dialog?.open)show('bank');
        else notifyBoard();
        broadcast();return true;
    }
    window.addEventListener('storage',e=>{if(e.key===key || e.key===null) external();});
    function receipts() {
        const all=window.AmrResultMemory?.all()||[];
        const catalog=window.AmrToolChoreography?.tools||[];
        const app=window.Alpine?.$data(document.querySelector('.app-shell'));
        const labels=new Map(Object.values(app?.tools||{}).flat().map(t=>[t.id,t.label]));
        const seen=new Set();
        return all.sort((a,b)=>b.savedAt-a.savedAt).flatMap(row=>{
            const s=row.snapshot;
            const chapter=window.AmrCoach?.chapterFor?.(s?.tool);
            if(!s||row.preview||row.persisted===false||!catalog.includes(s.tool)||
                !M.evidence[chapter]||seen.has(s.tool)) return [];
            seen.add(s.tool);
            return [{tool:s.tool,savedAt:row.savedAt,run:row.runId,chapter,tone:s.tone,caution:s.tone==='caution',
                metric:s.metric||null,
                label:labels.get(s.tool)||s.tool}];
        });
    }
    function clearStudy() {
        if (!study) {
            // The picker can disclose which tools had a saved result even
            // before a study has been selected.
            if(dialog?.open && view==='lab')show('lab',true);
            return;
        }
        study=null;resetBallot();
        if(dialog?.open) {show('lab');announce('Saved results changed. Choose the study again to include it.');}
    }
    for(const event of ['amr-stored-results-change','amr-sync-scope-change']) window.addEventListener(event,clearStudy);
    window.addEventListener('amr-result-memory-change',()=>{
        if(!dialog?.open)return;
        const current=receipts();
        if(M.studyList(study).some(item=>!current.some(r=>item.tool===r.tool&&item.savedAt===r.savedAt&&item.run===r.run)))clearStudy();
        else if(view==='lab')show('lab',true);
    });
    const make=(tag,root,cls,text)=>{
        const el=document.createElement(tag);
        if(cls) el.className=cls;
        if(text!==undefined) el.textContent=text;
        root.append(el);return el;
    };
    const p=(box,text,cls='')=>make('p',box,cls,text);
    const small=(box,text)=>p(box,text,'mb-note');
    const label=(box,text)=>p(box,text,'mb-eyebrow');
    const title=(box,text)=>make('h3',box,'',text);
    const section=(box,name)=>{
        const part=make('div',box,'mb-section');
        if(name) title(part,name);
        return part;
    };
    const icon=(box,id)=>make('i',box,'fa-solid fa-'+id).setAttribute('aria-hidden','true');
    function button(box,text,click,css='mb-action',glyph,id) {
        const b=make('button',box,css);b.type='button';
        if (id) b.dataset.key=id;
        if (glyph) icon(b,glyph);
        if (text) make('span',b,'',text);
        b.addEventListener('click',()=>click(b));
        return b;
    }
    function details(root,text) {
        const el=make('details',root,'mb-details');
        make('summary',el,'',text);
        return el;
    }
    function announce(text) {status.hidden=!text;status.textContent=text||'';}
    function action(text,callback,note,disabled=false,style='') {
        const shell=make('div',footer,'mb-cta');
        if (note) make('span',shell,'mb-small',note);
        const b=button(shell,text,callback,'mb-primary '+style,'arrow-right','advance');
        b.disabled=disabled;
        return b;
    }
    function graphRow(box,i,current,next) {
        const row=make('div',box,'mb-metric');
        make('span',row,'mb-name',names[i]);
        const rail=make('div',row,'mb-rail');
        rail.setAttribute('aria-hidden','true');
        make('i',rail,i>=3?'mb-inverse':'').style.width=next+'%';
        make('b',rail).style.left=current+'%';
        make('span',row,'mb-range',current+pct(i)+' → '+next+pct(i));
        make('span',row,'mb-change '+improved(i,next-current),signed(next-current));
    }
    function graph(box,start,end) {
        const block=make('div',box,'mb-bars');
        start.forEach((_,i)=>graphRow(block,i,start[i],end[i]));
        small(box,'Scores run from 0 to 100. Lower risk and debt are better. Completion changes in percentage points.');
    }
    function artist(box,pose) {
        if(stage) window.AmrArt?.cancel(stage);
        stage=make('span',box,'mb-amr');stage.setAttribute('aria-hidden','true');
        window.AmrArt?.paint(stage,pose);
    }
    function coach(box,pose,text,who='Amr') {
        const row=make('div',box,'mb-coach');
        artist(row,pose);
        const words=make('div',row);
        label(words,who);p(words,text);
    }
    function hero(box,kind,kicker,heading) {
        const area=make('div',box,'mb-hero mb-'+kind);
        const copy=make('div',area,'mb-hero-copy');
        label(copy,kicker);make('h3',copy,'',heading);
        return area;
    }
    function columns() {
        const outer=make('div',content,'mb-grid');
        return [make('div',outer,'mb-main'),make('div',outer,'mb-side')];
    }
    function stats(box,cards) {
        const row=make('div',box,'mb-stats');
        cards.forEach(([name,value])=>{
            const group=make('div',row);make('small',group,'',name);make('strong',group,'',value);
        });
    }
    function objective(box,s) {
        const {index}=M.story(s);
        const topic=M.topics[index];
        const goal=make('div',box,'mb-goal');
        label(goal,topic?topic[0]+' · '+(s.skills[index]?'Earned':'Skill target'):'Quarter close');
        p(goal,topic?topic[1]:'Get four votes for the next quarter. Earn all five skills and win a closing vote to graduate.');
        if(topic && !s.skills[index]) small(goal,'You also need at least 4 of 6 votes.');
    }
    function steps(box,s) {
        const group=make('div',box,'mb-steps'), n=s.round%6;
        group.setAttribute('role','img');
        group.setAttribute('aria-label','Decision '+(n+1)+' of 6');
        for(let i=0;i<6;i++) make('span',group,i<n?'mb-done':i===n?'mb-current':'');
    }
    function change(values) {
        // Choosing the current proposal again is not a revision of the ballot.
        if(Object.entries(values).every(([key,value])=>key==='settings'?
            Object.keys(M.defaults).every(k=>state.settings[k]===value[k]):state[key]===value))return;
        if (!save({...state,...values})) return;
        resetBallot();show(view,true);
    }
    function previewLine(d) {
        return fmt(d.finances.accounts)+' completions ('+signed(d.finances.accounts-d.baseline.accounts)+')';
    }
    function forecast(box,s,d) {
        box.replaceChildren();title(box,'15-day forecast');
        stats(box,[['Completions',fmt(d.finances.accounts)],['Upkeep',d.finances.cost],['Net credits',signed(d.finances.net)]]);
        graph(box,s.points,d.after);
        if(d.sideCase)small(box,'Rank decision · '+d.sideCase[0]);
        if(effects(d.extra))small(box,'Study adjustments · '+effects(d.extra));
        if(d.ops) {
            const info=details(box,'What carries into the next turn?');
            for(const [i,name] of M.operatingNames.entries()){
                const row=make('div',info,'mb-spread mb-driver');
                make('span',row,'',name);
                make('strong',row,'',d.ops.opening[i]+' → '+d.ops.after[i]+(i===3?'%':''));
            }
            for(const [name,delta] of d.ops.next) p(info,name+' · '+chips(delta),'mb-check');
            if(!d.ops.next.length)small(info,'No extra operating pressures at these levels.');
            small(info,'Handoffs at 55 or more cause delays. At 20 or below, delivery improves. AI exposure at 55 triggers review and automation at 45 frees staff. Nova can win applicants with a lead of 12 percentage points.');
        }
        const funds=make('div',box,'mb-spread');
        make('span',funds,'','Project credits left');
        make('strong',funds,d.affordable?'':'mb-bad',(s.budget-d.spend)+' of '+s.budget);
        small(box,'The project budget renews every 90 days. Keep up to 2 unused credits for the next quarter.');
    }
    function bank() {
        const s=state,current=M.story(s),d=M.preview(s,study);
        const [main,side]=columns();
        const art=hero(main,'hq',M.career(s).rank+' · Bank simulation',current.title);
        steps(art,s);
        const body=section(main);
        p(body,current.detail,'mb-lead');
        p(body,current.responsibility,'mb-mandate');
        label(body,'Choose a 15-day plan');
        const pick=make('div',body,'mb-plans');
        const order=[[0,1,2],[2,0,1],[1,2,0],[0,2,1],[1,0,2],[2,1,0]][current.index];
        for(const i of order) {
            const [name,description,cost]=current.choices[i];
            const b=button(pick,'',()=>change({plan:i}),'mb-plan',null,'plan-'+i);
            b.setAttribute('aria-pressed',String(i===s.plan));
            const line=make('div',b,'mb-spread');
            make('strong',line,'',name);
            make('span',line,'mb-cost',cost+' cr');
            make('span',b,'mb-explain',description);
            if(cost>s.budget) {
                make('span',b,'mb-bad','Over budget');
                b.disabled=true;
            }
        }
        const rankCase=section(main);
        label(rankCase,M.ranks[current.level-1]+' case');
        title(rankCase,current.assignment[0]);
        p(rankCase,current.assignment[1]);
        const options=make('div',rankCase,'mb-plans');
        for(const [i,[name,delta]] of current.assignment.slice(2).entries()){
            const active=s.assignment===i+1;
            const b=button(options,'',()=>change({assignment:active?0:i+1}),'mb-plan',null,'assignment-'+i);
            b.setAttribute('aria-pressed',String(active));
            make('strong',b,'',name);make('span',b,'mb-explain',chips(delta));
        }
        small(rankCase,s.assignment?'Included in the forecast. Tap the choice again to remove it.':'Optional. One decision can change this turn’s forecast.');
        const explanation=details(body,'How to play');
        p(explanation,'Guide Meridian Trust through six 15-day decisions per quarter. Pick a plan, review its impact, then ask six board members to vote. Only your confirmation advances the clock.');
        p(explanation,'Amr keeps this game and your draft choices in this browser. Each turn models a fresh group of applicants. The scores, budgets and votes are fictional.');
        const duty=make('div',body,'mb-duty');
        label(duty,d.assignment.task);
        p(duty,d.assignment.target);
        small(duty,d.assignment.met?'This plan meets your role target.':'Optional role target. Revisit it in the plan or on a later turn.');
        if(s.round) button(body,'See the last result',()=>show('history'),'mb-text','chart-line');
        const acts=['miniature-bank','technical-debt','clip-ready','listen-close','report-ready','chess-match'];
        const pose=window.AmrLife?.mode==='playful' && s.plan===0 ? acts[current.index] : 'read-chart';
        coach(side,pose,current.question,'Amr’s briefing');
        objective(side,s);forecast(section(side),s,d);
        if (s.round>0) {
            const last=s.history.at(-1);
            small(section(side),'Last turn · '+fmt(last.accounts)+' completions · '+signed(last.net)+' net credits.');
        }
        if(d.affordable)action('Review plan',()=>show('lab'),previewLine(d));
        else action('Choose another',()=>pick.querySelector('button:enabled')?.focus(),'Over budget');
    }
    function select(box,id,name,choices,current,handler) {
        const wrap=make('div',box,'mb-field');
        const title=make('label',wrap,'',name);
        title.htmlFor='mb-'+id;
        const el=make('select',wrap);
        el.id=title.htmlFor;el.dataset.key=id;
        for(const [value,text,disabled] of choices) {
            const o=make('option',el,'',text);o.value=value;o.disabled=!!disabled;
        }
        el.value=String(current);
        el.addEventListener('change',()=>handler(el.value));
        return el;
    }
    function explain(box,d,s) {
        box.replaceChildren();
        small(box,'Each line adds to the opening score. “pp” means percentage points.');
        for(const [name,vector] of d.factors) if(vector.some(Number)) {
            const row=make('div',box,'mb-contribution');
            make('strong',row,'',name);small(row,chips(vector));
        }
        p(box,fmt(d.demand)+' applicants × '+d.after[0]+'% = '+fmt(d.finances.accounts)+' completed applications, rounded to whole accounts.');
        p(box,'Earn 1 credit per 50 completions, rounded down. Upkeep costs 4 credits plus 1 for every 8 debt points, rounded up.');
        p(box,d.finances.income+' income − '+d.finances.cost+' upkeep − '+d.spend+' project '+(d.extra[3]?signed(d.extra[3])+' study credits ':'')+'= '+signed(d.finances.net)+' net credits.');
        p(box,'The budget limits project spending. Operating surplus or loss is tracked separately.');
        p(box,'Each turn adds 2 debt. Above 49 debt, delivery loses 1 point per 15 excess points, rounded up. At 58 risk a backlog takes 4 completion, 2 delivery and 1 team point. Below 40 team health, delivery loses 3 and risk rises 2.');
        if(d.ops){
            p(box,'Study effects are combined by index, multiplied by '+(s.settings.weight??100)+'% and rounded to the nearest point, up to 6 either way. Delivery and team gains reduce future handoffs point for point. Risk changes also carry into AI exposure.');
            p(box,'Tool adjustments use the same study weight, capped at 8 per operating measure. Handoffs, AI exposure and automation carry forward. Study credits apply to this turn only.');
            const rules=details(box,'How studies affect operations');
            p(rules,'Each tool contributes up to 4 base points. Above their baseline, spreadsheet errors, latency, a truth gap or legacy debt add a handoff and cost a credit per point. Fewer errors reduce handoffs.');
            p(rules,'A slower journey or schedule adds a handoff and costs a credit per lost point. A faster one removes handoffs. Team coupling and silo measures also move handoffs point for point.');
            p(rules,'AI productivity moves automation and net credits together. A productivity gain also adds the same amount of oversight exposure. Weekly time savings move automation and credits without that extra exposure.');
            p(rules,'AI stop controls and shadow technology move exposure with their risk score. Each point of extra exposure from these tools costs one credit. Bionic Bank and Aria trade lower risk for more automation.');
            p(rules,'A return, annual net benefit or projected profit changes credits by its base points. Annual spreadsheet cost uses one credit per $25,000. Compliance and scale-up costs use one per $100,000. Round costs up to a maximum of four credits per study.');
            for(const [i,name] of M.operatingNames.entries()) {
                const effect=d.ops.after[i]-d.ops.opening[i];
                small(box,name+' · '+d.ops.opening[i]+' → '+d.ops.after[i]+' ('+signed(effect)+')');
            }
            p(box,'Nova adds 1 point each turn, or 3 at quarter close, plus market pressure. All indicators stay between 0 and 100.');
        }
        small(box,'These are adjustable teaching assumptions for a fictional bank.');
    }
    function lab() {
        const s=state,d=M.preview(s,study),level=M.career(s).level;
        const [main,side]=columns();
        const first=section(main);
        label(first,'Draft · '+d.spend+' project credits');
        title(first,d.selected[0]);
        button(first,'Change plan',()=>show('bank'),'mb-text','arrow-left');
        select(first,'guard','How will you deliver it?',M.safeguards.map(([name,,required],i)=>
            [i,name+(required>level?' · '+M.ranks[required-1]:''),required>level]),s.guard,v=>change({guard:+v}));
        small(first,d.guard[1]+(s.guard?' '+chips(d.guard[3])+'.':''));
        objective(main,s);
        const results=section(main,'Test saved results');
        const eligible=receipts();
        const chosen=M.studyList(study);
        if(eligible.length) {
            small(results,chosen.length+' of '+eligible.length+' tools included. Each uses its latest saved task. Results stay private.');
            small(results,'These are fictional bank rules. Credits represent simulated capacity. Warnings can only add pressure or leave the forecast unchanged. To test a remedy, choose a plan or safeguard and compare its effect separately.');
            const blend=items=>{study=items.length?items:null;resetBallot();show(view,true);};
            if(eligible.length>chosen.length) {
                const options=eligible.flatMap((r,i)=>chosen.some(item=>item.tool===r.tool)?[]:
                    [[i,r.label+' · '+new Date(r.savedAt).toLocaleDateString()]]);
                select(results,'evidence','Add a study',[['','Choose a tool'],...options],'',v=>{
                    if(v===''||!eligible[+v])return;
                    blend([...chosen,eligible[+v]]);
                });
                if(eligible.length>1)button(results,'Include all '+eligible.length+' tools',()=>blend(eligible),'mb-action','layer-group','blend-all');
            }
            if(chosen.length>1)button(results,'Remove all studies',()=>blend([]),'mb-text','xmark','clear-studies');
            const list=chosen.length>3?details(results,'Review '+chosen.length+' study effects'):results;
            for(const item of chosen){
                const row=make('div',list,'mb-contribution');
                make('strong',row,'',item.label);
                const {metric}=item, {rule}=M.signal(item);
                if(metric) p(row,metric.label+' · '+(metric.unit.startsWith('$') ?
                    (metric.value<0?'−$':'$')+fmt(Math.abs(metric.value))+metric.unit.slice(1) : fmt(metric.value)+' '+metric.unit));
                small(row,rule);
                p(row,'Base effect · '+chips(M.evidenceEffect(item)));
                const more=effects(M.effects(item));
                small(row,'Simulation rule · '+M.rationale(item));
                small(row,'Operating effect · '+(more || 'No additional change at this reading.'));
                button(row,'Remove '+item.label,()=>{
                    blend(chosen.filter(other=>other!==item));
                },'mb-text','xmark','remove-'+item.tool);
            }
            small(results,'Each study shifts an index by up to 4 points. Only the topic, caution flag and modeled changes enter bank history.');
        } else {
            small(results,'Run a tool such as Mystery-Shop Test or Pilot ROI. Its latest saved result can guide an extra check here.');
        }
        const projection=section(side);
        forecast(projection,s,d);
        const scenario=section(side,'Simulation assumptions');
        small(scenario,'Changes apply to future turns in this browser.');
        const math=details(side,'How the forecast works');
        const numbers=make('div',math);
        explain(numbers,d,s);
        for(const [k,name,min,max,step] of M.settings) {
            const row=make('div',scenario,'mb-field');
            const head=make('div',row,'mb-spread');
            const field=make('label',head,'',name);
            const number=make('strong',head,'',fmt(s.settings[k]));
            const el=make('input',row);
            Object.assign(el,{id:'mb-rate-'+k,type:'range',min,max,step,value:s.settings[k]});
            field.htmlFor=el.id;
            const tip={demand:'Volume affects applications and income.',adoption:'Scales only the plan’s positive completion gain.',pressure:'Each point lowers completion and team health by 1, adds 1 risk and helps Nova.',weight:'Set to zero to compare the plan without evidence.'};
            small(row,tip[k]);
            const combined=k==='weight'&&chosen.length?p(row,'Combined effect · '+summaryOf(d),'mb-check'):null;
            el.addEventListener('input',()=>{
                if(state.settings[k]===el.valueAsNumber)return;
                const settings={...state.settings,[k]:el.valueAsNumber};
                if(!save({...state,settings}))return;
                resetBallot();
                const outcome=M.preview(state,study);
                if(combined)combined.textContent='Combined effect · '+summaryOf(outcome);
                number.textContent=fmt(el.valueAsNumber);
                forecast(projection,state,outcome);explain(numbers,outcome,state);
                footer.querySelector('.mb-small').textContent=previewLine(outcome);
            });
        }
        button(scenario,'Restore defaults',()=>change({settings:{...M.defaults}}),'mb-text','rotate-left','defaults');
        action('Meet the board',()=>show('board'),previewLine(d),!d.affordable);
    }
    const people=['Nadia','Karim','Lina','Omar','Salma','Youssef'];
    function challenge(role,question,guest=false) {
        if(!boardOpen()||guest&&!occupied.has(role)||!M.validChallenge(question))return false;
        const text=question.trim(),i=M.roles.indexOf(role);
        const author=guest?M.labels[i]:'Presenter to '+M.labels[i];
        const previous=thread.slice().reverse().find(line=>line.author===author)?.topic;
        const response=M.discuss(state,study,votes,role,text,previous);
        if(!response)return false;
        thread=[...thread.slice(-4),{author,text,...response}];
        for(const list of content.querySelectorAll('.mb-thread'))renderThread(list);
        notifyBoard();
        return true;
    }
    function boardParagraph(card,text) {
        const el=p(card,text);
        el.dir='auto';
        if (/[\u0600-\u06ff]/.test(text)) el.lang='ar';
    }
    function renderThread(list) {
        list.replaceChildren();
        for(const line of thread.slice().reverse()){
            const card=make('div',list,'mb-turn');
            label(card,line.author);
            boardParagraph(card,line.text);
            make('strong',card,'','Amr · '+M.labels[line.target]+' perspective');
            boardParagraph(card,line.response);
        }
    }
    function discussion(box,i){
        const talk=section(box,'Board discussion');
        small(talk,'Ask about costs, delivery, risk or customers. Everyone at this table sees the last five exchanges until the plan changes. Leave out private details.');
        const field=make('textarea',talk,'mb-question');
        field.dir='auto';
        field.maxLength=220;field.rows=2;field.dataset.key='question';
        field.setAttribute('aria-label','Challenge the proposal');
        field.placeholder=privatePrompts[i].replace(/^Ask /,'');
        field.value=draftQuestion;
        field.addEventListener('input',()=>{draftQuestion=field.value;});
        button(talk,'Ask about '+M.labels[i]+' priorities',()=>{
            if(!challenge(M.roles[i],field.value)){
                field.focus();announce('Enter a question of up to 220 characters.');return;
            }
            field.value=draftQuestion='';announce('Question added to this board discussion.');
        },'mb-action','comment','challenge');
        const list=make('div',talk,'mb-thread');
        list.setAttribute('aria-live','polite');renderThread(list);
    }
    function face(box,i) {
        const el=make('span',box,'mb-face');
        el.setAttribute('aria-hidden','true');
        el.style.backgroundPosition=(i%3)*50+'% '+Math.floor(i/3)*100+'%';
    }
    function vote(i,value,device=false,seat) {
        const role=M.roles[i];
        if(seat ? seat!==role||!occupied.has(role) : occupied.has(role))return 'This seat belongs to another participant';
        if(confirmed)return 'Return to debate to vote';
        if(!seat)person=i;
        if(value===undefined) {delete votes[role];delete peer[role];}
        else {votes[role]=value;peer[role]=device;}
        override=confirmed=false;
        if(view==='deck'&&!seat) slide=i+2;
        if(!seat||view!=='deck'||slide===8)show(view,!!seat||view!=='deck'&&!device);
        else notifyBoard();
        const result=value===undefined?'back to simulated vote':(value?'yes':'no');
        const msg=M.labels[i]+' · '+result;
        announce((device?'Phone vote · ':'')+msg);
        return msg;
    }
    function opinion(box,ballot,i) {
        const v=ballot.votes[i];
        const row=make('div',box,'mb-speaker');
        face(row,i);
        const words=make('div',row);
        label(words,people[i]+' · '+seats[i]);
        const guest=thread.slice().reverse().find(line=>line.author===M.labels[i]);
        if(guest)p(words,'“'+guest.text+'”');
        p(words,(v.live?'Model assessment · ':'')+v.measure+' '+v.reason);
        small(words,'Model · '+(v.yes?'Yes':'No')+(v.live?' · Actual vote · '+(v.actual?'Yes':'No'):''));
        const peerOrder=[3,2,4,5,1,0];
        const opposing=ballot.votes.filter(w=>w.actual!==v.actual);
        const other=opposing.find(w=>w.live)||opposing[(state.round+i)%Math.max(1,opposing.length)];
        const j=other?M.roles.indexOf(other.role):peerOrder[i];
        const counter=ballot.votes[j];
        const reply=make('div',box,'mb-answer');
        make('strong',reply,'',M.labels[j]+(counter.live?' · Live vote':' · '+people[j]));
        p(reply,M.labels[j]+(v.actual===counter.actual?' agrees with ':' challenges ')+M.labels[i]+' on '+M.story(state).choices[state.plan][0]+'. '+counter.measure);
        const reaction=thread.slice().reverse().find(line=>line.author===M.labels[j]);
        if(reaction)p(reply,'“'+reaction.text+'”');
        else small(reply,counter.live?'Vote · '+(counter.actual?'Yes':'No'):counter.reason);
        // Compare all affordable alternatives against this particular pair
        // of seats, holding safeguards, inputs and external pressures fixed.
        const current=M.preview(state,study);
        const support=d=>Number(d.votes[i].yes)+Number(d.votes[j].yes);
        const options=M.plans[current.index].map((_,plan)=>({...M.preview({...state,plan},study),plan}))
            .filter(d=>d.affordable&&d.plan!==state.plan)
            .sort((a,b)=>support(b)-support(a)||M.tally(b).yes-M.tally(a).yes||b.finances.net-a.finances.net);
        const alt=options[0];
        if(alt) {
            const alternative=make('div',box,'mb-counter');
            label(alternative,'Counterproposal · '+alt.selected[0]);
            p(alternative,alt.votes[i].measure+' '+alt.votes[j].measure);
            small(alternative,'Simulated support · '+M.tally(current).yes+' → '+M.tally(alt).yes+' of 6. Net credits · '+signed(current.finances.net)+' → '+signed(alt.finances.net)+'.');
            if(view==='board')button(alternative,'Try this and clear votes',()=>change({plan:alt.plan}),'mb-text','rotate','counter');
        } else small(reply,'Only this plan fits the remaining budget. Try another safeguard instead.');
    }
    function room(box,ballot) {
        const group=make('div',box,'mb-seats');
        for(const [i,v] of ballot.votes.entries()) {
            const b=button(group,'',()=>{person=i;show('board',true);},'mb-seat',null,v.role);
            b.setAttribute('aria-pressed',String(i===person));
            face(b,i);
            make('strong',b,'',M.labels[i]);
            make('span',b,v.actual?'mb-good':'mb-bad',(occupied.has(v.role)?(v.live?'Seat · ':'Auto · '):v.live?(peer[v.role]?'Phone · ':'You · '):'')+(v.actual?'Yes':'No'));
        }
    }
    const boardCount=ballot=>ballot.yes+' of 6 in favor';
    function accept() {
        if(!confirmed||view!=='board'||!dialog.open)return;
        const current=study?receipts():[];
        if(M.studyList(study).some(item=>!current.some(r=>item.tool===r.tool&&item.savedAt===r.savedAt&&item.run===r.run))) {
            clearStudy();return;
        }
        const next=M.commit(state,study,votes,override);
        if (!next||!save(next,true)) return;
        resetBallot();study=null;archive=-1;
        show('debrief');
    }
    function decision(box,d,ballot) {
        const career=M.career(state);
        const day=career.day+14;
        const guidance=ballot.decision?'The board supports this plan.':'Fewer than four voted yes. An override earns no skill or graduation this turn.';
        const final=section(box);
        label(final,'Quarter '+career.quarter+' · Days '+career.day+'–'+day);
        title(final,d.selected[0]);
        p(final,guidance);
        stats(final,[['Project cost',d.spend],['Net credits',signed(d.finances.net)],['Yes votes',ballot.yes+'/6']]);
        graph(final,state.points,d.after);
        p(final,'Confirm to record this result and advance 15 days. You can compare alternatives afterward. The decision is final.');
        button(final,'Back to debate',()=>{confirmed=override=false;show('board');},'mb-action','arrow-left','back');
        action(override?'Confirm override':'Confirm decision',accept,'Close day '+day,false,override?'mb-warning':'');
    }
    function board() {
        const d=M.preview(state,study),ballot=M.tally(d,votes);
        const [main,side]=columns();
        if(confirmed) {
            decision(main,d,ballot);objective(side,state);
            coach(side,'confirm-step',boardAdvice(d,ballot));
            return;
        }
        const top=hero(main,'room',boardCount(ballot)+' · 4 needed',d.selected[0]);
        button(top,'Present',()=>startDeck(),'mb-present','display','present');
        const body=section(main);
        const cue=make('div',body,'mb-spread');
        label(cue,'Pick a seat');
        button(cue,'Play debate',()=>{from='board';slide=2;show('deck',false,true);},'mb-text','play','debate');
        room(body,ballot);
        if(window.AmrBridge?.open) {
            button(body,'Invite board members',b=>window.AmrBridge.open(b,'seats'),'mb-action mb-invite','user-plus','seats');
            if(occupied.size)small(body,occupied.size+' of 6 seats reserved. The simulation votes for any member who has not voted.');
        }
        opinion(body,ballot,person);
        discussion(main,person);
        const v=ballot.votes[person];
        const ballotBox=section(side);
        const reserved=occupied.has(v.role);
        title(ballotBox,reserved?M.labels[person]+' · Reserved':'Vote as '+M.labels[person]);
        small(ballotBox,reserved?'Only the person connected to this seat can vote here.':'Vote for an open seat here or from a linked phone. The latest vote counts.');
        const group=make('div',ballotBox,'mb-pair');
        for (const yes of [true,false]) {
            const b=button(group,yes?'Yes':'No',()=>vote(person,yes),'mb-action',yes?'check':'xmark','vote-'+yes);
            b.disabled=reserved;
            b.setAttribute('aria-pressed',String(v.live&&v.actual===yes));
        }
        if(v.live&&!reserved) button(ballotBox,'Restore simulated vote',()=>vote(person,undefined),'mb-text','rotate-left','restore-vote');
        coach(side,!ballot.decision?'ask-again':'listen-close',boardAdvice(d,ballot),'Amr’s advice');
        const score=section(side);
        forecast(score,state,d);
        button(score,'Revise the plan',()=>show('lab'),'mb-action','arrow-left','revise');
        if(!d.affordable) action('Choose a plan',()=>show('bank'),'Over budget');
        else if(ballot.decision) action('Review decision',()=>{confirmed=true;show('board');},boardCount(ballot));
        else {
            button(score,'Override the vote',()=>{override=confirmed=true;show('board');},'mb-text mb-bad','triangle-exclamation','override');
            action('Revise the plan',()=>show('lab'),boardCount(ballot));
        }
    }
    function boardAdvice(d,ballot) {
        if(!d.affordable)return 'Reduce project spending before sending this proposal to the board.';
        if(!ballot.decision)return 'Look for the measure behind a no vote. Change the delivery approach or choose another plan before you commit.';
        if(d.index<5 && !d.skill&&!state.skills[d.index])return 'You have support. To earn '+M.topics[d.index][0]+', revisit this target first. '+M.topics[d.index][1];
        const incidents=M.incident({points:d.after});
        if(incidents.length)return incidents[0][0]+' will affect the next turn. Review the trade-off in the forecast.';
        if(d.finances.net<0)return 'We would spend more than we earn. Check whether the improvement is worth '+Math.abs(d.finances.net)+' net credits.';
        return 'This plan has support. Check the cost and what customers gain before you sign.';
    }
    const totalSlides=9;
    function pauseDebate() {
        clearTimeout(debateTimer);debateTimer=0;
    }
    document.addEventListener('visibilitychange',()=>{
        if(document.hidden&&debateTimer) show('deck',true);
    });
    function startDeck() {
        if(view!=='deck') from=view;
        slide=0;confirmed=override=false;
        show('deck');
    }
    function deck(playing) {
        const d=M.preview(state,study),ballot=M.tally(d,votes),current=M.story(state);
        const box=make('div',content,'mb-deck');
        const top=make('div',box,'mb-spread');
        label(top,'Review · '+(slide+1)+' of '+totalSlides);
        button(top,'Exit review',()=>show(from),'mb-text','arrow-left','exit-deck');
        if(!slide) {
            hero(box,'room','Board proposal',d.selected[0]);
            const body=section(box);
            p(body,current.detail,'mb-lead');
            coach(box,'remote-present',d.selected[1]+' '+d.guard[1],'Amr’s proposal');
        } else if(slide===1) {
            forecast(section(box),state,d);
            objective(box,state);
        } else if(slide<8) {
            const i=slide-2,v=ballot.votes[i];
            const card=section(box);
            title(card,M.labels[i]+' · '+(v.live?(peer[v.role]?'Phone':'Local')+' vote':'Simulation')+' · '+(v.actual?'Yes':'No'));
            opinion(card,ballot,i);
            if(thread.length) {
                const last=thread.at(-1);
                small(card,last.author+' · '+last.text);
                p(card,'Amr · '+last.response);
            }
            const playback=make('div',card,'mb-spread');
            button(playback,playing?'Pause debate':'Play debate',()=>show('deck',true,!playing),
                'mb-text',playing?'pause':'play','play-debate');
            small(playback,'Seat '+(i+1)+' of 6');
            if(playing) {
                card.setAttribute('aria-live','polite');
                debateTimer=setTimeout(()=>{
                    if(!dialog.open || view!=='deck')return;
                    slide+=1;show('deck',false,slide<8);
                },7500);
            }
            small(card,'Participants vote from their own seats. The host can vote for unclaimed seats.');
        } else {
            hero(box,'room',d.selected[0],boardCount(ballot));
            const summary=section(box,'Tally');
            for(const [i,v] of ballot.votes.entries()) {
                const line=make('div',summary,'mb-spread');
                make('span',line,'',people[i]+' · '+M.labels[i]);
                make('strong',line,v.actual?'mb-good':'mb-bad',v.actual?'Yes':'No');
            }
            small(summary,'Only the host can confirm a decision in the boardroom.');
        }
        const row=make('div',footer,'mb-cta');
        button(row,'Previous',()=>present('previous'),'mb-action','arrow-left','previous').disabled=slide===0;
        button(row,slide===8?'Boardroom':'Next',()=>slide===8?show('board'):present('next'),'mb-primary','arrow-right','advance');
    }
    // The paired phone receives short public labels only. It cannot access
    // receipts, change spending or finalize/override a decision.
    function present(action,seat) {
        const match=/^vote-(ceo|cfo|cto|cro|chro|customer)-(yes|no)$/.exec(action);
        if(seat!==undefined&&(!match||!occupied.has(seat)||match[1]!==seat))return 'Vote from your own seat';
        if(match) {
            if(!dialog?.open || !['board','deck'].includes(view))return 'Open the board or review first';
            return vote(M.roles.indexOf(match[1]),match[2]==='yes',true,seat);
        }
        if(action==='close') {
            if(dialog?.open && view==='deck') show(from);
            return 'Review closed';
        }
        if(!['open','next','previous','play'].includes(action))return 'Control unavailable';
        if(!dialog?.open) open(null,'deck');
        else if(view!=='deck'||action==='open')startDeck();
        else {
            slide=Math.max(0,Math.min(totalSlides-1,slide+(action==='previous'?-1:1)));
            show('deck');
        }
        return (slide+1)+' / '+totalSlides+' · '+(['Proposal','Forecast',...M.labels,'Tally'][slide]);
    }
    function stamp(r) {
        return 'Q'+(Math.floor(r.round/6)+1)+' · Day '+(r.round%6+1)*15;
    }
    function review(box,r) {
        const s={...r,points:r.before},d=M.preview(s,r.study);
        const answer=section(box);
        label(answer,stamp(r)+' · '+(r.ballot.filter(Boolean).length>=4?'Approved':'Override'));
        title(answer,d.selected[0]);
        const studies=M.studyList(r.study);
        small(answer,[d.guard[0],d.sideCase?.[0],studies.length>3?studies.length+' studies':studies.map(item=>M.evidence[item.chapter][0]+(item.caution?' (caution)':'' )).join(' · ')].filter(Boolean).join(' · '));
        if(studies.length)small(answer,'Combined effect · '+summaryOf(d));
        stats(answer,[['Completions',fmt(r.accounts)],['Net credits',signed(r.net)],['Yes votes',r.ballot.filter(Boolean).length+'/6']]);
        graph(answer,r.before,r.after);
        if(d.assignment){
            const duty=make('div',answer,'mb-duty');
            label(duty,M.ranks[(r.level||1)-1]+' · '+d.assignment.task);
            p(duty,d.assignment.target);
            small(duty,d.assignment.met?'Target met.':'Target missed. Compare an alternative in Results.');
        }
        const result=details(answer,'Review votes & calculations');
        for(const [i,val] of r.ballot.entries()) {
            const line=make('div',result,'mb-spread');
            make('span',line,'',M.labels[i]+(r.live[i]?' · Player':''));
            make('strong',line,val?'mb-good':'mb-bad',val?'Yes':'No');
        }
        explain(make('div',result),d,s);
    }
    function closeReport(box,r) {
        const history=state.history.filter(t=>t.round<=r.round&&r.round-t.round<6);
        const top=section(box,'Quarter '+(Math.floor(r.round/6)+1)+' closed');
        p(top,'Net credits for the quarter · '+signed(r.quarterNet));
        if(history.length<6)return;
        const completed=history.reduce((n,t)=>n+t.accounts,0);
        const potential=history.reduce((n,t)=>n+t.settings.demand,0);
        const approved=history.filter(t=>t.ballot.filter(Boolean).length>=4).length;
        stats(top,[['Completed',fmt(completed)],['Of attempts',fmt(potential)],['Approvals',approved+'/6']]);
        graph(top,history[0].before,r.after);
    }
    function reflection(r) {
        const d=M.preview({...r,points:r.before},r.study);
        const difference=r.accounts-d.baseline.accounts;
        let text=difference?'At this volume '+Math.abs(difference)+' '+(difference>0?'more':'fewer')+' applicants got through. ':'Completion held steady. ';
        const impacts=M.incident({points:r.after});
        if(impacts.length) text+=impacts[0][0]+' affects the next turn. '+chips(impacts[0][1])+'.';
        else if(d.delta[3]>0) text+='Exposure rose '+d.delta[3]+'. Look for a safeguard next turn.';
        else if(d.finances.cost<d.baseline.cost)text+='Lower debt also saved '+(d.baseline.cost-d.finances.cost)+' in upkeep.';
        else if(r.net<0)text+='This turn still cost '+Math.abs(r.net)+' more credits than we earned.';
        else text+='Can the team hold that outcome through the next change?';
        return text;
    }
    function diploma(box) {
        const card=make('div',box,'mb-certificate');
        artist(card,'graduate-ten');
        label(card,'Meridian Trust · Graduation');
        title(card,'Bilingual Executive');
        p(card,'All five skills demonstrated and a closing vote won.');
        small(card,'Level 6 · Simulation achievement');
    }
    function debrief() {
        const r=state.history.at(-1),career=M.career(state);
        const [main,side]=columns();
        const quarterEnd=state.round%6===0;
        if(quarterEnd&&state.graduated&&r.level<6&&r.ballot.filter(Boolean).length>=4)diploma(main);
        else coach(main,'read-chart',reflection(r),'Amr’s debrief');
        if(r.skill) {
            const award=section(main);
            label(award,'Skill earned · '+M.topics[r.round%6][0]);
            title(award,career.rank);
            if(career.level<5||!state.skills.every(Boolean))p(award,'New approach · '+M.safeguards[career.level][0]);
        } else if(!quarterEnd&&!state.skills[r.round%6]) {
            const missed=section(main);
            label(missed,'Try next quarter · '+M.topics[r.round%6][0]);
            p(missed,r.ballot.filter(Boolean).length<4?'An override does not earn a skill. Win at least four votes.':M.topics[r.round%6][1]);
        }
        if(career.level>r.level) {
            const reward=section(main,'Promotion · '+career.rank);
            p(reward,M.mandates[career.level-1][2]);
            small(reward,'Unlocked · '+M.perks[career.level-1]+' and a mentoring case.');
            button(reward,'Meet your trainee',()=>show('career'),'mb-action','comments');
        }
        if(quarterEnd) {
            closeReport(main,r);
            small(section(main),'The next budget starts at '+state.budget+' credits. All five scores carry forward.');
        }
        review(side,r);
        button(side,'Try another outcome',()=>show('history'),'mb-action','arrows-rotate');
        button(side,'Visit career',()=>show('career'),'mb-text','award');
        action(quarterEnd?'Start quarter '+career.quarter:'Next decision',()=>show('bank'),'Day '+career.day+' · '+career.rank);
    }
    function history() {
        if(!state.history.length) {
            const box=make('div',content,'mb-deck');
            hero(box,'hq','Results','Your first 15 days');
            coach(box,'report-ready','Confirm a plan at the board to see what changed. Then you can test alternatives here without altering the bank.');
            action('Pick a plan',()=>show('bank'),'Day 1');return;
        }
        if(archive<0) {
            archive=state.history.length-1;
            alternative=(state.history[archive].plan+1)%3;
        }
        const r=state.history[archive],current=M.story(r);
        const [main,side]=columns();
        const choose=section(main);
        select(choose,'report','Decision history',state.history.map((t,i)=>[i,stamp(t)+' · '+M.plans[t.round%6][t.plan][0]]).reverse(),archive,
            v=>{archive=+v;alternative=(state.history[archive].plan+1)%3;show(view,true);});
        small(choose,'Up to 24 decisions are kept in this browser.');
        review(main,r);
        if(r.round%6===5)closeReport(main,r);
        const compare=section(side,'What if?');
        select(compare,'replay','Compare with',current.choices.map(([name],i)=>[i,name,i===r.plan]),alternative,
            v=>{alternative=+v;show(view,true);});
        const other=M.preview({...r,plan:alternative,points:r.before},r.study);
        small(compare,other.selected[1]);
        if(!other.affordable)p(compare,'This option exceeded the available budget.','mb-bad');
        stats(compare,[['Completions',signed(other.finances.accounts-r.accounts)],['Net credits',signed(other.finances.net-r.net)],['Simulated yes',M.tally(other).yes+'/6']]);
        graph(compare,r.after,other.after);
        small(compare,'Actual → alternative. This replay holds the original approach, study and assumptions constant. It cannot change your record.');
        coach(side,'read-chart',reflection(r),'Amr’s debrief');
        action('Continue',()=>show('bank'),'Quarter '+M.career(state).quarter+' · Day '+M.career(state).day);
    }
    function mentoring(box,c) {
        const count=state.mentored.filter(Boolean).length;
        const area=section(box,'Mentoring · '+count+' of 6');
        small(area,'Choose what you would teach a colleague. You can revisit earlier cases.');
        for(let i=c.level-1;i>=0;i--){
            const [brief,,responsibility,question,answers,correct,why]=M.mandates[i];
            const item=details(area,M.ranks[i]+' · '+(state.mentored[i]?'Completed':brief));
            item.open=i===c.level-1;
            label(item,responsibility);p(item,question);
            const choices=make('div',item,'mb-plans');
            const feedback=make('p',item,'mb-note');feedback.setAttribute('role','status');
            if(state.mentored[i])feedback.textContent=why;
            answers.forEach((text,index)=>{
                const b=button(choices,text,()=>{
                    const next=M.mentor(state,i,index);
                    if(next&&!state.mentored[i]) {
                        if(!save(next,true))return;
                        area.querySelector('h3').textContent='Mentoring · '+state.mentored.filter(Boolean).length+' of 6';
                        item.querySelector('summary').textContent=M.ranks[i]+' · Completed';
                    }
                    for(const choice of choices.children)choice.setAttribute('aria-pressed',String(b===choice));
                    feedback.textContent=next?'Good advice. '+why:'Try again. '+why;
                },'mb-plan',null,'mentor-'+i+'-'+index);
                b.setAttribute('aria-pressed',String(state.mentored[i]&&correct===index));
            });
        }
    }
    function career() {
        const c=M.career(state);
        const [main,side]=columns();
        if(c.graduated)diploma(main);
        else hero(main,'hq','Career · Level '+c.level+' of 6',c.rank);
        mentoring(main,c);
        const skills=section(main,'Skills · '+state.skills.filter(Boolean).length+' of 5');
        small(skills,'Pursue one target per turn. Meet it with four votes and keep the skill. Targets stop at the scale limits of 0 and 100.');
        for(const [i,[name,goal]] of M.topics.entries()) {
            const row=make('div',skills,'mb-contribution');
            const complete=state.skills[i],active=state.round%6===i;
            label(row,complete?'Earned':active?'Current target':'Days '+(i*15+1)+'–'+(i*15+15));
            make('strong',row,'',name);small(row,goal);
        }
        if(!c.graduated)coach(side,'key-point','Collect all five skills, then secure a majority in the day 90 vote to become a Bilingual Executive. Missed targets return each quarter.');
        const progress=section(side,'Office & plan unlocks');
        M.ranks.forEach((rank,i)=>{
            const row=make('div',progress,'mb-rank'+(i+1===c.level?' mb-active':''));
            icon(row,c.level>i?'circle-check':'lock');
            const words=make('div',row);
            make('strong',words,'',(i+1)+' · '+rank);
            small(words,M.perks[i]+' · '+M.safeguards[i+1][0]);
            small(words,M.mandates[i][2]);
        });
        const all=section(side,'Your bank so far');
        stats(all,[['Turns',fmt(state.round)],['Completed',fmt(state.completed)],['Net credits',signed(state.totalNet)]]);
        small(all,'Bank and career progress stay in this browser unless you choose to transfer them. Phone votes are temporary until you confirm a decision.');
        if(state.round || state.mentored.some(Boolean) || recover) {
            const reset=details(all,'Start over');
            p(reset,'This permanently clears your bank history, draft, skills and office upgrades on this device. Other tools and saved results stay intact.');
            button(reset,'Reset this bank',()=>{
                if(!save(M.initial(),true,true))return;
                for(const role of occupied.keys())occupied.set(role,0);
                resetBallot();study=null;archive=-1;show('bank');announce('A new bank is ready.');
            },'mb-action mb-bad','rotate-left','reset');
        }
        action('Continue',()=>show('bank'),'Quarter '+c.quarter+' · Day '+c.day);
    }
    const pages={bank,lab,board,history,career,deck,debrief};
    const headings={bank:'Bank',lab:'Plan',board:'Board',history:'Results',career:'Career',deck:'Review',debrief:'Decision result'};
    function show(next,preserve=false,playing=false) {
        pauseDebate();
        if(next==='history'&&!preserve)archive=-1;
        const focus=preserve?document.activeElement?.dataset.key:null,top=content.scrollTop;
        if(stage){window.AmrArt?.cancel(stage);stage=null;}
        if(view!==next) confirmed=override=false;
        view=next;
        dialog.dataset.view=view;
        announce('');
        content.replaceChildren();footer.replaceChildren();nav.replaceChildren();
        const c=M.career(state);
        bar.textContent='Q'+c.quarter+' · Day '+c.day+' · '+state.budget+' credits';
        content.setAttribute('aria-label',headings[view]);
        updateSaveStatus();
        pages[view](playing);
        notifyBoard();
        nav.hidden=view==='deck';
        if(!nav.hidden) for(const [name,text,glyph] of tabs) {
            const b=button(nav,text,()=>show(name),'mb-tab',glyph,'tab-'+name);
            if(name===(view==='debrief'?'history':view)) b.setAttribute('aria-current','page');
        }
        content.scrollTop=preserve?top:0;
        if(dialog.open&&!document.querySelector('dialog[open]:not(#amr-bank):focus-within')) {
            const active=focus&&Array.from(dialog.querySelectorAll('[data-key]')).find(el=>el.dataset.key===focus);
            (active||content).focus({preventScroll:true});
        }
    }
    function mount() {
        dialog=make('dialog',document.body);dialog.id='amr-bank';
        dialog.setAttribute('aria-labelledby','mb-name');
        const header=make('div',dialog,'mb-header');
        const left=make('div',header);
        const name=make('h2',left,'','Meridian Trust');name.id='mb-name';
        bar=make('p',left);
        const actions=make('div',header,'mb-tools');
        if(window.AmrBridge?.open) {
            const remote=button(actions,'Phone',b=>window.AmrBridge.open(b,'remote'),'mb-top','mobile-screen-button','phone');
            remote.setAttribute('aria-label','Phone controls');
        }
        const close=button(actions,'',()=>dialog.close(),'mb-top','xmark','close');
        close.setAttribute('aria-label','Close Meridian Trust');
        saveStatus=make('p',dialog,'mb-alert');saveStatus.setAttribute('role','status');
        status=make('p',dialog,'mb-status');status.setAttribute('role','status');
        content=make('div',dialog,'mb-scroll');
        content.tabIndex=-1;content.autofocus=true;content.setAttribute('role','region');
        const bottom=make('div',dialog,'mb-bottom');
        footer=make('div',bottom);
        nav=make('div',bottom,'mb-nav');
        nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Meridian Trust');
        dialog.addEventListener('keydown',e=>{
            if(e.key==='Escape'||e.key==='Enter'||e.key.startsWith('Arrow'))e.stopPropagation();
        });
        dialog.addEventListener('close',()=>{
            if(dialog.open)return;
            pauseDebate();
            if(stage)window.AmrArt?.cancel(stage);
            stage=null;study=null;archive=-1;resetBallot();
            notifyBoard();
            content.replaceChildren();footer.replaceChildren();nav.replaceChildren();
            if(invoker?.isConnected)invoker.focus({preventScroll:true});
            invoker=null;
        });
    }
    function open(trigger,tab='bank') {
        if(!dialog)mount();
        external();
        if(!dialog.open) {
            invoker=trigger?.focus?trigger:document.activeElement;
            dialog.showModal();
        }
        if(tab==='deck'){from='board';slide=0;}
        show(tabs.some(([id])=>id===tab)||tab==='deck'?tab:'bank');
    }
    window.AmrBank=Object.freeze({open,state:summary,present,reserve,release,brief,
        challenge:(seat,text)=>challenge(seat,text,true),
        backup:()=>M.restore(state),transferSummary,importBackup});
})();
