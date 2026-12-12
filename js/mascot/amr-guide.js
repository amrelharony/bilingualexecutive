/* Interactive guide. Demos point at live controls but only run the disposable
   What If models. Teaching criteria and decision notes stay on this browser. */
(() => {
    'use strict';
    const tidy = (s,n=180) => typeof s==='string' ? s.replace(/\s+/g,' ').trim().slice(0,n) : '';
    const number = n => n.toLocaleString('en-US',{maximumFractionDigits:3});
    const day = (plus=0) => {
        const d=new Date();
        d.setDate(d.getDate()+plus);
        return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    };
    const shortDate = stamp => new Date(stamp).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    const showMetric = m => {
        if (!m) return '';
        const n=Number.isFinite(m.value) ? number(m.value) : '';
        const unit=m.unit || '';
        const value=!n ? m.category || 'Unavailable' : unit.startsWith('$') ? '$'+n+unit.slice(1) : n+unit;
        return m.label+' '+value;
    };
    function intent(text) {
        const q=tidy(text,500).toLowerCase();
        if (/\b(teach (amr|you)|teach[- ]?back|test my (understanding|knowledge)|challenge me|quiz me|let me explain)\b/.test(q)) return 'teach';
        if (/\b(decision (log|journal|memory|notes?)|review my decisions?|why did (i|we) (choose|decide)|remember (this|my|our) decision|log (a|my|this) decision|follow up on)\b/.test(q)) return 'decisions';
        if (/\b(skill(s)? (profile|map)|my (strengths|weaknesses|patterns|leadership style)|practice profile|how do i lead)\b/.test(q)) return 'profile';
        if (/\b(show (your|the) (math|work)|explain (my |these |the |this )?(numbers?|math|calculations?|score)|how (did|do|was|is) .{0,35}(calculated?|computed?|score|number)|break down (the|my|this) (score|numbers?|result))\b/.test(q)) return 'numbers';
        if (/\b(show me how|give me a tour|guide me|walk me through|walkthrough|guided (tour|demo)|demo(nstrate)?( the| this| how| a)?|contradictions?|mixed signals|conflicting (results|assumptions)|what am i missing)\b/.test(q)) return 'guide';
        return null;
    }

    // A transparent, local rubric. No model infers ability or personality from
    // a verdict. Only completed practice checks contribute to the profile.
    const lessons = [
        ['lost applications','Customers leave the app before submitting. Which step would you change first?','What if the extra step prevents duplicate applications?',/onboard|applic|customer|journey|friction|click|screen|conversion|drop.?off|complet|abandon|form field/],
        ['late data','Two reports disagree about yesterday’s balances. How would you trace the difference?','What would you do if both refreshes succeeded?',/balanc|data|report|source|refresh|lineage|fresh|field/],
        ['unreported risk','A team reports green every week and misses release. What would you change?','How could you check whether people still fear reporting delays?',/team|delay|risk|blame|speak|safety|report|green|release/],
        ['slow delivery','A team finishes more tickets but customers wait longer. Where would you look?','What if cutting review time increases rework?',/ticket|review|work|queue|wait|handoff|deliver|cycle|flow|release/],
        ['the cost of control','A new review adds cost and days of waiting. How would you test its value?','Which safeguard must remain in place if the review changes?',/review|control|risk|cost|compliance|guardrail|approval|audit/],
        ['product ownership','A supplier runs a critical product. Who should own its next change, and why?','How would you test whether your team can take over?',/supplier|vendor|product|ownership|team|contract|depend/],
        ['a pilot investment','A pilot promises a high return. What evidence would justify expanding it?','What happens if only half the expected users adopt it?',/pilot|return|revenue|saving|adoption|benefit|roi|investment|cost|user/],
        ['a board briefing','The board has one minute. How would you explain why a technical change matters?','What decision would you ask the board to make today?',/board|cost|risk|benefit|revenue|decision|customer|saving|executive/],
        ['a lending decision','Loan decisions take too long. Which bottleneck would you tackle at Meridian?','How would you catch a rise in incorrect approvals?',/loan|application|approv|meridian|lend|queue|wait|borrow/],
        ['automation limits','An AI assistant is fast but sometimes wrong. What can it safely handle?','Who should stop it, and what would trigger that decision?',/\bai\b|automation|model|assistant|error|review|human|accuracy|wrong/]
    ];
    const criteria = [
        ['Name the issue','Tie your answer to a detail in the case.'],
        ['Show evidence','Name a measurement or observation you could check.',/\d|measur|compar|observ|interview|baseline|sample|count|track|rate\b|survey|logs?\b|time[ds]?\b|percentage|inspect|evidence/i],
        ['Choose an action','Say what you would change or test.',/\b(test|try|pilot|run|split|remove|reduce|stop|add|set|change|trace|assign|start|introduce|cut|review|check|verify|delay|increase|decrease|replace|switch|audit|automate|ask|keep|build|train|escalate|simplify|shorten|pause|limit|redesign|compare|instrument)\b/i],
        ['Protect against a downside','Describe when you would stop or change course.',/\b(if|unless|risk|trade.?off|but|while|however|guardrail|except|threshold|otherwise|until|rollback|worse|constraint|harm)\b/i],
        ['Plan a review','Name an owner and when to revisit the decision.',/\b(team|owner|manager|lead|analyst|director|officer|head|staff|engineer|operations|committee|board|i|we)\b.*\b(by|after|weekly|daily|monthly|tomorrow|next|every|week|days?|month|hours?)\b|\b(after|next|every|by)\b.*\b(team|owner|manager|lead|we|i|analyst|director)\b/i]
    ];
    const levels=['First pass','Trade-offs','Leadership review'];
    function mark(chapter,answer,level) {
        const text=tidy(answer,800).toLowerCase();
        const matches=criteria.map(([, ,re])=>(re || lessons[chapter-1][3]).test(text));
        const missing=matches.slice(0,level+3).findIndex(ok=>!ok);
        return {matches,missing};
    }
    function progression(prior,matched) {
        const attempts=(prior?.attempts || 0)+1;
        const hits=matched.map((ok,i)=>(prior?.hits?.[i] || 0)+Number(ok));
        const level=prior?.level || 0;
        const passed=matched.slice(0,level+3).every(Boolean);
        const misses=passed ? 0 : (prior?.misses || 0)+1;
        return {attempts,hits,level:Math.min(2,Math.max(0,level+(passed?1:misses>=2?-1:0))),misses:misses%2};
    }
    function review(item,records,now=day()) {
        const latest=item.taskKey && records.find(r=>r.snapshot.tool===item.tool && r.snapshot.taskKey===item.taskKey &&
            !r.preview && !r.historical && r.savedAt>item.baseline && r.savedAt>item.created);
        const current=latest?.snapshot?.metric;
        const prior=latest?.trend?.find(r=>r.savedAt===item.baseline)?.metric;
        const comparable=current && prior && current.label===prior.label && current.unit===prior.unit;
        const change=comparable ? showMetric(prior)+' → '+showMetric(current).slice(current.label.length+1) : '';
        return {latest:latest || null,change,due:!item.closed && Boolean(latest || item.due<=now)};
    }
    function explain(model) {
        const {fields,before,id}=model;
        const [head,other]=before.metrics;
        const get=path=>fields.find(f=>f.path===path)?.start;
        const {stage}=before;
        if (id==='expgap' && before.extra?.first) {
            const {first,weights,weightedGaps}=before.extra;
            return ['First touchpoint · '+first.benchmark+' benchmark − '+first.score+' score. Keep only a positive gap, giving '+number(first.gap)+'.',
                'Multiply by impact · '+number(first.gap)+' × '+number(first.weight)+' = '+number(first.weighted)+' points.',
                'All touchpoints · '+number(weightedGaps)+' points ÷ '+number(weights)+' total weight ≈ '+number(head.value)+'. Divide the unrounded gap by 9 for '+number(other.value)+'% CX debt.'];
        }
        if (id==='flow' && Number.isFinite(before.extra?.work)) {
            const {work,wait}=before.extra;
            return ['Add active work across all the steps · '+number(work)+other.unit+'.',
                'Include waiting · '+number(work)+' work + '+number(wait)+' waiting = '+number(other.value)+other.unit+'.',
                other.value ? 'Flow efficiency · '+number(work)+' ÷ '+number(other.value)+' × 100 ≈ '+number(head.value)+'%.' : 'With no elapsed time the tool reports 0% efficiency.'];
        }
        if (id==='mysteryshop' && stage?.result) {
            const {ownScore,rivalScore}=stage.result;
            const score=(side,total)=>{
                const [clicks,screens,inputs,mins]=['clicks','screens','fields','timeMin'].map(k=>get(side+'.'+k));
                const tags=Math.round((total-clicks-2*screens-1.5*inputs-2*mins)/5);
                return clicks+' clicks + '+screens+' screens × 2 + '+inputs+' fields × 1.5 + '+mins+' minutes × 2 + '+tags+' tags × 5 = '+number(total)+'.';
            };
            return ['Your journey · '+score('own',ownScore),'Rival · '+score('rival',rivalScore),
                number(ownScore)+' ÷ '+number(rivalScore)+' ≈ '+number(head.value)+'×. A ratio above 1 means more friction on your journey. Measure completion separately.'];
        }
        if (id==='roi' && stage?.results) {
            const {annualValue,totalInvestment}=stage.results;
            return ['Annual benefit · $'+number(get('inputs.revenue_generated'))+' revenue + $'+number(get('inputs.cost_avoided'))+' savings = $'+number(annualValue)+'.',
                'Investment · $'+number(get('inputs.squad_cost_per_week'))+' per week × '+number(get('inputs.duration_weeks'))+' weeks + $'+number(get('inputs.software_cost'))+' setup = $'+number(totalInvestment)+'.',
                'Year one · $'+number(annualValue)+' − $'+number(totalInvestment)+' = $'+number(other.value)+'.',
                totalInvestment ? 'Net benefit ÷ investment × 100 ≈ '+number(head.value)+'%.' : 'With no investment, the return percentage is undefined.'];
        }
        const values=fields.slice(0,3).map(f=>f.label+' · '+describe(f,f.start)).join(' / ');
        return ['Check these inputs · '+values+'.','Read the model output · '+before.metrics.map(showMetric).join(' / ')+'.',
            'Change one assumption in the comparison below. Check which outputs move and which stay the same.'];
    }
    const describe=(f,v)=>f.names?.[f.values?.indexOf(v)] ?? f.scale?.[v] ?? (typeof v==='number'?number(v):String(v));
    if (typeof module==='object' && module.exports) {
        module.exports={intent,lessons,mark,progression,review,explain};
        return;
    }

    const shell=()=>document.querySelector('.app-shell');
    const book=()=>shell()?._x_dataStack && window.Alpine?.$data(shell());
    const tools=()=>Object.values(book()?.tools || {}).flat();
    const label=id=>tools().find(t=>t.id===id)?.label || id;
    const panel=id=>id && shell()?.querySelector('[x-show="currentTab === \''+CSS.escape(id)+'\'"]');
    function current() {
        const b=book();
        if (!b || b.showLanding || b.vipTerminal?.active || b.viewMode!=='tools' || b.currentTab==='dashboard') return;
        return b.currentTab;
    }
    const visible=el=>el?.isConnected && el.getClientRects().length && !el.closest('[hidden],[inert]') &&
        getComputedStyle(el).visibility!=='hidden';
    const live=id=>{
        if (current()!==id) return;
        const result=window.AmrToolActivity?.lastOutcome();
        return result?.tool===id && !result.historical ? result : null;
    };
    const records=()=>window.AmrResultMemory?.all() || [];
    const storage=window.safeStorage;
    const practiceKey='amr-practice-v1';
    // Separate linked profiles, without using a link code as a storage key.
    const noteKey=()=>{
        const epoch=storage?.getJSON('bilingual_amr_link_v1')?.epoch;
        return 'amr-decisions-v1/'+(window.AmrMemorySync?.state().linked && /^[\da-f-]{36}$/i.test(epoch) ? epoch : 'device');
    };
    const session=new Map();
    const read=key=>session.get(key) || storage?.getJSON(key);
    function save(key,data) {
        if (storage?.setJSON(key,data)) session.delete(key);
        else session.set(key,data);
        window.dispatchEvent(new Event('amr-guide-change'));
    }
    const practices=()=>read(practiceKey) || {};
    const notes=()=>{
        const data=read(noteKey());
        return Array.isArray(data) ? data.filter(item=>item && typeof item.text==='string' && typeof item.reason==='string' &&
            typeof item.tool==='string' && /^\d{4}-\d{2}-\d{2}$/.test(item.due)) : [];
    };
    function reviewDue(tool) {
        const items=notes().filter(i=>!i.closed && (!tool || i.tool===tool));
        if (!items.length) return false;
        const recent=records();
        return items.some(i=>review(i,recent).due);
    }
    function guidance(tool,question='') {
        const context={tool,outcome:tool && live(tool)};
        const info=window.AmrCoach.guidance(context,question);
        const chapter=info.track.chapter;
        const practice=practices()[chapter];
        const prefs=window.AmrCoach.preferences();
        const level=practice?.level || 0;
        const title=label(info.id);
        const result=live(info.id);
        if (result?.preview) {
            info.focus=null;
            info.link=null;
        }
        const record=info.focus && !info.focus.preview && !info.focus.otherTask && info.focus.savedAt
            ? info.focus : null;
        return {...info,title,chapter,prefs,level,practice,record,result};
    }
    function example(id,actual=false) {
        try {
            if (actual && !live(id)) return null;
            if (!actual) return window.AmrScenarioModels?.sample?.(id) || window.AmrScenarioModels?.create(id);
            return window.AmrScenarioModels?.create(id,window.Alpine.$data(panel(id)));
        } catch {
            // Some models require a completed selection before a trial is valid.
            return null;
        }
    }
    const fieldSelector='input:not([type=hidden],[type=password],[type=file],[type=submit],[type=button],[type=reset]),select,textarea,[role=radio],button[aria-pressed],[data-amr-choice],[data-sim-choice],[data-sim-option]';
    function controls(id) {
        return [...(panel(id)?.querySelectorAll(fieldSelector) || [])].filter(el=>!el.disabled && visible(el) &&
            !el.closest('nav,.run-review,.forge-view-switch,.forge-field-guide,.study-segments,[role=tablist],.radar-page-picker,.radar-page-moves'));
    }
    function fieldName(el) {
        const caption=[...(el?.labels?.[0]?.childNodes || [])].find(n=>n.nodeType===3 && n.textContent.trim())?.textContent;
        return tidy(el?.getAttribute('aria-label') || caption ||
            el?.placeholder || el?.getAttribute('x-model')?.split('.').pop()?.replace(/([a-z])([A-Z])/g,'$1 $2'),55);
    }
    function anticipate(info) {
        const {id,record,track,prefs,level,result}=info;
        if (reviewDue(id)) return ['Check your decision','A review date or a new run is ready. Compare it with the reason you recorded before deciding what to change.','decisions'];
        if (result?.preview) return ['Working with an example','Try changing a single assumption. Keep this run separate from your own measurements.','numbers'];
        if (result && record) {
            if (info.link?.mixed) return ['Check a possible conflict',info.link.question,'numbers'];
            return [record.snapshot.tone==='caution' ? 'Check the weak point' : 'Validate your result',
                record.snapshot.nextStep || track.together,'numbers'];
        }
        if (current()===id) {
            const incomplete=controls(id).find(el=>el.validity && !el.validity.valid);
            if (incomplete) return ['Before you run',(fieldName(incomplete) || 'A field')+' still needs a valid value. Check the format and unit.'];
        }
        if (record) return ['Before your next run','Keep the same task and change one assumption so your saved result is comparable.'];
        const advice=track.steps.find(([key])=>key===id)?.[1];
        const perspective=prefs.perspective==='technology' ? track.technology : track.business;
        return level===2 ? ['Ready for a challenge?',lessons[info.chapter-1][2],'teach'] :
            ['Where to start',advice || (prefs.perspective==='both'?track.together:perspective)];
    }

    // These nodes never enter an Alpine workspace. Guide inputs, even on
    // mobile, cannot count as edits, calculate results or start a simulation.
    const el=(tag,text,cls)=>{
        const node=document.createElement(tag);
        if (cls) node.className=cls;
        if (text!=null) node.textContent=text;
        return node;
    };
    const wrap=(cls,...children)=>{
        const node=el('div',null,cls);
        node.append(...children.filter(Boolean));
        return node;
    };
    const card=(...children)=>wrap('ag-card',...children);
    const row=(...children)=>wrap('ag-row',...children);
    const h=text=>el('h3',text);
    const p=text=>el('p',text);
    const note=text=>el('p',text,'ag-note');
    const eyebrow=text=>el('small',text,'ag-eyebrow');
    const button=(text,fn,cls)=>{
        const b=el('button',text,cls);
        b.type='button';
        b.addEventListener('click',fn);
        return b;
    };
    const labelField=(text,input)=>{
        const caption=el('label',text);
        caption.append(input);
        return caption;
    };
    const status=()=>{
        const out=el('div',null,'ag-status');
        out.setAttribute('role','status');
        return out;
    };
    const option=(value,text)=>Object.assign(el('option',text),{value});
    function sprite(pose,activity) {
        const node=el('span',null,'ag-amr');
        node.setAttribute('aria-hidden','true');
        node.hidden=storage?.get('amr-page-visible')==='false' || !window.AmrArt;
        if (!node.hidden) window.AmrArt.paint(node,pose,null,activity);
        return node;
    }
    function release(node) {
        node.querySelectorAll('.ag-amr').forEach(s=>window.AmrArt?.cancel(s));
    }
    const tabs={guide:'Guide',numbers:'Numbers',teach:'Teach',decisions:'Decisions',profile:'Skills'};
    let active;
    function dialog(id,title,trigger) {
        const d=el('dialog',null,'amr-guide');
        d.id=id;
        d.setAttribute('aria-label',title);
        document.body.append(d);
        const ac=new AbortController();
        const listen=(target,type,fn)=>target?.addEventListener(type,fn,{signal:ac.signal});
        const close=()=>{if (d.open) d.close();};
        const state={d,listen,close};
        active=state;
        listen(window,'amr-sync-scope-change',close);
        d.addEventListener('close',()=>{
            ac.abort();
            release(d);
            d.remove();
            if (active===state) {
                active=null;
                if (trigger?.isConnected && !state.leaving) trigger.focus({preventScroll:true});
            }
        },{once:true});
        return state;
    }
    const selectTool=(id,select)=>{
        const picker=el('select');
        const catalog=tools().sort((a,b)=>a.label.localeCompare(b.label));
        for (const t of catalog) picker.append(option(t.id,t.label));
        picker.value=id;
        picker.addEventListener('change',()=>select(picker.value));
        return labelField('Tool',picker);
    };
    function open(trigger,mode='guide',question='',tool=current()) {
        if (active?.d.open || !window.AmrCoach?.guidance) return;
        if (!Object.hasOwn(tabs,mode)) mode='guide';
        if (/\bonboard|friction/i.test(question) && mode==='guide') tool='mysteryshop';
        const state=dialog('amr-guide','Work with Amr',trigger);
        const {d,listen,close}=state;
        let info=guidance(tool,question);
        const title=el('h2','Work with Amr');
        const top=el('header');
        const exit=button('×',close,'ag-close');
        exit.setAttribute('aria-label','Close guide');
        exit.autofocus=true;
        top.append(title,exit);
        const nav=wrap('ag-tabs');
        const content=wrap('ag-content');
        content.tabIndex=-1;
        function render(tab,selected=info.id,initial=false) {
            if (!initial) info=guidance(selected);
            mode=tab;
            release(content);
            content.replaceChildren();
            for (const b of nav.children) b.setAttribute('aria-pressed',String(tabs[mode]===b.textContent));
            if (tab!=='profile') content.append(selectTool(info.id,id=>render(mode,id)));
            if (tab==='guide') overview(content,info,render,state);
            if (tab==='numbers') numbers(content,info,render,state);
            if (tab==='teach') teach(content,info,render);
            if (tab==='decisions') decisions(content,info,render);
            if (tab==='profile') profile(content,info,render);
            content.scrollTop=0;
            if (d.open) content.focus({preventScroll:true});
        }
        for (const [key,name] of Object.entries(tabs)) nav.append(button(name,()=>render(key)));
        d.append(top,nav,content);
        render(mode,info.id,true);
        const fit=()=>{
            const v=window.visualViewport;
            const keyboard=v && v.scale===1 && window.innerHeight-v.height>100;
            d.classList.toggle('ag-typing',Boolean(keyboard));
            if (keyboard) {
                d.style.setProperty('--ag-top',v.offsetTop+'px');
                d.style.setProperty('--ag-height',v.height+'px');
                if (content.contains(document.activeElement)) document.activeElement.scrollIntoView({block:'nearest'});
            }
        };
        listen(window.visualViewport,'resize',fit);
        listen(window.visualViewport,'scroll',fit);
        listen(window,'hashchange',close);
        d.showModal();
        fit();
    }

    function evidence(info) {
        const {link}=info;
        if (!link) return;
        const item=card(eyebrow(link.mixed?'Possible conflict':'Related warnings'),h(link.question));
        for (const r of link.evidence) item.append(note(label(r.snapshot.tool)+' · '+shortDate(r.savedAt)),p(r.snapshot.caption));
        item.append(p(link.test),note(link.caveat));
        return item;
    }
    function related(info,render) {
        const item=card(eyebrow('Next in this chapter'));
        for (const step of info.steps.slice(0,2)) item.append(button(step.label+' →',()=>render('guide',step.tool)),note(step.reason));
        return item;
    }
    function launch(info,state,numeric=false) {
        if (info.locked) return note('This tool requires VIP access. You can practice the chapter case here or choose another tool.');
        const same=info.id===current();
        const text=(same?'Start':'Open tool and start')+(numeric?' number tour':' guided tour');
        return button(text,()=>start(info,state,numeric),'ag-main');
    }
    function overview(content,info,render,state) {
        const [heading,hint,mode]=anticipate(info);
        const {id,track,record,prefs}=info;
        const lead=card(wrap('ag-lead',sprite('key-point'),wrap('ag-stack',eyebrow('Chapter '+info.chapter+' · '+track.name),h(heading),p(hint))),
            mode && button(mode==='decisions'?'Review decision':mode==='teach'?'Try the case':'Show the numbers',()=>render(mode)));
        content.append(lead);
        const how=card(h(info.title),p(id==='mysteryshop'?'Follow an account opening, compare two journeys and try removing a step.':
            tidy(tools().find(t=>t.id===id)?.desc) || track.together),
            launch(info,state),!info.locked && note('Amr points to the real controls. Examples run separately. Stop or take over at any step.'));
        if (prefs.depth==='detailed') how.append(note(track.technology),note(track.together));
        content.append(how);
        if (record) content.append(card(eyebrow((info.result?'Current':'Last saved in this tool')+' · '+shortDate(record.savedAt)),
            p(record.snapshot.caption),row(button('Explain result',()=>render('numbers')),button('Log a decision',()=>render('decisions')))));
        const link=evidence(info);
        if (link) lead.after(link);
        content.append(related(info,render));
    }

    function suggestion(f) {
        if (f.values) return f.values.find(v=>v!==f.start) ?? f.start;
        const nudge=f.nudge || Math.max(f.step,Math.round(f.start*.2));
        const dir=f.start+nudge<f.min || f.start+nudge> (f.max ?? Infinity) ? -nudge : nudge;
        return Math.max(f.min,Math.min(f.max ?? Infinity,Number((f.start+dir).toFixed(4))));
    }
    function comparison(model,index=0) {
        const wrapTrial=wrap('ag-stack');
        const select=el('select');
        model.fields.forEach((f,i)=>select.append(option(i,f.label)));
        select.value=String(index);
        const changes=wrap('ag-stack');
        const output=status();
        function selectField() {
            const i=Number(select.value);
            const f=model.fields[i];
            const next=suggestion(f);
            const editor=el(f.values?'select':'input');
            if (f.values) {
                f.values.forEach((v,k)=>editor.append(option(k,describe(f,v))));
                editor.value=String(f.values.indexOf(next));
            } else {
                editor.type='number';
                editor.inputMode=f.step>=1?'numeric':'decimal';
                editor.min=f.min;
                if (f.max!=null) editor.max=f.max;
                editor.step=f.step>=1?1:'any';
                editor.value=next;
            }
            const calculate=()=>{
                const value=f.values?f.values[Number(editor.value)]:editor.valueAsNumber;
                let result;
                try {result=model.trial(i,value);} catch { /* Invalid or incomplete combination. */ }
                if (!result) {
                    output.textContent='Choose a valid value'+(f.values?'.':' from '+f.min+(f.max!=null?' to '+f.max:' or higher')+'.');
                    return;
                }
                output.replaceChildren();
                result.metrics.forEach((m,k)=>{
                    const before=model.before.metrics[k];
                    const text=showMetric(before)+' → '+showMetric(m).slice(m.label.length+1);
                    output.append(el('strong',text));
                });
                if (result.transfer) output.append(note(result.transfer));
                if (model.id==='mysteryshop') {
                    const clicks=Number(result.extra.own);
                    const steps=wrap('ag-journey');
                    steps.setAttribute('aria-hidden','true');
                    for (let j=0;j<Math.min(clicks,12);j++) steps.append(el('i'));
                    output.append(steps,note(number(clicks)+' clicks on your journey · '+number(result.extra.rival)+' on the rival journey.'));
                }
            };
            changes.replaceChildren(labelField('Try instead of '+describe(f,f.start),editor));
            editor.addEventListener('input',calculate);
            calculate();
        }
        select.addEventListener('change',selectField);
        wrapTrial.append(labelField('Change one assumption',select),changes,output);
        selectField();
        return wrapTrial;
    }
    function numbers(content,info,render,state) {
        const {record,result,id,track}=info;
        const model=result && example(id,true);
        if (result && model) {
            const list=el('ol');
            explain(model).forEach(line=>list.append(el('li',line)));
            content.append(card(eyebrow(result.preview?'Example values':'Current calculation'),h(info.title),list,
                launch(info,state,true)),card(h('Try a different assumption'),note('This comparison leaves the original run unchanged.'),comparison(model)));
        } else if (record || result) {
            const s=record?.snapshot || result;
            const item=card(eyebrow(record?(result?'Current result':'Last saved in this tool')+' · '+shortDate(record.savedAt):'Example'),
                h(s.caption));
            const metrics=[s.metric,...(s.measures || [])].filter(Boolean);
            for (const m of metrics) item.append(p(showMetric(m)));
            const saved=records().find(r=>record && r.savedAt===record.savedAt && r.snapshot.tool===id && r.snapshot.taskKey===s.taskKey);
            const before=saved?.trend?.at(-1)?.metric;
            if (before && s.metric && before.label===s.metric.label && before.unit===s.metric.unit) {
                const delta=s.metric.value-before.value;
                item.append(note('Previous run · '+showMetric(before)),p('Change · '+number(s.metric.value)+' − '+number(before.value)+' = '+number(delta)+' '+(before.unit==='%'?'percentage points':before.unit)));
            }
            item.append(p(s.nextStep || track.together),
                note(result?'Use the tool’s own output to check this result.':'Saved summaries do not include the original form. Rerun this task to inspect the live inputs.'));
            content.append(item);
        } else content.append(card(h('No run selected'),p('Finish a run here to review your actual result. The tour can show you where to begin.'),launch(info,state)));
        const link=evidence(info);
        if (link) content.append(link);
        if (!model) {
            const sample=!info.locked && example(id);
            if (sample) content.append(card(eyebrow('Separate example'),comparison(sample),note('Only the example changes here.')));
        }
        content.append(row(button('Record a decision',()=>render('decisions')),button('Teach it back',()=>render('teach'))),related(info,render));
    }

    function teach(content,info,render) {
        const {chapter,level,track}=info;
        const [topic,prompt,challenge]=lessons[chapter-1];
        const heading=wrap('ag-lead',sprite('listen-close'),wrap('ag-stack',eyebrow(levels[level]+' · '+track.name),h('Teach Amr about '+topic),p(prompt)));
        const answer=el('textarea');
        answer.rows=4;
        answer.maxLength=800;
        answer.placeholder='I would … because … I would check …';
        const feedback=status();
        const task=card(heading);
        const focus=info.record?.snapshot;
        if (focus) task.append(note('You can draw on your '+info.title+' result. '+focus.caption));
        if (level>0) task.append(p(challenge));
        if (level===2) task.append(p('Who owns the next review, and when should they check back?'));
        const check=button('Check my answer',()=>{
            if (tidy(answer.value,800).length<24) {
                feedback.textContent='Write a full sentence about this case so I can check it.';
                answer.focus();
                return;
            }
            const {matches,missing}=mark(chapter,answer.value,level);
            const history=practices();
            const updated={...progression(history[chapter],matches),tool:info.id};
            save(practiceKey,{...history,[chapter]:updated});
            const response=missing===-1 ? 'You covered the checklist.' : criteria[missing][1];
            release(heading);
            heading.firstChild.replaceWith(sprite(missing===-1?'agree':'listen-close'));
            feedback.replaceChildren(h(response));
            matches.slice(0,level+3).forEach((ok,i)=>feedback.append(note((ok?'Found · ':'Check · ')+criteria[i][0])));
            feedback.append(p(missing===-1 ? (level===2?'Could a colleague reproduce your evidence?':challenge) : track.together),
                note('Next practice · '+levels[updated.level]),row(button('Next round',()=>render('teach')),button('View skills',()=>render('profile'))));
            if (session.has(practiceKey)) feedback.append(note('Storage unavailable. Practice counts last only for this visit.'));
            check.disabled=true;
            answer.blur();
            feedback.scrollIntoView({block:'nearest'});
        },'ag-main');
        answer.addEventListener('input',()=>{check.disabled=false;feedback.replaceChildren();});
        task.append(labelField('Your explanation',answer),note('Checklist · '+criteria.slice(0,level+3).map(([title])=>title).join(' · ')),
            note('Word cues cannot grade correctness. Only checklist totals stay on this browser.'),check,feedback);
        content.append(task);
    }
    function profile(content,info,render) {
        const items=Object.entries(practices()).filter(([key,x])=>lessons[key-1] && Array.isArray(x?.hits) && x.attempts>0);
        const count=items.reduce((sum,[,x])=>sum+x.attempts,0);
        const history=notes();
        const checked=history.filter(item=>item.closed);
        if (history.length) {
            const topics=new Map();
            for (const item of history) {
                const key=window.AmrCoach.chapterFor(item.tool);
                if (key) topics.set(key,(topics.get(key)||0)+1);
            }
            const top=[...topics.entries()].sort((a,b)=>b[1]-a[1])[0];
            const recurring=top && top[1]>=2 && [...topics.values()].filter(n=>n===top[1]).length===1;
            const lead=recurring?'You return to '+lessons[top[0]-1][0]:'Your decision habits';
            const reviewed=checked.length+' of '+history.length+' decisions reviewed.';
            const habits=card(eyebrow('Decision journal'),h(lead),p(reviewed));
            if (recurring) habits.append(note(top[1]+' entries in chapter '+top[0]+'. '+lessons[top[0]-1][2]));
            if (reviewDue()) habits.append(button('Review pending decisions',()=>render('decisions')));
            content.append(habits);
        }
        const summary=card(eyebrow('Practice profile'),h(count?count+(count===1?' explanation':' explanations')+' checked':'Find your decision style'),
            p('Amr looks for habits in practice answers on this browser. The checklist uses word cues and cannot assess ability.'));
        if (count) {
            const hits=criteria.map(([name,hint],i)=>({name,hint,n:items.reduce((sum,[,x])=>sum+x.hits[i],0)})).sort((a,b)=>b.n-a.n);
            const strong=hits.filter(x=>x.n===hits[0].n).map(x=>x.name);
            if (hits[0].n>0) summary.append(h('Most frequent · '+strong.join(' / ')));
            for (const x of hits) {
                const meter=el('progress');
                meter.max=count;
                meter.value=x.n;
                summary.append(labelField(x.name+' · '+x.n+' of '+count,meter));
            }
            summary.append(p(hits.at(-1).n===count?'Try a new chapter and test the approach there.':'Next practice · '+hits.at(-1).hint));
        }
        summary.append(button('Teach Amr',()=>render('teach'),'ag-main'));
        content.append(summary);
        if (items.length) {
            const levelsCard=card(h('Practice by chapter'),note('Cover the checklist to move up. Two incomplete checks ease the next challenge.'));
            for (const [key,x] of items) {
                const t=tools().find(t=>t.id===x.tool);
                if (t) levelsCard.append(button('Ch. '+key+' · '+lessons[key-1][0]+' · '+levels[x.level],()=>render('teach',t.id)));
            }
            const clear=button('Reset practice totals…',()=>{
                clear.replaceWith(row(button('Confirm reset',()=>{save(practiceKey,{});render('profile');}),button('Cancel',()=>render('profile'))));
            });
            levelsCard.append(clear);
            content.append(levelsCard);
        }
    }

    function decisions(content,info,render) {
        const key=noteKey();
        const recent=records();
        const list=notes().map(i=>{const {due,latest,change}=review(i,recent);return {...i,ready:due,latest,change};});
        const refresh=()=>render('decisions');
        function update(id,patch) {
            save(key,notes().flatMap(item=>item.created!==id ? [item] : patch ? [{...item,...patch}] : []));
            refresh();
        }
        const currentRecord=info.record;
        const form=el('form',null,'ag-card');
        const text=Object.assign(el('input'),{type:'text',required:true,maxLength:180,placeholder:'Remove one duplicate field'});
        const reason=Object.assign(el('textarea'),{required:true,rows:2,maxLength:400,placeholder:'What evidence supports it? What would change your mind?'});
        const due=Object.assign(el('input'),{type:'date',required:true,value:day(7),min:day()});
        const attach=Object.assign(el('input'),{type:'checkbox',checked:Boolean(info.result && currentRecord)});
        const add=el('button','Save decision','ag-main');
        add.type='submit';
        const message=status();
        form.append(h('Decision for '+info.title),labelField('What did you choose?',text),labelField('Why?',reason),
            labelField('Review on',due));
        if (currentRecord?.snapshot.taskKey) {
            const link=el('label',null,'ag-link');
            link.append(attach,el('span','Review after the next run of this task · '+shortDate(currentRecord.savedAt)+' · '+currentRecord.snapshot.caption));
            form.append(link);
        }
        form.append(note('Decisions and reasons stay on this browser. Amr flags them here on the review date or after a new result for the linked task.'),add,message);
        form.addEventListener('submit',event=>{
            event.preventDefault();
            if (!tidy(text.value) || !tidy(reason.value,400)) {message.textContent='Add a decision and a reason.';return;}
            if (key!==noteKey()) return;
            const record=attach.checked && currentRecord;
            const created=window.AmrMemorySync?.timestamp() || Date.now();
            const item={tool:info.id,text:tidy(text.value),reason:tidy(reason.value,400),due:due.value,created,
                taskKey:record?.snapshot?.taskKey || '',baseline:record?.savedAt || 0};
            save(key,[item,...notes()]);
            refresh();
        });
        const queue=wrap('ag-stack');
        const sorted=list.sort((a,b)=>Number(b.ready)-Number(a.ready) || Number(!!a.closed)-Number(!!b.closed) || b.created-a.created);
        for (const item of sorted) {
            const when=shortDate(item.closed || item.due+'T12:00:00');
            const flag=item.closed?'Reviewed':item.ready?'Ready to review':'Review';
            const block=card(eyebrow(label(item.tool)+' · '+flag+' · '+when),h(item.text),p(item.reason));
            if (!item.closed && item.latest) {
                const s=item.latest.snapshot;
                block.append(h('New run · '+shortDate(item.latest.savedAt)),p(s.caption));
                if (item.change) block.append(p('Since your decision · '+item.change));
                block.append(note(s.nextStep || 'Compare this result with your original reason.'));
            }
            if (!item.closed && item.ready) block.append(p('Does your original reason still hold?'));
            if (item.followup) block.append(note('Review · '+item.followup));
            const controls=row();
            if (!item.closed) {
                const followup=Object.assign(el('textarea'),{rows:2,maxLength:320,placeholder:'Keep, change or reverse? Why?'});
                const reviewForm=card(labelField('Review note',followup),
                    row(button('Finish review',()=>update(item.created,{closed:Date.now(),followup:tidy(followup.value,320)}),'ag-main'),
                        button('Cancel',()=>reviewForm.hidden=true)));
                reviewForm.hidden=true;
                block.append(reviewForm);
                controls.append(button('Review',()=>{reviewForm.hidden=false;followup.focus();}),
                    button('Revisit tool',()=>render('guide',item.tool)));
            } else controls.append(button('Reopen',()=>update(item.created,{closed:null})));
            const remove=button('Delete…',()=>{
                controls.replaceChildren(button('Delete this decision',()=>update(item.created,null)),button('Cancel',refresh));
            });
            controls.append(remove);
            block.append(controls);
            queue.append(block);
        }
        if (session.has(key)) content.append(note('Storage unavailable. Your decisions last only for this visit.'));
        if (list.length) content.append(row(h('Decision log · '+list.length),button('Add decision',()=>text.focus())),queue);
        content.append(form);
    }

    function walk(info,root,model,numeric) {
        const fields=controls(info.id);
        const find=selector=>[...root.querySelectorAll(selector)].find(visible);
        const title=find('h2,h3,h1') || fields[0] || root;
        const submit=find('.shop-primary,[data-forge-run],[data-radar-run],[data-amr-run] button[type=submit],button[data-amr-run],button[type=submit],.forge-primary,.radar-primary') ||
            find('button[data-amr-choice],button[data-sim-choice],button[data-sim-option]');
        const output=find('.shop-verdict strong,.report-origin,.tool-result-summary,.radar-result-note,.sim-model-note,.sim-outcome h3,.radar-report-nav,[id$="-report"] h3,[x-show="result"] h3,[x-show="analysis"] h3');
        const end=(numeric && output) || submit || output || fields.at(-1) || title;
        const steps=[];
        function add(target,heading,body,trial=false,sample='') {
            if (target) steps.push({target,heading,body,trial,sample:numeric?'':sample});
        }
        const lines=model ? explain(model) : [];
        if (info.id==='mysteryshop' && model) {
            if (!numeric) add(find('.shop-journey input'),'Name one task','Use the same start and finish in both apps. The example appears over each control and leaves your inputs intact.',false,'Open a current account');
            add(find('#shop-own-clicks'),'Follow the customer',lines[0],false,String(model.before.extra.own));
            add(find('#shop-rival-clicks'),'Follow the rival journey',lines[1],false,String(model.before.extra.rival));
            add(end,'Compare friction',lines[2]);
        } else if (info.id==='expgap' && model?.before.extra?.first) {
            const score=find('[x-model\\.number="tp.score"]');
            const benchmark=find('[x-model\\.number="tp.benchmark"]');
            add(score || title,'Check the first gap',lines[0]);
            add(benchmark || score || title,'Weight the difference',lines[1]);
            add(end,'Read the experience gap',lines[2]);
        } else if (info.id==='flow' && Number.isFinite(model?.before.extra?.work)) {
            add(find('[x-model="step.work"]') || title,'Add work time',lines[0]);
            add(find('[x-model="step.wait"]') || title,'Add waiting time',lines[1]);
            add(end,'Measure efficiency',lines[2]);
        } else if (info.id==='roi' && model) {
            add(find('#forge-roi-revenue-generated'),'Add up annual benefits',lines[0]);
            add(find('#forge-roi-squad-cost-per-week'),'Price the pilot',lines[1]);
            add(end,'Check the return',lines.slice(2).join(' '));
        } else {
            const problem=info.track.steps.find(([key])=>key===info.id)?.[1] || info.track.business;
            add(title,info.title,problem);
            const used=new Set();
            for (const target of fields) {
                const path=[...target.attributes].find(a=>a.name.startsWith('x-model'))?.value?.replace(/^\$data\./,'');
                const field=path && model?.fields.find(f=>f.path===path);
                const name=field?.label || fieldName(target);
                if (!name || used.has(name)) continue;
                used.add(name);
                const detail=field ? field.label+' · '+describe(field,field.start)+'. Check this against the same time period and unit.' :
                    target.validity && !target.validity.valid ? 'This field needs a valid value before you can continue.' :
                    target.matches('select,button,[role=radio],input[type=checkbox],input[type=radio]') ? 'Choose what you observed in one real case. Keep that case fixed for the next choice.' :
                    target.type==='number' || target.type==='range' ? 'Check the unit, the time period and whether zero is a real measurement.' :
                    'Use one concrete case you can revisit. Leave names and identifying details out.';
                add(target,name,detail,false,field && target.matches('input[type=number]')?describe(field,field.start):'');
                if (used.size>=3) break;
            }
            if (!used.size) {
                const action=find('button:not([disabled]),summary,[role=button],a[href]');
                add(fields[0] || action,'Inspect the first choice',info.track.technology);
            }
            add(end,model?'Read the calculation':'Before you decide',model?lines[1]:info.track.together);
        }
        if (model) add(end,'Change one assumption',info.id==='mysteryshop'?
            'Try removing two clicks. Fewer steps may help completion. Verify that with real customers.':'Compare the new output with the baseline.',true);
        add(end,'What would you test next?',info.level===2?lessons[info.chapter-1][2]:info.track.together);
        return steps;
    }

    function showTour(info,root,model,numeric) {
        const steps=walk(info,root,model,numeric);
        const {d,listen,close}=dialog('amr-guide-tour',info.title+' guided tour');
        const ring=wrap('ag-ring');
        ring.setAttribute('aria-hidden','true');
        const heading=el('h2');
        heading.id='ag-step';
        const count=eyebrow('');
        const quit=button('×',close,'ag-close');
        quit.setAttribute('aria-label','Stop guided tour');
        const figure=sprite('walk-right');
        const top=wrap('ag-tour-lead',figure,wrap('ag-stack',count,heading),quit);
        const body=wrap('ag-step-body');
        let trial;
        const back=button('Back',()=>move(index-1));
        const forward=button('Next',()=>index===steps.length-1?close():move(index+1),'ag-main');
        const takeover=button('Take over',()=>{
            let target=steps[index].target;
            if (steps[index].trial) {
                // Handoff follows the assumption under review, without copying
                // the trial value into the user's live inputs.
                const path=model.fields[Number(trial.querySelector('select').value)]?.path;
                const shop=info.id==='mysteryshop' && path && document.getElementById('shop-'+path.replace('.','-'));
                const exact=controls(info.id).find(el=>[...el.attributes].some(a=>
                    a.name.startsWith('x-model') && a.value.replace(/^\$data\./,'')===path));
                target=(visible(shop) && shop) || exact || controls(info.id)[0] || target;
            }
            const input=target.matches('input,select,textarea,button,summary,[tabindex]') ? target : controls(info.id)[0];
            close();
            if (input && visible(input)) {
                input.focus({preventScroll:true});
                input.scrollIntoView({block:'center',behavior:'instant'});
            }
        });
        const actions=wrap('ag-actions',back,takeover,forward);
        const box=wrap('ag-tour-card',top,body,actions);
        box.setAttribute('aria-labelledby','ag-step');
        heading.tabIndex=-1;
        d.append(ring,box);
        let index=0,timer;
        function position(align) {
            if (!d.open) return;
            if (current()!==info.id || !root.isConnected) {close();return;}
            const target=steps[index].target;
            if (!visible(target)) {ring.hidden=true;return;}
            const vp=window.visualViewport;
            const height=vp?.scale===1 ? vp.height : window.innerHeight;
            const top=vp?.scale===1 ? vp.offsetTop : 0;
            const width=window.innerWidth;
            d.style.setProperty('--ag-height',height+'px');
            d.style.setProperty('--ag-top',top+'px');
            if (align) target.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
            const rect=target.getBoundingClientRect();
            const room=Math.max(rect.left,width-rect.right)-24;
            const wide=(width>=860 || (width>=600 && height<500)) && room>=Math.min(width*.44,400);
            const left=rect.left+rect.width/2<width/2;
            const above=rect.top+rect.height/2<top+height/2;
            box.classList.toggle('ag-top',!above && !wide);
            box.classList.toggle('ag-side',wide);
            box.classList.toggle('ag-left',wide && !left);
            const visibleTop=Math.max(rect.top-top,0);
            const visibleLeft=Math.max(rect.left,0);
            const w=Math.min(rect.right,width)-visibleLeft;
            const h=Math.min(rect.bottom-top,height)-visibleTop;
            const space=above ? height-(rect.bottom-top) : rect.top-top;
            box.style.maxHeight=!wide ? Math.max(height*.42,Math.min(space-22,height*.72))+'px' : '';
            ring.hidden=w<=0 || h<=0;
            Object.assign(ring.style,{left:(visibleLeft-5)+'px',top:(visibleTop-5)+'px',width:(w+10)+'px',height:(h+10)+'px'});
            if (align && !figure.hidden) {
                clearTimeout(timer);
                window.AmrArt.paint(figure,left?'walk-left':'walk-right');
                const point=()=>window.AmrArt.paint(figure,'point-'+(left?'left':'right')+'-'+(wide?'middle':above?'up':'down'));
                if (matchMedia('(prefers-reduced-motion: reduce)').matches || window.AmrLife?.mode==='quiet') point();
                else timer=setTimeout(point,430);
            }
        }
        function move(n) {
            index=n;
            const item=steps[n];
            ring.textContent=item.sample;
            const last=n===steps.length-1;
            count.textContent=(numeric && !info.result?.preview?'Your calculation':model?'Example':'Guided tour')+' · '+(n+1)+' of '+steps.length;
            heading.textContent=item.heading;
            body.replaceChildren(p(item.body));
            if (item.trial) {
                trial ||= comparison(model);
                body.append(trial);
            }
            if (last) {
                const step=info.steps.find(s=>!s.locked);
                if (step) body.append(note(step.reason),button('Guide me through '+step.label,()=>{
                    close();
                    open(null,'guide','',step.tool);
                }));
                body.append(button('Teach it back',()=>{close();open(null,'teach','',info.id);}));
            }
            back.disabled=!n;
            forward.textContent=last?'Finish':'Next';
            body.scrollTop=0;
            position(true);
            heading.focus({preventScroll:true});
        }
        listen(window,'hashchange',close);
        listen(window,'resize',()=>position(false));
        listen(window.visualViewport,'resize',()=>position(false));
        listen(window.visualViewport,'scroll',()=>position(false));
        const reposition=()=>position(false);
        document.addEventListener('scroll',reposition,true);
        d.addEventListener('close',()=>{clearTimeout(timer);document.removeEventListener('scroll',reposition,true);},{once:true});
        d.showModal();
        move(0);
    }
    async function start(info,state,numeric) {
        if (info.locked || !state.d.open) return;
        state.leaving=true;
        state.close();
        for (const id of ['amr-coach','amr-office','amr-chat']) document.getElementById(id)?.close();
        const id=info.id;
        const model=example(id,numeric);
        if (current()!==id) book()?.resumeById(id);
        // Allow Alpine to mount the route and finish its own focus changes.
        for (let n=0;n<24;n++) {
            await new Promise(resolve=>setTimeout(resolve,60));
            if (active?.d.open || document.querySelector('dialog[open]')) return;
            if (current()===id && visible(panel(id))) {
                if (n<2) continue;
                showTour(info,panel(id),model,numeric);
                return;
            }
        }
    }
    function practiceLevel(chapter) {
        const progress=practices()[chapter];
        return progress?.attempts>0 && [0,1,2].includes(progress.level) ? progress.level : null;
    }
    window.AmrGuide=Object.freeze({open,intent,reviewDue,practiceLevel});
})();
