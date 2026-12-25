/* Pairing is opt-in. An epoch names a private cache and its durable upload queue.
   The database changes that epoch on clear so an offline browser cannot undo it. */
(() => {
    'use strict';
    const memory = window.AmrResultMemory;
    const storage = window.safeStorage;
    const linkKey = 'bilingual_amr_link_v1';
    const importedKey = 'bilingual_amr_link_imported_v1';
    const pendingPrefix = 'bilingual_amr_pending_v1/';
    const volatile = new Map();
    const codePattern = /^[0-9a-f]{32}$/;
    const epochPattern = /^[0-9a-f-]{36}$/;
    let link = readLink();
    let phase = link ? 'pending' : 'local';
    let error = '', lastSyncedAt = 0;
    let flight = null, timer = 0, retryDelay = 3000, connecting = false, generation = 0;
    let offset = Number(storage?.get('bilingual_amr_clock_offset_v1', '0')) || 0;
    let clockSample = null;

    function measureClock(serverNow, sentAt) {
        if (!Number.isSafeInteger(serverNow) || serverNow < Date.UTC(2020,0) || serverNow > Date.UTC(2200,0)) return;
        const now = Date.now();
        const midpoint = now - Math.min(2000, Math.max(0, now - sentAt) / 2);
        offset = Math.round(serverNow - midpoint);
        clockSample = {time:now + offset, tick:performance.now()};
        storage.set('bilingual_amr_clock_offset_v1', String(offset));
    }
    function networkTime() {
        return clockSample ? Math.round(clockSample.time + performance.now() - clockSample.tick) : Date.now() + offset;
    }
    function timestamp(previousAt) {
        if (!link) return Math.max(Date.now(), (previousAt || 0) + 1);
        const now = networkTime();
        return Math.max(now, Math.min(previousAt || 0, now + 60000) + 1);
    }

    function readLink() {
        const item = storage?.getJSON(linkKey);
        if (!item || !codePattern.test(item.code) || !epochPattern.test(item.epoch)) return null;
        // Before stable journal IDs, decisions lived under the active result epoch.
        return {code:item.code,epoch:item.epoch,journal:epochPattern.test(item.journal) ? item.journal : item.epoch};
    }
    // A clear rotates the server's result epoch. The local decision log belongs
    // to the link, not to that epoch. Reuse it even if this browser was unlinked
    // when another device cleared results. Never store a private code as a key.
    async function journalFor(code, epoch) {
        if (!globalThis.crypto?.subtle) return epoch;
        try {
            const bytes = new TextEncoder().encode('amr-local-journal-v1/' + code);
            const digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
            const key = 'bilingual_amr_journal_ref_v1/' + digest;
            const previous = storage.get(key);
            if (epochPattern.test(previous)) return previous;
            storage.set(key,epoch);
        } catch { /* The link itself still pins the journal during a clear. */ }
        return epoch;
    }
    function randomCode() {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    }
    function state() {
        return {linked:!!link, code:link ? link.code.toUpperCase().match(/.{4}/g).join('-') : '',
            phase, error, lastSyncedAt};
    }
    function notify(next, message = '') {
        phase = next;
        error = message;
        window.dispatchEvent(new Event('amr-sync-state'));
    }
    // Notify peers only after the server acknowledges a mutation. The channel
    // carries no results, task identifiers or link codes. The RPC is the sole
    // source of truth, with polling when realtime is offline or unavailable.
    let listener = null;
    function stopListening() {
        const previous = listener;
        listener = null;
        if (previous?.channel) {
            try { Promise.resolve(previous.db.removeChannel(previous.channel)).catch(() => {}); }
            catch { /* The connection may already be closed. */ }
        }
    }
    async function listen(session) {
        if (!session || link !== session || document.hidden || listener || !globalThis.crypto?.subtle) return;
        const db = window.Alpine?.store('app')?.supabase;
        if (!db?.channel) return;
        const peer = listener = {db, session, queued:false, ready:false};
        try {
            const digest = async purpose => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',
                new TextEncoder().encode('amr-refresh-v1/' + purpose + '/' + session.code))));
            const [topic, proof] = await Promise.all([digest('topic'), digest('proof')]);
            if (listener !== peer) return;
            peer.proof = proof;
            peer.channel = db.channel('amr-refresh-' + topic);
            peer.channel.on('broadcast', {event:'changed'}, event => {
                if (peer !== listener || event?.payload?.proof !== proof || document.hidden) return;
                // A list request already in flight may have read the old state.
                if (flight) peer.again = true;
                else schedule(100);
            }).subscribe(status => {
                if (peer !== listener) return;
                const lost = peer.ready && status !== 'SUBSCRIBED';
                peer.ready = status === 'SUBSCRIBED';
                if (peer.ready && peer.queued) signalPeers(peer.session);
                // Changes can be missed from here on, so poll again.
                if (lost && !flight) schedule(30000);
            });
        } catch { if (listener === peer) stopListening(); }
    }
    function signalPeers(session) {
        const peer = listener;
        if (peer?.session !== session) return;
        peer.queued = !peer.ready;
        if (!peer.channel) return;
        const payload = {proof:peer.proof};
        try {
            // Some networks block the live channel. The notice then goes out as a plain request.
            Promise.resolve(peer.ready ? peer.channel.send({type:'broadcast', event:'changed', payload})
                : peer.channel.httpSend?.('changed', payload)).catch(() => {});
        } catch { /* Background refresh will pick up the change. */ }
    }
    function scope(next) {
        if (link?.code !== next?.code) stopListening();
        else if (listener) listener.session = next;
        clearTimeout(timer);
        flight = null;
        generation++;
        link = next;
        void listen(next);
        lastSyncedAt = 0;
        memory.useScope(next?.epoch);
        window.dispatchEvent(new Event('amr-sync-scope-change'));
    }
    function pending(epoch) {
        const prefix = pendingPrefix + epoch + '/';
        const keys = new Set(volatile.keys());
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key?.startsWith(prefix)) keys.add(key);
            }
        } catch { /* Results in the current visit can still upload. */ }
        const records = [];
        for (const key of keys) {
            if (!key.startsWith(prefix)) continue;
            const run = volatile.get(key) || storage.getJSON(key);
            if (run?.runId && memory.accept(run)) records.push(run);
        }
        return records;
    }
    function queue(epoch, record) {
        const key = pendingPrefix + epoch + '/' + record.runId;
        if (storage.setJSON(key, record)) return true;
        volatile.set(key, record);
        return false;
    }
    function removePending(epoch, runs) {
        for (const run of runs) {
            const key = pendingPrefix + epoch + '/' + run.runId;
            storage.remove(key);
            volatile.delete(key);
        }
    }
    const versions=new Map();
    const versionKey=(epoch,s)=>'bilingual_amr_task_version_v1/'+epoch+'/'+s.tool+'/'+s.taskKey;
    function version(epoch,s){
        const key=versionKey(epoch,s);
        return Math.max(versions.get(key)||0,Number(storage.get(key,'0'))||0);
    }
    function enqueue(record) {
        if (!link) return false;
        record.runId = randomCode();
        record.taskVersion=version(link.epoch,record.snapshot);
        const durable = queue(link.epoch, record);
        notify('pending');
        schedule(0);
        return durable;
    }
    async function rpc(name, body) {
        const app = window.Alpine?.store('app');
        if (!app?.supabaseUrl || !app.supabaseKey || navigator.onLine === false)
            throw new Error('Connect to the internet to sync Amr’s memory.');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        const sentAt = Date.now();
        try {
            const response = await fetch(app.supabaseUrl + '/rest/v1/rpc/' + name, {
                method:'POST', cache:'no-store', credentials:'omit', signal:controller.signal,
                headers:{'Content-Type':'application/json', apikey:app.supabaseKey,
                    Authorization:'Bearer ' + app.supabaseKey},
                body:JSON.stringify(body)
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                if (name === 'amr_qr_pair') {
                    if (data.code === 'P0002') {
                        const issue = new Error('This QR code has expired or was already used. Show a new QR code on your other device.');
                        issue.code = 'unavailable';
                        throw issue;
                    }
                    if (data.code === 'P0001') throw new Error('Your linked history changed. Sync and show a new QR code.');
                    throw new Error('Amr could not finish QR pairing. Try again.');
                }
                if (/unknown|not found|invalid link/i.test(data.message || ''))
                    throw new Error('That device code was not found. Copy it from a linked device and try again.');
                const issue = new Error('Amr could not sync right now. Try again shortly.');
                issue.rejectedRun = body.p_action === 'write' && (data.code === '22023' || response.status === 413);
                throw issue;
            }
            const result = await response.json();
            measureClock(result?.serverNow, sentAt);
            return result;
        } catch (cause) {
            if (cause?.name === 'TypeError' || cause?.name === 'AbortError')
                throw new Error('Amr could not reach your linked memory. Reconnect and try again.');
            throw cause;
        } finally { clearTimeout(timeout); }
    }
    async function request(action, code, args = {}) {
        const result = await rpc('amr_memory_sync', {p_action:action, p_code:code, ...args});
        if (!epochPattern.test(result?.epoch) || !Array.isArray(result.rows))
            throw new Error('Amr received an incomplete sync response. Try again shortly.');
        return result;
    }
    function forUpload(record) {
        // Also protect queued receipts created by an older offline client.
        record=window.AmrComparisons?.safeRecord?.(record) || record;
        // Local trend history belongs to the browser, including on first link.
        if ('trend' in record) {
            record = {...record};
            delete record.trend;
        }
        // Very long generated guidance can exceed the database receipt limit.
        // Keep the full local result; send its headline and identifying measures.
        if (new TextEncoder().encode(JSON.stringify(record)).length <= 48000) return record;
        const s = record.snapshot;
        const metric = m => m && ({label:m.label.slice(0,160), unit:m.unit.slice(0,40), value:m.value});
        return {runId:record.runId, taskVersion:record.taskVersion||0, savedAt:record.savedAt, previousAt:record.previousAt,
            repeated:record.repeated, comparison:record.comparison && {
                cue:record.comparison.cue.slice(0,400), summary:record.comparison.summary.slice(0,1500)},
            snapshot:{tool:s.tool,taskKey:s.taskKey,kind:s.kind,tone:s.tone,fingerprint:s.fingerprint,
                caption:s.caption.slice(0,1200),nextStep:s.nextStep.slice(0,2000),metric:metric(s.metric),
                measures:s.measures.slice(0,8).map(metric)}};
    }

    function newestFirst(a, b) {
        return b.savedAt - a.savedAt || (a.runId < b.runId ? 1 : a.runId > b.runId ? -1 : 0);
    }
    function apply(rows, epoch) {
        const queued = pending(epoch);
        let changed = false;
        for (const row of rows) {
            const match = r => r?.snapshot?.tool === row.tool && r.snapshot.taskKey === row.taskKey;
            const taskVersion=row.taskVersion||0;
            if(!Number.isSafeInteger(taskVersion)||taskVersion<version(epoch,row))continue;
            if(taskVersion){
                const key=versionKey(epoch,row);
                versions.set(key,taskVersion);
                storage.set(key,String(taskVersion));
                removePending(epoch,queued.filter(r=>match(r)&&(r.taskVersion||0)<taskVersion));
                if(memory.invalidate(epoch,row.tool,row.taskKey,taskVersion))changed=true;
            }
            const local = memory.get(row.tool, row.taskKey);
            const runs = new Map();
            // The server's acknowledged copy takes precedence for the same run ID.
            const current=[local,...queued.filter(match)].filter(r=>(r?.taskVersion||0)===taskVersion);
            for (const run of [...current, ...row.runs]) {
                if (run?.runId && match(run) && memory.accept(run)) runs.set(run.runId, run);
            }
            const [latest, prior] = [...runs.values()].sort(newestFirst);
            if (!latest) continue;
            const {snapshot, runId, savedAt} = latest;
            const receipt = {snapshot, runId, savedAt, taskVersion,
                previousAt:prior?.savedAt ?? latest.previousAt ?? undefined,
                comparison:prior ? window.AmrComparisons.compare(prior.snapshot, snapshot) : latest.comparison || null,
                repeated:prior ? prior.snapshot.fingerprint === snapshot.fingerprint : !!latest.repeated};
            if (local?.runId === runId && local.previousAt === receipt.previousAt &&
                JSON.stringify(local.comparison) === JSON.stringify(receipt.comparison) && local.repeated === receipt.repeated) continue;
            memory.store(receipt, prior);
            changed = true;
        }
        if (changed) window.dispatchEvent(new Event('amr-result-memory-change'));
    }
    function adoptEpoch(nextEpoch) {
        const previous = link;
        if (previous.epoch !== nextEpoch) window.StorageHelpers?.clearCalculatorHistory?.(previous.epoch);
        const old='bilingual_amr_task_version_v1/'+previous.epoch+'/';
        for(const key of versions.keys())if(key.startsWith(old))versions.delete(key);
        try{
            for(let i=localStorage.length-1;i>=0;i--){
                const key=localStorage.key(i);
                if(key?.startsWith(old))storage.remove(key);
            }
        }catch{/* New generation keys never read the previous scope. */}
        memory.clear();
        removePending(previous.epoch, pending(previous.epoch));
        const next = {...previous, epoch:nextEpoch};
        storage.setJSON(linkKey, next);
        scope(next);
    }
    async function synchronize(session) {
        void listen(session);
        // A channel that connects later may have missed a change made meanwhile.
        const live = listener?.ready;
        notify('syncing');
        // Atomic writes return the last two runs from all linked devices, including
        // any result this tab missed while it was offline or in the background.
        const rejected = new Set();
        let batch, limit = 30;
        while ((batch = pending(session.epoch).filter(run => !rejected.has(run.runId)).slice(0, limit)).length) {
            let result;
            try {
                result = await request('write', session.code, {p_epoch:session.epoch, p_runs:batch.map(forUpload)});
            } catch (cause) {
                if (link !== session) return;
                if (!cause.rejectedRun) throw cause;
                // A rejected batch may contain one old invalid record, or many large
                // valid records. Retry individually so unrelated tasks can still sync.
                if (batch.length === 1) rejected.add(batch[0].runId);
                limit = 1;
                continue;
            }
            if (link !== session) return;
            if (result.reset || result.epoch !== session.epoch) {
                adoptEpoch(result.epoch);
                schedule(0);
                return;
            }
            apply(result.rows, session.epoch);
            removePending(session.epoch, batch);
            signalPeers(session);
        }
        let cursor = null;
        do {
            const result = await request('list', session.code, {p_epoch:session.epoch, p_cursor:cursor});
            if (link !== session) return;
            if (result.reset || result.epoch !== session.epoch) {
                adoptEpoch(result.epoch);
                schedule(0);
                return;
            }
            apply(result.rows, session.epoch);
            cursor = result.nextCursor;
        } while (cursor);
        retryDelay = 3000;
        lastSyncedAt = Date.now();
        const more = pending(session.epoch).length > 0;
        notify(more ? 'pending' : 'synced', rejected.size ? 'Some saved results could not sync. Other results are up to date.' : '');
        // Peers announce their changes on a live channel, so check it only rarely.
        schedule(rejected.size ? 60000 : more ? 0 : live && listener?.ready ? 300000 : 30000);
    }
    function refresh() {
        if (!link) return Promise.resolve();
        if (flight) return flight;
        const session = link;
        const job = synchronize(session).catch(cause => {
            if (link !== session) return;
            notify('pending', cause.message);
            schedule(retryDelay);
            retryDelay = Math.min(60000, retryDelay * 2);
            throw cause;
        }).finally(() => {
            if (flight !== job) return;
            flight = null;
            if (listener?.again) {
                listener.again = false;
                schedule(100);
            }
        });
        flight = job;
        return job;
    }
    function schedule(wait) {
        clearTimeout(timer);
        if (link && !document.hidden) timer = setTimeout(() => refresh().catch(() => {}), wait);
    }
    async function connect(code, create) {
        if (link || connecting) throw new Error('This browser already has a sync connection in progress.');
        if (!codePattern.test(code)) throw new Error('Enter the full device code from the other device.');
        const started = generation;
        connecting = true;
        notify('connecting');
        try {
            const response = await request(create ? 'create' : 'list', code);
            const journal = await journalFor(code,response.epoch);
            if (generation !== started) throw new Error('This browser’s linked memory changed. Try again.');
            const next = {code,epoch:response.epoch,journal};
            // Preserve the original device-only history. A browser imports it once
            // so switching between different private codes never transfers a vault.
            const activeImports = [];
            if (!storage.get(importedKey)) {
                for (const record of memory.all()) {
                    const s = record.snapshot;
                    if (window.AmrTasks?.key(s.tool) === s.taskKey)
                        activeImports.push([s.tool,s.taskKey]);
                    const runId = ['i',record.savedAt.toString(36),s.tool,s.taskKey,s.fingerprint].join('.');
                    const corrected = value => Math.max(1, Math.min(networkTime(), value + (Math.abs(offset) > 5000 ? offset : 0)));
                    if (!queue(next.epoch, {...record, runId, savedAt:corrected(record.savedAt),
                        previousAt:record.previousAt && corrected(record.previousAt)}))
                        throw new Error('Free some browser storage to link your saved results.');
                }
            }
            if (!storage.setJSON(linkKey, next)) throw new Error('Allow browser storage to keep this device linked.');
            storage.set(importedKey, '1');
            scope(next);
            apply(response.rows, next.epoch);
            await refresh();
            // The first import can change scope via QR, the settings button or
            // manual pairing. Restore only acknowledged tasks that this tab
            // originally brought across, never another link's selection.
            if (link === next) for (const [tool,task] of activeImports) {
                if (memory.get(tool,task) && window.AmrTasks.key(tool) === window.AmrComparisons.defaultKey(tool))
                    window.AmrTasks.select(tool,task);
            }
            return state();
        } catch (cause) {
            if (!link) notify('error', cause.message);
            throw cause;
        } finally { connecting = false; }
    }
    function disconnect() {
        if (!storage.remove(linkKey)) throw new Error('Unable to disconnect this browser. Check its storage settings.');
        scope(null);
        notify('local');
    }
    async function forget(record) {
        const session=link, s=record?.snapshot;
        if(!session||!s||!record.runId)return false;
        await refresh();
        if(link!==session||memory.get(s.tool,s.taskKey)?.runId!==record.runId)return false;
        const result=await request('forget',session.code,{p_epoch:session.epoch,p_cursor:s.tool+'/'+s.taskKey,
            p_runs:[{runId:record.runId,savedAt:record.savedAt}]});
        if(link!==session)return false;
        if(result.reset||result.epoch!==session.epoch){
            adoptEpoch(result.epoch);
            schedule(0);
            return false;
        }
        apply(result.rows,session.epoch);
        if (result.removed) signalPeers(session);
        return result.removed===true&&!memory.get(s.tool,s.taskKey);
    }
    async function clear() {
        if (!link) return window.AmrToolActivity.clearSavedResults();
        const session = link;
        const result = await request('clear', session.code, {p_epoch:session.epoch});
        if (link !== session) return;
        if (!result.reset) signalPeers(session);
        adoptEpoch(result.epoch);
        await refresh();
        if (result.reset) throw new Error('The linked history changed on another device. Review it before clearing again.');
        return true;
    }
    // The URL fragment carries a random AES key. The RPC receives its digest
    // and an encrypted private link code; the key itself stays in the browser.
    const qrClaimKey = 'bilingual_amr_qr_claim_v1';
    let lastQrClaim;
    function base64url(bytes) {
        return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    }
    function fromBase64url(value) {
        return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), ch => ch.charCodeAt(0));
    }
    function hex(bytes) {
        return Array.from(bytes, n => n.toString(16).padStart(2,'0')).join('');
    }
    function requireQrCrypto() {
        if (!globalThis.crypto?.subtle) throw new Error('Open the app over HTTPS to use QR pairing.');
    }
    async function qrTicket(token) {
        requireQrCrypto();
        if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
            throw new Error('Invalid QR link. Scan a new code from your other device.');
        const key = fromBase64url(token);
        if (base64url(key) !== token) throw new Error('Invalid QR link. Scan a new code from your other device.');
        return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', key)));
    }
    function claimFor(ticket) {
        if (lastQrClaim?.ticket === ticket) return lastQrClaim.claim;
        try { lastQrClaim = JSON.parse(window.sessionStorage.getItem(qrClaimKey)); } catch { /* Memory fallback. */ }
        if (lastQrClaim?.ticket !== ticket || !codePattern.test(lastQrClaim.claim)) {
            lastQrClaim = {ticket, claim:randomCode()};
            try { window.sessionStorage.setItem(qrClaimKey, JSON.stringify(lastQrClaim)); } catch { /* Retry in this page. */ }
        }
        return lastQrClaim.claim;
    }
    // A short, one-use reference lets the phone match a previously saved task
    // after pairing. No reusable task identifier or input is present in the QR.
    async function qrTaskHint(token, tool, taskKey) {
        const session = link;
        if (!session || !tool || !taskKey || !memory.get(tool, taskKey)) return '';
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(session.code),
            {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
        const bytes = enc.encode(JSON.stringify(['amr-qr-task-v1',token,tool,taskKey]));
        const signature = await crypto.subtle.sign('HMAC',key,bytes);
        return session === link ? hex(new Uint8Array(signature,0,12)) : '';
    }
    async function createQrInvite() {
        requireQrCrypto();
        const session = link;
        if (!session) throw new Error('Turn on sync before showing a QR code.');
        const secret = crypto.getRandomValues(new Uint8Array(32));
        const token = base64url(secret);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
        const codeBytes = Uint8Array.from(session.code.match(/../g), pair => parseInt(pair,16));
        const cipher = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,codeBytes));
        const packet = new Uint8Array(iv.length + cipher.length);
        packet.set(iv); packet.set(cipher,iv.length);
        const ticket = await qrTicket(token);
        const issued = await rpc('amr_qr_pair', {p_action:'issue',p_ticket:ticket,p_code:session.code,
            p_epoch:session.epoch,p_packet:base64url(packet)});
        if (session !== link) throw new Error('Your linked history changed. Show a new QR code.');
        if (!Number.isSafeInteger(issued?.expiresAt) || !Number.isSafeInteger(issued.serverNow))
            throw new Error('Amr could not read the QR expiry. Show a new QR code.');
        return {token, url:location.origin + location.pathname + '#amr-link=' + token,
            expiresAt:Date.now() + Math.max(0, issued.expiresAt - issued.serverNow)};
    }
    async function cancelQrInvite(token) {
        const session = link;
        if (!session) return;
        await rpc('amr_qr_pair', {p_action:'cancel',p_ticket:await qrTicket(token),p_code:session.code});
    }
    async function qrActive(token) {
        const session = link;
        if (!session) return false;
        try {
            const result = await rpc('amr_qr_pair', {p_action:'inspect',p_ticket:await qrTicket(token),p_code:session.code});
            return session === link && result?.same === true;
        } catch (error) {
            if (error.code === 'unavailable') return false;
            throw error;
        }
    }
    async function joinQrInvite(token) {
        const current = link;
        const started = generation;
        const ticket = await qrTicket(token);
        if (current) {
            const result = await rpc('amr_qr_pair', {p_action:'inspect',p_ticket:ticket,p_code:current.code});
            if (link !== current) throw new Error('Your linked history changed. Try again.');
            if (result?.same === true) return {...state(),alreadyLinked:true};
            const issue = new Error('This device has a different history. Unlink it in Link devices & sync before switching.');
            issue.code = 'different-history';
            throw issue;
        }
        if (connecting) throw new Error('A device connection is already in progress.');
        const result = await rpc('amr_qr_pair', {p_action:'consume',p_ticket:ticket,p_claim:claimFor(ticket)});
        if (!/^[A-Za-z0-9_-]{59}$/.test(result?.packet || '')) throw new Error('Invalid QR pairing response. Show a new QR code.');
        const packet = fromBase64url(result.packet);
        const key = await crypto.subtle.importKey('raw',fromBase64url(token),'AES-GCM',false,['decrypt']);
        let code;
        try {
            const cleartext = await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12)},key,packet.subarray(12));
            code = hex(new Uint8Array(cleartext));
        } catch { throw new Error('Unable to read this QR code. Show a new one on your other device.'); }
        if (generation !== started) throw new Error('Your linked history changed. Try again.');
        try {
            await connect(code,false);
        } catch (error) {
            // Linking persists before the first result transfer. An interrupted
            // transfer will retry from the queue when the phone reconnects.
            if (link?.code !== code || phase !== 'pending') throw error;
        }
        return {...state(),alreadyLinked:false};
    }
    window.AmrMemorySync = Object.freeze({state, enqueue, refresh, clear, forget, disconnect, timestamp,
        historyScope:() => link?.epoch || 'device',
        journalScope:() => link?.journal || 'device',
        createQrInvite, joinQrInvite, cancelQrInvite, qrActive, qrTaskHint,
        create:() => connect(randomCode(), true),
        join:value => connect(String(value || '').trim().replace(/[\s-]/g, '').toLowerCase(), false)});
    memory.useScope(link?.epoch);
    if (link) void journalFor(link.code,link.journal);
    window.addEventListener('online', () => schedule(0));
    window.addEventListener('focus', () => schedule(0));
    window.addEventListener('pageshow', () => schedule(0));
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { clearTimeout(timer); stopListening(); }
        else schedule(0);
    });
    window.addEventListener('pagehide', stopListening);
    window.addEventListener('storage', event => {
        if (event.key === null || event.key === linkKey) {
            const next = readLink();
            if (link?.epoch !== next?.epoch || link?.code !== next?.code) {
                scope(next);
                notify(next ? 'pending' : 'local');
                schedule(0);
            }
        }
    });
    schedule(0);
})();
