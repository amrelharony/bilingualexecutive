/* An on-demand view of the active result history. No second copy of the
   measurements, input values, task names, personal goals or conversation. */
(() => {
    'use strict';
    const key = 'amr-progress-v1';
    const kinds = {field:'Field help',result:'Result advice',demo:'Walkthrough',scenario:'What if',
        comparison:'Comparison',next:'Suggested tool',challenge:'Review question'};
    const levels = {auto:'Adapt to my saved work',beginner:'Start with the basics',
        practiced:'Give me a practical check',experienced:'Challenge my assumptions'};
    const scope = () => window.AmrMemorySync?.historyScope?.() || 'device';
    const toolKnown = id => window.AmrToolChoreography?.tools?.includes(id);
    const storage = window.safeStorage;
    const validStamp = (t,now) => Number.isSafeInteger(t) && t > 0 && t <= now;
    const tracksActivity = () => window.AmrCoach?.exportProfile?.()?.useStudy !== false;
    const values = a => Array.isArray(a) ? a : [];
    function dateAt(t,days=0) {
        const d = new Date(t);
        d.setDate(d.getDate()+days);
        d.setHours(0,0,0,0);
        return d.getTime();
    }
    const monday = t => dateAt(t,-((new Date(t).getDay()+6)%7));
    const plural = (n,word) => n+' '+word+(n===1?'':'s');

    let cache, durable=true;
    function sanitize(data) {
        const now = Date.now();
        const seen = new Set(), ratings = [], open = [];
        for (const row of values(data?.ratings).slice(0,80)) {
            if (!toolKnown(row?.tool) || typeof row.kind!=='string' || !Object.hasOwn(kinds,row.kind) ||
                typeof row.helpful!=='boolean' || seen.has(row.tool+'/'+row.kind)) continue;
            seen.add(row.tool+'/'+row.kind);
            ratings.push({tool:row.tool,kind:row.kind,helpful:row.helpful});
        }
        if (data?.scope===scope() && tracksActivity()) {
            for (const row of values(data?.open).slice(0,8)) {
                if (!toolKnown(row?.tool) || !validStamp(row.at,now) || row.at<dateAt(now,-28) || seen.has(row.tool)) continue;
                seen.add(row.tool);
                open.push({tool:row.tool,at:row.at});
            }
        }
        return {scope:scope(),weekly:data?.weekly===true,
            target:Number.isInteger(data?.target) && data.target>=1 && data.target<=7 ? data.target : 0,
            level:typeof data?.level==='string' && Object.hasOwn(levels,data.level) ? data.level : 'auto',
            ratings,open};
    }
    function read() {
        if (!cache || cache.scope!==scope()) cache=sanitize(storage?.getJSON(key));
        return cache;
    }
    function write(patch) {
        cache=sanitize({...read(),...patch});
        durable=!!storage?.setJSON(key,cache);
        return durable;
    }
    function reset() {
        cache=sanitize();
        durable=!!storage?.remove(key);
        return durable;
    }
    function exportLocal() {
        const {weekly,target,level,ratings,open}=sanitize(read());
        return {weekly,target,level,ratings,open};
    }
    function helpful(tool,kind) {
        return read().ratings.find(v=>v.tool===tool && v.kind===kind)?.helpful ?? null;
    }
    function feedback(tool,kind,helpful) {
        if (!toolKnown(tool) || typeof kind!=='string' || !Object.hasOwn(kinds,kind) ||
            !(typeof helpful==='boolean' || helpful===null)) return false;
        const ratings=read().ratings.filter(v=>v.tool!==tool || v.kind!==kind);
        if (helpful!==null) ratings.unshift({tool,kind,helpful});
        return write({ratings});
    }
    // One bookmark per tool. A bookmark can reopen the workspace but cannot
    // reconstruct a private draft. Avoid synchronous writes while typing.
    function working(tool) {
        if (!toolKnown(tool) || ['translator','glossary','library','repair'].includes(tool)) return;
        const list=read().open, at=Date.now();
        if ((list[0]?.tool===tool && at-list[0].at<60000) || !tracksActivity()) return;
        write({open:[{tool,at},...list.filter(row=>row.tool!==tool)]});
    }
    function completed(tool) {
        const list=read().open;
        if (list.some(row=>row.tool===tool)) write({open:list.filter(row=>row.tool!==tool)});
    }
    window.addEventListener('storage',event=>{
        if (event.key===null || event.key===key) {cache=null;durable=true;}
    });
    window.addEventListener('amr-sync-scope-change',()=>{cache=null;});
    window.addEventListener('amr-coach-change',()=>{
        if (!tracksActivity() && (cache?.open.length || storage?.getJSON(key)?.open?.length)) write({open:[]});
    });

    function readings(record,now) {
        const s=record?.snapshot;
        if (!toolKnown(s?.tool) || record.preview || s.preview || !['result','document','simulation'].includes(s.kind) ||
            !validStamp(record.savedAt,now)) return [];
        const times=new Set([record.savedAt]);
        for (const point of values(record.trend).slice(-5)) {
            if (validStamp(point?.savedAt,record.savedAt-1)) times.add(point.savedAt);
        }
        return [...times];
    }
    function experience(tool) {
        const level=read().level;
        if (level!=='auto') return level;
        if (!toolKnown(tool) || !tracksActivity()) return 'beginner';
        const now=Date.now(), weeks=new Set();
        for (const r of window.AmrResultMemory?.all() || []) {
            if (r.snapshot?.tool!==tool) continue;
            for (const t of readings(r,now)) weeks.add(monday(t));
            if (weeks.size>=3) return 'experienced';
        }
        return weeks.size ? 'practiced' : 'beginner';
    }

    // Monday to Sunday in the reader's time zone. Count active days once,
    // regardless of repeats. Older receipts can be pruned or removed.
    function report(records,tracks,now=Date.now()) {
        const start=monday(now);
        const weeks=[0,1,2,3].map(i=>({from:dateAt(start,-7*i),days:new Set(),tools:new Set()}));
        const recent=new Map();
        for (const r of records) {
            for (const t of readings(r,now)) {
                const tool=r.snapshot.tool;
                const w=weeks.find(row=>t>=row.from);
                if (!w) continue;
                w.days.add(dateAt(t));
                w.tools.add(tool);
                if (!recent.has(tool) || r.savedAt>recent.get(tool).savedAt) recent.set(tool,r);
            }
        }
        const themes=[];
        for (const track of tracks) {
            const flagged=track.tools.filter(id=>recent.get(id)?.snapshot.kind==='result' && recent.get(id).snapshot.tone==='caution');
            if (flagged.length>=2) themes.push({name:track.name,tools:flagged,question:track.business});
        }
        return {
            weeks:weeks.map(w=>({from:w.from,days:w.days.size,tools:w.tools.size,
                active:Array.from({length:7},(_,i)=>w.days.has(dateAt(w.from,i)))})),
            themes:themes.sort((a,b)=>b.tools.length-a.tools.length),
            open:exportLocal().open.filter(row=>!(recent.get(row.tool)?.savedAt>=row.at))
        };
    }
    function describe(current,prior,target) {
        const goal=target ? current.days>=target ? ' Weekly target met.' :
            ' Your target is '+plural(target,'day')+'.' : '';
        const activity=w=>w.days ? plural(w.tools,'tool')+' on '+plural(w.days,'day') : 'no saved results';
        return 'This week · '+activity(current)+'. Last week · '+activity(prior)+'.'+goal;
    }
    function summary(records) {
        if (!read().weekly) return '';
        const [current,prior]=report(records,[]).weeks;
        return describe(current,prior,read().target);
    }

    function configure(patch) {
        const current=read();
        return write({target:patch.target ?? current.target,weekly:patch.weekly ?? current.weekly,level:patch.level ?? current.level});
    }
    window.AmrProgress=Object.freeze({
        experience, helpful, feedback, working, completed, summary, report, describe,
        kinds:Object.freeze(kinds), levels:Object.freeze(levels), exportLocal, reset, configure,
        get durable() {return durable;}
    });
})();
