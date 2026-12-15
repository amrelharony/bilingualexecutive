/* Task keys travel through the same versioned receipt as the measurement.
   A mnemonic is optional, transient and never part of a stored record. */
(() => {
    'use strict';
    const api=window.AmrComparisons;
    if (!api?.supportsTasks) return;
    const selected=new Map();
    const valid=key=>/^t1\.[0-9a-f]{32}$/.test(key);
    const colors='Amber Azure Coral Indigo Jade Lime Olive Plum Ruby Silver Sky Teal Violet Gold Mint Rose'.split(' ');
    const nouns='Bay Brook Cedar Coast Dune Fern Glen Hill Lake Leaf Meadow Ridge River Spring Vale Wood'.split(' ');
    // A reload in the same tab should not silently put the next result in the
    // unnamed history. Remember only task identifiers, never form values or nicknames.
    const tabKey = 'amr_selected_tasks_v1';
    const scope = () => window.AmrMemorySync?.historyScope?.() || 'device';
    // Distinguish a first run in progress from a previously saved task
    // whose receipt has since been removed in a different tab.
    const hasReceipt = (tool,id) => !!window.AmrResultMemory?.get(tool,id);
    function remember() {
        try {
            if (selected.size) window.sessionStorage.setItem(tabKey,JSON.stringify({scope:scope(),tasks:[...selected].map(([tool,id])=>[tool,id,hasReceipt(tool,id)])}));
            else window.sessionStorage.removeItem(tabKey);
        } catch { /* Keep the active task in memory in restricted browsers. */ }
    }
    try {
        const prior = JSON.parse(window.sessionStorage.getItem(tabKey));
        if (prior?.scope === scope() && Array.isArray(prior.tasks)) {
            for (const pair of prior.tasks) {
                if (!Array.isArray(pair)) continue;
                const [tool,id,saved=true] = pair;
                if (typeof tool === 'string' && api.supportsTasks(tool) && valid(id) && (saved===false || hasReceipt(tool,id))) selected.set(tool,id);
            }
        }
        remember();
    } catch { /* A new tab starts with the original history. */ }
    const key=tool=>selected.get(tool) || api.defaultKey(tool);
    const label=(tool,id)=>{
        if (!api.supportsTasks(tool)) return '';
        if (!valid(id)) return 'Tool history';
        return colors[parseInt(id[3],16)]+' '+nouns[parseInt(id[4],16)]+' · '+id.slice(5,10).toUpperCase();
    };
    async function identifier(tool,phrase='') {
        if (!api.supportsTasks(tool)) return null;
        const normalized=phrase.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
        const bytes=normalized ? new Uint8Array(await window.crypto.subtle.digest('SHA-256',
            new TextEncoder().encode(JSON.stringify(['amr-task-v1',tool,normalized])))).slice(0,16)
            : window.crypto.getRandomValues(new Uint8Array(16));
        return 't1.'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
    }
    let mount,dialog;
    function select(tool,id) {
        if (!api.supportsTasks(tool) || !(valid(id) || id===api.defaultKey(tool))) return false;
        if (key(tool)!==id) {
            // A delayed calculation is still associated with its starting task.
            // Do not let the destination task receive those results.
            if (tool===mount?.tool && window.Alpine?.$data?.(mount.panel)?.loading) return false;
            window.dispatchEvent(new CustomEvent('amr-task-changing',{detail:{tool}}));
            if (valid(id)) selected.set(tool,id);
            else selected.delete(tool);
            remember();
            if (window.StorageHelpers?.isCalculator?.(tool)) window.StorageHelpers.refreshPanel(tool,true);
            else if (tool===mount?.tool) window.RunReview?.reset?.(mount.panel);
            if (tool===mount?.tool) refresh();
            window.dispatchEvent(new CustomEvent('amr-task-changed',{detail:{tool}}));
        }
        return true;
    }
    function node(tag,text='',cls='') {
        const el=document.createElement(tag);
        if (text) el.textContent=text;
        if (cls) el.className=cls;
        return el;
    }
    function button(text,handler,cls='') {
        const el=node('button',text,cls);
        el.type='button';
        el.addEventListener('click',handler);
        return el;
    }
    function close() {
        if (!dialog) return;
        const d=dialog;
        dialog=null;
        if (d.open) d.close();
        d.remove();
    }
    function open(tool) {
        close();
        const d=dialog=node('dialog','','amr-task-dialog');
        d.setAttribute('aria-labelledby','amr-task-title');
        const title=node('h2','Which task is this?');
        title.id='amr-task-title';
        const intro=node('p','Your choice applies to future runs in this tab. Switching tasks keeps the current form values. Previous results stay in their original histories.');
        const prompt=node('p','');
        prompt.setAttribute('role','status');
        const alias=node('input');
        alias.autocomplete='off';
        alias.spellcheck=false;
        alias.maxLength=60;
        alias.placeholder='Optional nickname';
        const field=node('label','Private nickname');
        field.append(alias);
        const explain=node('p','Leave blank for a new label. Or use the same nickname in this tool on either device. Only a generated label and identifier go with the result. Avoid names and sensitive information.');
        const create=button('New task',async()=>{
            create.disabled=true;
            try {
                const id=await identifier(tool,alias.value);
                if (dialog!==d || !d.open) return;
                if (window.AmrResultMemory?.get(tool,id) || id===key(tool)) {
                    prompt.replaceChildren(node('span','This nickname already matches '+label(tool,id)+'. Use it or try a different nickname.'),
                        button('Resume this task',()=>choose(id)));
                    return;
                }
                choose(id);
            } catch {
                if (dialog===d) prompt.textContent='Unable to create this task here. Try a blank nickname in a secure browser.';
            } finally { create.disabled=false; }
        },'amr-task-create');
        alias.addEventListener('input',()=>prompt.replaceChildren());
        alias.addEventListener('keydown',e=>{if (e.key==='Enter' && !e.isComposing) {e.preventDefault();create.click();}});
        function choose(id) {
            if (dialog!==d || !d.open) return;
            if (!select(tool,id)) {
                prompt.textContent='Wait for the current calculation to finish, then choose the task again.';
                return;
            }
            close();
            mount?.control.focus({preventScroll:true});
        }
        const rows=node('div','','amr-task-list');
        const tasks=(window.AmrResultMemory?.all() || []).filter(r=>r.snapshot.tool===tool && !r.preview && !r.snapshot.preview)
            .sort((a,b)=>b.savedAt-a.savedAt);
        const choices=new Set([key(tool),...tasks.map(r=>r.snapshot.taskKey),api.defaultKey(tool)]);
        for (const id of choices) {
            if (!valid(id) && id!==api.defaultKey(tool)) continue;
            const row=tasks.find(r=>r.snapshot.taskKey===id);
            const option=button((id===key(tool)?'Same task · ':'')+label(tool,id),()=>choose(id));
            if (id===key(tool)) option.setAttribute('aria-current','true');
            option.append(node('small',row ? new Date(row.savedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+' · '+row.snapshot.caption :
                valid(id)?'No saved run yet':'Original history for runs without a separate label'));
            rows.append(option);
        }
        const cancel=button('Cancel',close);
        cancel.autofocus=true;
        const head=node('header');
        head.append(title,cancel);
        d.append(head,intro,field,explain,create,prompt,node('h3','Resume a task'),rows);
        d.addEventListener('close',()=>{if (dialog===d) close();},{once:true});
        document.body.append(d);
        d.showModal();
    }
    function refresh() {
        if (!mount) return;
        const {tool,control}=mount;
        const id=key(tool);
        const caption=valid(id)?'Task · '+label(tool,id):'Compared with the last run of this tool';
        control.replaceChildren(node('span',caption),node('strong','Change task'));
    }
    function attach(tool,panel) {
        close();
        mount?.control.remove();
        mount=null;
        if (!panel || !api.supportsTasks(tool)) return;
        const control=button('',()=>open(tool),'amr-task-switch');
        control.setAttribute('aria-haspopup','dialog');
        mount={tool,control,panel};
        refresh();
        // Avoid changing grid children, step numbering or the tool's form.
        const heading=panel.querySelector('h2');
        if (heading && !heading.closest('form,[hidden],template')) heading.after(control);
        else panel.prepend(control);
    }
    function clear() {
        close();
        selected.clear();
        remember();
        window.RunReview?.resetAll?.();
        window.StorageHelpers?.refreshAll?.();
        refresh();
    }
    window.addEventListener('amr-sync-scope-change',clear);
    window.addEventListener('amr-stored-results-change',e=>{
        if (!e.detail?.removed) { if (selected.size) remember(); return; }
        close();
        if (!e.detail.key) return clear();
        const [tool,id]=e.detail.key.split('/');
        if (window.StorageHelpers?.isCalculator?.(tool)) {
            const wasActive=window.StorageHelpers.taskFor(tool)===id;
            window.StorageHelpers.clear(tool,id);
            if (selected.get(tool)===id) selected.delete(tool);
            if (wasActive) window.StorageHelpers.refreshPanel(tool,true);
        } else if (selected.get(tool)===id) selected.delete(tool);
        remember();
        refresh();
    });
    window.AmrTasks=Object.freeze({key,label,identifier,select,attach,clear});
})();
