/**
 * Storage Helpers — localStorage persistence for tool results
 * Provides history tracking, trend detection, and safe read/write.
 */
(function () {
    'use strict';

    var PREFIX = 'bilingual_tool_';

    /**
     * Save a tool result to localStorage history.
     * @param {string} toolId - Unique tool identifier
     * @param {object} result - Result data to store
     * @param {number} maxHistory - Max entries to keep (default 5)
     */
    function saveToolResult(toolId, result, maxHistory) {
        if (window.RunReview?.isPreview(toolId)) return;
        if (!maxHistory) maxHistory = 5;
        try {
            var key = PREFIX + toolId;
            var history = loadToolHistory(toolId);
            history.push({
                timestamp: Date.now(),
                date: new Date().toLocaleDateString(),
                data: result,
            });
            if (history.length > maxHistory) history = history.slice(-maxHistory);
            localStorage.setItem(key, JSON.stringify(history));
        } catch (e) {
            console.warn('[Storage] Save failed for ' + toolId, e);
        }
    }

    /**
     * Load tool result history from localStorage.
     * @param {string} toolId
     * @returns {Array} Array of {timestamp, date, data} entries
     */
    function loadToolHistory(toolId) {
        try {
            var key = PREFIX + toolId;
            var raw = localStorage.getItem(key);
            if (!raw) return [];
            var parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            console.warn('[Storage] Load failed for ' + toolId, e);
            return [];
        }
    }

    /**
     * Get trend direction for a specific metric key across history.
     * @param {Array} history - Array from loadToolHistory()
     * @param {string} key - Dot-notation path to the metric (e.g., 'score', 'metrics.trust')
     * @returns {'improving'|'worsening'|'stable'|'insufficient'}
     */
    function getTrend(history, key) {
        if (!history || history.length < 2) return 'insufficient';

        function getNestedValue(obj, path) {
            var parts = path.split('.');
            var val = obj;
            for (var i = 0; i < parts.length; i++) {
                if (val == null) return undefined;
                val = val[parts[i]];
            }
            return val;
        }

        var values = history.map(function (h) {
            return getNestedValue(h.data, key);
        }).filter(function (v) { return typeof v === 'number'; });

        if (values.length < 2) return 'insufficient';

        var recent = values[values.length - 1];
        var previous = values[values.length - 2];
        var diff = recent - previous;
        var threshold = Math.abs(previous) * 0.05 || 1; // 5% change threshold

        if (diff > threshold) return 'improving';
        if (diff < -threshold) return 'worsening';
        return 'stable';
    }

    /**
     * Get trend arrow character.
     * @param {'improving'|'worsening'|'stable'|'insufficient'} trend
     * @returns {string}
     */
    function trendArrow(trend) {
        switch (trend) {
            case 'improving': return '\u2191'; // ↑
            case 'worsening': return '\u2193'; // ↓
            case 'stable': return '\u2192'; // →
            default: return '\u2014'; // —
        }
    }

    /**
     * Get trend color class.
     * @param {'improving'|'worsening'|'stable'|'insufficient'} trend
     * @returns {string}
     */
    function trendColor(trend) {
        switch (trend) {
            case 'improving': return 'text-green-400';
            case 'worsening': return 'text-red-400';
            case 'stable': return 'text-yellow-400';
            default: return 'text-slate-500';
        }
    }

    /**
     * Clear all history for a tool.
     * @param {string} toolId
     */
    function clearToolHistory(toolId) {
        try { localStorage.removeItem(PREFIX + toolId); } catch (e) {}
    }

    // ─────────────────────────────────────────────────────────────
    // safeStorage — a localStorage wrapper that never throws.
    // Reads/writes can throw in storage-restricted contexts (sandboxed
    // iframes, strict privacy modes, quota exceeded). These helpers swallow
    // those errors and return a sensible fallback so a blocked Storage API
    // can never break feature init.
    // ─────────────────────────────────────────────────────────────
    var safeStorage = {
        get: function (key, fallback) {
            try {
                var v = localStorage.getItem(key);
                return v === null ? (fallback === undefined ? null : fallback) : v;
            } catch (e) {
                return fallback === undefined ? null : fallback;
            }
        },
        set: function (key, value) {
            try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
        },
        remove: function (key) {
            try { localStorage.removeItem(key); return true; } catch (e) { return false; }
        },
        getJSON: function (key, fallback) {
            try {
                var raw = localStorage.getItem(key);
                if (raw === null || raw === undefined) return fallback;
                return JSON.parse(raw);
            } catch (e) { return fallback; }
        },
        setJSON: function (key, obj) {
            try { localStorage.setItem(key, JSON.stringify(obj)); return true; } catch (e) { return false; }
        }
    };

    // Expose globally
    window.safeStorage = safeStorage;
    window.StorageHelpers = {
        save: saveToolResult,
        load: loadToolHistory,
        loadLatest: function (toolId) {
            var history = loadToolHistory(toolId);
            var latest = history[history.length - 1];
            return latest && latest.data != null ? latest.data : null;
        },
        getTrend: getTrend,
        trendArrow: trendArrow,
        trendColor: trendColor,
        clear: clearToolHistory,
        storage: safeStorage,
    };
})();
