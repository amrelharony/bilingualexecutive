document.addEventListener('alpine:init', () => {
    Alpine.data('libraryManagerComponent', () => ({
        // Tool B — Recommended Reading & Tools (book lines 6559-6616)
        // Canonical 9 books in 3 themes + 8 tech-stack tools in 3 stacks (Delivery, Data, Collaboration).
        view: 'books',          // 'books' | 'stack'
        libraryQuery: '',
        showRemaining: false,
        themeFilter: 'all',     // 'all' | 'agile' | 'data' | 'leadership'
        stackFilter: 'all',     // 'all' | 'delivery' | 'data' | 'collab'
        literacyScore: 0,

        readBooks: [],
        knownTools: [],

        // ── 1. THE BOOKSHELF — 9 canonical books in 3 themes ──────────
        books: [
            // Theme: Agile Strategy (Chapters 4, 6, 7)
            { id: 'p2p',          theme: 'agile',      themeLabel: 'Agile Strategy',     chapters: 'Ch.4, 6, 7',
              title: 'Project to Product', author: 'Mik Kersten', impact: 'High',
              summary: 'Definitive guide to the Flow Framework. Mechanics of shifting from tracking hours to tracking value.' },
            { id: 'team',         theme: 'agile',      themeLabel: 'Agile Strategy',     chapters: 'Ch.2, 7',
              title: 'Team Topologies', author: 'Skelton & Pais', impact: 'High',
              summary: "Conway's Law applied. Don't let your org chart break your architecture. Defines interaction modes for fast flow." },
            { id: 'sooner',       theme: 'agile',      themeLabel: 'Agile Strategy',     chapters: 'Ch.4, 5',
              title: 'Sooner Safer Happier', author: 'Jonathan Smart', impact: 'Critical',
              summary: 'Written by the former lead of Ways of Working at Barclays. The rare Agile book written for highly-regulated banking.' },

            // Theme: Data Governance & Mastery (Chapters 2, 5)
            { id: 'mesh',         theme: 'data',       themeLabel: 'Data Governance',    chapters: 'Ch.5',
              title: 'Data Mesh: Delivering Data-Driven Value at Scale', author: 'Zhamak Dehghani', impact: 'Critical',
              summary: 'The core inspiration for "Data as a Product." Mandatory for CDOs and Data Architects on decentralised data governance.' },
            { id: 'dama',         theme: 'data',       themeLabel: 'Data Governance',    chapters: 'Ch.2, 5',
              title: 'DAMA-DMBOK (Data Management Body of Knowledge)', author: 'DAMA International', impact: 'High',
              summary: 'The encyclopedia of data. Reference manual for defining standards on quality, lineage, and security.' },
            { id: 'infonomics',   theme: 'data',       themeLabel: 'Data Governance',    chapters: 'Ch.2',
              title: 'Infonomics', author: 'Doug Laney', impact: 'High',
              summary: 'Treats data as an actual asset class on the balance sheet. Excellent for explaining data-governance value to a CFO.' },

            // Theme: Leadership & Culture (Chapters 3, 8)
            { id: 'hitrefresh',   theme: 'leadership', themeLabel: 'Leadership & Culture', chapters: 'Ch.3, 8',
              title: 'Hit Refresh', author: 'Satya Nadella', impact: 'Critical',
              summary: "Microsoft's cultural turnaround — the best case study on moving from a Know-It-All to a Learn-It-All culture." },
            { id: 'fearless',     theme: 'leadership', themeLabel: 'Leadership & Culture', chapters: 'Ch.3',
              title: 'The Fearless Organization', author: 'Amy Edmondson', impact: 'Critical',
              summary: 'Academic foundation for Psychological Safety. Proves why speaking up is crucial for risk management in banking.' },
            { id: 'banking',      theme: 'leadership', themeLabel: 'Leadership & Culture', chapters: 'Ch.8',
              title: 'Banking On It', author: 'Anne Boden', impact: 'High',
              summary: 'Memoir of the founder of Starling Bank — a Bilingual Executive (career banker who learned tech) who built a bank from scratch.' }
        ],

        // ── 2. THE TECH STACK — 8 canonical tools in 3 stacks ─────────
        // From book lines 6603-6616: Delivery (Engine), Data (Fuel), Collaboration (Glue).
        techStack: [
            // The Delivery Stack (The Engine)
            { id: 'jira',      stack: 'delivery', stackLabel: 'Delivery Stack — The Engine',  name: 'Jira / Azure DevOps',
              analogy: 'The Production Floor', desc: 'Tracking work and backlog management. Where Stories live until they ship.' },
            { id: 'github',    stack: 'delivery', stackLabel: 'Delivery Stack — The Engine',  name: 'GitHub / GitLab',
              analogy: 'The Vault Where Code Lives', desc: 'Version-controlled source repository. Where the bank\'s real intellectual property is stored.' },
            { id: 'cicd',      stack: 'delivery', stackLabel: 'Delivery Stack — The Engine',  name: 'Jenkins / CircleCI',
              analogy: 'The Assembly Line', desc: 'CI/CD pipeline tools that automate testing and deployment. Turn code into value safely and continuously.' },

            // The Data Stack (The Fuel)
            { id: 'snowflake', stack: 'data',     stackLabel: 'Data Stack — The Fuel',         name: 'Snowflake / Databricks',
              analogy: 'The Brain', desc: 'Modern cloud data platforms that separate storage from compute — essential for escaping the Data Swamp.' },
            { id: 'collibra',  stack: 'data',     stackLabel: 'Data Stack — The Fuel',         name: 'Collibra / Alation',
              analogy: 'The Map of Your Data', desc: 'Data Catalog tools. They tell you what data exists, where it lives, and who owns it.' },
            { id: 'kafka',     stack: 'data',     stackLabel: 'Data Stack — The Fuel',         name: 'Kafka',
              analogy: 'The Central Nervous System', desc: 'Event Streaming. Real-time data movement so systems react instead of ask.' },

            // The Collaboration Stack (The Glue)
            { id: 'slack',     stack: 'collab',   stackLabel: 'Collaboration Stack — The Glue', name: 'Slack / Microsoft Teams',
              analogy: 'The Watercooler That Scales', desc: 'Breaking silos and enabling asynchronous communication across distributed squads.' },
            { id: 'miro',      stack: 'collab',   stackLabel: 'Collaboration Stack — The Glue', name: 'Miro / Mural',
              analogy: 'The Whiteboard That Never Fills Up', desc: 'Digital whiteboards for remote agile collaboration — story mapping, retros, storyboard audits.' }
        ],

        init() {
            let saved;
            try { saved = JSON.parse(localStorage.getItem('bilingual_library')); } catch {}
            this.readBooks = this.books.filter(item => Array.isArray(saved?.readBooks) && saved.readBooks.includes(item.id)).map(item => item.id);
            this.knownTools = this.techStack.filter(item => Array.isArray(saved?.knownTools) && saved.knownTools.includes(item.id)).map(item => item.id);
            this.calculateScore();
        },

        get filteredBooks() {
            if (this.themeFilter === 'all') return this.books;
            return this.books.filter(b => b.theme === this.themeFilter);
        },

        get filteredStack() {
            if (this.stackFilter === 'all') return this.techStack;
            return this.techStack.filter(t => t.stack === this.stackFilter);
        },

        booksByTheme(theme) {
            const query = this.libraryQuery.trim().toLowerCase();
            return this.books.filter(b => b.theme === theme &&
                (!this.showRemaining || !this.readBooks.includes(b.id)) &&
                [b.title, b.author, b.summary, b.themeLabel, b.chapters].some(text => text.toLowerCase().includes(query)));
        },

        toolsByStack(stack) {
            const query = this.libraryQuery.trim().toLowerCase();
            return this.techStack.filter(t => t.stack === stack &&
                (!this.showRemaining || !this.knownTools.includes(t.id)) &&
                [t.name, t.analogy, t.desc, t.stackLabel].some(text => text.toLowerCase().includes(query)));
        },

        get visibleCount() {
            if (this.view === 'books') return ['agile', 'data', 'leadership'].reduce((n, id) => n + this.booksByTheme(id).length, 0);
            return ['delivery', 'data', 'collab'].reduce((n, id) => n + this.toolsByStack(id).length, 0);
        },

        keepPlaceAfterMark(button) {
            if (!this.showRemaining || !button) return;
            const panel = button.closest('.study-tool');
            const visibleButtons = () => [...panel.querySelectorAll('.study-mark')].filter(item => item.getClientRects().length);
            const at = visibleButtons().indexOf(button);
            this.$nextTick(() => {
                if (button.getClientRects().length) return;
                const next = visibleButtons();
                (next[Math.min(at, next.length - 1)] || this.$refs.remainingFilter).focus();
            });
        },

        toggleBook(id, button) {
            this.keepPlaceAfterMark(button);
            if (this.readBooks.includes(id)) {
                this.readBooks = this.readBooks.filter(b => b !== id);
            } else {
                this.readBooks.push(id);
                try { Alpine.store('gamification')?.trackBookRead(); } catch (_) {}
            }
            this.save();
        },

        toggleTool(id, button) {
            this.keepPlaceAfterMark(button);
            if (this.knownTools.includes(id)) {
                this.knownTools = this.knownTools.filter(t => t !== id);
            } else {
                this.knownTools.push(id);
            }
            this.save();
        },

        save() {
            localStorage.setItem('bilingual_library', JSON.stringify({
                readBooks: this.readBooks,
                knownTools: this.knownTools
            }));
            this.calculateScore();
        },

        calculateScore() {
            const totalItems = this.books.length + this.techStack.length;
            const completed = this.readBooks.length + this.knownTools.length;
            this.literacyScore = Math.round((completed / totalItems) * 100);
        },

        // Per-theme / per-stack progress for the UI.
        themeProgress(theme) {
            const items = this.books.filter(b => b.theme === theme);
            const done = items.filter(b => this.readBooks.includes(b.id)).length;
            return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
        },

        stackProgress(stack) {
            const items = this.techStack.filter(t => t.stack === stack);
            const done = items.filter(t => this.knownTools.includes(t.id)).length;
            return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
        },

        generateCurriculumPrompt() {
            const unread = this.books.filter(b => !this.readBooks.includes(b.id));
            const unknown = this.techStack.filter(t => !this.knownTools.includes(t.id));

            // Identify the heaviest-gap theme.
            const themeGaps = ['agile', 'data', 'leadership'].map(t => ({ t, gap: this.themeProgress(t).total - this.themeProgress(t).done }));
            themeGaps.sort((a, b) => b.gap - a.gap);
            const focusTheme = themeGaps[0].gap > 0 ? themeGaps[0].t : 'balanced';
            const focusLabel = { agile: 'Agile Strategy', data: 'Data Governance', leadership: 'Leadership & Culture', balanced: 'No primary gap' }[focusTheme];

            const gapList = [
                ...unread.map(b => `- BOOK [${b.themeLabel}]: "${b.title}" by ${b.author} — ${b.summary}`),
                ...unknown.map(t => `- TECH [${t.stackLabel}]: ${t.name} — analogy: ${t.analogy}`)
            ].join('\n');

            return `ACT AS: A Chief of Staff and Executive Tutor for a Bilingual Executive in banking.

## MY KNOWLEDGE AUDIT (from Tool B — Recommended Reading & Tools)
- **Current Bilingual Literacy Score**: ${this.literacyScore}%
- **Primary Knowledge Gap**: ${focusLabel}
- **Books read**: ${this.readBooks.length}/${this.books.length} | **Tech tools known**: ${this.knownTools.length}/${this.techStack.length}

## MISSING CONCEPTS
${gapList || 'No gaps — full canonical curriculum complete.'}

## YOUR MISSION
1. **The 2-Minute Drill**: For each unread book, give me the single most important Mental Model in one sentence (e.g. Team Topologies → "Conway's Law applies to data, not just code").
2. **The Tech Analogy**: For each unknown tool, explain it using a banking metaphor a CFO would understand in 30 seconds.
3. **The Boardroom Question**: Give me one smart question I can ask my CTO this week that will prove I now understand my biggest gap (${focusLabel}).
4. **30-Day Reading Plan**: Sequence the unread books in the order I should tackle them, with one sentence on why each comes when it does.

TONE: Concise, executive-level, high-signal. Assume the reader has 90 seconds per response.`;
        }
    }));
});
