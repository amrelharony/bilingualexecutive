// Directory, header and chat all accept “90 day” and “90-day”.
window.ToolSearch = (() => {
    const clean = text => String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    // Shared vocabulary for the directory, global finder and Amr's shortcuts.
    const tasks = {
        mysteryshop:'Compare journeys', expgap:'Score your app', dataswamp:'Check data quality',
        roi:'Estimate a return', silodensity:'Find team silos', translator:'Translate jargon',
        marginrisk:'Assess revenue risk', glossary:'Look up a term'
    };
    const aliases = {
        mysteryshop:['journey comparison','onboarding friction','compare apps','compare onboarding journeys','click count'],
        expgap:['customer experience','user experience','app quality','digital experience'],
        dataswamp:['data quality','can i trust my data','data trust','bad data','data lake'],
        roi:['return on investment','business case','payback'],
        silodensity:['team silos','collaboration gaps','break silos'],
        translator:['business language','technical jargon','explain jargon','ترجمة'],
        marginrisk:['revenue risk','lost revenue','margin erosion'],
        glossary:['definition','definitions','dictionary','look up terms'],
        cloudbillshock:['cloud cost','cloud costs','cloud spend','cloud spending','cloud savings','finops','spending'],
        flow:['time to market','wait time','process delay'],
        cognitive:['workload','mental load','team burnout'], sprintcheck:['project delay','blocked','sprint risk','scope creep'],
        compdef:['compliance risks','regulatory risk'], vsfunding:['funding','budget planning']
    };
    const phrases = Object.fromEntries(Object.entries(aliases).map(([id,list]) =>
        [id,[tasks[id],...list].filter(Boolean).map(clean)]));
    const starter = ['mysteryshop','dataswamp','translator','expgap','cloudbillshock','glossary'];
    function rank(tool, group, query) {
        const q = clean(query);
        if (!q) return 0;
        const terms = q.split(' ');
        const title = clean(tool.label);
        const synonyms = phrases[tool.id] || [];
        if (title === q) return 1000;
        if (synonyms.includes(q)) return 800;
        const content = [title,clean(group),clean(tool.desc),...synonyms].join(' ');
        // From the start of a word: “print” is not a search for “sprint”.
        // A joined name may be typed in two words, such as “road map”.
        const starts = word => (' ' + content).includes(' ' + word);
        if (!terms.every(starts) && !starts(terms.join(''))) return -1;
        return (title.startsWith(q) ? 100 : title.includes(q) ? 50 : synonyms.some(s=>s.startsWith(q)) ? 25 : 0)
            + terms.filter(word => title.includes(word)).length;
    }
    return {rank, tasks, starter, filter:(items, group, query) => items.map(tool => ({tool,rank:rank(tool,group,query)}))
        .filter(hit => hit.rank >= 0).sort((a,b) => b.rank-a.rank).map(hit => hit.tool)};
})();
document.addEventListener('alpine:init', () => {
    Alpine.data('toolFinder', () => ({
        query: '',
        active: false,
        freeOnly: false,
        purpose(tool) { return window.ToolSearch.tasks[tool.id] || tool.desc; },
        get matches() {
            if (!this.active) return [];
            const terms = this.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
            const results = [];
            const groups = { radar: 'Radar', forge: 'Forge', sims: 'Sims', academy: 'Learning tools' };
            for (const [group, label] of Object.entries(groups)) {
                for (const tool of this.tools[group] || []) {
                    if (this.freeOnly && (tool.vip || group === 'sims')) continue;
                    const score = window.ToolSearch.rank(tool, label, this.query);
                    if (score < 0) continue;
                    const recentIndex = this.recentToolIds.indexOf(tool.id);
                    const suggestion = window.ToolSearch.starter.indexOf(tool.id);
                    const rank = terms.length
                        ? score
                        : (recentIndex >= 0 ? 100 - recentIndex : suggestion < 0 ? Number(!tool.vip && group !== 'sims') : 20 - suggestion);
                    results.push({ group, label, tool, rank });
                }
            }
            return results.sort((a, b) => b.rank - a.rank);
        },
        showFinder(query = '', free = false) {
            if (this.active || this.showLanding || this.viewer.active || this.vipTerminal.active || !this.$store.app.onMainScreen) return;
            this.freeOnly = !!free;
            this.query = query;
            this.active = true;
            this.$refs.finder.showModal();
            window.BookRoutes.opened('finder');
            this.$refs.finderInput.focus();
        },
        shortcut(event) {
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
            if (this.showLanding || this.viewer.active || this.vipTerminal.active || !this.$store.app.onMainScreen) return;
            event.preventDefault();
            if (document.querySelector('.community-dialog[open]')) return; // one window at a time
            if (this.active) this.$refs.finder.close();
            else this.showFinder();
        },
        selectMatch(match) {
            this.$refs.finder.close();
            window.BookRoutes.selectTool(this,match.group,match.tool);
        }
    }));
});
