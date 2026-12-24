/* A disposable workbench. The dialog lives outside every Alpine panel so its
   input and click events never count as tool edits, submissions or receipts. */
(() => {
    'use strict';
    const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
    const small=new Intl.NumberFormat('en-US',{maximumSignificantDigits:3});
    const format=(value,unit='')=>{
        if (value==null) return 'N/A';
        const formatter=Math.abs(value)<.001 ? small : number;
        return unit.startsWith('$') ? (value<0?'−':'')+'$'+formatter.format(Math.abs(value))+unit.slice(1)
            : formatter.format(value || 0)+unit;
    };
    function movement(before,after,unit='') {
        if (before==null || after==null) return '';
        // Use the displayed precision to avoid both phantom changes and
        // rounding a real transition through zero away before formatting.
        if (format(before,unit)===format(after,unit)) return 'No change';
        const diff=after-before;
        return (diff>0?'+':'−')+format(Math.abs(diff),unit==='%'?' pts':unit.startsWith('/')?'':unit);
    }
    if (typeof module==='object' && module.exports) {
        module.exports={format,movement};
        return;
    }
    const models=window.AmrScenarioModels;
    const make=(parent,tag,cls,text)=>{
        const el=document.createElement(tag);
        if (cls) el.className=cls;
        if (text!==undefined) el.textContent=text;
        parent.append(el);
        return el;
    };
    function button(parent,cls,text,fn,label) {
        const b=make(parent,'button',cls,text);
        b.type='button';
        if (label) b.setAttribute('aria-label',label);
        b.addEventListener('click',fn);
        return b;
    }
    const current=()=>{
        const shell=document.querySelector('.app-shell');
        if (!window.Alpine || !shell?._x_dataStack) return null;
        const app=Alpine.$data(shell);
        if (app.showLanding || app.vipTerminal?.active || app.viewMode!=='tools' || app.currentTab==='dashboard') return null;
        const id=app.currentTab;
        const panel=shell.querySelector('[x-show="currentTab === \''+CSS.escape(id)+'\'"]');
        if (!panel) return null;
        const tool=Object.values(app.tools).flat().find(t=>t.id===id);
        return {id,panel,title:tool?.label || panel.querySelector('h2')?.textContent.trim() || 'This tool'};
    };
    function receipt(context) {
        if (!context) return null;
        const r=window.AmrToolActivity?.lastOutcome();
        return r?.tool===context.id && !r.historical ? r : null;
    }
    let active;
    function mount() {
        const context=current();
        if (!context) return;
        const {id,panel}=context;
        const existing=panel.querySelector('.amr-scenario-open');
        if (!receipt(context)) {existing?.remove();return;}
        if (existing) return;
        const target=panel.querySelector('.report-origin:not([hidden])') || panel.querySelector('.shop-action, .tool-result-summary, .radar-result-note, .sim-model-note, .sim-outcome h3, .radar-report-nav')
            || panel.querySelector('[id$="-report"] h3, [x-show="result"] h3, [x-show="analysis"] h3');
        if (!target) return;
        const b=document.createElement('button');
        b.type='button';
        b.className='amr-scenario-open';
        b.setAttribute('aria-haspopup','dialog');
        b.textContent=models.tools.includes(id) ? 'Try a what-if with Amr' : 'Explore another approach';
        b.addEventListener('click',()=>open(b));
        target.after(b);
    }
    window.addEventListener('amr-result-memory-change',()=>requestAnimationFrame(mount));
    function paint(sprite,id,current,before) {
        if (!window.AmrArt || sprite.hidden) return;
        const snapshot=r=>({tool:id,metric:r.metrics[0],tone:'neutral'});
        const director=window.AmrToolChoreography;
        const phase=current ? 'preview' : 'edit';
        const staging=current && director?.details(id,current.stage,snapshot(current),snapshot(before),phase);
        window.AmrArt.paint(sprite,current?'tool-result':'tool-input',null,{tool:id,tone:'neutral',phase,staging});
    }
    const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number(n.toFixed(5))));
    function limits(field) {
        const {nudge,start,min,max,step}=field;
        const tick=nudge || Math.max(step,start===0 ? 10000 : Math.round(Math.abs(start)*.2));
        const upper=max ?? Math.max(min+step*10,start*2,start+Math.abs(tick)*2);
        return {tick,upper};
    }
    function suggest(session,index) {
        const {fields,before,trial}=session;
        const field=fields[index];
        let choices;
        if (field.values) {
            const i=field.values.indexOf(field.start);
            choices=[...field.values.slice(i+1), ...field.values.slice(0,i)];
        } else {
            const {tick,upper}=limits(field);
            const {start,min}=field;
            const direction=clamp(start+tick,min,upper)===start ? -tick : tick;
            choices=[1,3,7].map(k=>clamp(start+direction*k,min,upper));
        }
        // Prefer a small change that actually moves the headline figure.
        // Rounded and threshold-based assessments can absorb a single step.
        for (const value of new Set(choices)) {
            if (value===field.start) continue;
            const metric=trial(index,value)?.metrics[0];
            if (metric && (metric.value!==before.metrics[0].value || metric.category!==before.metrics[0].category)) return value;
        }
        return choices[0];
    }
    function describe(field,value) {
        return field.names ? field.names[field.values.indexOf(value)] : field.scale?.[value] || format(value);
    }
    function idea(id,before,field,next,demo) {
        const {start,path}=field;
        if (id==='mysteryshop' && path==='own.clicks') {
            const diff=Math.abs(start-next);
            const verb=next<start ? 'remove' : 'add';
            const prompt=(demo?'In this example, the journey takes ':'Your journey takes ')+format(start)+(start===1?' click':' clicks')+' against '+format(before.extra.rival)+' for the rival. What if we '+verb+' '+format(diff)+'?';
            return [prompt, 'Try it · '+verb+' '+format(diff)+(diff===1?' click':' clicks')];
        }
        if (id==='roi' && path==='inputs.revenue_generated') return ['What if annual revenue reached '+format(next,'$')+'? I’ll keep pilot costs fixed.','Try it'];
        if (id==='capex' && path==='unitCost') return ['What if each ticket cost '+format(next,'$')+'? I’ll use the same tickets.','Try it'];
        if (id==='expgap' && path.endsWith('.score')) return ['What if '+field.label.split(' · ')[0]+' scored '+next+' out of 10? I’ll keep the benchmark fixed.','Try it'];
        const question=window.AmrCoach?.exercise?.(id)?.question;
        return [(question?question+' ':'')+'Try '+field.label+' at '+describe(field,next).replace(/\.$/,'')+'.','Try it'];
    }
    function conclusion(id,after,before) {
        const x=after.extra,metric=after.metrics[0],prior=before.metrics[0];
        if (id==='mysteryshop') return x.verdict+'. Clicks, screens, fields, minutes and tags all count toward friction.';
        if (id==='capex') return 'Estimated CapEx share is '+x.ratio+'%. Ticket classifications still need review.';
        if (id==='roi') return x.payback;
        if (id==='expgap') return x.critical+' touchpoints with a weighted gap above 5.';
        if (id==='adr') return 'Leading option is '+x.winner+'.';
        if (after.transfer) return after.transfer;
        if (metric.category) return metric.category===prior.category ? 'This change keeps the same classification. Try another value.' : 'This change takes you into a different category. Which assumption could you verify first?';
        if (metric.value===prior.value) return 'The main figure held steady. Try a larger change or another input.';
        return window.AmrCoach?.exercise?.(id)?.test || 'Switch inputs to test a different idea against the same baseline.';
    }

    function clicks(parent) {
        const box=make(parent,'div','amr-step-lanes');
        const rows=['You','Rival'].map(name=>{
            const line=make(box,'div','amr-lane');
            make(line,'span','',name);
            const rail=make(line,'div','amr-step-rail');
            rail.setAttribute('aria-hidden','true');
            const count=make(line,'strong');
            return {rail,count};
        });
        return (x,initial)=>{
            [x.own,x.rival].forEach((n,i)=>{
                const {rail,count}=rows[i];
                count.textContent=format(n);
                const original=i ? initial.rival : initial.own;
                const length=Math.min(12,Math.max(original,n));
                while (rail.childElementCount<length) make(rail,'i');
                while (rail.childElementCount>length) rail.lastElementChild.remove();
                [...rail.children].forEach((el,index)=>{
                    const threshold=Math.max(0,Math.max(original,n)-12)+index+1;
                    el.classList.toggle('amr-step-gone',threshold>n);
                    el.style.setProperty('--delay',(length-index-1)*50+'ms');
                });
            });
        };
    }
    function numeric(ui,session) {
        const {id,fields,before}=session;
        const {body,prompt,sprite}=ui;
        const result=make(body,'section','amr-trial-result');
        result.setAttribute('aria-label','Comparison');
        const title=make(result,'div','amr-trial-heading',before.metrics[0].label);
        const delta=make(title,'span');
        const numbers=make(result,'div','amr-trial-numbers');
        const from=make(numbers,'div');
        make(from,'small','',ui.demo?'Example':'Current inputs');
        const prior=before.metrics[0];
        make(from,'strong','',prior.category || format(prior.value,prior.unit));
        if (prior.category) numbers.classList.add('amr-trial-category');
        make(numbers,'span','','→').setAttribute('aria-hidden','true');
        const to=make(numbers,'div');
        make(to,'small','','What if');
        const next=make(to,'strong');
        const draw=id==='mysteryshop' ? clicks(result) : null;
        const secondary=make(result,'p','amr-trial-note');
        const chart=make(result,'div');
        const note=make(body,'p','amr-trial-sr');
        note.setAttribute('role','status');
        const inputs=make(body,'section','amr-trial-controls');
        const label=make(inputs,'label','','Test one assumption');
        label.htmlFor='amr-trial-field';
        const select=make(inputs,'select');
        select.id=label.htmlFor;
        fields.forEach((f,i)=>{ make(select,'option','',f.label).value=String(i); });
        const editor=make(inputs,'div','amr-trial-editor');
        const actions=make(body,'div','amr-trial-actions');
        let field,index,hypothesis,change,nextField;
        const tryIt=button(actions,'amr-trial-primary','Try it',()=>{
            if (!nextField) return change(hypothesis);
            select.selectedIndex=(index+1)%fields.length;
            choose();
        });
        const reset=button(actions,'','Reset',()=>change(field.start));
        make(body,'p','amr-trial-guide',ui.demo?
            'Example journey · No changes are saved.' : 'Private preview · Your inputs, results and history stay unchanged.');
        let timer;
        function update(value,warning) {
            const trial=value===field.start ? before : session.trial(index,value);
            reset.disabled=value===field.start;
            const [question,cta]=idea(id,before,field,hypothesis,ui.demo);
            nextField=(value===hypothesis || field.start===hypothesis) && fields.length>1;
            tryIt.textContent=nextField?'Next assumption':cta;
            tryIt.disabled=!nextField && (value===hypothesis || field.start===hypothesis);
            clearTimeout(timer);
            chart.replaceChildren();
            if (!trial) {
                next.textContent='—';
                delta.textContent='';
                secondary.textContent='';
                draw?.(before.extra,before.extra);
                prompt.textContent=note.textContent=warning || 'Choose a valid value within the limits of this tool.';
                return;
            }
            const metric=trial.metrics[0];
            const shown=metric.category || format(metric.value,metric.unit);
            const difference=movement(prior.value,metric.value,metric.unit);
            const initial=value===field.start;
            if (!initial && !draw && window.AmrGuide?.visual) {
                const j=Math.max(0,trial.metrics.findIndex((m,k)=>m.value!==before.metrics[k].value || m.category!==before.metrics[k].category));
                chart.append(window.AmrGuide.visual(before.metrics[j],trial.metrics[j]));
            }
            prompt.textContent=initial ? question : conclusion(id,trial,before);
            next.textContent=initial?'—':shown;
            delta.textContent=initial?'':difference;
            draw?.(trial.extra,before.extra);
            const other=trial.metrics[1];
            secondary.textContent=other ? other.label+' · '+format(before.metrics[1].value,other.unit)+(initial?'':' → '+format(other.value,other.unit)) : '';
            note.textContent=initial ? question : metric.label+' '+shown+'. '+difference+'. '+secondary.textContent;
            timer=setTimeout(()=>{ if (sprite.isConnected) paint(sprite,id,initial?null:trial,before); },initial?0:150);
        }
        function choose() {
            index=Number(select.value);
            field=fields[index];
            hypothesis=suggest(session,index);
            editor.replaceChildren();
            const origin=make(editor,'span','amr-trial-origin');
            origin.textContent='Starting value · '+describe(field,field.start);
            if (field.values) {
                const pick=make(editor,'select');
                pick.setAttribute('aria-label',field.label);
                field.names.forEach((text,i)=>{make(pick,'option','',text).value=String(i);});
                change=v=>{pick.value=String(field.values.indexOf(v));update(v);};
                pick.addEventListener('change',()=>change(field.values[Number(pick.value)]));
            } else {
                const {min,max,step}=field;
                // Separate a useful starting scale from the model's hard cap.
                // Exact typing can extend the scale, Reset brings it back.
                const {tick}=limits(field);
                const upper=Math.min(max ?? Number.MAX_SAFE_INTEGER,
                    Math.max(min+step*10,field.start*2,field.start+Math.abs(tick)*2,hypothesis));
                const group=make(editor,'div','amr-trial-stepper');
                const decrease=button(group,'','−',()=>bump(-1),'Decrease '+field.label);
                const value=make(group,'input');
                const increase=button(group,'','+',()=>bump(1),'Increase '+field.label);
                const range=make(editor,'input','amr-trial-range');
                range.type='range';
                value.type='number';
                value.inputMode=step<1?'decimal':'numeric';
                value.setAttribute('aria-label',field.label);
                range.setAttribute('aria-label','Adjust '+field.label);
                value.min=range.min=String(min);
                if (max!==null) value.max=String(max);
                range.max=String(upper);
                value.step=step<1?'any':String(step);
                range.step=String(step);
                const scale=make(editor,'small','amr-trial-origin');
                function bump(direction) {
                    const n=Number.isFinite(value.valueAsNumber)?value.valueAsNumber:field.start;
                    const offset=(n-min)/step;
                    const steps=direction>0 ? Math.floor(offset+1e-9)+1 : Math.ceil(offset-1e-9)-1;
                    change(clamp(Number((min+steps*step).toFixed(8)),min,max??Number.MAX_SAFE_INTEGER));
                }
                change=(v,typed=false)=>{
                    if (!typed) value.value=String(v);
                    const valid=value.validity.valid && Number.isSafeInteger(Math.trunc(v));
                    if (valid) {
                        if (typed || v===field.start || v>Number(range.max)) range.max=String(Math.max(upper,v));
                        range.value=String(v);
                    }
                    range.disabled=!valid;
                    decrease.disabled=v<=min;
                    increase.disabled=max!==null && v>=max;
                    scale.textContent=field.scale?.[v] || '';
                    value.setAttribute('aria-invalid',String(!valid));
                    const mismatch=value.validity.stepMismatch && !value.validity.rangeOverflow && !value.validity.rangeUnderflow;
                    const hint=step===1 ? (field.label.includes('($)')?'Enter a whole dollar amount.':'Enter a whole number.')
                        : 'Use increments of '+step+' starting at '+min+'.';
                    update(valid?v:NaN,mismatch?hint:'');
                };
                value.addEventListener('input',()=>change(value.valueAsNumber,true));
                range.addEventListener('input',()=>change(range.valueAsNumber));
            }
            change(field.start);
        }
        select.addEventListener('change',choose);
        choose();
    }

    function reflect(ui,context,result) {
        const {body,prompt,sprite}=ui;
        const id=context.id;
        const choices=result ? [
            ['Test the opposite', 'What would make you reverse your decision?', 'Name one observation that would change your mind.'],
            ['Start smaller','What would the smallest reversible version look like?', 'Choose one team, one week and one signal to watch.'],
            ['Ask for evidence','What evidence could distinguish your two options?', 'Write the first question you would ask a customer or teammate.']
        ] : [
            ['Before you start','What do you expect to learn from '+context.title+'?', 'Write a prediction. Run the tool and compare it with the actual outcome.'],
            ['Challenge a guess','Which assumption could change your decision?', 'Name one detail to verify before you run the tool.']
        ];
        const intro=make(body,'section','amr-trial-result');
        const lesson=window.AmrCoach?.exercise?.(id);
        if (lesson) choices.unshift(['Work this case',lesson.question,lesson.test]);
        make(intro,'strong','',result?'Decision exercise':'Start with a prediction');
        make(intro,'p','',result?.caption || lesson?.rehearsal || 'Complete a run first to explore its result. You can sketch an alternative here.');
        if (result?.nextStep) make(intro,'p','',result.nextStep);
        const prompts=make(body,'div','amr-trial-options');
        const label=make(body,'label','amr-trial-guide');
        label.htmlFor='amr-private-note';
        const input=make(body,'textarea');
        input.id=label.htmlFor;
        input.rows=3;
        input.autocomplete='off';
        input.spellcheck=false;
        const drafts=[];
        let index=0;
        function choose(i) {
            drafts[index]=input.value;
            index=i;
            input.value=drafts[index] || '';
            prompt.textContent=choices[i][1];
            label.textContent=choices[i][2];
            [...prompts.children].forEach((el,n)=>el.setAttribute('aria-pressed',String(i===n)));
            if (!sprite.hidden) window.AmrArt?.paint(sprite,i===0?'tool-input':'tool-result',null,{tool:id,phase:'preview',tone:'neutral'});
        }
        choices.forEach(([title],i)=>button(prompts,'',title,()=>choose(i)));
        choose(0);
        make(body,'p','amr-trial-guide','No score is predicted. Your notes disappear when you close this window.');
    }

    function open(trigger) {
        if (active?.open) return;
        const context=current();
        const id=context?.id || 'mysteryshop';
        const result=receipt(context);
        const d=make(document.body,'dialog','amr-scenario');
        active=d;
        d.id='amr-scenario';
        d.setAttribute('aria-labelledby','amr-trial-title');
        const bar=make(d,'header');
        const heading=make(bar,'div');
        make(heading,'small','',context?.title || 'Mystery-Shop Test · Example');
        make(heading,'h2','','What if?').id='amr-trial-title';
        const close=button(bar,'amr-trial-close','×',()=>d.close(),'Close what-if');
        close.autofocus=true;
        const body=make(d,'div','amr-trial-content');
        const lead=make(body,'div','amr-trial-lead');
        const sprite=make(lead,'span','amr-trial-sprite');
        sprite.setAttribute('aria-hidden','true');
        sprite.hidden=window.safeStorage?.get('amr-page-visible')==='false' || !window.AmrArt;
        const prompt=make(lead,'p');
        const ui={body,prompt,sprite,demo:!context};
        let session=null;
        if (!context || result || ['ticker','squad','talent'].includes(id)) {
            try { session=models.create(id,context && Alpine.$data(context.panel)); }
            catch { /* Incomplete or stale input models can still use a decision exercise. */ }
        }
        if (session) numeric(ui,session);
        else reflect(ui,context || {id,title:'Mystery-Shop Test'},result);
        let navigating=false;
        function leave() {
            navigating=true;
            if (d.open) d.close();
            document.getElementById('amr-office')?.close();
            document.getElementById('amr-chat')?.close();
        }
        if (!context) button(body,'amr-trial-link','Open Mystery-Shop Test',()=>{
            leave();
            location.hash='tool/mysteryshop';
        });
        window.addEventListener('hashchange',leave);
        window.addEventListener('amr-sync-scope-change',leave);
        d.addEventListener('close',()=>{
            window.removeEventListener('hashchange',leave);
            window.removeEventListener('amr-sync-scope-change',leave);
            window.AmrArt?.cancel(sprite);
            d.remove();
            if (active===d) active=null;
            if (!navigating && trigger?.isConnected) trigger.focus({preventScroll:true});
        },{once:true});
        d.showModal();
    }
    window.AmrScenarios=Object.freeze({open});
})();
