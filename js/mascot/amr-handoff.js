/* Private transfers only. A sender chooses one category at a time. Assemble the
   entire message in RAM, validate it and preview before writing anything. */
(() => {
    'use strict';
    const limit=256, step=18000;
    function chunks(key,value,id) {
        const bytes=new TextEncoder().encode(JSON.stringify({key,value}));
        const count=Math.ceil(bytes.length/step);
        if(count>limit) throw Error('Too large');
        return Array.from({length:count},(_,n)=>({
            id,n,count,part:btoa(String.fromCharCode(...bytes.slice(n*step,(n+1)*step)))
        }));
    }
    function collector() {
        let current=null;
        return frame=>{
            if(!frame || !Number.isInteger(frame.count) || frame.count<1 || frame.count>limit ||
               typeof frame.id!=='string'||!/^[a-zA-Z0-9_-]{16}$/.test(frame.id) ||
               !Number.isInteger(frame.n) || frame.n<0 || frame.n>=frame.count ||
               typeof frame.part!=='string' || frame.part.length>step*4/3) return;
            if(!frame.n)current={id:frame.id,count:frame.count,next:0,parts:[]};
            if(!current||frame.id!==current.id || frame.n!==current.next || current.count!==frame.count)return;
            current.next++;current.parts.push(frame.part);
            if(current.next!==current.count)return;
            const data=current.parts;current=null;
            try{
                const binary=atob(data.join(''));
                const bytes=new Uint8Array(binary.length);
                for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
                return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
            }catch{return;}
        };
    }
    if(typeof document==='undefined'){module.exports={chunks,collector};return;}
    const sections={
        bank:{
            label:'Bank and career',
            read:()=>window.AmrBank.backup(),
            write:v=>window.AmrBank.importBackup(v),
            describe:v=>{
                const s=window.AmrBank.transferSummary(v);
                return s && s.rank+' · Quarter '+s.quarter+' · Day '+s.day+' · '+s.closedTurns+' completed turns';
            }
        },
        profile:{
            label:'Goals and coaching preferences',
            read:()=>window.AmrCoach.exportProfile(),
            write:v=>window.AmrCoach.importProfile(v),
            describe:v=>window.AmrCoach.validProfile(v) && (v.goal||'No goal')+' · '+v.commitments.length+' commitments · '+v.depth+' explanations · '+
                (v.perspective==='both'?'both perspectives':v.perspective+' perspective')+' · study history '+(v.useStudy?'on':'off')
        },
        journal:{
            label:'Decisions and practice',
            read:()=>window.AmrGuide.exportMemory(),
            write:v=>window.AmrGuide.importMemory(v),
            describe:v=>window.AmrGuide.validMemory(v) && v.decisions.length+' decisions with reasons and follow-ups · '+Object.keys(v.practice).length+' chapters practised'
        }
    };
    function describe(key,value) {
        if(!Object.hasOwn(sections,key))return;
        try{return sections[key].describe(value)||null;}catch{return;}
    }
    function accept(data) {
        return data && typeof data.key==='string' && describe(data.key,data.value);
    }
    window.AmrHandoff={sections,describe,accept,chunks,collector};
})();
