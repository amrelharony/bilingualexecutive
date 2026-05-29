document.addEventListener('alpine:init', () => {
    // Tool D — The Bilingual Translator (book lines 6678-6697)
    // NOTE: This file is kept for backward-compat. The canonical Tool D data
    // (Board Rosetta Stone) and the 25-term Glossary live on the parent
    // `toolkit()` Alpine.data in `js/app.js` because the existing HTML for
    // the translator/glossary tabs binds to that parent component, not to
    // `translatorComponent`. Search app.js for `boardPairings` and `glossaryCanonical`.
    Alpine.data('translatorComponent', () => ({
        translatorView: 'dict',
        searchQuery: '',
        dictionary: [
            { banker: 'Technical Debt',         tech: 'Legacy Refactoring',   translation: "Interest on past shortcuts. It's making your P&L brittle." },
            { banker: 'Op-Ex Efficiency',       tech: 'CI/CD Pipeline',       translation: 'Automated work that replaces manual human error.' },
            { banker: 'Market Responsiveness',  tech: 'Microservices',        translation: 'Breaking the bank into Legos so we can change one part without breaking the rest.' },
            { banker: 'Data Governance',        tech: 'Data Mesh',            translation: 'Moving from a central bottleneck to decentralized ownership.' },
            { banker: 'Business Continuity',    tech: 'Chaos Engineering',    translation: 'Testing the bank by intentionally breaking things to ensure it survives real disasters.' }
        ],
        generate() {
            try {
                Alpine.store('gamification')?.trackToolUse('translator', 'forge');
                Alpine.store('gamification')?.trackPromptGenerated('forge');
            } catch (_) {}
        },
        get filteredDictionary() {
            const q = (this.searchQuery || '').toLowerCase();
            return this.dictionary.filter(i =>
                i.banker.toLowerCase().includes(q) ||
                i.tech.toLowerCase().includes(q) ||
                i.translation.toLowerCase().includes(q)
            );
        }
    }));
});
