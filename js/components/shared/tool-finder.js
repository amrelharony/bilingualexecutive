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
                    const title = tool.label.toLowerCase();
                    const searchable = (label + ' ' + title + ' ' + tool.desc).toLowerCase();
                    if (!terms.every(term => searchable.includes(term))) continue;
                    const recentIndex = this.recentToolIds.indexOf(tool.id);
                    const rank = terms.length
                        ? terms.filter(term => title.includes(term)).length + Number(title.startsWith(terms[0]))
                        : (recentIndex >= 0 ? 100 - recentIndex : Number(!tool.vip && group !== 'sims'));
                    results.push({ group, label, tool, rank });
                }
            }
            return results.sort((a, b) => b.rank - a.rank);
        },
        showFinder() {
            if (this.active || this.showLanding || this.viewer.active || this.vipTerminal.active || !this.$store.app.onMainScreen) return;
            this.query = '';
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
