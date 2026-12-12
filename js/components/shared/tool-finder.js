// Directory, header and chat all accept “90 day” and “90-day”.
window.ToolSearch = (() => {
    const clean = text => String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    function rank(tool, group, query) {
        const q = clean(query);
        if (!q) return 0;
        const terms = q.split(' ');
        const title = clean(tool.label);
        const content = title + ' ' + clean(group) + ' ' + clean(tool.desc);
        if (!terms.every(word => content.includes(word))) return -1;
        return (title === q ? 1000 : title.startsWith(q) ? 100 : title.includes(q) ? 50 : 0)
            + terms.filter(word => title.includes(word)).length;
    }
    return {rank, filter:(items, group, query) => items.map(tool => ({tool,rank:rank(tool,group,query)}))
        .filter(hit => hit.rank >= 0).sort((a,b) => b.rank-a.rank).map(hit => hit.tool)};
})();
document.addEventListener('alpine:init', () => {
    Alpine.data('toolFinder', () => ({
        query: '',
        active: false,
        get matches() {
            if (!this.active) return [];
            const terms = this.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
            const results = [];
            const groups = { radar: 'Radar', forge: 'Forge', sims: 'Sims', academy: 'Learning tools' };
            for (const [group, label] of Object.entries(groups)) {
                for (const tool of this.tools[group] || []) {
                    const score = window.ToolSearch.rank(tool, label, this.query);
                    if (score < 0) continue;
                    const recentIndex = this.recentToolIds.indexOf(tool.id);
                    const rank = terms.length
                        ? score
                        : (recentIndex >= 0 ? 100 - recentIndex : Number(!tool.vip && group !== 'sims'));
                    results.push({ group, label, tool, rank });
                }
            }
            return results.sort((a, b) => b.rank - a.rank);
        },
        showFinder(query = '') {
            if (this.active || this.showLanding || this.viewer.active || this.vipTerminal.active || !this.$store.app.onMainScreen) return;
            this.query = query;
            this.active = true;
            this.$refs.finder.showModal();
            this.$refs.finderInput.focus();
        },
        shortcut(event) {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
            if (this.showLanding || this.viewer.active || this.vipTerminal.active || !this.$store.app.onMainScreen) return;
            event.preventDefault();
            if (this.active) this.$refs.finder.close();
            else this.showFinder();
        },
        selectMatch(match) {
            this.$refs.finder.close();
            this.currentGroup = match.group;
            this.viewMode = 'tools';
            this.toolFilter = 'all';
            this.toolQuery = '';
            this.$nextTick(() => this.openDirectoryTool(match.tool));
        }
    }));
});
