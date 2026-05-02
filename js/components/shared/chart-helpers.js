/**
 * Chart Helpers — Reusable Chart.js rendering utilities
 * Used by all 68+ tools for consistent chart rendering.
 */
(function () {
    'use strict';

    const CHART_COLORS = {
        primary: '#4ade80',
        accent: '#00e1ff',
        accent2: '#6366f1',
        risk: '#ef4444',
        warn: '#fbbf24',
        info: '#3b82f6',
        muted: 'rgba(148, 163, 184, 0.4)',
        gridLine: 'rgba(255, 255, 255, 0.06)',
        tickLabel: 'rgba(148, 163, 184, 0.7)',
    };

    const BASE_FONT = { family: "'JetBrains Mono', monospace", size: 10 };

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
     * @returns {Chart} new Chart instance
     */
    function renderRadarChart(canvasId, labels, values, benchmarks, existing, opts) {
        existing = destroyIfExists(existing);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

        const max = (opts && opts.max) || 5;
        const datasets = [{
            label: (opts && opts.label) || 'Your Score',
            data: values,
            backgroundColor: 'rgba(74, 222, 128, 0.15)',
            borderColor: CHART_COLORS.primary,
            borderWidth: 2,
            pointBackgroundColor: CHART_COLORS.primary,
            pointRadius: 4,
        }];

        if (benchmarks && benchmarks.length) {
            datasets.push({
                label: (opts && opts.benchmarkLabel) || 'Industry Avg',
                data: benchmarks,
                backgroundColor: 'rgba(99, 102, 241, 0.08)',
                borderColor: CHART_COLORS.accent2,
                borderWidth: 1.5,
                borderDash: [4, 4],
                pointBackgroundColor: CHART_COLORS.accent2,
                pointRadius: 3,
            });
        }

        return new Chart(ctx, {
            type: 'radar',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: benchmarks && benchmarks.length > 0, labels: { color: CHART_COLORS.tickLabel, font: BASE_FONT } },
                },
                scales: {
                    r: {
                        min: 0,
                        max: max,
                        ticks: { stepSize: 1, color: CHART_COLORS.tickLabel, backdropColor: 'transparent', font: { size: 8 } },
                        grid: { color: CHART_COLORS.gridLine },
                        angleLines: { color: CHART_COLORS.gridLine },
                        pointLabels: { color: CHART_COLORS.tickLabel, font: { size: 9, family: BASE_FONT.family } },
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
    function renderBarChart(canvasId, labels, datasets, existing, opts) {
        existing = destroyIfExists(existing);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

        const horizontal = opts && opts.horizontal;
        const stacked = opts && opts.stacked;

        const chartDatasets = datasets.map(function (ds, i) {
            const colors = [CHART_COLORS.primary, CHART_COLORS.accent, CHART_COLORS.accent2, CHART_COLORS.warn, CHART_COLORS.risk, CHART_COLORS.info];
            return {
                label: ds.label || 'Series ' + (i + 1),
                data: ds.data,
                backgroundColor: ds.color || colors[i % colors.length],
                borderColor: 'transparent',
                borderRadius: 4,
                barPercentage: 0.7,
            };
        });

        return new Chart(ctx, {
            type: 'bar',
            data: { labels, datasets: chartDatasets },
            options: {
                indexAxis: horizontal ? 'y' : 'x',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: datasets.length > 1, labels: { color: CHART_COLORS.tickLabel, font: BASE_FONT } },
                },
                scales: {
                    x: {
                        stacked: !!stacked,
                        ticks: { color: CHART_COLORS.tickLabel, font: { size: 9 } },
                        grid: { color: CHART_COLORS.gridLine },
                    },
                    y: {
                        stacked: !!stacked,
                        max: (opts && opts.yMax) || undefined,
                        ticks: { color: CHART_COLORS.tickLabel, font: { size: 9 } },
                        grid: { color: CHART_COLORS.gridLine },
                    },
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
     * @param {object} opts - { yMin, yMax, fill }
     * @returns {Chart}
     */
    function renderLineChart(canvasId, labels, datasets, existing, opts) {
        existing = destroyIfExists(existing);
        const ctx = document.getElementById(canvasId);
        if (!ctx) return null;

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
            };
        });

        return new Chart(ctx, {
            type: 'line',
            data: { labels, datasets: chartDatasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: datasets.length > 1, labels: { color: CHART_COLORS.tickLabel, font: BASE_FONT } },
                },
                scales: {
                    x: { ticks: { color: CHART_COLORS.tickLabel, font: { size: 9 } }, grid: { color: CHART_COLORS.gridLine } },
                    y: {
                        min: (opts && opts.yMin) || undefined,
                        max: (opts && opts.yMax) || undefined,
                        ticks: { color: CHART_COLORS.tickLabel, font: { size: 9 } },
                        grid: { color: CHART_COLORS.gridLine },
                    },
                },
            },
        });
    }

    // Expose globally
    window.ChartHelpers = {
        renderRadarChart: renderRadarChart,
        renderBarChart: renderBarChart,
        renderLineChart: renderLineChart,
        destroyChart: destroyIfExists,
        COLORS: CHART_COLORS,
    };
})();
