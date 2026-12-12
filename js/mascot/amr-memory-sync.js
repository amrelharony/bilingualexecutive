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
        return item && codePattern.test(item.code) && epochPattern.test(item.epoch) ? item : null;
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
    function scope(next) {
        clearTimeout(timer);
        flight = null;
        generation++;
        link = next;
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
    function enqueue(record) {
        if (!link) return false;
        record.runId = randomCode();
        const durable = queue(link.epoch, record);
        notify('pending');
        schedule(0);
        return durable;
    }
    async function request(action, code, args = {}) {
        const app = window.Alpine?.store('app');
        if (!app?.supabaseUrl || !app.supabaseKey || navigator.onLine === false)
            throw new Error('Connect to the internet to sync Amr’s memory.');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        const sentAt = Date.now();
        try {
            const response = await fetch(app.supabaseUrl + '/rest/v1/rpc/amr_memory_sync', {
                method:'POST', cache:'no-store', credentials:'omit', signal:controller.signal,
                headers:{'Content-Type':'application/json', apikey:app.supabaseKey,
                    Authorization:'Bearer ' + app.supabaseKey},
                body:JSON.stringify({p_action:action, p_code:code, ...args})
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                if (/unknown|not found|invalid link/i.test(data.message || ''))
                    throw new Error('That device code was not found. Copy it from a linked device and try again.');
                const issue = new Error('Amr could not sync right now. Try again shortly.');
                issue.rejectedRun = action === 'write' && (data.code === '22023' || response.status === 413);
                throw issue;
            }
            const result = await response.json();
            if (!epochPattern.test(result?.epoch) || !Array.isArray(result.rows))
                throw new Error('Amr received an incomplete sync response. Try again shortly.');
            measureClock(result.serverNow, sentAt);
            return result;
        } catch (cause) {
            if (cause?.name === 'TypeError' || cause?.name === 'AbortError')
                throw new Error('Amr could not reach your linked memory. Reconnect and try again.');
            throw cause;
        } finally { clearTimeout(timeout); }
    }
    function forUpload(record) {
        // Very long generated guidance can exceed the database receipt limit.
        // Keep the full local result; send its headline and identifying measures.
        if (new TextEncoder().encode(JSON.stringify(record)).length <= 48000) return record;
        const s = record.snapshot;
        const metric = m => m && ({label:m.label.slice(0,160), unit:m.unit.slice(0,40), value:m.value});
        return {runId:record.runId, savedAt:record.savedAt, previousAt:record.previousAt,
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
            const local = memory.get(row.tool, row.taskKey);
            const runs = new Map();
            // The server's acknowledged copy takes precedence for the same run ID.
            for (const run of [local, ...queued.filter(match), ...row.runs]) {
                if (run?.runId && match(run) && memory.accept(run)) runs.set(run.runId, run);
            }
            const [latest, prior] = [...runs.values()].sort(newestFirst);
            if (!latest) continue;
            const {snapshot, runId, savedAt} = latest;
            const receipt = {snapshot, runId, savedAt,
                previousAt:prior?.savedAt ?? latest.previousAt ?? undefined,
                comparison:prior ? window.AmrComparisons.compare(prior.snapshot, snapshot) : latest.comparison || null,
                repeated:prior ? prior.snapshot.fingerprint === snapshot.fingerprint : !!latest.repeated};
            if (local?.runId === runId && local.previousAt === receipt.previousAt &&
                JSON.stringify(local.comparison) === JSON.stringify(receipt.comparison) && local.repeated === receipt.repeated) continue;
            memory.store(receipt);
            changed = true;
        }
        if (changed) window.dispatchEvent(new Event('amr-result-memory-change'));
    }
    function adoptEpoch(nextEpoch) {
        const previous = link;
        memory.clear();
        removePending(previous.epoch, pending(previous.epoch));
        const next = {code:previous.code, epoch:nextEpoch};
        storage.setJSON(linkKey, next);
        scope(next);
    }
    async function synchronize(session) {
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
        schedule(rejected.size ? 60000 : more ? 0 : 30000);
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
        }).finally(() => { if (flight === job) flight = null; });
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
            if (generation !== started) throw new Error('This browser’s linked memory changed. Try again.');
            const next = {code, epoch:response.epoch};
            // Preserve the original device-only history. A browser imports it once
            // so switching between different private codes never transfers a vault.
            if (!storage.get(importedKey)) {
                for (const record of memory.all()) {
                    const s = record.snapshot;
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
    async function clear() {
        if (!link) return window.AmrToolActivity.clearSavedResults();
        const session = link;
        const result = await request('clear', session.code, {p_epoch:session.epoch});
        if (link !== session) return;
        adoptEpoch(result.epoch);
        await refresh();
        if (result.reset) throw new Error('The linked history changed on another device. Review it before clearing again.');
        return true;
    }
    window.AmrMemorySync = Object.freeze({state, enqueue, refresh, clear, disconnect, timestamp,
        create:() => connect(randomCode(), true),
        join:value => connect(String(value || '').trim().replace(/[\s-]/g, '').toLowerCase(), false)});
    memory.useScope(link?.epoch);
    window.addEventListener('online', () => schedule(0));
    window.addEventListener('focus', () => schedule(0));
    window.addEventListener('pageshow', () => schedule(0));
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearTimeout(timer);
        else schedule(0);
    });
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
