/**
 * Chart Helpers — Reusable Chart.js rendering utilities
 * Used by all 68+ tools for consistent chart rendering.
 */
(function () {
    'use strict';

    const CHART_COLORS = {
        primary: '#329579',
        accent: '#5496ba',
        accent2: '#b38548',
        risk: '#ef4444',
        warn: '#fbbf24',
        info: '#3b82f6',
        muted: 'rgba(148, 163, 184, 0.4)',
        get gridLine() { return chartGridColor(); },
        get tickLabel() { return chartLabelColor(); },
    };

    const BASE_FONT = { family: 'Inter, system-ui, sans-serif', size: 11 };

    function chartLabelColor() {
        return document.documentElement.dataset.theme === 'light' ? '#405855' : '#cbdad4';
    }

    function chartGridColor() {
        return document.documentElement.dataset.theme === 'light' ? '#c4cdc4' : '#4a6263';
    }

    // Canvas text does not inherit CSS. Redraw mounted reports when a reader
    // changes the theme, including reports they can return to with Back.
    window.addEventListener('theme-changed', () => {
        for (const chart of Object.values(window.Chart?.instances || {})) {
            if (!chart.canvas?.closest('.tool-overlay, .tool-flow-frame, #academy-analytics')) continue;
            window.ChartEngraving?.refresh(chart);
            chart.update('none');
        }
    });

    // Keep only the newest render request for each canvas. The destroy handle
    // can cancel a pending draw as well as dispose of an already drawn chart.
    const mounted = new WeakMap();
    function unmount(canvas) {
        mounted.get(canvas)?.destroy();
    }

    function mount(canvas, config) {
        if (!canvas) return null;
        unmount(canvas);
        let chart, observer, notice;
        const display = canvas.style.display;
        function clearNotice() {
            if (!notice) return;
            notice.remove();
            notice = null;
            canvas.style.display = display;
        }
        const handle = {
            destroy() {
                if (mounted.get(canvas) !== handle) return;
                mounted.delete(canvas);
                observer?.disconnect();
                clearNotice();
                chart?.destroy();
                window.AmrAwareness?.releaseChart?.(canvas);
            }
        };
        mounted.set(canvas, handle);
        async function draw() {
            if (!canvas.isConnected || mounted.get(canvas) !== handle) return;
            clearNotice();
            if (!canvas.getClientRects().length) {
                observer.observe(canvas);
                return;
            }
            observer?.disconnect();
            if (!window.Chart) {
                notice = document.createElement('div');
                notice.className = 'book-chart-status';
                notice.setAttribute('role', 'status');
                notice.textContent = 'Loading chart…';
                canvas.after(notice);
                canvas.style.display = 'none';
                try { await window.requireChartLibrary(); }
                catch {
                    if (mounted.get(canvas) !== handle) return;
                    notice.textContent = 'Chart unavailable. ';
                    const retry = document.createElement('button');
                    retry.type = 'button';
                    retry.textContent = 'Try again';
                    // One retry restores every failed chart in the report.
                    notice.addEventListener('retry-charts', draw, { once: true });
                    retry.addEventListener('click', () => {
                        document.querySelectorAll('.book-chart-status').forEach(el => el.dispatchEvent(new Event('retry-charts')));
                    });
                    notice.appendChild(retry);
                    return;
                }
            }
            if (mounted.get(canvas) !== handle || !canvas.isConnected) return;
            clearNotice();
            if (!canvas.getClientRects().length) {
                observer.observe(canvas);
                return;
            }
            window.Chart.getChart(canvas)?.destroy();
            chart = new window.Chart(canvas, window.ChartEngraving?.apply(config) || config);
            window.AmrAwareness?.watchChart?.(canvas);
        }
        // Some stores prepare their data while the Book tab is visible.
        // A hidden canvas must never trigger a download during startup.
        observer = new ResizeObserver(draw);
        if (canvas.isConnected && canvas.getClientRects().length) draw();
        else observer.observe(canvas);
        return handle;
    }

    function destroyIfExists(instance) {
        if (instance && typeof instance.destroy === 'function') {
            instance.destroy();
        }
        return null;
    }

    /**
     * Render a radar chart.
     * @param {string} canvasId - DOM id of <canvas>
     * @param {string[]} labels - Dimension labels
     * @param {number[]} values - Actual values (0–max)
     * @param {number[]|null} benchmarks - Optional benchmark overlay
     * @param {Chart|null} existing - Existing Chart instance to destroy first
     * @param {object} opts - { max, label, benchmarkLabel }
     * @returns {object|null} chart handle with a destroy method
     */
    function renderRadarChart(canvasId, labels, values, benchmarks, existing, opts) {
        existing = destroyIfExists(existing);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

        const max = (opts && opts.max) || 5;
        // Adaptive tick step so radars with max=100 don't render 100 labels.
        // 0..5 → step 1   |   0..10 → step 2   |   0..100 → step 20   |   else max/5
        const stepSize = (opts && opts.stepSize) ||
            (max <= 5 ? 1 : max <= 10 ? 2 : max <= 100 ? 20 : Math.round(max / 5));
        const datasets = [{
            label: (opts && opts.label) || 'Your Score',
            data: values,
            backgroundColor: 'rgba(50, 149, 121, 0.16)',
            borderColor: CHART_COLORS.primary,
            borderWidth: 2,
            pointBackgroundColor: CHART_COLORS.primary,
            pointRadius: 4,
        }];

        if (benchmarks && benchmarks.length) {
            datasets.push({
                label: (opts && opts.benchmarkLabel) || 'Target',
                data: benchmarks,
                backgroundColor: 'rgba(179, 133, 72, 0.08)',
                borderColor: CHART_COLORS.accent2,
                borderWidth: 1.5,
                borderDash: [4, 4],
                pointBackgroundColor: CHART_COLORS.accent2,
                pointRadius: 3,
            });
        }

        return mount(ctx, {
            type: 'radar',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: benchmarks && benchmarks.length > 0, labels: { color: chartLabelColor, font: BASE_FONT } },
                },
                scales: {
                    r: {
                        min: 0,
                        max: max,
                        ticks: { stepSize: stepSize, color: chartLabelColor, backdropColor: 'transparent', font: { size: 10 } },
                        grid: { color: chartGridColor },
                        angleLines: { color: chartGridColor },
                        pointLabels: { color: chartLabelColor, font: BASE_FONT },
                    },
                },
            },
        });
    }

    /**
     * Render a bar chart.
     * @param {string} canvasId
     * @param {string[]} labels
     * @param {Array<{label, data, color}>} datasets
     * @param {Chart|null} existing
     * @param {object} opts - { horizontal, stacked, yMax }
     * @returns {Chart}
     */
    // If the canvas's parent has no bounded height (no inline style.height
    // and not inside a `.h-*` Tailwind utility), Chart.js with
    // maintainAspectRatio:false grows unboundedly on hover/tooltip. Fall back
    // to a fixed aspect ratio in that case so the chart self-bounds.
    function _aspectGuard(canvas) {
        const p = canvas && canvas.parentElement;
        if (!p) return false;
        if (p.style && p.style.height) return false;
        const cls = (p.className && typeof p.className === 'string') ? p.className : '';
        if (/\bh-(?:\d+|full|screen|\[)/.test(cls)) return false;
        return true;
    }

    // A second scale on the right, for a series measured in another unit
    function _rightAxis(y1) {
        return {
            position: 'right',
            beginAtZero: true,
            title: { display: !!(y1.title && y1.title.text), text: y1.title && y1.title.text, color: chartLabelColor, font: BASE_FONT },
            ticks: { color: chartLabelColor, font: { size: 10 } },
            grid: { drawOnChartArea: false },
        };
    }

    function renderBarChart(canvasId, labels, datasets, existing, opts) {
        existing = destroyIfExists(existing);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

        const horizontal = opts && opts.horizontal;
        const stacked = opts && opts.stacked;
        const needAspect = _aspectGuard(ctx);

        const chartDatasets = datasets.map(function (ds, i) {
            const colors = [CHART_COLORS.primary, CHART_COLORS.accent, CHART_COLORS.accent2, CHART_COLORS.warn, CHART_COLORS.risk, CHART_COLORS.info];
            return {
                label: ds.label || 'Series ' + (i + 1),
                // Accept both `data` (canonical) and `values` (legacy) — 5 older
                // tools pass `values:` so without this fallback their charts render empty.
                data: ds.data || ds.values,
                backgroundColor: ds.color || colors[i % colors.length],
                borderColor: 'transparent',
                borderRadius: 4,
                barPercentage: 0.7,
                ...(opts && opts.y1 && ds.yAxisID ? { yAxisID: ds.yAxisID } : {}),
            };
        });

        return mount(ctx, {
            type: 'bar',
            data: { labels, datasets: chartDatasets },
            options: {
                indexAxis: horizontal ? 'y' : 'x',
                responsive: true,
                maintainAspectRatio: needAspect,
                aspectRatio: needAspect ? 2 : undefined,
                plugins: {
                    legend: { display: datasets.length > 1, labels: { color: chartLabelColor, font: BASE_FONT } },
                },
                scales: {
                    x: {
                        stacked: !!stacked,
                        max: (opts && opts.xMax) || undefined,
                        ticks: { color: chartLabelColor, font: { size: 10 } },
                        grid: { color: chartGridColor },
                    },
                    y: {
                        stacked: !!stacked,
                        max: (opts && opts.yMax) || undefined,
                        // Each bar of a horizontal chart keeps its name, however many there are
                        ticks: { color: chartLabelColor, font: { size: 10 }, ...(horizontal ? { autoSkip: false } : {}) },
                        grid: { color: chartGridColor },
                    },
                    ...(opts && opts.y1 ? { y1: _rightAxis(opts.y1) } : {}),
                },
            },
        });
    }

    /**
     * Render a line chart.
     * @param {string} canvasId
     * @param {string[]} labels
     * @param {Array<{label, data, color, dashed}>} datasets
     * @param {Chart|null} existing
     * @param {object} opts - { yMin, yMax, y1, fill }
     * @returns {Chart}
     */
    function renderLineChart(canvasId, labels, datasets, existing, opts) {
        existing = destroyIfExists(existing);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;
        const needAspect = _aspectGuard(ctx);

        const chartDatasets = datasets.map(function (ds, i) {
            const colors = [CHART_COLORS.primary, CHART_COLORS.accent2, CHART_COLORS.risk, CHART_COLORS.warn];
            return {
                label: ds.label || 'Series ' + (i + 1),
                data: ds.data,
                borderColor: ds.color || colors[i % colors.length],
                backgroundColor: (opts && opts.fill) ? (ds.color || colors[i % colors.length]).replace(')', ', 0.1)').replace('rgb', 'rgba') : 'transparent',
                borderWidth: 2,
                borderDash: ds.dashed ? [5, 5] : [],
                tension: 0.3,
                pointRadius: 3,
                pointBackgroundColor: ds.color || colors[i % colors.length],
                fill: !!(opts && opts.fill),
                ...(opts && opts.y1 && ds.yAxisID ? { yAxisID: ds.yAxisID } : {}),
            };
        });

        return mount(ctx, {
            type: 'line',
            data: { labels, datasets: chartDatasets },
            options: {
                responsive: true,
                maintainAspectRatio: needAspect,
                aspectRatio: needAspect ? 2 : undefined,
                plugins: {
                    legend: { display: datasets.length > 1, labels: { color: chartLabelColor, font: BASE_FONT } },
                },
                scales: {
                    x: { ticks: { color: chartLabelColor, font: { size: 10 } }, grid: { color: chartGridColor } },
                    y: {
                        beginAtZero: !!(opts && opts.y1),
                        min: (opts && opts.yMin) || undefined,
                        max: (opts && opts.yMax) || undefined,
                        ticks: { color: chartLabelColor, font: { size: 10 } },
                        grid: { color: chartGridColor },
                    },
                    ...(opts && opts.y1 ? { y1: _rightAxis(opts.y1) } : {}),
                },
            },
        });
    }

    // ──────────────────────────────────────────────────────────────────
    // ADAPTERS — bar/line/radar (object-config style)
    // 10+ tools (flywheel-builder, jargon-builder, ias38-classifier,
    // turnaround-planner, value-stream-mapper, vendor-pyramid, franchise-
    // scaler, reverse-mentor, roadmap-12week, skills-matrix) call
    // ChartHelpers.bar/line/radar with one of two signatures:
    //   • (el, { labels, datasets, options })  — Pattern A
    //   • (canvas, { labels, datasets }, 'title')  — Pattern B
    // These adapters translate either form into the canonical helper API
    // so the existing call-sites work without per-tool changes.
    // ──────────────────────────────────────────────────────────────────
    let _autoIdSeq = 0;
    function _resolveId(canvasOrId) {
        if (typeof canvasOrId === 'string') return canvasOrId;
        if (!canvasOrId) return '';
        // Tools that pass via $refs may give us a canvas with no `id`; the
        // helper looks up by document.getElementById, so synthesize one.
        if (!canvasOrId.id) canvasOrId.id = 'ch-auto-' + (++_autoIdSeq);
        return canvasOrId.id;
    }
    function bar(canvasOrId, data, title) {
        const id = _resolveId(canvasOrId);
        const labels = (data && data.labels) || [];
        const ds = ((data && data.datasets) || []).map(function (d) {
            return { label: d.label, data: d.data, color: d.backgroundColor || d.borderColor || d.color, yAxisID: d.yAxisID };
        });
        const scales = (data && data.options && data.options.scales) || {};
        const opts = scales.y1 ? { y1: scales.y1 } : {};
        if ((scales.x && scales.x.stacked) || (scales.y && scales.y.stacked)) opts.stacked = true;
        if (title) opts.title = title;
        return renderBarChart(id, labels, ds, null, opts);
    }
    function line(canvasOrId, data, title) {
        const id = _resolveId(canvasOrId);
        const labels = (data && data.labels) || [];
        const ds = ((data && data.datasets) || []).map(function (d) {
            return {
                label: d.label, data: d.data,
                color: d.borderColor || d.color,
                fill: !!d.fill,
                dashed: !!(d.borderDash && d.borderDash.length)
            };
        });
        const opts = {};
        if (title) opts.title = title;
        return renderLineChart(id, labels, ds, null, opts);
    }
    function radar(canvasOrId, data, title) {
        const id = _resolveId(canvasOrId);
        const labels = (data && data.labels) || [];
        const datasets = (data && data.datasets) || [];
        const values = (datasets[0] && datasets[0].data) || [];
        const benchmarks = (datasets[1] && datasets[1].data) || null;
        // Auto-detect max from data: 0-5 → 5, 0-10 → 10, 0-100 → 100.
        let max = 5;
        const flat = datasets.reduce(function (a, d) { return a.concat((d && d.data) || []); }, [])
            .filter(function (v) { return typeof v === 'number' && isFinite(v); });
        if (flat.length) {
            const peak = Math.max.apply(null, flat);
            if (peak > 10) max = 100;
            else if (peak > 5) max = 10;
        }
        const opts = { max: max };
        if (datasets[0] && datasets[0].label) opts.label = datasets[0].label;
        if (datasets[1] && datasets[1].label) opts.benchmarkLabel = datasets[1].label;
        if (title) opts.title = title;
        return renderRadarChart(id, labels, values, benchmarks, null, opts);
    }

    // Expose globally
    window.ChartHelpers = {
        mount,
        unmount,
        chartLabelColor,
        chartGridColor,
        renderRadarChart: renderRadarChart,
        renderBarChart: renderBarChart,
        renderLineChart: renderLineChart,
        // Object-config adapters used by older tools:
        bar: bar,
        line: line,
        radar: radar,
        destroyChart: destroyIfExists,
        COLORS: CHART_COLORS,
    };
})();
