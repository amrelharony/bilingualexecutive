/* Amr's field and result tutor. A control is identified by its binding in
   the active panel. Only the existing, isolated What If engine can run a
   calculation. No form writes, persistence, or simulated user clicks. */
(() => {
    'use strict';
    const finite = Number.isFinite;
    const fmt = new Intl.NumberFormat('en-US',{maximumSignificantDigits:6});
    const show = n => fmt.format(n);
    const short = (s,n=100) => String(s ?? '').trim().replace(/\s+/g,' ').slice(0,n);
    const human = name => name.replace(/[^\w]+|_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2')
        .trim().replace(/^./, c => c.toUpperCase());
    const amount = ({value,unit='',category}) => category || (!finite(value) ? 'Unavailable' :
        unit === '$' || unit === '$M' ? (value<0?'−$':'$')+show(Math.abs(value))+unit.slice(1) :
        show(value)+(!unit || /^[%×/ ]/.test(unit)?unit:' '+unit));
    const choice = (f,n) => f.names?.[f.values?.indexOf(n)] ?? f.scale?.[n] ?? (finite(n) ? show(n) : String(n));
    const equal = (a,b) => Math.abs(a-b)<=Number.EPSILON*8*Math.max(1,Math.abs(a),Math.abs(b));
    const compare = (a,b) => a && b && a.label===b.label && a.unit===b.unit && finite(a.value) && finite(b.value);
    const delta = (a,b) => {
        const diff=b.value-a.value;
        if (equal(a.value,b.value)) return 'No change';
        const unit=b.unit==='%' ? ' percentage points' : b.unit;
        return (diff>0?'+':'−')+amount({value:Math.abs(diff),unit});
    };
    // Each row is measured against the same confirmed starting point.
    function experiment(model,index,value) {
        const field=model.fields[index];
        if (!field || value==null || field.start===value) return;
        let result;
        try {result=model.trial(index,value);} catch {return;}
        if (!result) return;
        for (let k=0;k<result.metrics.length;k++) {
            const a=model.before.metrics[k],b=result.metrics[k];
            if (!a || a.label!==b.label || a.unit!==b.unit) continue;
            const category=a.category && b.category && a.category!==b.category;
            if (!category && (!compare(a,b) || equal(a.value,b.value))) continue;
            return {index,value,field,metric:k,from:a,to:b,transfer:result.transfer || '',
                text:field.label+' · '+choice(field,field.start)+' → '+choice(field,value).replace(/\.$/,'')+'. '+
                    a.label+' · '+amount(a)+' → '+amount(b)+(category?'':' ('+delta(a,b)+')')+'.'};
        }
    }
    function alternative(f) {
        if (f.values) return f.values.find(v=>v!==f.start);
        const change=f.nudge || Math.max(f.step || 1, Math.abs(f.start)*.1);
        const v=f.max!=null && f.start+change>f.max || f.start+change<f.min ? f.start-change : f.start+change;
        return Number((f.step>=1 ? Math.round(v) : v).toPrecision(12));
    }
    function trialFor(model,preferred) {
        const picks=preferred!=null ? [preferred] : [];
        // Bound large inventories. Check one field per input family before
        // repeating rows, without guessing which input caused an old change.
        const families=new Set();
        model.fields.forEach((f,i)=>{
            const key=f.path.replace(/\.\d+(?=\.|$)/g,'.*');
            if (families.has(key)) return;
            families.add(key);
            if (!picks.includes(i)) picks.push(i);
        });
        let secondary;
        for (const i of picks.slice(0,10)) {
            const f=model.fields[i];
            if (!f) continue;
            const trial=experiment(model,i,alternative(f));
            if (!trial) continue;
            if (i===preferred || !trial.metric) return trial;
            secondary ||= trial;
        }
        return secondary;
    }
    function sensitivity(model,id) {
        const roi=id==='roi';
        const valid=f=>roi ? f.start>0 : /^dimensions\.\d+\.score$/.test(f.path) && f.start<5;
        const candidates=model.fields.flatMap((f,i)=>valid(f)?[i]:[]);
        const trials=[];
        for (const i of candidates) {
            const f=model.fields[i];
            const v=roi ? Number((f.start*1.1).toPrecision(12)) : f.start+1;
            const trial=experiment(model,i,v);
            if (trial?.metric===0 && compare(trial.from,trial.to)) trials.push(trial);
        }
        if (!trials.length) return;
        const effect=t=>Math.abs(t.to.value-t.from.value);
        trials.sort((a,b)=>effect(b)-effect(a));
        const best=trials[0],ties=trials.filter(t=>equal(effect(t),effect(best)));
        const note=ties.length>1 ? ' '+ties.length+' changes tied for the largest effect.' : '';
        const detail=roi ? 'I raised each nonzero investment or benefit input by 10% in a separate trial.' :
            'I raised each eligible dimension by one point in a separate trial.';
        const lineage=best.field.label.startsWith('Lineage') && best.field.start===2 && best.value===3 ?
            ' At 3, Lineage stops reducing the other scores by 20%.' : '';
        return {title:roi?'Largest tested change in first-year ROI':'Largest tested lift in the swamp index',
            detail:best.text+' '+detail+note+lineage,trial:best};
    }
    function friction(state,model) {
        const {own,rival,metrics,result}=state || {};
        if (!own || !rival || !metrics?.length || !finite(result?.delta) || !model) return;
        const rows=metrics.map(m=>({name:m.label,gap:own[m.key]-rival[m.key],weight:m.weight}));
        rows.push({name:'Friction tags',gap:own.friction.length-rival.friction.length,weight:5});
        const score=r=>r.gap*r.weight;
        const net=rows.reduce((sum,r)=>sum+score(r),0);
        if (!equal(net,result.delta) || !equal(model.before.stage?.result?.ownScore,result.ownScore) ||
            !equal(model.before.stage?.result?.rivalScore,result.rivalScore)) return;
        if (equal(net,0)) return {title:'Equal weighted friction',detail:rows.some(r=>r.gap!==0) ?
            'Different steps offset one another. Compare the individual steps before calling the journeys identical.' :
            'Counts and time match. Check whether the same friction tags occur at the same steps.'};
        const dir=Math.sign(net);
        rows.sort((a,b)=>dir*(score(b)-score(a)));
        const top=rows[0];
        const tied=rows.filter(r=>equal(score(r),score(top))).map(r=>r.name);
        return {title:tied.length===1?'Largest contribution to the gap':'Equal contributions to the gap',
            detail:(tied.length>1?tied.join(' · ')+'. ':'')+top.name+' · '+show(Math.abs(top.gap))+' × '+
                show(top.weight)+' = '+show(Math.abs(score(top)))+' points. Your journey totals '+show(Math.abs(net))+
                (net>0?' points more':' points less')+' than the rival journey.'};
    }
    function immunity(state,model) {
        const rows=state?.result?.mapped;
        if (!rows?.length || !equal(model?.before.metrics[0]?.value,state.result.immunityScore)) return;
        const gap=r=>r.threatLevel-r.capability;
        const largest=Math.max(...rows.map(gap));
        if (!finite(largest)) return;
        if (largest<=0) return {title:'No shortfall against threat',detail:'Every capability matches or exceeds its threat rating. Review exposure separately.'};
        const index=rows.findIndex(r=>gap(r)===largest);
        const row=rows[index];
        const count=rows.filter(r=>gap(r)===largest).length;
        const i=model.fields.findIndex(f=>f.path==='competitors.'+index+'.capability');
        return {title:'Largest capability shortfall',
            detail:'Competitor '+(index+1)+' · '+row.threatLevel+' threat − '+row.capability+' capability = '+largest+
                (largest===1?' point.':' points.')+(count>1?' '+count+' competitors share this gap.':'')+
                ' Immunity combines exposure-weighted capability (60%) and the inverse of average threat (40%).',
            trial:experiment(model,i,row.capability+1)};
    }
    function diagnose({id,model,state,receipt,lesson,preferred,decision,tip}) {
        if (!receipt || receipt.tool!==id || receipt.historical || receipt.preview) return null;
        if (['decision','simulation'].includes(receipt.kind)) {
            const line=decision || receipt.caption;
            return line ? {title:receipt.kind==='decision'?'After your choice':'At the end of this run',
                detail:[line,tip || lesson?.test].filter(Boolean).join(' ')} : null;
        }
        if (id==='mysteryshop') {
            const gap=friction(state,model);
            if (gap) return gap;
        }
        if (id==='fintechimmune') {
            const gap=immunity(state,model);
            if (gap) return gap;
        }
        if (model?.id===id) {
            if (id==='roi'||id==='dataswamp') {
                const best=sensitivity(model,id);
                if (best) return best;
            }
            const trial=trialFor(model,preferred);
            if (trial) return {title:'One change worth testing',detail:trial.text+' '+trial.transfer,trial};
        }
        const empty = receipt.metric?.value === 0 || /^No matching /.test(receipt.caption || '');
        const title=receipt.kind==='document'?'Review the document':
            receipt.kind==='lookup'?(empty ? 'Try another search' : 'Review your match'):'Check the outcome';
        const detail=[receipt.caption,receipt.nextStep || lesson?.test].filter(Boolean).join(' ');
        return detail ? {title,detail} : null;
    }
    function priorReading(record,receipt) {
        const s=record?.snapshot;
        if (!s || !receipt || receipt.historical || receipt.preview || s.tool!==receipt.tool || s.taskKey!==receipt.taskKey ||
            record.savedAt!==receipt.savedAt || (receipt.runId && receipt.runId!==record.runId)) return;
        const previous=record.trend?.at(-1);
        if (!previous || previous.savedAt>=record.savedAt || !compare(previous.metric,s.metric)) return;
        return {from:previous.metric,to:s.metric,change:delta(previous.metric,s.metric)};
    }

    const special = {
        mysteryshop:{
            journeyName:'Name one customer goal. Keep the same start and finish in both apps.',
            name:'Use a distinct name so you can recognize this side in the comparison.',
            clicks:'Count taps or clicks required to complete the task. Each adds one point.',
            fields:'Count fields a customer must fill in. Each adds 1.5 points.',
            timeMin:'Measure elapsed minutes from start to completion. Each adds two points.',
            screens:'Count the screens in this journey. Each adds two points.',
            friction:'Select only friction you observed. Each tag adds five points to this side.'
        },
        roi:{
            name:'Keep the same pilot name when comparing runs.',
            duration_weeks:'Multiply pilot weeks by weekly squad cost to find the labor investment.',
            squad_cost_per_week:'Use the cost of the whole squad for one week. Duration multiplies this amount.',
            software_cost:'Count one-time setup costs once, separately from squad labor.',
            revenue_generated:'Use additional revenue for a full year. Include only the share attributable to this pilot.',
            cost_avoided:'Use one year of savings. Avoid counting the same benefit again as revenue.',
            old_cycle_time:'Enter the cycle length before the pilot in weeks. This is the baseline for time saved.',
            new_cycle_time:'Use the same unit and scope as before. The time comparison is separate from the return calculation.'
        },
        fintechimmune:{
            name:'Identify one competitor or service. Assess a different threat on each row.',
            threatLevel:'Rate the external threat from 1 to 10. This affects urgency, the quadrant and the average threat in immunity.',
            capability:'Rate your response today. The immunity score weighs this capability by revenue exposure.',
            revenueAtRisk:'Estimate the share of revenue exposed to this threat. Exposure weights its contribution to immunity.'
        },
        dataswamp:{
            score:'Base the score on observed practice. Lower scores weigh heavily in the harmonic mean.',
            teamSize:'Count people who lose time to these data issues. Team size affects the cost estimate.',
            hoursWasted:'Estimate hours lost each week per person. Multiplying by team size and hourly rate gives the weekly cost.',
            hourlyRate:'Use a cost per person per hour. The annual cost estimate covers 52 weeks.'
        },
        flow:{work:'Record hands-on work at this step.',wait:'Record time spent waiting. It adds to elapsed time without adding active work.'},
        expgap:{score:'Rate this touchpoint today. The weighted gap counts only a shortfall.',benchmark:'Use a target on the same scale as your own score.'}
    };
    const modelBinding = el => short(el?.getAttribute('x-model.number') || el?.getAttribute('x-model') ||
        el?.getAttribute('x-model.trim') || el?.getAttribute(':value') || '',120).replace(/^\$data\./,'');
    function fieldPath(el) {
        if (el.id?.startsWith('shop-')) return el.id.slice(5).replace('-','.');
        const binding=modelBinding(el);
        if (binding.includes('[side.key]')) return 'name';
        if (el.dataset?.amrSide && !binding) return 'friction';
        return binding;
    }
    function fieldTitle(el,index) {
        // Dynamic labels can contain a customer's name. The short hint
        // returned to other surfaces uses only authored field identifiers.
        const label=!el.hasAttribute(':aria-label') && !el.hasAttribute('x-bind:aria-label') && el.getAttribute('aria-label');
        if (label) return short(label,65);
        const leaf=fieldPath(el).split('.').at(-1);
        if (leaf && /^[a-zA-Z_]\w*$/.test(leaf)) return human(leaf);
        const own=[...(el.labels?.[0]?.childNodes || [])].find(n=>n.nodeType===3 && n.textContent.trim());
        return short(own?.textContent,55) || (el.matches('button,[role=radio]')?'Choice ':'Field ')+(index+1);
    }
    function fieldBounds(el) {
        if (el.type!=='number' && el.type!=='range') return '';
        const lo=el.min || (el.type==='range'?'0':''),hi=el.max || (el.type==='range'?'100':'');
        if (lo && hi) return 'Use '+lo+' to '+hi+'.';
        if (lo) return 'Use '+lo+' or more.';
        if (hi) return 'Use '+hi+' or less.';
        return '';
    }
    function hint(id,el,lesson,rule,style,depth,helpful) {
        const key=fieldPath(el).split('.').at(-1);
        const invalid=el.validity?.valid===false || el.getAttribute('aria-invalid')==='true';
        const bound=fieldBounds(el);
        const instruction=invalid ? (el.validity?.valueMissing?'Complete this required field.':'Check this entry.') :
            el.type==='search' ? 'Start with a single term and narrow the matches.' :
            el.matches('[data-sim-choice],[data-sim-option],[data-sim-record]') ? 'Predict the effect before you choose.' :
            el.matches('[data-sim-advance]') ? 'Review the last change before moving on.' : '';
        const guidance=special[id]?.[key] || rule || lesson?.question || '';
        const note=style==='friendly' ? 'Try one change at a time.' : '';
        const quick=style==='executive' || style==='silent' || depth==='experienced';
        if (helpful===false) {
            const next=special[id]?.[key] || lesson?.test || rule;
            const check=el.type==='range' ? 'Try moving the rating one step. What evidence would justify that change?' :
                el.type==='number' ? 'Check the units against one real example.' :
                lesson?.rehearsal || 'Compare your entry with one concrete example.';
            return [instruction, bound,check,next].filter(Boolean).join(' ');
        }
        const lines=[instruction,invalid && bound,guidance,!quick && !invalid && bound,!quick && note];
        return lines.filter(Boolean).join(' ');
    }
    // Prefer an exact binding. Inside x-for the alias must refer to the
    // same object as the row in the cloned model. Never guess a row by name.
    function fieldMatch(model,path,resolve) {
        if (!model || !path) return;
        const found=model.fields.findIndex(f=>f.path===path);
        if (found>=0) return found;
        const parts=path.match(/^(\w+)\.(\w+)$/);
        if (!parts || !resolve) return;
        for (let i=0;i<model.fields.length;i++) {
            const [list,key,leaf,tail]=model.fields[i].path.split('.');
            if (!tail && leaf===parts[2] && resolve(list,key,parts[1])) return i;
        }
    }
    const methods={diagnose,priorReading,trialFor,experiment,fieldMatch,hint,fieldTitle};
    if (typeof module==='object' && module.exports) {module.exports=methods;return;}

    const remembered=new WeakMap();
    const selector='input:not([type=hidden],[type=password],[type=file],[type=submit],[type=button],[type=reset]),select,textarea,[role=radio],button[aria-pressed],[data-amr-choice],[data-sim-choice],[data-sim-option],[data-sim-record]:not([data-sim-record=false]),[data-sim-advance]';
    const skip='nav,dialog,.run-review,.forge-view-switch,.forge-field-guide,.study-segments,[role=tablist],.radar-page-picker,.radar-page-moves,.amr-task-switch,.amr-scenario-open,[hidden],[inert]';
    function workspace() {
        const shell=document.querySelector('.app-shell');
        if (!shell?._x_dataStack || !window.Alpine) return;
        const book=window.Alpine.$data(shell);
        const id=book?.currentTab;
        if (book?.showLanding || book.vipTerminal?.active || book.viewMode!=='tools' || !id || id==='dashboard') return;
        const root=shell.querySelector('[x-show="currentTab === \''+CSS.escape(id)+'\'"]');
        if (root?.getClientRects().length && !root.closest('[inert]')) return {root,id};
    }
    const isField = el => !el.disabled && !el.readOnly && !el.matches(':disabled,[aria-disabled=true]') &&
        !el.closest(skip) && el.getClientRects().length && getComputedStyle(el).visibility!=='hidden';
    function remember(event) {
        const el=event.target.closest?.(selector);
        if (!el || !isField(el)) return;
        const page=workspace();
        if (page?.root.contains(el)) remembered.set(page.root,el);
    }
    document.addEventListener('focusin',remember,true);
    document.addEventListener('pointerdown',remember,{capture:true,passive:true});
    function selection(page,field) {
        const {root}=page;
        const fields=[...root.querySelectorAll(selector)].filter(isField);
        if (!fields.length) return;
        const recent=remembered.get(root);
        const target=[field,document.activeElement,recent].find(el=>fields.includes(el)) ||
            fields.find(el=>el.validity?.valid===false) || fields[0];
        return {fields,target,index:fields.indexOf(target)};
    }
    function context(field) {
        const page=workspace();
        const pick=page && selection(page,field);
        if (!pick) return null;
        const {id}=page;
        const {index,target,fields}=pick;
        return {tool:id,index,total:fields.length,field:fieldTitle(target,index),
            hint:hint(id,target,window.AmrCoach?.exercise(id),window.AmrGuide?.rule?.(id),
                window.AmrBehavior?.personality?.(),window.AmrProgress?.experience?.(id),window.AmrProgress?.helpful?.(id,'field'))};
    }
    function match(model,el,root) {
        if (!model || !el) return;
        const data=window.Alpine.$data(root);
        const source=window.Alpine.$data(el);
        return fieldMatch(model,fieldPath(el),(list,key,alias)=>{
            const original=data?.[list]?.[key];
            return original && typeof original==='object' && original===source?.[alias];
        });
    }
    function result(model) {
        const page=workspace();
        const receipt=window.AmrToolActivity?.lastOutcome();
        if (!page || !receipt || receipt.historical || receipt.preview || page.id!==receipt.tool) return null;
        const {id,root}=page;
        const record=window.AmrResultMemory?.get(id,receipt.taskKey);
        const saved=record?.savedAt===receipt.savedAt && record?.snapshot?.taskKey===receipt.taskKey ? record.snapshot : null;
        const lesson=window.AmrCoach?.exercise(id);
        const kind=saved?.kind || receipt.kind || (root.hasAttribute('x-sim-guide:'+id)?'decision':'result');
        const simulation=['decision','simulation'].includes(kind);
        const state=window.Alpine.$data(root);
        if (!simulation && model===undefined) {
            try {model=window.AmrScenarioModels?.create(id,state);} catch {model=null;}
        }
        const preferred=match(model,remembered.get(root),root);
        const analysis=diagnose({id,model,state,receipt:{...receipt,kind},lesson,preferred,
            decision:simulation && root.querySelector('.sim-path-list li:first-child span')?.textContent,
            tip:simulation && root.querySelector('.sim-model-note')?.textContent});
        return analysis && {...analysis,prior:priorReading(record,receipt)};
    }
    function driver() {
        const review=result();
        return review && {title:review.title,detail:review.detail};
    }
    function open(trigger,field) {
        const page=workspace();
        if (!page || !window.AmrGuide) return false;
        const pick=selection(page,field);
        for (const id of ['amr-chat','amr-office','amr-coach','amr-guide']) document.getElementById(id)?.close?.();
        const current=window.AmrToolActivity?.lastOutcome();
        if (!pick) {
            const live=current && current.tool===page.id && !current.historical;
            window.AmrGuide.open(trigger,live?'numbers':'guide','',page.id);
            return true;
        }
        return window.AmrGuide.tourFields?.(trigger,page.id,page.root,pick) || false;
    }
    window.AmrTutor=Object.freeze({open,context,driver,result,match,fieldTitle,hint,experiment,alternative});
})();
