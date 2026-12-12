/* Each completed task replaces one device record. Different tabs can save
   different tasks without rewriting a shared history or storing raw inputs. */
(() => {
    'use strict';
    const devicePrefix = 'bilingual_amr_result_v1/';
    let prefix = devicePrefix;
    const unsaved = new Map();
    const keyFor = (tool, taskKey) => prefix + tool + '/' + taskKey;
    const isMeasure = metric => metric && typeof metric.label === 'string' &&
        typeof metric.unit === 'string' && Number.isFinite(metric.value);
    const isDate = value => Number.isSafeInteger(value) && Number.isFinite(new Date(value).getTime());

    function validRecord(record, key) {
        const s = record?.snapshot;
        const comparison = record?.comparison;
        return s && key === keyFor(s.tool, s.taskKey) && isDate(record.savedAt) &&
            (record.previousAt === undefined || isDate(record.previousAt)) &&
            typeof s.tool === 'string' && typeof s.taskKey === 'string' && typeof s.fingerprint === 'string' &&
            typeof s.caption === 'string' && !!s.caption && typeof s.nextStep === 'string' &&
            ['neutral','positive','caution'].includes(s.tone) && (!s.metric || isMeasure(s.metric)) &&
            Array.isArray(s.measures) && s.measures.every(isMeasure) &&
            (!comparison || typeof comparison.summary === 'string' && typeof comparison.cue === 'string');
    }

    function readKey(key) {
        const stored = window.safeStorage?.getJSON(key, null);
        const disk = validRecord(stored, key) ? stored : null;
        const local = unsaved.get(key);
        const record=local && (!disk || local.savedAt >= disk.savedAt) ? local : disk;
        return window.AmrComparisons?.safeRecord?.(record) || record;
    }

    function deviceKeys() {
        const keys = [];
        try {
            const storage = window.localStorage;
            for (let i = 0; i < storage.length; i++) {
                const key = storage.key(i);
                if (key?.startsWith(prefix)) keys.push(key);
            }
        } catch { return null; }
        return keys;
    }

    function get(tool, taskKey) {
        return readKey(keyFor(tool, taskKey));
    }

    function latest(tool) {
        const start = prefix + tool + '/';
        let newest = null;
        for (const key of new Set([...(deviceKeys() || []), ...unsaved.keys()])) {
            if (!key.startsWith(start)) continue;
            const record = readKey(key);
            if (record && (!newest || record.savedAt > newest.savedAt)) newest = record;
        }
        return newest;
    }

    // Keep up to five older readings on this browser, attached to the task
    // so clearing it also removes its trend. Never copy raw report content.
    function withTrend(record, local, prior) {
        const entries = new Map();
        function add(savedAt, tone, metric) {
            if (!isDate(savedAt) || savedAt >= record.savedAt || !['positive','neutral','caution'].includes(tone)) return;
            entries.set(savedAt, {savedAt, tone, metric:isMeasure(metric)
                ? {label:metric.label, value:metric.value, unit:metric.unit} : null});
        }
        if (Array.isArray(local?.trend)) for (const point of local.trend.slice(-5)) {
            if (point) add(point.savedAt, point.tone, point.metric);
        }
        for (const older of [local, prior]) {
            if (older?.snapshot?.tool === record.snapshot.tool && older.snapshot.taskKey === record.snapshot.taskKey)
                add(older.savedAt, older.snapshot.tone, older.snapshot.metric);
        }
        return entries.size ? {...record, trend:[...entries.values()].sort((a,b) => a.savedAt - b.savedAt).slice(-5)} : record;
    }

    function store(record, prior) {
        record=window.AmrComparisons?.safeRecord?.(record) || record;
        const {tool, taskKey} = record.snapshot;
        const key = keyFor(tool, taskKey);
        record = withTrend(record, readKey(key), prior);
        if (window.safeStorage?.setJSON(key, record)) {
            unsaved.delete(key);
            return true;
        }
        unsaved.set(key, {...record, persisted:false});
        return false;
    }
    function save(record) {
        const safe=window.AmrComparisons?.safeRecord?.(record);
        if (safe && safe!==record) record.snapshot=safe.snapshot;
        const queued = window.AmrMemorySync?.enqueue(record);
        return store(record) || queued === true;
    }

    function all() {
        return [...new Set([...(deviceKeys() || []), ...unsaved.keys()])]
            .filter(key => key.startsWith(prefix)).map(readKey).filter(Boolean);
    }

    function useScope(epoch) {
        prefix = epoch ? 'bilingual_amr_linked_result_v1/' + epoch + '/' : devicePrefix;
    }

    function clear() {
        const keys = deviceKeys();
        let cleared = keys !== null;
        for (const key of keys || []) if (!window.safeStorage?.remove(key)) cleared = false;
        for (const key of unsaved.keys()) if (key.startsWith(prefix)) unsaved.delete(key);
        return cleared;
    }

    // Drop only the stale cached generation after a confirmed server change.
    function invalidate(epoch,tool,taskKey,taskVersion) {
        if(prefix!=='bilingual_amr_linked_result_v1/'+epoch+'/' || !Number.isSafeInteger(taskVersion)||taskVersion<1)return false;
        const key=keyFor(tool,taskKey);
        const record=readKey(key);
        if(!record||(record.taskVersion||0)>=taskVersion)return false;
        window.safeStorage?.remove(key);
        unsaved.delete(key);
        const event=new Event('amr-stored-results-change');
        event.detail={removed:true,key:tool+'/'+taskKey};
        window.dispatchEvent(event);
        return true;
    }
    // Never pretend a local removal would delete a linked receipt. Check
    // the reviewed version again in case another tab just reran the tool.
    function remove(tool, taskKey, savedAt) {
        if (prefix !== devicePrefix || !isDate(savedAt)) return false;
        const key = keyFor(tool, taskKey);
        if (readKey(key)?.savedAt !== savedAt) return false;
        const removed = window.safeStorage?.remove(key);
        unsaved.delete(key);
        if (!removed && readKey(key)) return false;
        window.dispatchEvent(new CustomEvent('amr-stored-results-change', {detail:{removed:true, key:tool + '/' + taskKey}}));
        return true;
    }

    // Other tabs can remove a task, clear site data, or publish a newer run.
    window.addEventListener('storage', event => {
        if (event.key !== null && !event.key.startsWith(prefix)) return;
        if (event.key === null) unsaved.clear();
        else if (event.newValue === null) unsaved.delete(event.key);
        window.dispatchEvent(new CustomEvent('amr-stored-results-change', { detail: {
            removed:event.newValue === null, key:event.key?.slice(prefix.length) || ''
        }}));
    });
    window.AmrResultMemory = Object.freeze({get,latest,save,clear,remove,invalidate,all,useScope,
        accept(record) {
            const s = record?.snapshot;
            return !!s && validRecord(record, keyFor(s.tool, s.taskKey));
        }, store});
})();
