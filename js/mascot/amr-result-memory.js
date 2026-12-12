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
        return local && (!disk || local.savedAt >= disk.savedAt) ? local : disk;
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

    function store(record) {
        const {tool, taskKey} = record.snapshot;
        const key = keyFor(tool, taskKey);
        if (window.safeStorage?.setJSON(key, record)) {
            unsaved.delete(key);
            return true;
        }
        unsaved.set(key, {...record, persisted:false});
        return false;
    }
    function save(record) {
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

    // Other tabs can remove a task, clear site data, or publish a newer run.
    window.addEventListener('storage', event => {
        if (event.key !== null && !event.key.startsWith(prefix)) return;
        if (event.key === null) unsaved.clear();
        else if (event.newValue === null) unsaved.delete(event.key);
        window.dispatchEvent(new CustomEvent('amr-stored-results-change', { detail: {
            removed:event.newValue === null, key:event.key?.slice(prefix.length) || ''
        }}));
    });
    window.AmrResultMemory = Object.freeze({get,latest,save,clear,all,useScope,
        accept(record) {
            const s = record?.snapshot;
            return !!s && validRecord(record, keyFor(s.tool, s.taskKey));
        }, store});
})();
