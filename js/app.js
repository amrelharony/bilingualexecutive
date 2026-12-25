// js/app.js

let rawPdfDoc = null;
let pendingPdfLoad = null;
// Keep PDF.js objects outside Alpine's proxies. A quick reopen can reuse one
// ready chapter document without retaining any of its on-screen canvases.
const readerDeckLifetime = 60000;
const readerPaintTasks = new Map();
let recentReaderDeck = null;
let activeReaderVip = null;
let readerPages = null;

function readerSavedPosition(url) {
    try {
        const value = JSON.parse(localStorage.getItem('bilingual_pdf_position:' + url));
        if (Number.isInteger(value?.page) && value.page > 0 && value.page <= 21) return value;
    } catch { /* Private browsing and storage errors leave the reader usable. */ }
    return null;
}

function disposeReaderPdf(resource) {
    try { resource?.destroy()?.catch(() => {}); } catch { /* Already disposed. */ }
}

function discardReaderDeck() {
    if (!recentReaderDeck) return;
    clearTimeout(recentReaderDeck.timer);
    disposeReaderPdf(recentReaderDeck.pdf);
    recentReaderDeck = null;
}

function rememberReaderDeck(pdf, url, vip) {
    discardReaderDeck();
    recentReaderDeck = {
        pdf, url, vip, until: Date.now() + readerDeckLifetime,
        timer: setTimeout(discardReaderDeck, readerDeckLifetime)
    };
}

function takeReaderDeck(url, vip) {
    const deck = recentReaderDeck;
    if (!deck) return null;
    if (deck.url !== url || deck.vip !== vip || Date.now() >= deck.until) {
        discardReaderDeck();
        return null;
    }
    clearTimeout(deck.timer);
    recentReaderDeck = null;
    return deck.pdf;
}

function paintReaderPage(page, canvas, viewport) {
    const job = page.render({ canvasContext: canvas.getContext('2d'), viewport });
    readerPaintTasks.set(job, canvas);
    return job.promise.finally(() => readerPaintTasks.delete(job));
}

function cancelReaderPaints() {
    for (const [job, canvas] of readerPaintTasks) {
        job.cancel();
        canvas.width = canvas.height = 0;
    }
    readerPaintTasks.clear();
}

const readerScriptLoads = new Map();

function loadReaderScript(url, type = 'text/javascript') {
    if (readerScriptLoads.has(url)) return readerScriptLoads.get(url);
    const script = document.createElement('script');
    script.type = type;
    script.src = url;
    const loading = new Promise((resolve, reject) => {
        const fail = () => {
            clearTimeout(timeout);
            script.onload = script.onerror = null;
            script.remove();
            readerScriptLoads.delete(url);
            reject(new Error('The requested library could not load.'));
        };
        const timeout = setTimeout(fail, 16000);
        script.onerror = fail;
        script.onload = () => {
            clearTimeout(timeout);
            resolve();
        };
    });
    readerScriptLoads.set(url, loading);
    document.head.appendChild(script);
    return loading;
}

// Only fetch optional libraries when a chart is visible or an export is requested.
window.requirePdfExport = async function() {
    const url = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    if (!window.jspdf?.jsPDF) await loadReaderScript(url);
    if (!window.jspdf?.jsPDF) {
        readerScriptLoads.delete(url);
        throw new Error('PDF export is unavailable.');
    }
    return window.jspdf;
};

window.requireChartLibrary = async function() {
    const url = 'https://cdn.jsdelivr.net/npm/chart.js';
    if (!window.Chart) await loadReaderScript(url);
    if (!window.Chart) {
        readerScriptLoads.delete(url);
        throw new Error('Charts are unavailable.');
    }
    return window.Chart;
};

window._toast = function(message, type = 'info') {
    const clean = String(message).replace(/\n/g, ' ').trim();
    Alpine.store('gamification')?._queueToast({ type, message: clean });
};

// The browser can reject clipboard writes even when the API is available.
// Only acknowledge a completed write. Let the caller offer manual copying on failure.
async function writeBookClipboard(text) {
    try {
        if (navigator.clipboard?.writeText && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

async function copyBookText(text, label = 'Content') {
    if (!text?.trim()) {
        _toast('Nothing to copy.', 'warning');
        return false;
    }
    if (!await writeBookClipboard(text)) {
        _toast('Copy failed. Select the text and use your device’s Copy command.', 'error');
        return false;
    }
    Alpine.store('haptics')?.fire('confirm');
    _toast(label + ' copied.', 'success');
    return true;
}

// Native modal semantics keep page controls out of the tab order during review.
// User content is assigned to the editor's value and never parsed as HTML.
function reviewAiPrompt(text, forgeTool = null) {
    if (!text?.trim()) return _toast('Run the tool first to prepare a prompt.', 'warning');
    if (document.querySelector('dialog.prompt-review[open]')) return;
    const dialog = document.createElement('dialog');
    const opener = document.activeElement;
    const category = opener?.closest('.forge-tool') ? 'forge' : opener?.closest('.radar-tool') ? 'radar' : null;
    dialog.className = 'prompt-review';
    dialog.setAttribute('aria-labelledby', 'prompt-review-title');
    dialog.innerHTML = [
        '<header><h2 id="prompt-review-title" tabindex="-1" autofocus>Review AI prompt</h2>',
        '<button type="button" data-close>Close</button></header>',
        '<p id="prompt-review-help">This draft includes your inputs and results. Remove sensitive details before pasting it into an AI assistant. Nothing is sent here.</p>',
        '<textarea aria-label="Edit AI prompt" aria-describedby="prompt-review-help" spellcheck="false" autocapitalize="off"></textarea>',
        '<p role="status" aria-live="polite"></p>',
        '<footer><button type="button" data-select>Select all</button>',
        '<button type="button" data-copy>Copy prompt</button></footer>'
    ].join('');
    const editor = dialog.querySelector('textarea');
    const status = dialog.querySelector('[role="status"]');
    const copy = dialog.querySelector('[data-copy]');
    const toolId = opener?.closest('[x-show*="currentTab ==="]')?.getAttribute('x-show')?.match(/'([^']+)'/)?.[1];
    const example = toolId && window.RunReview?.isPreview(toolId);
    editor.value = example && !text.startsWith('Scenario preview') ?
        'Scenario preview. May contain sample values. Verify all assumptions before using this draft.\n\n' + text : text;
    const selectAll = () => {
        editor.focus();
        editor.select();
        editor.setSelectionRange(0, editor.value.length);
    };
    const reset = () => {
        status.textContent = '';
        copy.textContent = 'Copy prompt';
        copy.disabled = !editor.value.trim();
    };
    dialog.querySelector('[data-select]').onclick = selectAll;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    editor.oninput = reset;
    copy.onclick = async () => {
        const draft = editor.value;
        if (!draft.trim()) return;
        copy.disabled = true;
        copy.textContent = 'Copying…';
        const copied = await writeBookClipboard(draft);
        if (!dialog.open || editor.value !== draft) return;
        reset();
        if (!copied) {
            status.textContent = 'Copy failed. Use your device’s Copy command on the selected text.';
            selectAll();
            return;
        }
        copy.textContent = 'Copied';
        status.textContent = 'Prompt copied. Paste it into your AI assistant.';
        Alpine.store('haptics')?.fire('confirm');
        const rewards = Alpine.store('gamification');
        if (forgeTool) rewards?.trackToolUse(forgeTool, 'forge');
        if (forgeTool || category) rewards?.trackPromptGenerated(forgeTool ? 'forge' : category);
    };
    dialog.addEventListener('close', () => {
        dialog.remove();
        if (opener?.isConnected) opener.focus({ preventScroll: true });
    }, { once: true });
    dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') event.stopPropagation();
    });
    document.body.append(dialog);
    dialog.showModal();
}

window._isDbPausedError = function(error) {
    if (!error) return false;
    const msg = (error.message || error.msg || '').toLowerCase();
    const code = String(error.code || '');
    // PGRST000 to PGRST003 mean that the API is up but cannot reach the database.
    return msg.includes('project is paused') || msg.includes('project paused') || msg.includes('unavailable') ||
           msg.includes('failed to fetch') || msg.includes('load failed') || msg.includes('networkerror') ||
           /^PGRST00[0-3]$/.test(code) || code === '503' || code === 'PGRST503';
};

window._handleDbError = function(error) {
    if (window._isDbPausedError(error)) {
        const appStore = typeof Alpine !== 'undefined' && Alpine.store('app');
        if (appStore && !appStore.dbPaused) {
            appStore.dbPaused = true;
            console.warn('[Supabase] Database appears paused. Online features disabled.');
        }
        return true;
    }
    return false;
};

document.addEventListener('alpine:init', () => {

    Alpine.data('bookCoverPreview', () => ({
        previewState: 'closed',
        modelAttempt: 0,
        previewRequest: 0,
        closePreview() {
            this.previewRequest++;
            this.previewState = 'closed';
            Alpine.store('academy').showDialog(this.$refs.previewDialog, false);
        },
        async openPreview() {
            const dialog = this.$refs.previewDialog;
            const request = ++this.previewRequest;
            Alpine.store('academy').showDialog(dialog, true);
            this.previewState = 'loading';
            try {
                if (!customElements.get('model-viewer')) {
                    await loadReaderScript('https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js', 'module');
                }
                if (request === this.previewRequest && dialog.open) this.previewState = 'ready';
            } catch (_) {
                if (request === this.previewRequest && dialog.open) this.previewState = 'error';
            }
        }
    }));

    // Global Store: shared state accessible by all components via $store.app
    Alpine.store('app', {
        supabaseUrl: 'https://qbgfduhsgrdfonxpqywu.supabase.co',
        supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFiZ2ZkdWhzZ3JkZm9ueHBxeXd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNjQ0MzcsImV4cCI6MjA4Mjk0MDQzN30.0FGzq_Vg2oYwl8JZXBrAqNmqTBWUnzJTEAdgPap7up4',
        supabase: null,
        dbPaused: false,
        dbChecking: false,
        cfBase: 'https://pub-fafafe2a62594937b094305a3b9ef698.r2.dev',
        ghBase: 'https://amrelharony.github.io/bilingualexecutive/assets',
        isVipMode: false,
        vipTerminalActive: false,
        onMainScreen: true,
        showLanding: true,
        currentTab: 'dashboard',
        currentGroup: 'radar',
        viewMode: 'ebook',
        isMobile: false,

        // System appearance and deliberate changes share a single source of truth.
        themeMode: window.SeriesTheme?.mode || 'auto',
        effectiveTheme: window.__initialTheme,
        initTheme() {
            window.addEventListener('series:color', ({detail}) => {
                this.themeMode = detail.mode;
                this.effectiveTheme = detail.theme;
                window.dispatchEvent(new CustomEvent('theme-changed', {detail:detail.theme}));
            });
            this.themeMode = window.SeriesTheme?.mode || 'auto';
            this.effectiveTheme = document.documentElement.dataset.theme || 'light';
        },

        toggleTheme() {
            const cycle = { auto: 'light', light: 'dark', dark: 'auto' };
            const next = cycle[this.themeMode];
            if (window.SeriesTheme) return window.SeriesTheme.choose(next);
            // Allow theme changes if an offline page predates the shared theme script.
            this.themeMode = next;
            this.effectiveTheme = next === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : next;
            document.documentElement.dataset.theme = this.effectiveTheme;
            window.safeStorage?.set('bilingual_theme',next);
        },

        get themeIcon() {
            return this.effectiveTheme === 'light' ? 'fa-sun' : 'fa-moon';
        },

        get themeLabel() {
            const labels = { auto: 'Auto', light: 'Day', dark: 'Night' };
            return labels[this.themeMode];
        },

        copyToClipboard: copyBookText
    });

    // Initialize theme on load
    Alpine.store('app').initTheme();

    Alpine.data('toolkit', () => ({


            // --- NEW: BOOK CONFIGURATION ---
    bookConfig: {
    title: "The Bilingual Executive",
    subtitle: "How to Build the Agile Bank and Survive the Fintech Tsunami",
    description: "A field manual for leaders who need to read a balance sheet and a data schema with equal fluency.",
    author: "Amr Elharony",
    authorWebsite: "https://amrelharony.com",
    amazonLink: "https://www.amazon.com/dp/B0GKWZKFXC",
    spotifyLink: "https://open.spotify.com/show/1Y2nfqQJ0gN2bdxRTy8KRX",
    coverImage: "assets/book-cover.png",
    modelSrc: "assets/book.glb",
    modelIos: "assets/book.usdz",
    
    // --- 21-PAGE PDF PATH ---
    pdfPath: "assets/book_summary.pdf", 
    // ------------------------

    activeSummarySection: 1,
    summary: [
        {
            label: "Opening pages",
            title: "Prologue and introduction",
            chapters: [
                { title: "A Tale of Two Decades", content: "Omar waits weeks for a bridge loan. Layla gets a credit offer in seconds. Their stories set up the choices facing a bank." },
                { title: "The Bilingual Executive", content: "Bankers and technologists make decisions in different languages. The introduction sets out the executive’s role in translating between them." }
            ]
        },
        {
            label: "Part I",
            title: "The Burning Platform",
            firstChapter: 1,
            chapters: [
                { title: "The Fintech Tsunami", content: "How fintech competitors unbundle the universal bank, one customer relationship at a time." },
                { title: "Data — Millstone or the Engine?", content: "Why scattered spreadsheets and ungoverned data lakes make it hard to see a customer clearly." },
                { title: "The Cultural Debt", content: "How fear of failure, green status reports and departmental silos hide the real condition of a bank." }
            ]
        },
        {
            label: "Part II",
            title: "The Framework",
            firstChapter: 4,
            chapters: [
                { title: "Beyond Sprints — Agile as a Strategic Mindset", content: "How teams build psychological safety and use evidence to adapt in a regulated environment." },
                { title: "Governing the Goldmine", content: "Use the Agile Data Governance Matrix to replace manual approvals with automated checks." },
                { title: "The Shift from Project to Product", content: "Fund long-lived teams and value streams so knowledge stays with the people delivering the product." },
                { title: "The Digital Transformation Playbook", content: "Select a lighthouse pilot, protect the team and measure the value of its first releases." }
            ]
        },
        {
            label: "Part III",
            title: "Execution and Leadership",
            firstChapter: 8,
            chapters: [
                { title: "The New Leader — The Bilingual Executive", content: "Connect banking expertise with digital fluency, and learn how to hire and lead across disciplines." },
                { title: "Case Study — The Resurrection of Meridian Trust", content: "Follow Meridian Trust’s instant-loan pilot as the team confronts legacy systems and the risk office." },
                { title: "The Future Bank — A Continuous Adaptation Machine", content: "Explore how agentic AI, autonomous finance and new forms of oversight change the bank’s role." }
            ]
        }
    ]
},


        // ==========================================
        // ACADEMY CONFIG & STATE
        // ==========================================

        viewMode: 'ebook', // Default landing view. Toggles between 'academy', 'ebook', and 'tools'
        activeChapterId: null,
   
        // HOSTING CONFIG
        // Cloudflare R2 (Audio) - Ensure your bucket has public access enabled
        cfBase: 'https://pub-fafafe2a62594937b094305a3b9ef698.r2.dev', 
        
        // GitHub Raw (Images/Slides/CSV)
        // Note: Using 'raw.githubusercontent.com' to allow direct file loading
        ghBase: 'https://amrelharony.github.io/bilingualexecutive/assets',

        // FLASHCARD STATE
        showFlashcards: false,
        flashcardDeck: [],
        cardQueue: [],
        cardRatings: [],
        cardDue: [],
        cardMastered: 0,
        cardSaveWarning: '',
        cardResumed: false,
        flashcardRequest: 0,
        flashcardChapter: null,
        flashcardError: '',
        currentCardIndex: 0,
        isFlipped: false,
        flashcardLoading: false,
        cardTransitioning: false,

        // --- VIEWER STATE ---
        viewerFullscreen: false,
        viewer: {
            active: false,
            requestId: 0,
            type: 'pdf',
            url: '',
            title: '',
            loading: false,
            error: false
        },
        imageViewer: {
            zoom: 1,
            minZoom: 0.5,
            maxZoom: 8,
            panX: 0,
            panY: 0,
            dragging: false,
            dragStartX: 0,
            dragStartY: 0,
            panStartX: 0,
            panStartY: 0,
            pinchStartDist: 0,
            pinchStartZoom: 1,
            lastTapTime: 0,
        },
        
        // --- PDF ENGINE STATE ---
        pdfState: {
            pageNum: 1,
            pageRendering: false,
            pageNumPending: null,
            scale: 1.5,
            numPages: 0
        },
        lastSummaryPage: 0,
        outlineReturn: null,
        pdfViewer: {
            size: 18, roomy: false, settings: false, restoring: false,
            mode: 'scroll',
            zoom: 1,
            textMode: false,
            requestedText: false,
            requestedPage: 0,
            textLines: [],
            textStatus: '',
            textRequest: 0,
            renderedPages: {},
            observer: null,
            _pinchHandlers: null,
            _scrollNavTimeout: null,
            _basePageWidth: 0,
        },

        // ==========================================
        // 2. THE METRO MAP DATA (Full 10 Chapters)
        // ==========================================
        metroMap: [
            {
                id: 'part1',
                title: 'The Burning Platform',
                label: 'PART 1: THE BURNING PLATFORM',
                color: 'border-red-500', 
                chapters: [
                    { id: 1, title: "The Fintech Tsunami", desc: "Follow the customer relationship as specialist fintechs take apart the universal bank.", status: 'active', youtubeId: 'chE__fmgnbE', folder: 'ch01' },
                    { id: 2, title: "Data – Millstone or the Engine?", desc: "Trace how an unreliable data lake becomes a liability, and who can turn it into a product.", status: 'active', youtubeId: 'Ht2s73CULak', folder: 'ch02' },
                    { id: 3, title: "The Cultural Debt", desc: "Look behind green status reports to see which problems people feel safe enough to raise.", status: 'locked', youtubeId: 'pRcu6nihR2k', folder: 'ch03' }
                ]
            },
            {
                id: 'part2',
                title: 'The Framework',
                label: 'PART 2: THE FRAMEWORK',
                color: 'border-blue-400',
                chapters: [
                    { id: 4, title: "Beyond Sprints – Agile as a Strategic Mindset", desc: "Use customer evidence to change a plan and test whether a sprint delivered working software.", status: 'locked', youtubeId: 'dcxHBnDhYUw', folder: 'ch04' },
                    { id: 5, title: "Governing the Goldmine", desc: "Decide which controls need human judgment and which can become automated guardrails.", status: 'locked', youtubeId: 'wWBIUlHv0W0', folder: 'ch05' },
                    { id: 6, title: "The Shift from Project to Product", desc: "Follow what happens to funding, ownership and team knowledge after a project ships.", status: 'locked', youtubeId: 'MZ-HaSQJDzA', folder: 'ch06' }
                ]
            },
            {
                id: 'part3',
                title: 'Execution',
                label: 'PART 3: EXECUTION',
                color: 'border-green-400',
                chapters: [
                    { id: 7, title: "The Digital Transformation Playbook", desc: "Choose a lighthouse pilot, protect the team and decide what evidence would justify scaling.", status: 'locked', youtubeId: 'Jhn1Dwcd864', folder: 'ch07' },
                    { id: 8, title: "The New Leader – The Bilingual Executive", desc: "Translate a technical decision into a business consequence that a board can act on.", status: 'locked', youtubeId: 'ygsm8hBt_xA', folder: 'ch08' },
                    { id: 9, title: "Case Study – The Resurrection of Meridian Trust", desc: "Follow Sarah’s first decisions as she redirects a stalled transformation into a small-business lending pilot.", status: 'locked', vip: true, youtubeId: 'OWwVtVDTNHs', folder: 'ch09' },
                    { id: 10, title: "The Future Bank – A Continuous Adaptation Machine", desc: "Explore how a bank senses change, makes decisions and adapts as AI agents enter the customer relationship.", status: 'locked', vip: true, youtubeId: 'fNLPI6nWCDk', folder: 'ch10' }
                ]
            }
        ],

        // ==========================================
        // 3. ACADEMY HELPER METHODS (CORRECTED)
        // ==========================================
        get activeChapter() {
            if (!this.activeChapterId) return null;
            for (const part of this.metroMap) {
                const found = part.chapters.find(c => c.id === this.activeChapterId);
                if (found) return found;
            }
            return null;
        },

        chapterExercises: {
            1: [
                { id: "fintechimmune", prompt: "Choose how your bank should respond to a specific fintech threat." },
                { id: "fintechattack", prompt: "Take the competitor’s side and choose where to challenge the bank." }
            ],
            2: [
                { id: "dataswamp", prompt: "Rate the quality of one dataset and estimate the time spent cleaning it." },
                { id: "datamesh", prompt: "Give a business domain responsibility for a data product." }
            ],
            3: [
                { id: "cultural-debt", prompt: "Use a recent decision to assess how safe it was to challenge the prevailing view." },
                { id: "greenlight", prompt: "Design a reporting routine that brings bad news to the surface." }
            ],
            4: [
                { id: "empiricism", prompt: "Test how often your team changes its backlog in response to customer evidence." },
                { id: "zombiescrum", prompt: "Inspect your team’s rituals for signs that a sprint has become a status meeting." }
            ],
            5: [
                { id: "govquadrant", prompt: "Place your organization on the governance matrix using its speed and control practices." },
                { id: "guardrails", prompt: "Choose a manual approval and design an automated check for it." }
            ],
            6: [
                { id: "p2pready", prompt: "Assess the funding and ownership decisions that keep a team tied to project delivery." },
                { id: "kpi", prompt: "Replace a delivery milestone with a measurable customer or business outcome." }
            ],
            7: [
                { id: "charter", prompt: "Draft a lighthouse charter with a named sponsor, a pilot scope and a success measure." },
                { id: "lighthouseconsole", prompt: "Steer a pilot through scope pressure and blockers on its way to demo day." }
            ],
            8: [
                { id: "translator", prompt: "Find boardroom language for one technical concept in your next proposal." },
                { id: "skillmatrix", prompt: "Map the business and technology skills your leadership team needs." }
            ],
            9: [
                { id: "meridianday1", prompt: "Take Sarah’s seat and choose where to spend her first day at Meridian." },
                { id: "policyencoder", prompt: "Turn a lending policy into a rule that the risk office can test." }
            ],
            10: [
                { id: "adaptflywheel", prompt: "Find the weakest link between sensing change, deciding and executing." },
                { id: "future", prompt: "Test how a strategic choice changes the bank’s position over time." }
            ],
        },

        get chapterPractice() {
            return (this.chapterExercises[this.activeChapterId] || []).map(exercise => {
                const group = Object.keys(this.tools).find(key => this.tools[key].some(tool => tool.id === exercise.id));
                const tool = this.tools[group]?.find(item => item.id === exercise.id);
                return tool && { ...exercise, tool, group, vip: Boolean(tool.vip || group === 'sims') };
            }).filter(Boolean);
        },

        toolChapterId: null,

        openChapterPractice(exercise) {
            if (!this.activeChapter || this.activeChapter.status === 'locked' || (this.activeChapter.vip && !this.isVipMode)) return;
            this.currentGroup = exercise.group;
            this.openDirectoryTool(exercise.tool);
        },

        clearChapterReturn() {
            if (!history.state?.bookPracticeReturn) return;
            const state = { ...history.state };
            delete state.bookPracticeReturn;
            history.replaceState(state, '');
        },

        // --- PDF.JS RENDERING ENGINE ---

renderPage(num) {
    if (!rawPdfDoc) return;
    const requestId = this.viewer.requestId;
    const canvas = document.getElementById('the-canvas');
    if (!canvas) return;
    this.pdfState.pageRendering = true;
    rawPdfDoc.getPage(num).then((page) => {
        if (this.viewer.requestId !== requestId) return;
        const container = document.getElementById('pdf-container');
        let clientWidth = container?.clientWidth || 800;
        if (clientWidth < 320) clientWidth = Math.min(window.innerWidth - 40, 800);
        const desiredWidth = clientWidth - 30;
        const viewport = page.getViewport({ scale: 1 });
        const scale = desiredWidth / viewport.width;
        const scaledViewport = page.getViewport({ scale });
        canvas.width = scaledViewport.width;
        canvas.height = scaledViewport.height;
        return paintReaderPage(page, canvas, scaledViewport).then(() => {
            if (this.viewer.requestId !== requestId) return;
            this.pdfState.pageRendering = false;
            if (this.pdfState.pageNumPending !== null) {
                this.renderPage(this.pdfState.pageNumPending);
                this.pdfState.pageNumPending = null;
            }
        });
    }).catch(() => {
        if (this.viewer.requestId === requestId) this.pdfState.pageRendering = false;
    });
    this.pdfState.pageNum = num;
},

_teardownPdf(keepDeck = false) {
    if (rawPdfDoc || readerPages) this._saveReadingPosition();
    readerPages = null;
    this.pdfViewer.settings = false;
    this.pdfViewer.restoring = false;
    this.pdfViewer.selectedScrollTop = null;
    clearTimeout(this.pdfViewer._saveTimer);
    this.pdfViewer.textRequest++;
    this.pdfViewer.textMode = false;
    this.pdfViewer.textLines = [];
    this.viewer.requestId++;
    if (pendingPdfLoad) {
        disposeReaderPdf(pendingPdfLoad);
        pendingPdfLoad = null;
    }
    if (this.pdfViewer.observer) {
        this.pdfViewer.observer.disconnect();
        this.pdfViewer.observer = null;
    }
    this.pdfViewer.resizeObserver?.disconnect();
    this.pdfViewer.resizeObserver = null;
    cancelReaderPaints();
    document.querySelectorAll('.pdf-scroll-inner canvas, #the-canvas').forEach(canvas => {
        canvas.width = canvas.height = 0;
    });
    const inner = document.querySelector('.pdf-scroll-inner');
    if (inner) inner.innerHTML = '';
    if (rawPdfDoc) {
        if (keepDeck && !this.viewer.error && !this.viewer.loading && this.activeChapter &&
                this.viewer.url === this.getSlideUrl(this.activeChapter) &&
                this.isVipMode === activeReaderVip && (!this.activeChapter.vip || this.isVipMode) &&
                Object.values(this.pdfViewer.renderedPages).some(done => done === true)) {
            rememberReaderDeck(rawPdfDoc, this.viewer.url, activeReaderVip);
        } else disposeReaderPdf(rawPdfDoc);
        rawPdfDoc = null;
    }
    activeReaderVip = null;
    this.pdfViewer.renderedPages = {};
    this._removePinchZoom();
    clearTimeout(this.pdfViewer._scrollNavTimeout);
    this.pdfViewer._scrollNavTimeout = null;
    if (this._zoomRenderTimer) { clearTimeout(this._zoomRenderTimer); this._zoomRenderTimer = null; }
},

closeViewer() {
    if (this.viewerFullscreen && (document.fullscreenElement || document.webkitFullscreenElement)) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
    this.viewerFullscreen = false;
    this._teardownPdf(true);
    this._resetImageViewer();
    this._removeImageViewerListeners();
    this.viewer.active = false;
},

_dismissPreloader() {
    const el = document.getElementById('app-preloader');
    if (!el) return;
    const open = () => {
        el.classList.add('done');
        window.finishBookOpening?.();
        setTimeout(() => el.remove(), 500);
    };
    // Some styles load behind this screen. Wait for them, so no section appears half dressed.
    const late = window.isSeriesHome ? [] : [...document.querySelectorAll('link[rel="stylesheet"][media="print"]')];
    if (!late.length) return open();
    Promise.race([
        Promise.all(late.map(link => new Promise(done => { link.addEventListener('load', done); link.addEventListener('error', done); }))),
        new Promise(done => setTimeout(done, 1500))
    ]).then(open);
},

// ── Image Viewer Engine ───────────────────────────────────
_resetImageViewer() {
    const iv = this.imageViewer;
    iv.zoom = 1;
    iv.panX = 0;
    iv.panY = 0;
    iv.dragging = false;
},

_clampImageZoom(z) {
    return Math.min(this.imageViewer.maxZoom, Math.max(this.imageViewer.minZoom, z));
},

_applyImageTransform() {
    const el = document.getElementById('image-viewer-img');
    if (!el) return;
    const iv = this.imageViewer;
    el.style.transform = `translate(${iv.panX}px, ${iv.panY}px) scale(${iv.zoom})`;
},

_clampPan() {
    const iv = this.imageViewer;
    const container = document.getElementById('image-viewer-container');
    const img = document.getElementById('image-viewer-img');
    if (!container || !img) return;
    const cRect = container.getBoundingClientRect();
    const displayedW = img.offsetWidth * iv.zoom;
    const displayedH = img.offsetHeight * iv.zoom;

    if (displayedW <= cRect.width) {
        iv.panX = 0;
    } else {
        const maxPanX = (displayedW - cRect.width) / 2;
        iv.panX = Math.min(maxPanX, Math.max(-maxPanX, iv.panX));
    }
    if (displayedH <= cRect.height) {
        iv.panY = 0;
    } else {
        const maxPanY = (displayedH - cRect.height) / 2;
        iv.panY = Math.min(maxPanY, Math.max(-maxPanY, iv.panY));
    }
},

imgZoomIn() {
    const iv = this.imageViewer;
    iv.zoom = this._clampImageZoom(iv.zoom * 1.3);
    this._clampPan();
    this._applyImageTransform();
},

imgZoomOut() {
    const iv = this.imageViewer;
    iv.zoom = this._clampImageZoom(iv.zoom / 1.3);
    this._clampPan();
    this._applyImageTransform();
},

imgZoomReset() {
    this._resetImageViewer();
    this._applyImageTransform();
},

imgZoomActual() {
    const iv = this.imageViewer;
    iv.zoom = 1;
    iv.panX = 0;
    iv.panY = 0;
    this._applyImageTransform();
},

imgToggleZoom() {
    Alpine.store('haptics')?.fire('tap');
    if (this.imageViewer.zoom > 1.05) {
        this.imgZoomReset();
    } else {
        const iv = this.imageViewer;
        iv.zoom = 2.5;
        iv.panX = 0;
        iv.panY = 0;
        this._applyImageTransform();
    }
},

imgZoomToPoint(delta, clientX, clientY) {
    const iv = this.imageViewer;
    const container = document.getElementById('image-viewer-container');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const cx = clientX - rect.left - rect.width / 2;
    const cy = clientY - rect.top - rect.height / 2;

    const oldZoom = iv.zoom;
    const factor = delta > 0 ? 0.9 : 1.1;
    iv.zoom = this._clampImageZoom(oldZoom * factor);
    const scale = iv.zoom / oldZoom;
    iv.panX = cx - scale * (cx - iv.panX);
    iv.panY = cy - scale * (cy - iv.panY);
    this._clampPan();
    this._applyImageTransform();
},

// Mouse drag
_imgPointerDown(e) {
    if (e.button !== 0) return;
    const iv = this.imageViewer;
    iv.dragging = true;
    iv.dragStartX = e.clientX;
    iv.dragStartY = e.clientY;
    iv.panStartX = iv.panX;
    iv.panStartY = iv.panY;
},

_imgPointerMove(e) {
    const iv = this.imageViewer;
    if (!iv.dragging) return;
    iv.panX = iv.panStartX + (e.clientX - iv.dragStartX);
    iv.panY = iv.panStartY + (e.clientY - iv.dragStartY);
    this._clampPan();
    this._applyImageTransform();
},

_imgPointerUp() {
    this.imageViewer.dragging = false;
},

// Touch gestures
_imgTouchStart(e) {
    const iv = this.imageViewer;
    if (e.touches.length === 2) {
        e.preventDefault();
        iv.dragging = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        iv.pinchStartDist = Math.hypot(dx, dy);
        iv.pinchStartZoom = iv.zoom;
    } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - iv.lastTapTime < 300) {
            e.preventDefault();
            iv.lastTapTime = 0;
            this.imgToggleZoom();
            return;
        }
        iv.lastTapTime = now;
        iv.dragging = true;
        iv.dragStartX = e.touches[0].clientX;
        iv.dragStartY = e.touches[0].clientY;
        iv.panStartX = iv.panX;
        iv.panStartY = iv.panY;
    }
},

_imgTouchMove(e) {
    const iv = this.imageViewer;
    // A finger that moves is not the first half of a double tap.
    if (e.touches.length > 1 || Math.hypot(e.touches[0].clientX - iv.dragStartX, e.touches[0].clientY - iv.dragStartY) > 10) iv.lastTapTime = 0;
    if (e.touches.length === 2) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const scale = dist / iv.pinchStartDist;
        iv.zoom = this._clampImageZoom(iv.pinchStartZoom * scale);
        this._clampPan();
        this._applyImageTransform();
    } else if (e.touches.length === 1 && iv.dragging && iv.zoom > 1.05) {
        e.preventDefault();
        iv.panX = iv.panStartX + (e.touches[0].clientX - iv.dragStartX);
        iv.panY = iv.panStartY + (e.touches[0].clientY - iv.dragStartY);
        this._clampPan();
        this._applyImageTransform();
    }
},

_imgTouchEnd() {
    this.imageViewer.dragging = false;
},

// Wheel zoom
_imgWheel(e) {
    e.preventDefault();
    this.imgZoomToPoint(e.deltaY, e.clientX, e.clientY);
},

// Keyboard shortcuts
_imgKeydown(e) {
    if (this.viewer.type !== 'image' || !this.viewer.active) return;
    switch (e.key) {
        case '+': case '=': e.preventDefault(); this.imgZoomIn(); break;
        case '-': case '_': e.preventDefault(); this.imgZoomOut(); break;
        case '0': e.preventDefault(); this.imgZoomReset(); break;
        case 'Escape': e.preventDefault(); this.closeViewer(); break;
    }
},

_setupImageViewerListeners() {
    this._removeImageViewerListeners();
    this._boundImgKeydown = (e) => this._imgKeydown(e);
    document.addEventListener('keydown', this._boundImgKeydown);
    const container = document.getElementById('image-viewer-container');
    if (container) {
        let width = 0, height = 0;
        this._imageResize = new ResizeObserver(() => {
            const img = document.getElementById('image-viewer-img');
            if (!img?.offsetWidth || !img.offsetHeight) return;
            const iv = this.imageViewer;
            if (width && height) {
                iv.panX *= img.offsetWidth / width;
                iv.panY *= img.offsetHeight / height;
            }
            width = img.offsetWidth;
            height = img.offsetHeight;
            this._clampPan();
            this._applyImageTransform();
        });
        this._imageResize.observe(container);
        const img = document.getElementById('image-viewer-img');
        if (img) this._imageResize.observe(img);
    }
},

_removeImageViewerListeners() {
    this._imageResize?.disconnect();
    this._imageResize = null;
    if (this._boundImgKeydown) {
        document.removeEventListener('keydown', this._boundImgKeydown);
        this._boundImgKeydown = null;
    }
},

async downloadImage() {
    if (!this.viewer.url) return;
    try {
        const resp = await fetch(this.viewer.url);
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const ext = this.viewer.url.split('.').pop()?.split('?')[0] || 'png';
        a.download = `${this.viewer.title || 'image'}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (err) {
        console.error('Download failed:', err);
    }
},

_readingPosition() {
    const container = document.getElementById('pdf-scroll-container');
    const page = this.pdfState.pageNum;
    const wrapper = container?.querySelector('.pdf-page-wrapper[data-page="' + page + '"]');
    if (!wrapper || !container.clientHeight) return null;
    const bounds = wrapper.getBoundingClientRect();
    const viewport = container.getBoundingClientRect();
    const clamp = n => Math.min(1, Math.max(0, n));
    return {
        page, zoom: this.pdfViewer.zoom,
        offset: clamp((viewport.top - bounds.top) / bounds.height),
        pan: clamp((viewport.left - bounds.left) / bounds.width)
    };
},

_saveReadingPosition() {
    const textMode = this.pdfViewer.textMode;
    if (!this.viewer.url || this.viewer.loading || this.viewer.error || this.pdfViewer.restoring) return;
    const anchor = textMode ? this._textPosition() : this._readingPosition();
    if (!anchor || (!rawPdfDoc && !readerPages)) return;
    anchor.textMode = textMode;
    if (this.viewer.url === this.bookConfig.pdfPath) this.lastSummaryPage = anchor.page;
    try { localStorage.setItem('bilingual_pdf_position:' + this.viewer.url, JSON.stringify(anchor)); }
    catch { /* Viewing still works with browser storage disabled. */ }
},

_restoreReadingPosition(anchor) {
    const container = document.getElementById('pdf-scroll-container');
    const wrapper = container?.querySelector('.pdf-page-wrapper[data-page="' + anchor?.page + '"]');
    if (!wrapper) return;
    const bounds = wrapper.getBoundingClientRect();
    const viewport = container.getBoundingClientRect();
    container.scrollTo({
        top: container.scrollTop + bounds.top - viewport.top + (anchor.offset || 0) * bounds.height,
        left: container.scrollLeft + bounds.left - viewport.left + (anchor.pan || 0) * bounds.width,
        behavior: 'instant'
    });
    this.pdfState.pageNum = anchor.page;
    this.pdfViewer.selectedScrollTop = container.scrollTop;
},

_textPosition() {
    const area = document.getElementById('reader-page-text');
    if (!area?.clientHeight || !this.pdfViewer.textMode || !this.pdfViewer.textLines.length) return null;
    const top = area.getBoundingClientRect().top;
    const nodes = [...area.querySelectorAll('[data-reader-block]')];
    const index = nodes.findIndex(node => node.getBoundingClientRect().bottom > top);
    const box = nodes[index]?.getBoundingClientRect();
    return {
        page: this.pdfState.pageNum,
        zoom: this.pdfViewer.zoom,
        textMode: true,
        index,
        offset: box ? (top - box.top) / Math.max(1, box.height) : 0,
        ratio: area.scrollTop / Math.max(1, area.scrollHeight - area.clientHeight)
    };
},

_restoreTextPosition(anchor) {
    const area = document.getElementById('reader-page-text');
    if (!area?.clientHeight || !this.pdfViewer.textMode) return;
    const block = area.querySelectorAll('[data-reader-block]')[anchor?.index];
    const bounds = block?.getBoundingClientRect();
    const point = bounds ? area.scrollTop + bounds.top - area.getBoundingClientRect().top
        + anchor.offset * bounds.height : (anchor?.ratio || 0) * (area.scrollHeight - area.clientHeight);
    area.scrollTop = Number.isFinite(point) && anchor?.ratio !== 0 ? point : 0;
},

rememberTextScroll() {
    if (!this.pdfViewer.textMode || this.pdfViewer.restoring) return;
    clearTimeout(this.pdfViewer._saveTimer);
    this.pdfViewer._saveTimer = setTimeout(() => this._saveReadingPosition(), 140);
},

adjustText(size, space) {
    const anchor = this._textPosition();
    this.pdfViewer.size = Math.max(16, Math.min(26, size));
    this.pdfViewer.roomy = space;
    try { localStorage.setItem('book_reader_style', JSON.stringify({size:this.pdfViewer.size, roomy:space})); } catch {}
    this.$nextTick(() => this._restoreTextPosition(anchor));
},

async readPageText(anchor = null) {
    const state = this.pdfViewer;
    if (!state.textMode) return;
    const request = ++state.textRequest;
    state.restoring = true;
    state.textLines = readerPages?.[this.pdfState.pageNum - 1] || [];
    state.textStatus = state.textLines.length ? '' : 'No transcript available. Open the original page to read it.';
    await this.$nextTick();
    // A cached response can beat the frame that reveals the dialog. Applying
    // the anchor to a hidden article leaves the previous page scrolled.
    const area = document.getElementById('reader-page-text');
    for (let i = 0; i < 5 && !area.clientHeight && state.textRequest === request; i++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
    }
    if (state.textRequest !== request) return;
    this._restoreTextPosition(anchor);
    state.restoring = false;
    this._saveReadingPosition();
},

async togglePageText() {
    await this.openViewer(this.viewer.url, this.viewer.title, 'pdf', {
        page:this.pdfState.pageNum, textMode:!this.pdfViewer.textMode
    });
    if (this.viewer.active && !this.viewer.error) {
        document.getElementById(this.pdfViewer.textMode ? 'reader-page-text' : 'pdf-scroll-container')?.focus({preventScroll:true});
    }
},

get summaryResume() {
    return this.lastSummaryPage || readerSavedPosition(this.bookConfig.pdfPath)?.page || 1;
},

readSummaryChapter(id) {
    const page = [1, 3, 5, 7, 9, 11, 13, 15, 18, 20][Number(id) - 1];
    if (page) return this.readBookPdf(page);
},

outlineLesson(id) {
    return this.metroMap.flatMap(part => part.chapters).find(chapter => chapter.id === id);
},

openOutlineLesson(id) {
    const lesson = this.outlineLesson(id);
    if (!lesson) return;
    const origin = { id, scroll:document.getElementById('app-content').scrollTop };
    // The chapter owns the next history entry. Do not leave an extra Academy
    // landing page between the lesson and the point the reader left.
    this.navigateToSection('academy', {replace:true});
    this.outlineReturn = origin;
    this.followChapterStep(lesson);
    if (!this.activeChapterId && !this.vipTerminal.active) this.returnToOutline();
},

returnToOutline() {
    const origin = this.outlineReturn;
    this.outlineReturn = null;
    if (!origin) return;
    this.$nextTick(() => requestAnimationFrame(() => {
        if (this.activeChapterId) return;
        if (this.viewMode === 'academy') this.navigateToSection('ebook', {replace:true});
        if (this.viewMode !== 'ebook') return;
        this.$nextTick(() => requestAnimationFrame(() => {
            document.getElementById('app-content').scrollTop = origin.scroll;
            document.getElementById('outline-lesson-' + origin.id)?.focus({ preventScroll:true });
        }));
    }));
},

slideSize(chapter) {
    const size = [18.2,14.1,13.7,13.5,11.5,12.6,12.6,17.2,13.4,14.9][chapter?.id - 1];
    return size ? size + ' MB' : '';
},


async initPdfScrollViewer(position) {
    const container = document.getElementById('pdf-scroll-container');
    if (!container || !rawPdfDoc) return;
    const requestId = this.viewer.requestId;
    let inner = container.querySelector('.pdf-scroll-inner');
    if (!inner) {
        inner = document.createElement('div');
        inner.className = 'pdf-scroll-inner py-4 px-2 md:px-4';
        container.appendChild(inner);
    }
    inner.innerHTML = '';
    this.pdfViewer.renderedPages = {};
    let anchor = position && position.page <= rawPdfDoc.numPages ? position : null;
    this.pdfViewer.zoom = Math.max(.5, Math.min(3, Number(anchor?.zoom) || 1));
    const containerWidth = container.clientWidth || window.innerWidth;
    this.pdfViewer._basePageWidth = Math.min(containerWidth - 24, 900);
    const baseWidth = Math.round(this.pdfViewer._basePageWidth * this.pdfViewer.zoom);
    // Size unrendered pages before navigation, including portrait documents.
    const pdf = rawPdfDoc;
    let pageAspect = 0.75;
    try {
        const firstPage = await pdf.getPage(1);
        const viewport = firstPage.getViewport({ scale: 1 });
        pageAspect = viewport.height / viewport.width;
    } catch (_) { /* Keep the placeholder until each page renders. */ }
    if (pdf !== rawPdfDoc || requestId !== this.viewer.requestId) return;
    const placeholderH = Math.round(baseWidth * pageAspect);

    for (let i = 1; i <= rawPdfDoc.numPages; i++) {
        const wrapper = document.createElement('div');
        wrapper.className = 'pdf-page-wrapper';
        wrapper.dataset.page = i;
        wrapper.dataset.aspect = pageAspect;
        wrapper.style.cssText = `position:relative;margin:0 auto 12px;background:#1e293b;border-radius:8px;overflow:hidden;border:1px solid rgba(255,255,255,0.06);width:${baseWidth}px;height:${placeholderH}px;`;
        const canvas = document.createElement('canvas');
        canvas.className = 'pdf-page-canvas';
        canvas.dataset.page = i;
        canvas.setAttribute('aria-label', 'Page ' + i);
        canvas.style.cssText = `display:block;width:${baseWidth}px;height:${placeholderH}px;`;
        const label = document.createElement('div');
        label.style.cssText = 'position:absolute;bottom:8px;right:10px;font:9px/1 ui-monospace,monospace;color:rgba(148,163,184,0.6);pointer-events:none;';
        label.textContent = `${i} / ${rawPdfDoc.numPages}`;
        wrapper.appendChild(canvas);
        wrapper.appendChild(label);
        inner.appendChild(wrapper);
    }

    // Alpine can reveal the scroller after the PDF resolves from cache.
    // Only restore when its pages actually have measurable geometry.
    const restoreWhenVisible = () => {
        if (!anchor || !container.clientHeight) return;
        this._restoreReadingPosition(anchor);
        anchor = null;
    };
    restoreWhenVisible();
    if (this.pdfViewer.observer) this.pdfViewer.observer.disconnect();
    this.pdfViewer.observer = new IntersectionObserver((entries) => {
        if (requestId !== this.viewer.requestId) return;
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const pageNum = parseInt(entry.target.dataset.page, 10);
                if (!this.pdfViewer.renderedPages[pageNum]) {
                    this._renderScrollPage(pageNum);
                }
            }
        });
        if (!this.pdfViewer._scrollNavTimeout) this._updateScrollPageNum();
    }, { root: container, rootMargin: '300px 0px', threshold: 0.01 });

    inner.querySelectorAll('.pdf-page-wrapper').forEach(w => {
        this.pdfViewer.observer.observe(w);
    });

    this._setupPinchZoom(container);
    this.pdfViewer.resizeObserver = new ResizeObserver(() => {
        if (requestId !== this.viewer.requestId) return;
        restoreWhenVisible();
        const width = Math.min(container.clientWidth - 24, 900);
        if (width <= 0 || width === this.pdfViewer._basePageWidth) return;
        this.pdfViewer._basePageWidth = width;
        this._applyZoom();
    });
    this.pdfViewer.resizeObserver.observe(container);
},

_renderScrollPage(num) {
    if (!rawPdfDoc || this.pdfViewer.renderedPages[num]) return;
    const rendered = this.pdfViewer.renderedPages;
    rendered[num] = 'pending';
    const displayW = Math.round(this.pdfViewer._basePageWidth * this.pdfViewer.zoom);
    rawPdfDoc.getPage(num).then((page) => {
        if (rendered !== this.pdfViewer.renderedPages) return;
        const canvas = document.querySelector(`canvas.pdf-page-canvas[data-page="${num}"]`);
        if (!canvas) return;
        const viewport = page.getViewport({ scale: 1 });
        const aspectRatio = viewport.height / viewport.width;
        const displayH = Math.round(displayW * aspectRatio);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderScale = (displayW / viewport.width) * dpr;
        const renderViewport = page.getViewport({ scale: renderScale });
        const buffer = canvas.cloneNode(false);
        buffer.width = renderViewport.width;
        buffer.height = renderViewport.height;
        buffer.style.width = displayW + 'px';
        buffer.style.height = displayH + 'px';
        const wrapper = canvas.parentElement;
        wrapper.dataset.aspect = String(aspectRatio);
        wrapper.style.width = displayW + 'px';
        wrapper.style.height = displayH + 'px';
        return paintReaderPage(page, buffer, renderViewport).then(() => {
            if (rendered !== this.pdfViewer.renderedPages || !canvas.isConnected) return;
            canvas.replaceWith(buffer);
            canvas.width = canvas.height = 0;
            rendered[num] = true;
        });
    }).catch(() => { rendered[num] = false; });
},

_updateScrollPageNum() {
    const container = document.getElementById('pdf-scroll-container');
    if (!container?.clientHeight || !rawPdfDoc || this.pdfViewer.textMode) return;
    // Several short slides can share the same clamped bottom offset. An
    // explicit selection wins until the reader actually moves the scroller.
    if (this.pdfViewer.selectedScrollTop != null &&
        Math.abs(container.scrollTop - this.pdfViewer.selectedScrollTop) < 2) return;
    this.pdfViewer.selectedScrollTop = null;
    const containerRect = container.getBoundingClientRect();
    const targetY = containerRect.top + Math.min(48, containerRect.height / 4);
    const wrappers = container.querySelectorAll('.pdf-page-wrapper');
    let currentPage = 1;
    wrappers.forEach(w => {
        const rect = w.getBoundingClientRect();
        if (rect.top <= targetY) currentPage = parseInt(w.dataset.page, 10);
    });
    if (container.scrollTop > 0 && container.scrollHeight - container.clientHeight - container.scrollTop < 2) {
        currentPage = rawPdfDoc.numPages;
    }
    this.pdfState.pageNum = currentPage;
    clearTimeout(this.pdfViewer._saveTimer);
    this.pdfViewer._saveTimer = setTimeout(() => this._saveReadingPosition(), 150);
},

_setupPinchZoom(container) {
    this._removePinchZoom();
    let startDist = 0;
    let startZoom = 1;
    const onTouchStart = (e) => {
        if (e.touches.length === 2) {
            e.preventDefault();
            startDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            startZoom = this.pdfViewer.zoom;
        }
    };
    const onTouchMove = (e) => {
        if (e.touches.length === 2 && startDist > 0) {
            e.preventDefault();
            const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            const newZoom = Math.min(3, Math.max(0.5, startZoom * (dist / startDist)));
            this.pdfViewer.zoom = Math.round(newZoom * 100) / 100;
            this._applyZoom();
        }
    };
    const onTouchEnd = () => { startDist = 0; };
    container.addEventListener('touchstart', onTouchStart, { passive: false });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd);
    this.pdfViewer._pinchHandlers = { el: container, onTouchStart, onTouchMove, onTouchEnd };
},

_removePinchZoom() {
    const h = this.pdfViewer._pinchHandlers;
    if (h) {
        h.el.removeEventListener('touchstart', h.onTouchStart);
        h.el.removeEventListener('touchmove', h.onTouchMove);
        h.el.removeEventListener('touchend', h.onTouchEnd);
        this.pdfViewer._pinchHandlers = null;
    }
},

scrollToPage(num, behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth') {
    if (this.pdfViewer.textMode) {
        if (Number.isInteger(num) && num >= 1 && num <= this.pdfState.numPages) {
            this.pdfState.pageNum = num;
            this.readPageText();
        }
        return;
    }
    const container = document.getElementById('pdf-scroll-container');
    const target = container?.querySelector(`.pdf-page-wrapper[data-page="${num}"]`);
    if (!target) return;
    clearTimeout(this.pdfViewer._scrollNavTimeout);
    const immediate = this.pdfViewer.textMode || behavior === 'instant' || Math.abs(num - this.pdfState.pageNum) > 1;
    const top = container.scrollTop + target.getBoundingClientRect().top - container.getBoundingClientRect().top;
    const limit = container.scrollHeight - container.clientHeight;
    this.pdfViewer.selectedScrollTop = Math.max(0, Math.min(limit, top));
    container.scrollTo({ top, behavior: immediate ? 'instant' : behavior });
    this.pdfViewer._scrollNavTimeout = immediate ? null : setTimeout(() => {
        this.pdfViewer._scrollNavTimeout = null;
        this._updateScrollPageNum();
        this._saveReadingPosition();
    }, 600);
    this.pdfState.pageNum = num;
    this._saveReadingPosition();
},

pdfZoomIn() {
    this.pdfViewer.zoom = Math.min(3, this.pdfViewer.zoom + 0.25);
    this._applyZoom();
},

pdfZoomOut() {
    this.pdfViewer.zoom = Math.max(0.5, this.pdfViewer.zoom - 0.25);
    this._applyZoom();
},

pdfZoomReset() {
    this.pdfViewer.zoom = 1;
    this._applyZoom();
},

_applyZoom() {
    const container = document.getElementById('pdf-scroll-container');
    if (!container) return;
    const anchor = this._readingPosition();
    const wrappers = container.querySelectorAll('.pdf-page-wrapper');
    const baseW = this.pdfViewer._basePageWidth || 800;
    const displayW = Math.round(baseW * this.pdfViewer.zoom);
    wrappers.forEach(w => {
        const canvas = w.querySelector('canvas');
        if (!canvas) return;
        const aspectRatio = parseFloat(w.dataset.aspect) || 0.75;
        const displayH = Math.round(displayW * aspectRatio);
        canvas.style.width = displayW + 'px';
        canvas.style.height = displayH + 'px';
        w.style.width = displayW + 'px';
        w.style.height = displayH + 'px';
    });
    this._restoreReadingPosition(anchor);
    this._saveReadingPosition();
    if (this._zoomRenderTimer) clearTimeout(this._zoomRenderTimer);
    this._zoomRenderTimer = setTimeout(() => {
        cancelReaderPaints();
        this.pdfViewer.renderedPages = {};
        const observer = this.pdfViewer.observer;
        if (observer) {
            observer.disconnect();
            wrappers.forEach(wrapper => observer.observe(wrapper));
        }
        this._zoomRenderTimer = null;
    }, 200);
},

    queueRenderPage(num) {
        if (this.pdfState.pageRendering) {
            this.pdfState.pageNumPending = num;
        } else {
            this.renderPage(num);
        }
    },

    prevPage() {
        if (this.pdfState.pageNum <= 1) return;
        Alpine.store('haptics')?.fire('pageFlip');
        this.pdfState.pageNum--;
        if (this.pdfViewer.mode === 'scroll') this.scrollToPage(this.pdfState.pageNum);
        else this.queueRenderPage(this.pdfState.pageNum);
    },

    nextPage() {
        if (this.pdfState.pageNum >= this.pdfState.numPages) return;
        Alpine.store('haptics')?.fire('pageFlip');
        this.pdfState.pageNum++;
        if (this.pdfViewer.mode === 'scroll') this.scrollToPage(this.pdfState.pageNum);
        else this.queueRenderPage(this.pdfState.pageNum);
    },

        

        // URL Generators - SIMPLIFIED for 'assets/ch01' structure
        getAudioUrl(chapter) {
            if(!chapter) return '';
            // R2 Structure: root/ch01_deepdive.m4a
            return `${this.cfBase}/${chapter.folder}_deepdive.m4a`;
        },
        getSlideUrl(chapter) {
            if(!chapter) return '';
            return `assets/${chapter.folder}/slides.pdf`;
        },
        getImageUrl(chapter, type) {
            if(!chapter) return '';
            return `assets/${chapter.folder}/${type}.png`;
        },

        // ── Global Viewer API ─────────────────────────────────
        async openViewer(url, title, type, options = {}) {
            if (!url) return;
            this._teardownPdf(this.viewer.url === url);
            this._removeImageViewerListeners();
            const requestId = this.viewer.requestId;
            const isPdf = type === 'pdf' || (!type && /\.pdf(\?|$)/i.test(url));
            this.viewer.title = title || '';
            this.viewer.type = isPdf ? 'pdf' : 'image';
            this.viewer.loading = true;
            this.viewer.error = false;
            this.viewer.active = true;

            if (isPdf) {
                this.viewer.url = url;
                this.pdfState.numPages = 0;
                this.pdfState.pageNum = 1;
                this.pdfState.pageRendering = false;
                this.pdfState.pageNumPending = null;
                const saved = readerSavedPosition(url);
                const summary = url === this.bookConfig.pdfPath;
                const slide = /^assets\/ch\d\d\/slides\.pdf$/.test(url);
                const preferText = options.textMode ?? saved?.textMode ?? (slide || window.matchMedia('(max-width: 767px)').matches);
                this.pdfViewer.requestedText = (summary || slide) && preferText;
                this.pdfViewer.requestedPage = options.page || 0;
                const page = options.page || saved?.page || 1;
                const position = { page, zoom:saved?.zoom || 1 };
                this.pdfViewer.zoom = position.zoom;
                // Fetch only the accessible edition when reading text. Opening
                // the original PDF is an independent, explicit choice.
                if (this.pdfViewer.requestedText) {
                    try {
                        const response = await fetch(url.replace(/\.pdf$/, '.json?v=1'));
                        if (!response.ok) throw Error('Reader text unavailable');
                        const pages = await response.json();
                        if (this.viewer.requestId !== requestId) return;
                        if (!Array.isArray(pages) || !pages.length) throw Error('Invalid reader text');
                        readerPages = pages;
                        this.pdfState.numPages = pages.length;
                        this.pdfState.pageNum = page <= pages.length ? page : 1;
                        try {
                            const style = JSON.parse(localStorage.getItem('book_reader_style'));
                            this.pdfViewer.size = Math.max(16, Math.min(26, Number(style?.size) || 18));
                            this.pdfViewer.roomy = !!style?.roomy;
                        } catch {}
                        this.pdfViewer.textMode = true;
                        this.viewer.loading = false;
                        await this.readPageText(!options.page && saved?.textMode ? saved : null);
                        return;
                    } catch {
                        if (this.viewer.requestId !== requestId) return;
                        this.viewer.error = true;
                        this.viewer.loading = false;
                        return;
                    }
                }
                try {
                    if (!window.pdfjsLib) {
                        await loadReaderScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
                    }
                    if (this.viewer.requestId !== requestId) return;
                    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                    activeReaderVip = this.isVipMode;
                    rawPdfDoc = takeReaderDeck(url, activeReaderVip);
                    if (!rawPdfDoc) {
                        pendingPdfLoad = pdfjsLib.getDocument(url);
                        const pdf = await pendingPdfLoad.promise;
                        if (this.viewer.requestId !== requestId) return;
                        pendingPdfLoad = null;
                        rawPdfDoc = pdf;
                    }
                    this.pdfState.numPages = rawPdfDoc.numPages;
                    this.viewer.loading = false;
                    await this.$nextTick();
                    if (this.viewer.requestId !== requestId) return;
                    if (this.pdfViewer.mode === 'scroll') await this.initPdfScrollViewer(!options.page && !saved?.textMode ? saved : position);
                    else this.renderPage(1);
                } catch (error) {
                    if (this.viewer.requestId !== requestId) return;
                    disposeReaderPdf(pendingPdfLoad);
                    pendingPdfLoad = null;
                    console.error('Error loading PDF:', error);
                    this.viewer.error = true;
                    this.viewer.loading = false;
                }
            } else {
                discardReaderDeck();
                this._resetImageViewer();
                this.viewer.url = '';
                await this.$nextTick();
                if (this.viewer.requestId !== requestId) return;
                this.viewer.url = url;
                this._setupImageViewerListeners();
            }
        },

        async viewPdf(chapter) {
            const finalUrl = this.getSlideUrl(chapter);
            await this.openViewer(finalUrl, `${chapter.title} - Slides`, 'pdf');
            if (this.viewer.active) Alpine.store('gamification')?.trackPdfView();
        },

        async readBookPdf(page) {
            const url = this.bookConfig?.pdfPath;
            await this.openViewer(url, 'Executive Summary', 'pdf', {page});
        },

        async viewImage(chapter, type) {
            const finalUrl = this.getImageUrl(chapter, type);
            await this.openViewer(finalUrl, `${chapter.title} - ${type.toUpperCase()}`, 'image');
        },

        // Navigation
        async openChapter(id, { restoring = false } = {}) {
    const target = this.metroMap.flatMap(part => part.chapters).find(ch => ch.id === id);
    if (!target || target.status === 'locked' || (target.vip && !this.isVipMode)) return;
    Alpine.store('haptics')?.fire('heavy');
    if (!restoring) {
        this.clearChapterReturn();
        const bookOutline = this.outlineReturn ? {...this.outlineReturn} : null;
        window.BookRoutes.destination({ ...history.state, bookChapter: id, bookOutline }, location.href);
    } else if (history.state?.bookChapter === id) {
        this.viewMode = 'academy';
        this.outlineReturn = history.state.bookOutline || null;
        window.BookRoutes.title(this);
    }
    Alpine.store('academy')?.chapterVisit(id);
    if (this.showFlashcards) this.closeFlashcards();
    document.querySelector('#chapter-detail audio')?.pause();
    Alpine.store('academy').progressWarning = '';
    this.activeChapterId = id;
    this.$nextTick(() => {
        const reader = document.getElementById('chapter-detail');
        reader?.scrollTo(0, 0);
        document.getElementById('chapter-heading')?.focus({ preventScroll: true });
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (this.player && this.player.destroy) {
        this.player.destroy();
        this.player = null;
    }

    if (this.acPlayer && this.acPlayer.destroy) {
        this.acPlayer.destroy();
        this.acPlayer = null;
    }
    if (this.acUpdateInterval) {
        clearInterval(this.acUpdateInterval);
        this.acUpdateInterval = null;
    }

    this.acPlaying = false;
    this.acCurrentTime = 0;
    this.acDuration = 0;
    this.acPlayerStatus = 'loading';

    const gen = ++this._acGeneration;

    await this._ensureYouTubeAPI();

    this.$nextTick(() => {
        if (gen !== this._acGeneration) return;
        if (!window.YT?.Player) {
            this.acPlayerStatus = 'unavailable';
            return;
        }
        const chapter = this.activeChapter; 
        if (!chapter) return;

        if (this.acPlayer && this.acPlayer.destroy) {
            this.acPlayer.destroy();
            this.acPlayer = null;
        }

        this.acPlayer = new YT.Player('academy-player', {
            videoId: chapter.youtubeId,
            playerVars: {
                autoplay: 0, controls: 0, rel: 0, 
                modestbranding: 1, playsinline: 1, enablejsapi: 1
            },
            events: {
                onReady: (event) => {
                    if (gen !== this._acGeneration) return;
                    this.acPlayerStatus = 'ready';
                    this.acDuration = event.target.getDuration();
                    event.target.setVolume(this.acVolumeBeforeMute || 50);
                    if (this.acMuted) event.target.mute();
                    else event.target.unMute();
                    this.acVolume = this.acMuted ? 0 : this.acVolumeBeforeMute;
                },
                onError: () => {
                    if (gen !== this._acGeneration) return;
                    this.acPlayerStatus = 'unavailable';
                    this.acPlaying = false;
                    clearInterval(this.acUpdateInterval);
                },
                onStateChange: (event) => {
                    if (gen !== this._acGeneration) return;
                    if (event.data === YT.PlayerState.PLAYING) {
                        if (this.viewMode !== 'academy' || !document.querySelector('#academy-player-wrapper')?.closest('details')?.open) {
                            event.target.pauseVideo();
                            return;
                        }
                        this.acDuration = event.target.getDuration();
                        document.querySelector('#chapter-detail audio')?.pause();
                        if (this.acMuted) event.target.mute();
                        this.acPlaying = true;
                        if (this.acUpdateInterval) clearInterval(this.acUpdateInterval);
                        this.acUpdateInterval = setInterval(() => {
                            if (this.acPlayer && this.acPlayer.getCurrentTime) {
                                this.acCurrentTime = this.acPlayer.getCurrentTime();
                            }
                        }, 250);
                    } else {
                        this.acPlaying = false;
                        if (this.acUpdateInterval) {
                            clearInterval(this.acUpdateInterval);
                            this.acUpdateInterval = null;
                        }
                        if (this.acPlayer && this.acPlayer.getCurrentTime) {
                            this.acCurrentTime = this.acPlayer.getCurrentTime();
                        }
                    }
                }
            }
        });
    });
},
        closeChapter() {
    Alpine.store('haptics')?.fire('dismiss');
    const chapterId = this.activeChapterId;
    this._acGeneration++;
    if (this.showFlashcards) this.closeFlashcards();
    this.clearChapterReturn();
    if (chapterId && history.state?.bookChapter === chapterId && !location.hash) history.back();
    this.activeChapterId = null;
    this.returnToOutline();
    this.$nextTick(() => {
        Alpine.store('academy')?.renderAnalyticsCharts();
        if (this.viewMode === 'academy') document.querySelector('.academy-chapter-open[data-chapter-id="' + chapterId + '"]')?.focus({ preventScroll: true });
    });
    
    if (this.acPlayer && this.acPlayer.destroy) {
        this.acPlayer.destroy();
        this.acPlayer = null;
    }
    if (this.acUpdateInterval) {
        clearInterval(this.acUpdateInterval);
        this.acUpdateInterval = null;
    }
    this.acPlaying = false;
    this.acCurrentTime = 0;
    this.acDuration = 0;
    
    document.querySelector('#chapter-detail audio')?.pause();
},

// --- ACADEMY PROGRESS ENGINE ---
        
        // Advance only the changed chapters. A stale tab must never downgrade
        // a completion that the reader earned in a different tab.
        saveAcademyProgress(changes) {
            const academy = Alpine.store('academy');
            const key = 'bilingual_academy_progress';
            const rank = ['locked', 'active', 'completed'];
            const chapters = this.metroMap.flatMap(part => part.chapters);
            const progress = {};
            try {
                const latest = JSON.parse(localStorage.getItem(key) || '{}') || {};
                for (const chapter of chapters) {
                    const id = chapter.id;
                    progress[id] = rank[Math.max(0, rank.indexOf(chapter.status), rank.indexOf(latest[id]), rank.indexOf(changes[id]))];
                }
                localStorage.setItem(key, JSON.stringify(progress));
            } catch {
                academy.progressWarning = 'Progress not saved. Free up browser storage and try again.';
                window._toast?.(academy.progressWarning, 'error');
                return false;
            }
            for (const chapter of chapters) chapter.status = progress[chapter.id];
            academy.progressWarning = '';
            return true;
        },

        // 2. Load status on startup
        loadAcademyProgress() {
            const saved = window.safeStorage.get('bilingual_academy_progress');
            if (saved) {
                try {
                    const progress = JSON.parse(saved);
                    this.metroMap.forEach(part => {
                        part.chapters.forEach(c => {
                            if (['locked', 'active', 'completed'].includes(progress[c.id])) {
                                c.status = progress[c.id];
                            }
                        });
                    });
                } catch (e) {
                    console.warn('Unable to read academy progress', e);
                }
            }
        },

        unlockEarnedVipChapter() {
            if (!this.isVipMode) return;
            const chapters = this.metroMap.flatMap(part => part.chapters);
            const next = chapters.find((chapter, index) => chapter.vip && chapter.status === 'locked' && chapters[index - 1]?.status === 'completed');
            if (next) {
                if (!this.saveAcademyProgress({ [next.id]: 'active' })) next.status = 'active';
            }
        },

        get nextVipChapter() {
            if (this.isVipMode) return null;
            const chapters = this.metroMap.flatMap(part => part.chapters);
            return chapters.find((chapter, i) => chapter.vip && chapters[i - 1]?.status === 'completed' &&
                chapter.status !== 'completed') || null;
        },

        chapterStep(chapter) {
            if (!chapter) return;
            const chapters = this.metroMap.flatMap(part => part.chapters);
            let target = chapters.find(c => c.id === chapter.id);
            while (target?.status === 'locked' && target.id !== this.nextVipChapter?.id) {
                const previous = chapters.find(c => c.id === target.id - 1);
                if (!previous || previous.status === 'completed') break;
                target = previous;
            }
            return target;
        },

        chapterStepLabel(chapter) {
            const target = this.chapterStep(chapter);
            if (!target) return '';
            if (target.id === chapter.id) {
                if (target.vip && !this.isVipMode) return 'Unlock with VIP code';
                return target.status === 'completed' ? 'Completed' : 'Open chapter';
            }
            const need = 'Complete Chapter ' + (chapter.id - 1) + ' first';
            const access = target.vip && !this.isVipMode;
            if (access) return need + ' · Unlock Chapter ' + target.id + ' with VIP';
            return need + ' · Open Chapter ' + target.id;
        },

        followChapterStep(chapter) {
            const target = this.chapterStep(chapter);
            if (!target) return;
            if (target.vip && !this.isVipMode) this.openVipTerminal('', null, target.id);
            else this.openChapter(target.id);
        },

        unlockChapter(id) {
            if (this.nextVipChapter?.id !== id) return;
            this.openVipTerminal('', null, id);
        },

        // 3. The "Complete" Action
        completeActiveChapter({ stay = false } = {}) {
            if (!this.activeChapter || this.activeChapter.status === 'completed') return;
            const currentId = this.activeChapter.id;
            
            // A. Create a flat list of all chapters to find the index easily
            const allChapters = this.metroMap.flatMap(part => part.chapters);
            const currentIndex = allChapters.findIndex(c => c.id === currentId);
            
            const changes = { [currentId]: 'completed' };
            const nextChapter = allChapters[currentIndex + 1];
            const needsVip = nextChapter?.vip && !this.isVipMode;
            if (!needsVip && nextChapter?.status === 'locked') changes[nextChapter.id] = 'active';
            if (!this.saveAcademyProgress(changes)) return;
            Alpine.store('academy')?.chapterVisit(currentId, allChapters[currentIndex + 1]?.id ?? null);
            Alpine.store('gamification')?.trackChapterComplete(currentId);
            if (Alpine.store('academy')) Alpine.store('academy').logActivity('chapter_complete');
            if (!stay) this.closeChapter();
            if (needsVip) window._toast('The next chapter requires VIP mode.', 'info');
        },
        
       // Flashcard Engine
        closeFlashcards() {
            this.flashcardRequest++;
            this._cardFetch?.abort();
            this._cardFetch = null;
            this.showFlashcards = false;
            this.flashcardChapter = null;
            this.flashcardLoading = this.cardTransitioning = false;
            this.flashcardDeck = [];
            this.cardQueue = [];
            this.cardRatings = [];
            this.cardDue = [];
            this.cardResumed = false;
            this.cardSaveWarning = '';
        },

        get cardFinished() {
            return this.cardQueue.length > 0 && this.cardRatings.length === this.cardQueue.length;
        },

        get cardsToRepeat() {
            return this.cardQueue.filter((_, pos) => this.cardRatings[pos] === 0 || this.cardRatings[pos] === 3);
        },

        get cardSkipped() {
            return this.cardRatings.filter(grade => grade === null).length;
        },

        saveCardSession() {
            this.cardSaveWarning = '';
            try {
                localStorage.setItem('academy_cards_v1_' + this.flashcardChapter, JSON.stringify({
                    size: this.flashcardDeck.length, queue: this.cardQueue, ratings: this.cardRatings
                }));
            } catch {
                this.cardSaveWarning = 'Your place could not be saved on this device.';
            }
        },

        refreshCardStats() {
            const academy = Alpine.store('academy');
            this.cardDue = academy.dueCards(this.flashcardChapter, this.flashcardDeck.length);
            this.cardMastered = academy.getRetentionStats(this.flashcardChapter, this.flashcardDeck.length).mastered;
        },

        startCardSession(queue = null) {
            this.cardQueue = queue ? [...queue] : this.flashcardDeck.map((_, i) => i);
            this.cardRatings = [];
            this.currentCardIndex = this.cardQueue[0];
            this.cardResumed = this.isFlipped = this.cardTransitioning = false;
            this.saveCardSession();
            this.focusCard();
        },

        finishCards() {
            try { localStorage.removeItem('academy_cards_v1_' + this.flashcardChapter); }
            catch { window._toast?.('Could not clear this review on your device.', 'error'); }
            this.closeFlashcards();
        },

        focusCard() {
            this.$nextTick(() => {
                if (!this.showFlashcards) return;
                const target = document.querySelector(this.cardFinished ? '#study-cards .card-review h3' : '#study-cards .study-card');
                target?.closest('.study-body')?.scrollTo(0, 0);
                target?.focus({ preventScroll: true });
            });
        },

        async launchFlashcards(chapter) {
            // The cards turn over in 3D. Without this file the words still change.
            import(new URL('js/card-turn.js?v=1', document.baseURI)).catch(() => {});
            if (!chapter || chapter.id !== this.activeChapterId) return;
            this._cardFetch?.abort();
            const controller = new AbortController();
            this._cardFetch = controller;
            const request = ++this.flashcardRequest;
            const current = () => request === this.flashcardRequest && chapter.id === this.activeChapterId && this.showFlashcards;
            this.flashcardChapter = chapter.id;
            this.flashcardError = '';
            Alpine.store('academy').gradeWarning = '';
            this.cardTransitioning = false;
            if (Alpine.store('academy')) Alpine.store('academy').logActivity('flashcard_launch');
            this.showFlashcards = true;
            this.flashcardLoading = true;
            this.flashcardDeck = [];
            this.currentCardIndex = 0;
            this.isFlipped = false;

            try {
                // FIXED: Use chapter.folder directly (e.g. 'ch01')
                const csvUrl = `assets/${chapter.folder}/flashcards.csv`;
                
                const response = await fetch(csvUrl, { signal: controller.signal });
                if (!response.ok) throw new Error("CSV not found");
                const text = (await response.text()).replace(/\r\n?/g, '\n');
                if (!current()) return;

                // 1. ROBUST CSV PARSER
                // This regex matches:
                // Group 1: Quoted string (handles escaped quotes "") OR
                // Group 2: Unquoted string (stops at comma or newline)
                const regex = /(?:^|\n)(?:"([^"]*(?:""[^"]*)*)"|([^,\n]*)),(?:"([^"]*(?:""[^"]*)*)"|([^,\n]*))/g;
                
                let match;
                const deck = [];

                while ((match = regex.exec(text)) !== null) {
                    // Column 1 (Question): Group 1 (Quoted) OR Group 2 (Unquoted)
                    let q = match[1] || match[2];
                    
                    // Column 2 (Answer): Group 3 (Quoted) OR Group 4 (Unquoted)
                    let a = match[3] || match[4];

                    // Cleanup: Remove extra whitespace and unescape double quotes ("" -> ")
                    if (q) q = q.replace(/""/g, '"').trim();
                    if (a) a = a.replace(/""/g, '"').trim();

                    if (q && a) {
                        deck.push({ q, a });
                    }
                }

                if (deck.length === 0) {
                    throw new Error("No valid flashcards found in CSV");
                }

                this.flashcardDeck = deck;
                let saved;
                try { saved = JSON.parse(localStorage.getItem('academy_cards_v1_' + chapter.id)); } catch {}
                const queue = saved?.queue, ratings = saved?.ratings;
                const resume = saved?.size === deck.length && Array.isArray(queue) && queue.length &&
                    new Set(queue).size === queue.length && queue.every(i => Number.isInteger(i) && i >= 0 && i < deck.length) &&
                    Array.isArray(ratings) && ratings.length <= queue.length &&
                    ratings.every(grade => [0, 3, 4, 5, null].includes(grade));
                this.cardQueue = resume ? queue : deck.map((_, i) => i);
                this.cardRatings = resume ? ratings : [];
                this.currentCardIndex = this.cardQueue[this.cardRatings.length] ?? this.cardQueue.at(-1);
                this.cardResumed = !!resume && ratings.length > 0;
                this.refreshCardStats();

            } catch {
                if (current()) this.flashcardError = 'Could not load this deck. Check your connection and try again.';
            } finally {
                if (current()) {
                    this.flashcardLoading = false;
                    this._cardFetch = null;
                }
            }
        },
        

        nextCard(grade = null) {
            if (this.cardTransitioning || this.cardFinished || !this.showFlashcards ||
                !this.flashcardDeck[this.currentCardIndex] || this.flashcardChapter !== this.activeChapterId) return;
            if (grade !== null && (!this.isFlipped ||
                !Alpine.store('academy').gradeFlashcard(this.flashcardChapter, this.currentCardIndex, grade))) return;
            const request = this.flashcardRequest;
            this.cardTransitioning = true;
            this.cardResumed = this.isFlipped = false;
            // Commit the cursor before any transition, including closing the dialog mid-tap.
            this.cardRatings.push(grade);
            if (!this.cardFinished) this.currentCardIndex = this.cardQueue[this.cardRatings.length];
            this.saveCardSession();
            this.refreshCardStats();
            Alpine.store('gamification')?.trackFlashcard();
            setTimeout(() => {
                if (request !== this.flashcardRequest || !this.showFlashcards) return;
                this.cardTransitioning = false;
                this.focusCard();
            }, 180);
        },

        // ------------------------------------------------------------------
        // INITIALIZATION
        // ------------------------------------------------------------------
        init() {

            // Mark ~20% of radar/forge tools as VIP-locked using a stable
            // hash on tool.id, so the locked set is "random" but consistent
            // across reloads (a different lockset every load would feel unfair).
            (() => {
                const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) { h = ((h << 5) - h) + s.charCodeAt(i); h |= 0; } return Math.abs(h); };
                ['radar', 'forge'].forEach(group => {
                    const arr = this.tools && this.tools[group];
                    if (!arr) return;
                    arr.forEach(t => { if (!t.vip && hash(t.id) % 5 === 0) t.vip = true; });
                });
            })();

            // 1. VIP ACCESS CHECK
            let storedVip = false;
            try { storedVip = localStorage.getItem('vip_granted') === '1'; } catch(e) {}
            const cardUrl = new URL(location.href);
            if (storedVip && cardUrl.searchParams.get('access') === 'vip_nfc_001') {
                // The card opens the simulations again. A reload then keeps the page that is open.
                cardUrl.searchParams.delete('access');
                if (!cardUrl.hash && !cardUrl.searchParams.has('section')) cardUrl.searchParams.set('section', 'sims');
                history.replaceState(history.state, '', cardUrl);
            }
            const params = new URLSearchParams(window.location.search);
            const amrEntry = ['office','lab','bank','guide','amr'].find(key => params.get(key) === '1');
            const previewAmr = !!amrEntry && !location.hash && params.get('welcome') !== '1'
                && !['access', 'team_code', 'challenger'].some(key => params.has(key));
            const urlCode = params.get('access');

            if (storedVip) {
                this.isVipMode = true;
                if (!window.isSeriesHome && !previewAmr && !location.hash.startsWith('#tool/')) this.showVipWelcomeBack();
                this._loadVipHistory();
            } else if (urlCode === 'vip_nfc_001') {
                this.openVipTerminal(urlCode);
            }

            this.loadAcademyProgress();
            this.unlockEarnedVipChapter();
            const savedTools = window.safeStorage.getJSON('bilingual_saved_tools', []);
            this.savedToolIds = Array.isArray(savedTools) ? savedTools.filter(id => typeof id === 'string') : [];
            const recent = window.safeStorage.getJSON('bilingual_recent_tools', []);
            this.recentToolIds = Array.isArray(recent) ? recent.filter(id => typeof id === 'string').slice(0, 24) : [];

            // 4. CURRENT-TAB → VIEW-MODE AUTO-SYNC
            // Older flow-content tools live inside the viewMode==='tools'
            // wrapper. If currentTab gets set to a tool ID while viewMode is
            // still 'ebook' or 'academy', that wrapper stays display:none and
            // the tool's content is invisible (only its top bar overlay shows).
            // Force viewMode='tools' whenever a non-dashboard tab is active.
            this.$watch('currentGroup', () => { this.toolDistrict = ''; });
            this.$watch('currentTab', (val) => {
                if (!val || val === 'dashboard') return;
                // Mount a tool on its first visit, then keep its form and results for this session.
                this.visitedTools.add(val);
                if (this.viewMode !== 'tools') this.viewMode = 'tools';
                this.$nextTick(() => this.drawToolFace());
            });
            // A simulation that starts again returns to its briefing.
            document.addEventListener('click', event => { if (event.target.closest?.('.tool-overlay, .tool-flow-frame')) this.$nextTick(() => this.drawToolFace(0)); });

        

        
            window.BookRoutes.install(this);
            this.showLanding = !previewAmr && !window.BookRoutes.valid(params.get('section')) &&
                (window.isSeriesHome || window.safeStorage.get('app_entered') !== 'true');
            if (!this.showLanding) window.safeStorage.set('app_entered', 'true');
            else if (window.isSeriesHome) history.replaceState({ ...history.state, bookHome: true }, '');
            this.$nextTick(() => {
                this._dismissPreloader();
                if (!previewAmr) return;
                // Alpine can finish before the deferred Amr modules on a cold
                // connection. Keep the deep link until its destination exists.
                const launchAmr = () => requestAnimationFrame(() => {
                    const trigger=document.querySelector('#amr-page-companion:not([hidden]) .amr-page-figure') ||
                        document.querySelector('.app-options-toggle');
                    if (amrEntry !== 'amr' && !document.querySelector('dialog[open]')) {
                        const url=new URL(location.href);
                        if (url.hash || url.searchParams.get(amrEntry)!=='1') return;
                        const destination=amrEntry==='bank'?window.AmrBank:amrEntry==='guide'?window.AmrGuide:window.AmrOffice;
                        if (!destination?.open) return;
                        destination.open(trigger,amrEntry==='lab'?'lab':undefined);
                        url.searchParams.delete(amrEntry);
                        history.replaceState(history.state,'',url);
                    } else trigger?.focus({ preventScroll: true });
                });
                if (window.AmrBridge || document.readyState==='complete') launchAmr();
                else document.addEventListener('DOMContentLoaded',launchAmr,{once:true});
            });

            this.isMobile = window.innerWidth < 768;
            window.addEventListener('resize', () => { this.isMobile = window.innerWidth < 768; });

            // Initialize Supabase Client (single source of truth: the app store)
const supabaseUrl = Alpine.store('app').supabaseUrl;
const supabaseKey = Alpine.store('app').supabaseKey;
    
if (window.supabase) {
    this.supabase = window.supabase.createClient(supabaseUrl, supabaseKey);
    this.teamManager.supabase = this.supabase;
    Alpine.store('app').supabase = this.supabase;

    // Health-check: detect paused database (free-tier pauses after 7 days of inactivity)
    const appStore = Alpine.store('app');
    appStore.dbChecking = true;
    (async () => {
        try {
            const { error, status } = await this.supabase.from('guestbook_entries').select('id', { count: 'exact', head: true });
            // A HEAD reply has no body, so only its status can say that the database is down.
            // The client stays in place, so every Retry works again once the database is back.
            if (error && (status >= 502 || window._isDbPausedError(error))) {
                appStore.dbPaused = true;
                console.warn('[Supabase] Database is paused or unreachable.');
            } else {
                appStore.dbPaused = false;
            }
        } catch (e) {
            if (e?.message?.includes('Failed to fetch') || e?.message?.includes('NetworkError')) {
                appStore.dbPaused = true;
                appStore.supabase = null;
                this.supabase = null;
                console.warn('[Supabase] Database unreachable — possibly paused.');
            }
        } finally {
            appStore.dbChecking = false;
        }
    })();

    // Keep-alive: ping DB every 4 days while users are active to prevent pause
    setInterval(async () => {
        if (!Alpine.store('app').supabase) return;
        try {
            await Alpine.store('app').supabase.from('guestbook_entries').select('id', { count: 'exact', head: true });
        } catch (_) { /* silent keep-alive */ }
    }, 4 * 24 * 60 * 60 * 1000);

    // Initialize all stores once (init() is guarded internally)
    Alpine.store('gamification')?.init();
    Alpine.store('gamification')?.pullFromSupabase();
    Alpine.store('presence')?.init();
    Alpine.store('guestbook')?.init();
    Alpine.store('visitorStats')?.init();
} else {
    console.error("Supabase library not loaded.");
    Alpine.store('gamification')?.init();
    Alpine.store('presence')?.init();
    Alpine.store('guestbook')?.init();
    Alpine.store('visitorStats')?.init();
}

if (Alpine.store('academy')) {
    Alpine.store('academy')._metroMapRef = this.metroMap;
}

                this.$nextTick(() => {
        if (this.currentTab === 'talent') this.updateTalentChart();
    });

    this.$nextTick(() => APP_ANIM.initScrollReveal());

    const isOnMainScreen = () => {
        if (this.viewMode === 'academy' && !this.activeChapterId) return true;
        if (this.viewMode === 'tools'   && this.currentTab === 'dashboard') return true;
        if (this.viewMode === 'ebook')  return true;
        return false;
    };
    const updateNavForRoute = () => {
        const onMain = isOnMainScreen();
        if (!this.showLanding && !this.vipTerminal.active) {
            const section = this.viewMode === 'tools' ? (this.currentGroup === 'academy' ? 'learning' : this.currentGroup) : this.viewMode;
            try { sessionStorage.setItem('book_position', JSON.stringify({section, chapter:this.activeChapterId})); } catch {}
        }
        if (!this.showLanding) window.BookRoutes.title(this);
        if (Alpine.store('app')) Alpine.store('app').onMainScreen = onMain;
    };
    this.$watch('viewMode',        updateNavForRoute);
    this.$watch('currentGroup',    updateNavForRoute);
    this.$watch('currentTab',      () => updateNavForRoute());
    this.$watch('activeChapterId', () => updateNavForRoute());
    // Mirror toolkit.showLanding into $store.app so floating widgets (weather chip)
    // can hide themselves during the landing/launch screen.
    this.$watch('showLanding', (val) => {
        if (Alpine.store('app')) Alpine.store('app').showLanding = val;
        if (!val) this.closeTrailer(); // Forward and tool links also leave the home page.
    });
    if (Alpine.store('app')) Alpine.store('app').showLanding = this.showLanding;
    // Apply once on init
    this.$nextTick(updateNavForRoute);

            
            
            // Some older invites appended the query after the assessment fragment.
            const legacyInvite = location.hash.startsWith('#tool/assessment?')
                ? new URLSearchParams(location.hash.split('?')[1]).get('team_code') : '';
            const teamCode = (params.get('team_code') || legacyInvite || '').trim();

            const challenger = params.get('challenger');
            if (challenger) {
                try {
                    this.challengerData = JSON.parse(atob(challenger));
                    // Open the audit as a tool link does. A section or tool in the address is where
                    // the visitor went next, and a reload stays there.
                    if (!location.hash && !params.has('section')) {
                        const auditUrl = new URL(location.href);
                        auditUrl.hash = 'tool/assessment';
                        history.replaceState(history.state, '', auditUrl);
                    }
                } catch (e) { console.error("URL Parameter Error", e); }
            }

            // Restore Data
            this.shadowAudit.init();
            try {
                const savedKey = localStorage.getItem('bilingual_api_key');
                if(savedKey) this.userApiKey = savedKey;

                const savedScores = localStorage.getItem('bilingual_scores');
                if (savedScores) {
                    const parsed = JSON.parse(savedScores);
                    this.assessmentData.forEach((section, sIdx) => {
                        section.questions.forEach((q, qIdx) => { if(parsed[sIdx] && parsed[sIdx][qIdx]) q.score = parsed[sIdx][qIdx]; });
                    });
                }
                
                const savedTeam = localStorage.getItem('bilingual_active_team');
                // An invite replaces the saved team only once joining works.
                if (savedTeam) {
                    this.teamManager.activeTeam = JSON.parse(savedTeam);
                    this.teamManager.view = 'dashboard';
                    // We use $nextTick to ensure Supabase client is ready
                    this.$nextTick(() => {
                        this.teamManager.fetchResults();
                    });
                }
            } catch(e) {}

            // Watchers
            this.$watch('assessmentData', (val) => {
                const simpleScores = val.map(s => s.questions.map(q => q.score));
                try { localStorage.setItem('bilingual_scores', JSON.stringify(simpleScores)); } catch (e) {}
            });

            this.$watch('mobileMenuOpen', (value) => {
                if (value) document.body.classList.add('mobile-menu-open');
                else document.body.classList.remove('mobile-menu-open');
            });

            this.$watch('viewMode', (val, oldVal) => {
                if (val !== 'academy' && Alpine.store('academy')) {
                    Alpine.store('academy').stopChapterClock();
                    if (this.showFlashcards) this.closeFlashcards();
                    this.acPlayer?.pauseVideo?.();
                    document.querySelector('#chapter-detail audio')?.pause();
                    Alpine.store('academy').closeQuiz();
                    if (Alpine.store('academy').notes.active) Alpine.store('academy').closeNotes();
                    Alpine.store('academy').closeAiTutor();
                }
                if (val === 'academy' && this.activeChapterId) Alpine.store('academy').startChapterClock(this.activeChapterId);
                this.$nextTick(() => {
                    if (val === 'ebook') APP_ANIM.animateBookHero();
                    else if (val === 'academy') APP_ANIM.animateMetroMap();
                    else if (val === 'tools') APP_ANIM.animateToolCards();
                    APP_ANIM.refreshScrollTrigger();
                });
            });

            this.$watch('currentGroup', () => {
                if (this.viewMode === 'tools' && this.currentTab === 'dashboard') window.BookRoutes.restore(this);
                this.$nextTick(() => {
                    if (this.viewMode === 'tools' && this.currentTab === 'dashboard') APP_ANIM.animateToolCards();
                });
            });

            window.addEventListener('pagehide', () => {
                if (this.viewer.active && this.viewer.type === 'pdf') this._saveReadingPosition();
                discardReaderDeck();
            });
            window.addEventListener('amr-sync-scope-change', discardReaderDeck);
            window.addEventListener('storage', event => {
                if (event.key === null || event.key === 'vip_granted' || event.key === 'vip_session_start') discardReaderDeck();
            });
            this.$watch('isVipMode', () => discardReaderDeck());
            this.$watch('activeChapterId', (val, oldVal) => {
                if (val !== oldVal) discardReaderDeck();
                if (val && this.viewMode === 'academy') Alpine.store('academy').startChapterClock(val);
                else Alpine.store('academy').stopChapterClock();
                if (oldVal && !val && this.viewMode === 'academy') {
                    this.$nextTick(() => APP_ANIM.animateMetroMap());
                }
            });

            // Talent chart + Presence tracking watchers
this.$watch('currentTab', (value) => {
    if (value === 'talent') {
        setTimeout(() => { this.updateTalentChart(); }, 200);
    }
    if (value === 'dashboard' && this.viewMode === 'tools') {
        this.$nextTick(() => APP_ANIM.animateToolCards());
    }
    if (value === 'library' && this.viewMode === 'tools' && !this.showLanding) {
        Alpine.store('gamification')?.trackToolUse('library', 'academy');
    }
    Alpine.store('presence').trackToolSwitch(value, Alpine.store('app').currentGroup);
    if (value !== 'dashboard') Alpine.store('visitorStats').trackToolUse(value);
    // Colleagues may have submitted since the last look.
    if (value === 'assessment') this.teamManager.fetchResults();
});

// Also watch for skill changes
this.$watch('talentSkills', () => {
    if (this.currentTab === 'talent') {
        this.updateTalentChart();
    }
}, { deep: true });

            window.addEventListener('hashchange', () => this.syncToolLocation());
            if (teamCode) {
                const inviteUrl = new URL(location.href);
                inviteUrl.hash = 'tool/assessment';
                inviteUrl.searchParams.set('team_code', teamCode);
                history.replaceState(history.state, '', inviteUrl);
                this.$nextTick(() => {
                    this.syncToolLocation();
                    if (this.currentTab === 'assessment') return this.teamManager.joinByLink(teamCode);
                });
            } else if (this.isVipMode || urlCode !== 'vip_nfc_001') { // Otherwise activateVip() goes on from the open prompt.
                if (!this.showLanding && !location.hash && !window.AmrQRScan?.read()) {
                    let saved;
                    try { saved = JSON.parse(sessionStorage.getItem('book_position')); } catch {}
                    const section=window.BookRoutes.target();
                    if (window.BookRoutes.valid(section)) saved={section,chapter:history.state?.bookChapter};
                    if (section==='sims' && !this.isVipMode) {
                        // Keep a real, accessible screen behind the access prompt.
                        window.BookRoutes.move(this,'ebook',{replace:true});
                        this.$nextTick(()=>this.openVipTerminal('',null,null,true));
                    } else if (saved?.section === 'learning') this.openLearningDirectory({restoring:true});
                    else if (['academy','radar','forge'].includes(saved?.section) || (saved?.section === 'sims' && this.isVipMode)) {
                        if (saved.section === 'academy') {
                            this.viewMode = 'academy';
                            const chapter = history.state?.bookChapter || saved.chapter;
                            if (chapter) this.$nextTick(() => this.openChapter(chapter,{restoring:true}));
                        } else {
                            this.viewMode = 'tools';
                            this.currentGroup = saved.section;
                            window.BookRoutes.restore(this);
                        }
                    }
                }
                this.$nextTick(() => this.syncToolLocation());
            }
            this.culturalMonitor.init(); 
          this.initYouTubePlayer(); 

window.addEventListener('theme-changed', () => {
    if (this.currentTab === 'talent') this.updateTalentChart();
});

        },

        
        visitedTools: new Set(),
        savedToolIds: [],
        directoryEditions: {
            radar: { name: 'The Radar', noun: 'diagnostics', intro: 'Find the weak spots in your bank’s strategy, teams, and operations.', feature: 'compdef' },
            forge: { name: 'The Forge', noun: 'builders and calculators', intro: 'Build a business case, model the economics, or turn a plan into a working document.', feature: 'mysteryshop' },
            sims: { name: 'The Simulations', noun: 'simulations', intro: 'Take a role, make a decision, and see what happens to the bank.', feature: 'omar2015' },
            academy: { name: 'Learning tools', noun: 'learning tools', intro: 'Translate unfamiliar terms, prepare a board discussion, and build your reading list.', feature: 'board' }
        },
        get directoryEdition() { return this.directoryEditions[this.currentGroup] || this.directoryEditions.radar; },
        get featuredTool() { return this.tools[this.currentGroup]?.find(tool => tool.id === this.directoryEdition.feature); },
        get showFeature() { return !!this.featuredTool && !this.toolQuery.trim() && this.toolFilter === 'all' && !this.toolDistrict; },
        get toolIndex() { return this.showFeature ? this.matchingTools.filter(tool => tool.id !== this.featuredTool.id) : this.matchingTools; },
        get resumeTool() {
            const id = this.recentToolIds[0];
            if (!id) return null;
            return Object.values(this.tools).flat().find(t => t.id === id);
        },
        resumeById(id) {
            const group = Object.keys(this.tools).find(key => this.tools[key].some(t => t.id === id));
            if (!group) return;
            if (this.showLanding) this.enterApp();
            this.navigateToSection(group === 'sims' && !this.isVipMode ? 'forge' : group);
            this.currentGroup = group;
            this.viewMode = 'tools';
            this.toolFilter = 'all';
            this.toolQuery = '';
            this.$nextTick(() => this.openDirectoryTool(this.tools[group].find(t => t.id === id)));
        },
        recentToolIds: [],
        toolQuery: '',
        toolFilter: 'all',
        toolDistrict: '',
        toolDirectoryScroll: 0,
        // Tools are listed in chapter order. This is where each chapter starts.
        districtStarts: {
            radar: { fintechimmune: 1, dataswamp: 2, 'cultural-debt': 3, psysafety: 4, govquadrant: 5, p2pready: 6, maturity: 7, 'bilingual-compass': 8, agenticready: 10, readiness: 'Toolkit' },
            forge: { mysteryshop: 1, piicarry: 2, greenlight: 3, safetyplan: 4, guardrails: 5, vsfunding: 6, goldilocks: 7, skillmatrix: 8, policyencoder: 9, threelevelai: 10 },
            sims: { omar2015: 'Prologue', fintechattack: 1, conway: 2, andoncord: 3, zombieroom: 4, auditgame: 5, hirefire: 6, bubblesim: 7, gemba: 8, meridianday1: 9, future: 10 }
        },
        get toolDistricts() {
            const starts = this.districtStarts[this.currentGroup], districts = [];
            if (!starts || (this.currentGroup === 'sims' && !this.isVipMode)) return districts;
            const titles = new Map(this.metroMap.flatMap(part => part.chapters).map(ch => [String(ch.id), ch.title]));
            for (const tool of this.tools[this.currentGroup]) {
                if (starts[tool.id]) {
                    const key = String(starts[tool.id]);
                    districts.push({ key, name: Number(key) ? 'Chapter ' + key : key, title: titles.get(key) || '', tools: [] });
                }
                districts.at(-1)?.tools.push(tool);
            }
            return districts;
        },
        get currentDistrict() { return this.toolDistricts.find(district => district.key === this.toolDistrict); },
        // The open tool starts with its chapter's scene and its own coin.
        drawToolFace(tries = 12) {
            const tool = this.currentTool;
            if (this.viewMode !== 'tools' || this.showLanding || !tool) return;
            const district = this.toolDistricts.find(item => item.tools.includes(tool));
            if (!window.ToolFace.show(tool, district) && tries) requestAnimationFrame(() => this.drawToolFace(tries - 1));
        },
        // Course progress as Meridian Trust going up, one column for each finished chapter.
        drawCourseBank(host) {
            const academy = Alpine.store('academy');
            const done = academy._allChapters().filter(chapter => chapter.status === 'completed').map(chapter => Number(chapter.id));
            const next = Number(academy.recommended(this.isVipMode)[0]?.id ?? this.nextVipChapter?.id);
            if (this.viewMode !== 'academy' || this.showLanding) return;
            import(new URL('js/course-bank.js?v=2', document.baseURI)).then(({ draw }) => draw(host, { done, next })).catch(() => { host.hidden = true; });
        },
        // Activity as a town with a plot for each day, above the same days as a grid.
        drawActivityCity(host) {
            const academy = Alpine.store('academy');
            if (!academy.heatmapOpen || this.viewMode !== 'academy') return;
            const days = { weeks: academy.getHeatmapData(), chosen: academy.activityDay, today: academy.todayKey(), say: count => academy.actionLabel(count), choose: day => academy.selectActivityDay(day) };
            import(new URL('js/activity-city.js?v=2', document.baseURI)).then(({ draw }) => draw(host, days)).catch(() => { host.hidden = true; });
        },
        // Some tools show their result as a live model as well (js/tool-results.js).
        drawToolModel(host, name, result) {
            if (!result) return;
            const text = JSON.stringify(result), plain = JSON.parse(text);
            if (host.dataset.shown === text) return;
            if (name === 'meeting') host.dataset.shown = text; // This one is asked again every second.
            import(new URL('js/tool-results.js?v=2', document.baseURI)).then(({ draw }) => draw(host, name, plain)).catch(() => { host.hidden = true; });
        },
        // The quiz result as a bridge with a span for each question. A span opens its answer below.
        drawQuizBridge(host) {
            const { score, passed, answers } = Alpine.store('academy').quiz;
            if (score === null) return;
            const review = index => {
                const answer = host.closest('.study-body').querySelectorAll('.study-review')[index];
                if (answer) { answer.open = true; answer.querySelector('summary').focus(); answer.scrollIntoView({ block: 'nearest' }); }
            };
            const result = { passed: !!passed, answers: answers.map(answer => !!answer.isCorrect), review };
            import(new URL('js/quiz-bridge.js?v=2', document.baseURI)).then(({ draw }) => draw(host, result)).catch(() => { host.hidden = true; });
        },
        // The knowledge map as islands and bridges, above the same links as a list.
        drawIdeaMap(host) {
            const academy = Alpine.store('academy');
            if (!academy.knowledgeGraphOpen || this.viewMode !== 'academy') return;
            const chapters = this.metroMap.flatMap(part => part.chapters);
            const map = { links: academy.graphEdges.map(link => ({ ...link })), open: id => this.followChapterStep(chapters.find(chapter => chapter.id === id)),
                chapters: chapters.map(({ id, title, status }) => ({ id, title, name: title.split(' – ')[0], done: status === 'completed' })) };
            import(new URL('js/idea-map.js?v=2', document.baseURI)).then(({ draw }) => draw(host, map)).catch(() => { host.hidden = true; });
        },
        // The list as a city: a block for each chapter and a building for each tool.
        drawToolCity(host) {
            if (this.viewMode !== 'tools' || this.currentTab !== 'dashboard' || this.showLanding) return;
            const city = { group: this.currentGroup, districts: this.toolDistricts, district: this.toolDistrict, shown: this.matchingTools.map(tool => tool.id),
                searching: !!this.toolQuery.trim() || this.toolFilter !== 'all', opened: [...this.recentToolIds],
                choose: key => { this.toolDistrict = this.toolDistrict === key ? '' : key; }, open: id => this.openDirectoryTool(this.tools[this.currentGroup].find(tool => tool.id === id)) };
            import(new URL('js/tool-city.js?v=2', document.baseURI)).then(({ draw }) => draw(host, city)).catch(() => { host.hidden = true; });
        },
        toolRouteId: null,

        get matchingTools() {
            const tools = this.tools?.[this.currentGroup] || [];
            if (this.currentGroup === 'sims' && !this.isVipMode) return [];
            let matches = tools;
            if (this.toolFilter === 'recent') {
                matches = this.recentToolIds.map(id => tools.find(tool => tool.id === id)).filter(Boolean);
            } else if (this.toolFilter === 'saved') {
                matches = tools.filter(tool => this.savedToolIds.includes(tool.id));
            } else if (this.toolFilter === 'free') {
                matches = tools.filter(tool => !tool.vip);
            }
            if (this.currentDistrict) matches = matches.filter(tool => this.currentDistrict.tools.includes(tool));
            const group = this.currentGroup === 'academy' ? 'Learning tools' : this.currentGroup;
            return this.toolQuery.trim() ? window.ToolSearch.filter(matches, group, this.toolQuery) : matches;
        },

        get currentTool() {
            return this.tools[this.currentGroup]?.find(tool => tool.id === this.currentTab);
        },

        toggleSavedTool() {
            if (!this.currentTool) return;
            const id = this.currentTab;
            const stored = window.safeStorage.getJSON('bilingual_saved_tools', this.savedToolIds);
            const ids = Array.isArray(stored) ? stored : this.savedToolIds;
            const next = this.savedToolIds.includes(id) ? ids.filter(key => key !== id) : [...new Set([...ids, id])];
            if (window.safeStorage.setJSON('bilingual_saved_tools', next)) {
                this.savedToolIds = next;
                Alpine.store('haptics')?.fire('tap');
            } else {
                _toast('This browser could not save the tool.', 'warning');
            }
        },

        openDirectoryTool(tool) {
            const fromChapter = this.viewMode === 'academy' && Boolean(this.activeChapterId);
            if (!fromChapter && !this.isVipMode && (tool.vip || this.currentGroup === 'sims')) {
                Alpine.store('haptics')?.fire('error');
                this.openVipTerminal('', tool.id);
                return;
            }
            this.toolDirectoryScroll = document.getElementById('app-content').scrollTop;
            const url = new URL(location.href);
            url.hash = 'tool/' + tool.id;
            const state = { ...history.state, bookToolFromDirectory: true };
            if (fromChapter) {
                const chapterId = this.activeChapterId;
                const scroll = document.getElementById('chapter-detail')?.scrollTop || 0;
                history.replaceState({ ...history.state, bookPracticeReturn: { chapterId, toolId: tool.id, scroll } }, '');
                state.bookPracticeChapter = chapterId;
                this.acPlayer?.pauseVideo?.();
                document.querySelector('#chapter-detail audio')?.pause();
            }
            delete state.bookPracticeReturn;
            window.BookRoutes.destination(state,url);
            Alpine.store('haptics')?.fire('nav');
            this.syncToolLocation();
        },

        syncToolLocation() {
            const prefix = '#tool/';
            const id = location.hash.startsWith(prefix) ? location.hash.slice(prefix.length) : '';
            const group = id && Object.keys(this.tools).find(name => this.tools[name].some(tool => tool.id === id));
            if (!group) {
                if (location.hash.startsWith(prefix)) {
                    this.clearToolLocation();
                    this.showLanding = false;
                    this.viewMode = 'tools';
                    this.toolQuery = '';
                    window.BookRoutes.move(this, window.BookRoutes.current(this), { replace: true });
                    this.showToolDirectory();
                    window._toast?.('This tool link is unavailable. Search for a tool by name.', 'warn');
                    return;
                }
                const origin = !location.hash && history.state?.bookPracticeReturn;
                const chapter = origin && this.metroMap.flatMap(part => part.chapters).find(ch => ch.id === origin.chapterId);
                if (chapter && chapter.status !== 'locked' && (!chapter.vip || this.isVipMode)) {
                    if (this.vipTerminal.active && this.requestedVipTool) this.dismissVipPrompt();
                    if (this.toolRouteId) Alpine.store('gamification')?.endToolSession?.(this.toolRouteId);
                    this.toolRouteId = null;
                    this.toolChapterId = null;
                    this.currentTab = 'dashboard';
                    this.viewMode = 'academy';
                    this.showLanding = false;
                    if (this.activeChapterId !== chapter.id) this.openChapter(chapter.id, { restoring: true });
                    this.$nextTick(() => requestAnimationFrame(() => {
                        if (this.viewMode !== 'academy' || this.activeChapterId !== chapter.id) return;
                        document.getElementById('chapter-detail')?.scrollTo(0, origin.scroll);
                        document.querySelector('.chapter-exercise[data-exercise="' + CSS.escape(origin.toolId) + '"]')?.focus({ preventScroll: true });
                    }));
                } else if (this.toolRouteId) this.showToolDirectory();
                return;
            }
            if (this.toolRouteId === id && this.currentTab === id) return;
            const tool = this.tools[group].find(item => item.id === id);
            const chapterId = history.state?.bookPracticeChapter;
            if (chapterId && !this.isVipMode && (tool.vip || group === 'sims')) {
                const chapter = this.metroMap.flatMap(part => part.chapters).find(ch => ch.id === chapterId);
                if (chapter && !chapter.vip && chapter.status !== 'locked') {
                    this.showLanding = false;
                    this.viewMode = 'academy';
                    this.currentGroup = group;
                    if (this.activeChapterId !== chapterId) this.openChapter(chapterId, { restoring: true });
                    this.openVipTerminal('', id);
                    return;
                }
            }
            this.viewMode = 'tools';
            this.currentGroup = group;
            if (this.showLanding) {
                this.showLanding = false;
                window.safeStorage.set('app_entered', 'true');
            }
            if (!this.isVipMode && (tool.vip || group === 'sims')) {
                this.clearToolLocation();
                this.currentTab = 'dashboard';
                if (group==='sims') this.viewMode='ebook';
                window.BookRoutes.move(this,group==='sims'?'ebook':group,{replace:true});
                this.$nextTick(() => this.openVipTerminal('', id));
                return;
            }
            this.toolChapterId = history.state?.bookPracticeChapter || null;
            this.toolRouteId = id;
            this.currentTab = id;
            const recent = window.safeStorage.getJSON('bilingual_recent_tools', this.recentToolIds);
            const ids = Array.isArray(recent) ? recent : this.recentToolIds;
            this.recentToolIds = [id, ...ids.filter(key => typeof key === 'string' && key !== id)].slice(0, 24);
            window.safeStorage.setJSON('bilingual_recent_tools', this.recentToolIds);
            const focusAtNavigation = document.activeElement;
            const focusTitle = (framesLeft) => {
                if (this.currentTab !== id) return;
                const title = document.getElementById('active-tool-name');
                if (!title?.getClientRects().length) {
                    if (framesLeft > 0) requestAnimationFrame(() => focusTitle(framesLeft - 1));
                    return;
                }
                const panel = document.querySelector('[x-show="currentTab === \'' + CSS.escape(id) + '\'"]');
                // A reader can tap a field before the heading and overlay finish laying out.
                const focused = document.activeElement;
                if (focused && focused !== document.body &&
                    (panel?.contains(focused) || (focused !== focusAtNavigation && focused.getClientRects().length))) return;
                const scroller = panel?.closest('.tool-overlay,.tool-flow-frame') || document.querySelector('.tool-flow-frame');
                scroller?.scrollTo(0, 0);
                title.focus({ preventScroll: true });
            };
            this.$nextTick(() => requestAnimationFrame(() => focusTitle(4)));
        },

        clearToolLocation() {
            if (location.hash.startsWith('#tool/')) {
                const url = new URL(location.href);
                if (url.hash === '#tool/assessment') url.searchParams.delete('team_code');
                url.hash = '';
                const state = { ...history.state };
                delete state.bookToolFromDirectory;
                delete state.bookPracticeChapter;
                history.replaceState(state, '', url);
            }
            this.toolRouteId = null;
            this.toolChapterId = null;
        },

        returnToDirectory() {
            Alpine.store('haptics')?.fire('nav');
            if (this.toolRouteId && history.state?.bookToolFromDirectory) {
                history.back();
                return;
            }
            this.clearToolLocation();
            // The address opened the tool itself. Name the directory, so a reload stays here.
            window.BookRoutes.move(this, window.BookRoutes.current(this), { replace: true });
            this.showToolDirectory();
        },

        showToolDirectory() {
            const id = this.currentTab;
            if (id !== 'dashboard') Alpine.store('gamification')?.endToolSession?.(id);
            this.toolRouteId = null;
            this.currentTab = 'dashboard';
            // The directory's x-show reflows on the frame after Alpine's DOM flush.
            this.$nextTick(() => requestAnimationFrame(() => {
                if (this.currentTab !== 'dashboard') return;
                document.getElementById('app-content').scrollTop = this.toolDirectoryScroll;
                const card = document.querySelector('.directory-card[data-tool-id="' + CSS.escape(id) + '"]');
                const target = card || (this.showFeature && this.featuredTool?.id === id && document.querySelector('.collection-feature')) || document.getElementById('tool-search');
                target?.focus({ preventScroll: true });
                if (target && !this.toolDirectoryScroll) target.scrollIntoView({ block: 'nearest' });
            }));
        },

        openLearningDirectory(options={}) {
            window.BookRoutes.move(this,'learning',options);
            this.toolDirectoryScroll = 0;
            this.toolQuery = '';
            this.toolFilter = 'all';
            this.currentTab = 'dashboard';
            this.currentGroup = 'academy';
            this.viewMode = 'tools';
            if (options.restoring) window.BookRoutes.restore(this);
            this.$nextTick(() => requestAnimationFrame(() => {
                document.getElementById('app-content').scrollTop = 0;
                document.getElementById('directory-heading')?.focus({ preventScroll: true });
            }));
        },

        navigateToSection(section,options={}) {
            if (section === 'sims' && !this.isVipMode) {
                Alpine.store('haptics')?.fire('press');
                this.openVipTerminal('', null, null, true);
                return;
            }
            // Amr's office can lead here from the home page.
            if (this.showLanding && !options.restoring) {
                this.enterApp();
                options = { ...options, replace: true };
            }
            Alpine.store('haptics')?.fire('nav');
            this.outlineReturn = null;
            if (this.vipTerminal.active) this.dismissVipPrompt();
            if (this.currentTab !== 'dashboard') Alpine.store('gamification')?.endToolSession(this.currentTab);
            this.clearToolLocation();
            this.clearChapterReturn();
            window.BookRoutes.move(this,section,options);
            if (history.state?.bookChapter) {
                const next = { ...history.state };
                delete next.bookChapter;
                history.replaceState(next, '');
            }
            if (this.activeChapterId) this.closeChapter();
            this.currentTab = 'dashboard';
            if (section === 'academy' || section === 'ebook') {
                this.viewMode = section;
            } else {
                this.currentGroup = section;
                this.viewMode = 'tools';
            }
            if (this.viewMode==='tools') window.BookRoutes.restore(this);
            window.BookRoutes.focus(this);
        },

        _ytApiPromise: null,
_ensureYouTubeAPI() {
    if (this._ytApiPromise) return this._ytApiPromise;
    if (window.YT && window.YT.Player) {
        this._ytApiPromise = Promise.resolve();
        return this._ytApiPromise;
    }
    this._ytApiPromise = new Promise((resolve, reject) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            if (prev) prev();
            resolve();
        };
        if (!document.getElementById('yt-api-script')) {
            const tag = document.createElement('script');
            tag.src = 'https://www.youtube.com/iframe_api';
            tag.id = 'yt-api-script';
            tag.onerror = () => reject(new Error('YouTube API failed to load'));
            const first = document.getElementsByTagName('script')[0];
            first.parentNode.insertBefore(tag, first);
        }
        setTimeout(() => reject(new Error('YouTube API load timeout')), 15000);
    }).catch(err => {
        console.warn('[YT]', err.message);
        // Ask YouTube again when the next video is opened.
        this._ytApiPromise = null;
        document.getElementById('yt-api-script')?.remove();
    });
    return this._ytApiPromise;
},

trailerOpen: false,
toggleIntroduction() {
    this.trailerOpen = !this.trailerOpen;
    if (!this.trailerOpen) {
        this.player?.pauseVideo?.();
        return;
    }
    this.$nextTick(() => {
        this.$refs.trailer.focus({ preventScroll: true });
        this.$refs.trailer.scrollIntoView({ block: 'center' });
    });
    if (this._landingPlayerReady) this.player.playVideo();
    else this._initLandingPlayer();
},
_landingPlayerReady: false,
_landingPlayerLoading: false,
async _initLandingPlayer() {
    if (this.player || this._landingPlayerLoading) return;
    this._landingPlayerLoading = true;

    await this._ensureYouTubeAPI();
    this._landingPlayerLoading = false;
    if (!window.YT?.Player || !this.showLanding || !this.trailerOpen || !document.getElementById('youtube-player')) return;

    this.player = new YT.Player('youtube-player', {
        videoId: '8GvrODrkQ7M',
        playerVars: {
            autoplay: 1, controls: 0, rel: 0,
            modestbranding: 1, loop: 0, playlist: '8GvrODrkQ7M',
            playsinline: 1, enablejsapi: 1
        },
        events: {
            onReady: (event) => {
                this._landingPlayerReady = true;
                if (!this.trailerOpen) event.target.pauseVideo();
                this.videoDuration = event.target.getDuration();
                this.videoVolume = 50;
                event.target.setVolume(50);
                this.initFullscreenListeners();
            },
            onStateChange: (event) => {
                if (event.data === YT.PlayerState.PLAYING) {
                    this.videoPlaying = true;
                    if (this.updateTimeInterval) clearInterval(this.updateTimeInterval);
                    this.updateTimeInterval = setInterval(() => {
                        if (this.player && this.player.getCurrentTime) {
                            this.videoCurrentTime = this.player.getCurrentTime();
                            if (!this.videoDuration && this.player.getDuration) {
                                this.videoDuration = this.player.getDuration();
                            }
                        }
                    }, 250);
                } else if (event.data === YT.PlayerState.PAUSED ||
                           event.data === YT.PlayerState.BUFFERING ||
                           event.data === YT.PlayerState.ENDED) {
                    this.videoPlaying = false;
                    if (this.updateTimeInterval) {
                        clearInterval(this.updateTimeInterval);
                        this.updateTimeInterval = null;
                    }
                    if (this.player && this.player.getCurrentTime) {
                        this.videoCurrentTime = this.player.getCurrentTime();
                    }
                }
            }
        }
    });
},

initYouTubePlayer() {
    this.initFullscreenListeners();
},


        // ------------------------------------------------------------------
        // STATE VARIABLES
        // ------------------------------------------------------------------

            // --- LANDING PAGE STATE ---
        showLanding: true,
        videoPlaying: false,
        videoMuted: false,
        player: null, 
        videoCurrentTime: 0,
        videoDuration: 0,
        videoVolume: 50,
        volumeBeforeMute: 50,
        updateTimeInterval: null,
        isFullscreen: false,
        fullscreenElement: null,

        // --- ACADEMY PLAYER STATE ---
        acPlayer: null,
        acPlayerStatus: 'loading',
        acPlaying: false,
        acMuted: false,
        acCurrentTime: 0,
        acDuration: 0,
        acVolume: 50,
        acVolumeBeforeMute: 50,
        acUpdateInterval: null,
        acControlsVisible: false,
        acControlsTimer: null,
        _acGeneration: 0,






        currentTab: 'dashboard',
        supabase: null,
        selectedIndustry: "",
        selectedTitle: "",
       percentileResult: null,
       benchmarkLoading: false,
        totalBenchmarks: 0,
        mobileMenuOpen: false,
        isMobile: false,
        isVipMode: false,
        vipTerminal: {
            active: false,
            phase: 'prompt',
            code: '',
            result: '',
            _submitting: false,
        },
        vipTapCount: 0,
        vipTapTimer: null,
        vipJson: '{\n  "product_id": "DP-PAY-001",\n  "domain": "Payments_Processing",\n  "owner": "Sarah_Connor@meridian.com",\n  "slo": { "freshness": "200ms", "accuracy": "99.999%" }\n}',
        vipPrompt: 'Act as a CDO presenting to a skeptical Board. \nWe need $5M for Cloud Migration. Draft a 2-minute response using the "House Analogy". Focus on Risk, not just Speed.',
        vipExecBrief: '# EXECUTIVE BRIEF TEMPLATE\n\n## TL;DR\n<1-sentence outcome>\n\n## KEY METRICS\n- Revenue Impact: $X.XM\n- Timeline: X weeks\n- Risk Score: X/10\n\n## 3 RECOMMENDATIONS\n1. [IMMEDIATE] ...\n2. [30-DAY] ...\n3. [90-DAY] ...\n\n## WHAT WE NEED FROM YOU\n- Decision by: <date>\n- Budget: $X\n- Executive sponsor: <name>',
        vipCrisisPlaybook: '# CRISIS PLAYBOOK (Regulated Industries)\n\n## STEP 1: DECLARE (0-15 min)\n- Assemble incident commander + comms + legal\n- Classify severity (SEV-1/2/3)\n- Start incident channel + clock\n\n## STEP 2: CONTAIN (15-60 min)\n- Isolate affected systems\n- Preserve forensic evidence\n- Notify regulator if threshold met (check DORA/GDPR)\n\n## STEP 3: COMMUNICATE (1-4 hr)\n- Internal: All-hands stand-up\n- External: Customer transparency statement\n- Regulator: Formal notification within SLA\n\n## STEP 4: RECOVER (4-48 hr)\n- Root cause analysis\n- Rollback vs roll-forward decision\n- Post-incident review scheduled\n\n## STEP 5: LEARN (1-2 wk)\n- Blameless postmortem\n- Systemic fixes documented\n- Playbook updated',
        vipConsole: {
            command: '',
            history: [],  // [{type: 'input'|'output', text, ts}]
            showTerminal: true
        },

        
        searchQuery: '',
        glossarySearch: '',
        assessmentSubmitted: false,
        challengerData: null,
        copyBtnText: "Copy Challenge Link",
        activeRepair: null,

        translatorView: 'dict',

        
        matrixCoords: { x: 50, y: 50 },
        compassCoords: { x: 50, y: 50 },
        canvasData: { name: '', owner: '', jobs: '', slo1: '' },
talentSkills: [ 
    { label: "Tech Fluency", val: 3, icon: "fa-solid fa-code" }, 
    { label: "Business Acumen", val: 3, icon: "fa-solid fa-sack-dollar" }, // Renamed from Financial IQ
    { label: "Data Literacy", val: 2, icon: "fa-solid fa-table" }, // Renamed from Data Culture
    { label: "Empathy / EQ", val: 4, icon: "fa-solid fa-heart" }, // Renamed from Political EQ
    { label: "Change Tolerance", val: 3, icon: "fa-solid fa-wind" } // Renamed from Risk Appetite
],
        
        talentChartInstance: null,
        gapChartInstance: null,

// ------------------------------------------------------------------
        // CASE STUDY SIMULATOR (Updated with AI Prompt)
        // ------------------------------------------------------------------
        caseStudy: {
            active: false,
            step: 0,
            gameOver: false,
            finalMessage: "",
            metrics: { politicalCapital: 50, velocity: 20, risk: 50 },
            history: [],
            scenarios: [
                {
                    id: 0,
                    title: "The $30M Zombie",
                    context: "You are Sarah, the new CDO. 'Project Olympus' is 18 months late, $30M over budget, and has delivered zero value. The CFO wants to save it.",
                    question: "What is your first move?",
                    choices: [
                        {
                            text: "Try to fix it. Hire consultants to audit the code.",
                            outcome: "failure",
                            feedback: "Sunk Cost Fallacy. You wasted another $5M. The Board lost faith.",
                            impact: { politicalCapital: -20, velocity: -5, risk: +10 }
                        },
                        {
                            text: "Kill it immediately. Reallocate budget to a pilot.",
                            outcome: "success",
                            feedback: "Bilingual Move. You stopped the bleeding and freed up resources.",
                            impact: { politicalCapital: -10, velocity: +20, risk: -10 }
                        }
                    ]
                },
                {
                    id: 1,
                    title: "The Risk Wall",
                    context: "Your 'Instant Loan' pilot is ready. The CRO blocks it: 'I don't trust code. I need a human analyst to sign off every loan.'",
                    question: "How do you respond?",
                    choices: [
                        {
                            text: "Escalate to the CEO. Complaining about the CRO.",
                            outcome: "failure",
                            feedback: "Political Trap. You made an enemy of Risk. They will block everything.",
                            impact: { politicalCapital: -30, velocity: 0, risk: 0 }
                        },
                        {
                            text: "The 'Red Screen' Demo. Show automated policy checks.",
                            outcome: "success",
                            feedback: "Bilingual Move. You proved the code is stricter than a human.",
                            impact: { politicalCapital: +20, velocity: +30, risk: -20 }
                        }
                    ]
                },
                {
                    id: 2,
                    title: "The Demo Day",
                    context: "90 Days are up. The app works. The Board expects a status report explaining delays.",
                    question: "How do you present?",
                    choices: [
                        {
                            text: "A 20-slide Strategy Deck on the 'Roadmap'.",
                            outcome: "neutral",
                            feedback: "Innovation Theater. They don't believe you. Just another PowerPoint.",
                            impact: { politicalCapital: 0, velocity: 0, risk: 0 }
                        },
                        {
                            text: "Live Demo. Ask the Chairman to apply right now.",
                            outcome: "success",
                            feedback: "Moment of Truth. The loan approves in 3 minutes. Culture shifts.",
                            impact: { politicalCapital: +50, velocity: +20, risk: 0 }
                        }
                    ]
                }
            ],
            start() {
                this.active = true;
                this.step = 0;
                this.gameOver = false;
                this.metrics = { politicalCapital: 50, velocity: 20, risk: 50 };
                this.history = [];
            },
            makeChoice(choiceIndex) {
                const currentScenario = this.scenarios[this.step];
                const choice = currentScenario.choices[choiceIndex];
                
                this.metrics.politicalCapital += choice.impact.politicalCapital;
                this.metrics.velocity += choice.impact.velocity;
                this.metrics.risk += choice.impact.risk;
                
                this.history.push({
                    step: this.step + 1,
                    scenario: currentScenario.title,
                    decision: choice.text,
                    result: choice.outcome
                });

                if (this.metrics.politicalCapital <= 0) {
                    this.endGame("Fired. You lost the support of the Board.");
                    return;
                }
                if (this.step < this.scenarios.length - 1) {
                    this.step++;
                } else {
                    this.endGame("Victory! You have navigated the Clay Layer.");
                }
            },
            endGame(message) {
                this.gameOver = true;
                this.finalMessage = message;
            },

            // --- NEW: SIMULATOR AI PROMPT ---
            generateSimulatorPrompt() {
                const m = this.metrics;
                // Format the history for the AI
                const decisionLog = this.history.map(h => 
                    `turn ${h.step}: On "${h.scenario}", I chose to "${h.decision}". Result: ${h.result.toUpperCase()}.`
                ).join("\n");

                let profile = "";
                if(m.politicalCapital > 80) profile = "Master Politician (High Trust)";
                else if (m.politicalCapital < 20) profile = "Dead Man Walking (Zero Trust)";
                else profile = "Average Operator";

                return `ACT AS: The Chairman of the Board conducting a Performance Review.

## SIMULATION DATA (THE MERIDIAN PROTOCOL)
I have just completed a 90-day turnaround simulation as the new CDO.
- **FINAL OUTCOME:** ${this.finalMessage}
- **Political Capital:** ${m.politicalCapital}% (${profile})
- **Velocity Score:** ${m.velocity}
- **Risk Exposure:** ${m.risk}%

## MY DECISION LOG
${decisionLog}

## YOUR ASSESSMENT
1. **The Verdict:** Analyze my decision-making style based on the logs. Am I too reckless? Too cautious? Or truly Bilingual?
2. **The Blind Spot:** Identify one critical mistake I made (or a risk I ignored) based on the logs.
3. **The Coaching:** Give me one mental model to improve my executive decision-making.

TONE: Senior, direct, mentorship-focused.`;
            }
        },
        
        // ------------------------------------------------------------------
        // NEGOTIATION DOJO (Deterministic Logic + AI Debrief)
        // ------------------------------------------------------------------
        negotiationDojo: {
            active: false,
            gameOver: false,
            result: null, // 'win' or 'lose'
            finalMessage: '',

            // The State Machine
            currentScenario: null,
            currentNode: 'start',
            metrics: { trust: 50, leverage: 50, patience: 3 }, // The "Math"
            history: [], // Tracks user choices for the prompt

            // THE DATA (Branching Logic)
            scenarios: [
                {
                    id: 'cloud',
                    title: 'The Cloud Skeptic',
                    opponent: 'CFO Marcus Steel',
                    role: 'Chief Digital Officer',
                    intro: 'You need $10M for Cloud Migration. The CFO hates OpEx spikes.',
                    nodes: {
                        'start': {
                            text: "I see a $10M request for AWS. Our data centers are paid for. Why should I rent computers when I own them?",
                            options: [
                                { text: "It provides elasticity and microservices scalability.", impact: { trust: -10, leverage: 0, patience: -1 }, next: 'tech_trap', analysis: "Used Jargon. CFO tuned out." },
                                { text: "It shifts us from CapEx to OpEx, aligning cost with revenue.", impact: { trust: +20, leverage: +10, patience: 0 }, next: 'financial_hook', analysis: "Spoke CFO language (CapEx/OpEx)." }
                            ]
                        },
                        'tech_trap': {
                            text: "I don't care about 'elasticity'. I care about the P&L. You have 2 minutes before I reject this.",
                            options: [
                                { text: "If we don't migrate, we risk a security breach costing $50M.", impact: { trust: -10, leverage: +20, patience: -1 }, next: 'fear_tactic', analysis: "Fear mongering. Risky but high leverage." },
                                { text: "My apologies. Let me show you the ROI model. We break even in 18 months.", impact: { trust: +10, leverage: +5, patience: +1 }, next: 'financial_hook', analysis: "Pivot to logic. Good recovery." }
                            ]
                        },
                        'financial_hook': {
                            text: "18 months is too long. The Board wants efficiency now. Can you do it for $5M?",
                            options: [
                                { text: "Impossible. We need the full amount.", impact: { trust: 0, leverage: -10, patience: -1 }, next: 'standoff', analysis: "Stubbornness without data reduced leverage." },
                                { text: "We can do a $5M 'Lighthouse' pilot, but it delays full savings by a year.", impact: { trust: +20, leverage: +20, patience: 0 }, next: 'win', analysis: "The 'Anchor' Trade-off. Perfect Bilingual move." }
                            ]
                        },
                        'fear_tactic': {
                            text: "Are you threatening the bank? That sounds like a failure of your current leadership.",
                            options: [
                                { text: "It's not a threat, it's market reality.", impact: { trust: -20, leverage: 0, patience: -1 }, next: 'lose', analysis: "Argumentative. Lost the room." },
                                { text: "It's a quantified risk. I'm asking for insurance.", impact: { trust: +10, leverage: +10, patience: 0 }, next: 'financial_hook', analysis: "Re-framed risk as insurance." }
                            ]
                        },
                        'standoff': {
                            text: "Then we are at an impasse. I'm cutting the budget to $2M. Take it or leave it.",
                            options: [
                                { text: "I resign.", impact: { trust: 0, leverage: 0, patience: 0 }, next: 'lose', analysis: "Emotional quit." },
                                { text: "I'll take the $2M for the Mobile App only. But you own the legacy risk.", impact: { trust: +10, leverage: +10, patience: 0 }, next: 'win', analysis: "Calculated compromise." }
                            ]
                        }
                    }
                }
            ],

            start(index) {
                this.active = true;
                this.gameOver = false;
                this.currentScenario = this.scenarios[index];
                this.currentNode = 'start';
                this.metrics = { trust: 50, leverage: 50, patience: 3 };
                this.history = [];
            },

            choose(option) {
                // 1. Math Logic
                this.metrics.trust += option.impact.trust;
                this.metrics.leverage += option.impact.leverage;
                this.metrics.patience += option.impact.patience;

                // 2. Log History
                this.history.push({
                    stage: this.currentNode,
                    choice: option.text,
                    reasoning: option.analysis,
                    impact: option.impact
                });

                // 3. Win/Lose Condition Checks
                if (this.metrics.patience <= 0 || this.metrics.trust <= 0) {
                    this.finishGame('lose', "Negotiation Failed. You lost the room.");
                    return;
                }
                
                if (option.next === 'win') {
                    this.finishGame('win', "Deal Closed. You secured the budget.");
                    return;
                }
                
                if (option.next === 'lose') {
                    this.finishGame('lose', "Proposal Rejected.");
                    return;
                }

                // 4. Advance
                this.currentNode = option.next;
            },

            finishGame(result, msg) {
                this.gameOver = true;
                this.result = result;
                this.finalMessage = msg;
            },

            restart() {
                this.active = false;
                this.gameOver = false;
                this.result = null;
                this.finalMessage = '';
                this.currentScenario = null;
                this.currentNode = 'start';
                this.metrics = { trust: 50, leverage: 50, patience: 3 };
                this.history = [];
            },

            // --- NEW: ADVANCED PROMPT GENERATOR ---
            generateNegotiationPrompt() {
                if (!this.currentScenario || !this.result) return "Complete the simulation to generate prompt.";
                const s = this.currentScenario;
                const path = this.history.map((h, i) => 
                    `Step ${i+1}: When asked about [${h.stage}], I chose: "${h.choice}". (Impact: Trust ${h.impact.trust > 0 ? '+' : ''}${h.impact.trust})`
                ).join("\n");

                return `ACT AS: A Hostage Negotiator and Executive Coach (Chris Voss Style).

## THE SIMULATION RECORD
I just completed a high-stakes negotiation with ${s.opponent} (${s.role}).
- **Outcome:** ${this.result.toUpperCase()}
- **Final Metrics:** Trust (${this.metrics.trust}/100), Leverage (${this.metrics.leverage}/100).

## MY DECISION PATH
${path}

## YOUR COACHING ANALYSIS
1. **The Psychology:** Analyze *why* my specific choices led to this outcome. Did I use "Tactical Empathy" or did I trigger "Amygdala Hijack"?
2. **The Pivot Point:** Identify the exact moment the negotiation turned in my favor (or fell apart).
3. **Advanced Technique:** Teach me one advanced technique (e.g., "The Ackerman Bargain" or "Labeling") that I could have used in Step 2 to get a better result.

TONE: Direct, psychological, actionable.`;
            }
        },


        // ------------------------------------------------------------------
        // CULTURAL DEBT MONITOR (Updated with AI Prompt)
        // ------------------------------------------------------------------
        culturalMonitor: {
            history: [],
            isCheckinOpen: false,
            answers: { q1: null, q2: null, q3: null },
            chartInstance: null,

            init() {
                try {
                    const saved = localStorage.getItem('bilingual_culture_history');
                    if (saved) this.history = JSON.parse(saved);
                } catch (e) { console.error("Load Error", e); }
            },

            submitCheckin() {
                let debt = 0;
                // Q1: Bad News Shared? (If No, Fear exists = High Debt)
                if (this.answers.q1 === 'no') debt += 40; 
                // Q2: HiPPO Override? (If Yes, Ego exists = High Debt)
                if (this.answers.q2 === 'yes') debt += 30;
                // Q3: Shipped Value? (If No, Stagnation = High Debt)
                if (this.answers.q3 === 'no') debt += 30;

                const entry = {
                    date: new Date().toLocaleDateString(),
                    score: debt,
                    timestamp: Date.now()
                };

                this.history.push(entry);
                if (this.history.length > 10) this.history.shift();
                
                localStorage.setItem('bilingual_culture_history', JSON.stringify(this.history));
                
                this.isCheckinOpen = false;
                this.answers = { q1: null, q2: null, q3: null };
                this.renderChart();
            },

            get currentScore() {
                if (this.history.length === 0) return 0;
                return this.history[this.history.length - 1].score;
            },

            get status() {
                const s = this.currentScore;
                if (s < 30) return { label: "HEALTHY", color: "text-primary", desc: "High safety. Fast flow." };
                if (s < 70) return { label: "AT RISK", color: "text-warn", desc: "Friction is building. Intervene now." };
                return { label: "TOXIC", color: "text-risk", desc: "Culture of fear. Transformation stalled." };
            },

            get recommendation() {
                const s = this.currentScore;
                if (s < 30) return "Keep reinforcing the 'No Jargon' rule.";
                if (s < 70) return "Run a 'Bad News' Audit. Ask teams what they are hiding.";
                return "Emergency: Kill a 'Zombie Project' publicly to restore trust.";
            },

            // --- NEW: AI PROMPT GENERATOR ---
            generateCulturePrompt() {
                const s = this.currentScore;
                
                // 1. Analyze Trend
                let trend = "No historical data yet";
                if (this.history.length >= 2) {
                    const prev = this.history[this.history.length - 2].score;
                    if (s > prev) trend = "⚠️ WORSENING. Fear is increasing.";
                    else if (s < prev) trend = "✅ IMPROVING. Safety is returning.";
                    else trend = "STAGNANT. We are stuck.";
                }

                // 2. Select Context
                let context = "";
                if (s >= 70) context = "My team is paralyzed by fear (High Debt). They hide bad news and wait for orders.";
                else if (s >= 30) context = "My team is experiencing friction. We have pockets of agility, but 'HiPPO' (Highest Paid Person's Opinion) often overrides data.";
                else context = "My team is performing well (Low Debt), but I need to prevent complacency.";

                return `ACT AS: An Organizational Psychologist and Agile Transformation Coach.

## THE DATA (CULTURAL DEBT MONITOR)
I track my team's "Cultural Debt" (friction, fear, and lack of flow).
- **CURRENT DEBT SCORE:** ${s}% (0% is perfect, 100% is toxic)
- **TREND:** ${trend}

## THE DIAGNOSIS
${context}

## YOUR MISSION
Design a **"Psychological Safety Intervention"** for my next team meeting.
1. **The Root Cause:** Based on the score of ${s}%, explain *why* innovation is failing (reference "Westrum Organizational Culture").
2. **The Ritual:** Propose 1 specific, non-cringe ritual to lower this debt (e.g., "The Pre-Mortem", "Failure Cake", or "Red Carding").
3. **The Script:** Write the exact opening 3 sentences I should say to the team to authorize candor and vulnerability.

TONE: Empathetic, scientifically grounded, but actionable.`;
            },

            reset() {
                if(confirm("Clear all history?")) {
                    this.history = [];
                    localStorage.removeItem('bilingual_culture_history');
                    if(this.chartInstance) this.chartInstance.destroy();
                }
            },

            renderChart() {
                setTimeout(() => {
                    const ctx = document.getElementById('debtChart');
                    if (!ctx) return;
                    if (this.chartInstance) this.chartInstance.destroy();
                    const color = this.currentScore > 50 ? '#f87171' : '#4ade80';
                    this.chartInstance = window.ChartHelpers.mount(ctx, {
                        type: 'line',
                        data: {
                            labels: this.history.map(h => h.date),
                            datasets: [{
                                label: 'Debt %',
                                data: this.history.map(h => h.score),
                                borderColor: color,
                                backgroundColor: color + '20',
                                tension: 0.4,
                                fill: true
                            }]
                        },
                        options: { scales: { y: { min: 0, max: 100 }, x: { display: false } }, plugins: { legend: { display: false } } }
                    });
                }, 100);
            }
        },
    
        // ------------------------------------------------------------------
// TEAM COLLABORATION MANAGER
// ------------------------------------------------------------------
teamManager: {
    activeTeam: null, // { id, name, code }
    memberResults: [], // Array of results from DB
    submission: null,
    isLoading: false,
    view: 'intro', // intro, dashboard
    joinInput: '',
    createInput: '',
    get validName() { return !!this.createInput.trim(); },
    get validCode() { return /^[A-Z0-9]{6}$/.test(this.joinInput.trim().toUpperCase()); },
    
    // 1. Create a Team
    async createTeam() {
        if (this.isLoading) return;
        const name = this.createInput.trim();
        if (!name) return _toast("Please enter a team name.", 'warning');
        if (!this.supabase) { _toast("Database unavailable.", 'error'); return; }
        this.isLoading = true;

        // Generate a simple 6-char code
        const code = Math.random().toString(36).slice(2, 8).padEnd(6, '0').toUpperCase();

        try {
            const { data, error } = await this.supabase
                .from('teams')
                .insert({ name, join_code: code })
                .select('id,name,join_code')
                .single();
            if (error || !data) throw error || new Error('Missing team');
            this.activeTeam = data;
            this.memberResults = [];
            this.view = 'dashboard';
            this.createInput = '';
            window.safeStorage.setJSON('bilingual_active_team', data);
        } catch (_) {
            _toast("Couldn't create the team. Check your connection and try again.", 'error');
        } finally {
            this.isLoading = false;
        }
    },

    // 2. Join a Team
    async joinByLink(code) {
        this.joinInput = code;
        return this.joinTeam();
    },

    async joinTeam() {
        if (this.isLoading) return false;
        const code = this.joinInput.trim().toUpperCase();
        this.joinInput = code;
        if (!this.validCode) { _toast("Enter the six letters or digits in your team code.", 'warning'); return false; }
        if (!this.supabase) { _toast("Database unavailable.", 'error'); return; }
        this.isLoading = true;

        try {
            const { data, error } = await this.supabase
                .from('teams')
                .select('id,name,join_code')
                .eq('join_code', code)
                .maybeSingle();
            if (error) throw error;
            if (!data) {
                _toast("Team not found. Check the code.", 'error');
                return false;
            }
            this.memberResults = [];
            this.activeTeam = data;
            this.view = 'dashboard';
            window.safeStorage.setJSON('bilingual_active_team', data);
            const url = new URL(location.href);
            if (url.searchParams.has('team_code') && url.hash === '#tool/assessment') {
                url.searchParams.delete('team_code');
                history.replaceState(history.state, '', url);
            }
            this.fetchResults();
            return true;
        } catch (_) {
            _toast("Couldn't join the team. Check your connection and try again.", 'error');
            return false;
        } finally {
            this.isLoading = false;
        }
    },

    // 3. Fetch Team Data
    async fetchResults() {
        if (!this.activeTeam || !this.supabase) return false;
        const teamId = this.activeTeam.id;
        try {
            const { data, error } = await this.supabase
                .from('team_results')
                .select('*')
                .eq('team_id', teamId);
            if (error || !data || this.activeTeam?.id !== teamId) return false;
            this.memberResults = data;
            this.updateTeamCharts();
            return true;
        } catch (_) {
            return false;
        }
    },

    // 4. Submit My Score to the Team
    async submitScore(scores, role, total) {
        if (!this.activeTeam) return;
        // The role box is empty after a reload. Keep the role that these answers were given in.
        if (role) window.safeStorage.set('bilingual_team_role', role);
        else role = window.safeStorage.get('bilingual_team_role');
        // One key covers these answers until Reset, across retries, corrections and reloads.
        // The row ID is a hash of it, so only this browser can replace the row.
        this.submission = {
            status: 'ready',
            key: window.browserSecret.get('bilingual_team_answer'),
            row: { team_id: this.activeTeam.id, role: role || 'Anonymous', scores, total_score: total }
        };
        await this.saveSubmission();
    },

    async saveSubmission() {
        const submission = this.submission;
        if (!submission || !['ready', 'error'].includes(submission.status) || this.activeTeam?.id !== submission.row.team_id) return;
        submission.status = 'saving';
        const { key, row } = submission;
        try {
            let { error } = await this.supabase.rpc('team_result_save', {
                p_key: key, p_team_id: row.team_id, p_role: row.role, p_scores: row.scores, p_total: row.total_score
            });
            if (error?.code === 'PGRST202') {
                // The database update that adds the function has not been run yet. Write the same row directly.
                const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key + row.team_id));
                const id = Array.from(new Uint8Array(digest, 0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
                ({ error } = await this.supabase.from('team_results').upsert({ id, ...row }, { onConflict: 'id' }));
            }
            if (error) throw error;
        } catch (_) {
            submission.status = 'error';
            return;
        }
        submission.status = 'saved';
        if (this.submission === submission) await this.refreshSubmission();
    },

    async refreshSubmission() {
        const submission = this.submission;
        if (!submission || !['saved', 'refresh-error'].includes(submission.status) || this.activeTeam?.id !== submission.row.team_id) return;
        submission.status = 'refreshing';
        submission.status = await this.fetchResults() ? 'saved' : 'refresh-error';
    },

    get submissionMessage() {
        const team = this.activeTeam?.name;
        if (!team || this.activeTeam.id !== this.submission?.row.team_id) return '';
        switch (this.submission.status) {
            case 'saving': return 'Saving your score to ' + team + '…';
            case 'error': return 'Couldn’t confirm your score was saved to ' + team + '.';
            case 'refreshing': return 'Score saved. Refreshing the team dashboard…';
            case 'refresh-error': return 'Score saved to ' + team + '. The dashboard couldn’t refresh.';
            case 'saved': return 'Score saved to ' + team + '.';
            default: return '';
        }
    },

    // 5. Generate Share Link
    copyInvite() {
        if (!this.activeTeam) return;
        const invite = new URL(location.pathname, location.origin);
        invite.searchParams.set('team_code', this.activeTeam.join_code);
        invite.hash = 'tool/assessment';
        const url = invite.href;
        
        // 3. Copy to clipboard
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(url)
                .then(() => _toast("Team Invite Link copied!", 'success'))
                .catch(() => prompt("Copy this link:", url));
        } else {
            prompt("Copy this link:", url);
        }
    },


    // 6. Metrics Calculation
    get alignmentScore() {
        if (this.memberResults.length < 2) return 100;
        // Calculate standard deviation of total scores
        const scores = this.memberResults.map(m => m.total_score ?? 0);
        const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
        const variance = scores.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / scores.length;
        const stdDev = Math.sqrt(variance);
        
        // Heuristic: Low deviation = High alignment
        // 100 - (StdDev * 2) clamped to 0-100
        return Math.max(0, Math.round(100 - (stdDev * 2)));
    },

    logout() {
        this.activeTeam = null;
        this.memberResults = [];
        this.view = 'intro';
        window.safeStorage.remove('bilingual_active_team');
    },

    // Helper for Chart.js
    updateTeamCharts() {
        // Find the radar chart and update datasets
        // (Implementation depends on where we render the team chart, addressed in HTML)
    }
},

        // ---------------------------------------------------------
        //  THE NEW TALENT MANAGER (Advanced Prompt Logic)
        // ---------------------------------------------------------
        talentManager: {
            // 1. Behaviors (Matrix of descriptions)
            getBehavior(index, val) {
                const descriptions = [
                    ["I fear developers.", "I rely on translators.", "I speak to developers.", "I challenge the architecture.", "I write code."], 
                    ["I ignore the money.", "I know the budget.", "I understand the P&L.", "I link Code to Cash.", "I model unit economics."], 
                    ["I trust gut feel.", "I read reports.", "I query data (SQL).", "I interpret patterns.", "I build data products."], 
                    ["I am a robot.", "I avoid friction.", "I navigate politics.", "I manage stakeholders.", "I rewire the org culture."], 
                    ["I panic in ambiguity.", "I prefer stability.", "I adapt to change.", "I drive the change.", "I thrive in chaos."] 
                ];
                return descriptions[index][val - 1];
            },

            // 2. Archetype Logic
            getArchetype(skills) {
                if(!skills) return { label: "Loading...", icon: "" };

                const tech = skills[0].val; 
                const biz = skills[1].val;  
                const eq = skills[3].val;
                
                const allScores = skills.map(s => s.val);
                const isFlat = allScores.every(val => val === 3); 
                
                if (isFlat) return { label: "MEDIOCRE GENERALIST", icon: "fa-solid fa-circle-pause", desc: "Warning: Jack of all trades, master of none." };

                if (tech >= 4 && biz >= 4) return { label: "THE BILINGUAL", icon: "fa-solid fa-crown", desc: "Unicorn. Can lead the entire unit." };
                if (tech >= 4 && eq <= 2) return { label: "TECHNICAL SPIKE", icon: "fa-solid fa-code", desc: "Great implementer. Needs a Product Owner partner." };
                if (biz >= 4 && tech <= 2) return { label: "BUSINESS SPIKE", icon: "fa-solid fa-briefcase", desc: "Great vision. Needs a strong Tech Lead." };
                if (eq >= 4 && biz >= 3) return { label: "CULTURAL GLUE", icon: "fa-solid fa-handshake", desc: "Essential for unblocking political friction." };
                
                return { label: "GROWTH PROFILE", icon: "fa-solid fa-seedling", desc: "Developing specific spikes." };
            },

            // 3. THE ADVANCED PROMPT GENERATOR
            generateSystemPrompt(skills) {
                if(!skills) return "";
                const arch = this.getArchetype(skills);
                
                // Identify Spikes (Strengths > 3) and Gaps (Weaknesses < 3)
                const spikes = skills.filter(s => s.val >= 4).map(s => s.label).join(", ");
                const gaps = skills.filter(s => s.val <= 2).map(s => s.label).join(", ");

                return `ACT AS: An Executive Career Coach for a Banking Leader.

## MY PROFILE (THE BILINGUAL RADAR)
I have assessed my skills on a scale of 1-5. Here is my reality:
- **ARCHETYPE:** ${arch.label} (${arch.desc})
- **MY SPIKES (Superpowers):** ${spikes || "None yet (I am a Generalist)"}
- **MY GAPS (Risks):** ${gaps || "None (I am balanced)"}

## FULL DATA
${skills.map(s => `- ${s.label}: ${s.val}/5`).join('\n')}

## YOUR INSTRUCTIONS
1. **Analyze my Gaps:** Based on my low scores, tell me exactly which meetings I should NOT attend alone, and who I need to hire (e.g., if I am low on Tech, do I need a strong CTO or a Solution Architect?).
2. **Leverage my Spikes:** How can I use my high scores to gain political capital immediately?
3. **The 30-Day Plan:** Give me 3 concrete actions to become "Bilingual" (fluent in both Tech and Business).
4. **Tone:** Be ruthless but helpful. No corporate fluff. Speak like a Silicon Valley V.C.`;
            },

            getVerdict(skills) {
                const isSpiky = skills.some(s => s.val >= 4) && skills.some(s => s.val <= 2);
                const isFlat = skills.every(s => s.val === 3);
                
                if (isFlat) return "🚫 REJECT: Mediocre Generalist. Needs decisive spikes.";
                if (isSpiky) return "✅ HIRE/PROMOTE: Strong Spikes detected. Build support around gaps.";
                return "⚠️ PROCEED WITH CAUTION: Lacks extreme spikes.";
            }
        },
        
        // ------------------------------------------------------------------
        // WAR GAMES (Deterministic Strategy Logic)
        // ------------------------------------------------------------------
        warGames: {
            active: false,
            gameOver: false,
            result: null, // 'victory', 'bankruptcy', 'regulatory_shutdown'
            finalMessage: null,

            // State
            currentScenario: null,
            currentNode: 'start',
            metrics: { capital: 100, innovation: 20, stability: 80 },
            history: [],

            // THE SCENARIOS (Branching Logic)
            scenarios: [
                {
                    id: 'core',
                    title: 'Operation: Open Heart',
                    brief: 'The Board demands we replace the 40-year-old Core Banking System. It is risky, expensive, and necessary.',
                    nodes: {
                        'start': {
                            text: "Our legacy vendor just raised prices by 40%. The Core is stable but inflexible. We cannot launch new products. What is the strategy?",
                            options: [
                                { text: "Big Bang Replacement. Buy a modern SaaS core and migrate everything in one weekend.", impact: { capital: -60, innovation: +50, stability: -40 }, next: 'big_bang', analysis: "High Risk / High Reward." },
                                { text: "Hollow out the Core. Build a side-car 'Neobank' stack and migrate slowly.", impact: { capital: -30, innovation: +20, stability: -10 }, next: 'strangler', analysis: "The Strangler Fig Pattern." }
                            ]
                        },
                        'big_bang': {
                            text: "Migration Weekend is approaching. Testing shows a 15% error rate in account balances. The Board is watching.",
                            options: [
                                { text: "Delay the launch by 3 months to fix bugs.", impact: { capital: -20, innovation: 0, stability: +20 }, next: 'delay_pain', analysis: "Prudent but expensive." },
                                { text: "Launch anyway. We'll fix errors in post-production support.", impact: { capital: 0, innovation: +10, stability: -50 }, next: 'crash', analysis: "Reckless gambling." }
                            ]
                        },
                        'strangler': {
                            text: "The new 'Side-Car' stack is live and customers love it. But maintaining two parallel banks is draining our OpEx budget.",
                            options: [
                                { text: "Cut funding to the Legacy maintenance team to save cash.", impact: { capital: +10, innovation: 0, stability: -30 }, next: 'outage', analysis: "Created technical debt." },
                                { text: "Accelerate migration. Offer customers $50 bonus to switch to the new stack manually.", impact: { capital: -20, innovation: +10, stability: +10 }, next: 'victory', analysis: "Customer-led migration." }
                            ]
                        },
                        'delay_pain': {
                            text: "The delay burned cash, but the system is stable. However, a competitor just launched the features we were building.",
                            options: [
                                { text: "Stay the course. Reliability is our brand.", impact: { capital: -10, innovation: -10, stability: +10 }, next: 'victory', analysis: "Slow and steady survival." },
                                { text: "Rush a feature update immediately after launch.", impact: { capital: -10, innovation: +20, stability: -20 }, next: 'crash', analysis: "Destabilized the platform." }
                            ]
                        },
                        'outage': {
                            text: "Disaster! The under-funded legacy core crashed on payday. 2 million customers cannot access funds.",
                            options: [
                                { text: "Blame the vendor publicly.", impact: { capital: 0, innovation: 0, stability: -20 }, next: 'shutdown', analysis: "Weak leadership." },
                                { text: "Roll back everything to the old state.", impact: { capital: -20, innovation: -40, stability: +30 }, next: 'stagnation', analysis: "Retreat to safety." }
                            ]
                        },
                        'crash': { text: "CRITICAL FAILURE. Data corruption detected. Regulators have entered the building.", options: [], next: 'shutdown' },
                        'shutdown': { text: "GAME OVER. The banking license has been suspended.", options: [], next: 'end' },
                        'victory': { text: "SUCCESS. Transformation complete. We are bruised but modern.", options: [], next: 'end' },
                        'stagnation': { text: "SURVIVAL. We survived, but we are now a zombie bank with no innovation.", options: [], next: 'end' }
                    }
                }
            ],

            start(index) {
                this.active = true;
                this.gameOver = false;
                this.currentScenario = this.scenarios[index];
                this.currentNode = 'start';
                this.metrics = { capital: 100, innovation: 20, stability: 80 };
                this.history = [];
            },

            choose(option) {
                // 1. Math Engine
                this.metrics.capital += option.impact.capital;
                this.metrics.innovation += option.impact.innovation;
                this.metrics.stability += option.impact.stability;

                // 2. Log Decision
                this.history.push({
                    situation: this.currentScenario.nodes[this.currentNode].text,
                    decision: option.text,
                    rationale: option.analysis,
                    impact: option.impact
                });

                // 3. Check for immediate failures
                if (this.metrics.capital <= 0) {
                    this.finishGame('bankruptcy', "INSOLVENCY. You ran out of money.");
                    return;
                }
                if (this.metrics.stability <= 20) {
                    this.finishGame('regulatory_shutdown', "INTERVENTION. Regulators seized the bank due to risk.");
                    return;
                }

                // 4. Handle End States
                if (['shutdown', 'crash', 'stagnation', 'victory'].includes(option.next)) {
                    // Map node ID to result type
                    let res = 'victory';
                    if (option.next === 'crash' || option.next === 'shutdown') res = 'regulatory_shutdown';
                    if (option.next === 'stagnation') res = 'stagnation';

                    // Update text for the final screen
                    this.currentNode = option.next;
                    this.finishGame(res, this.currentScenario.nodes[option.next]?.text || '');
                } else {
                    // Advance
                    this.currentNode = option.next;
                }
            },

            finishGame(result, msg) {
                this.gameOver = true;
                this.result = result;
                this.finalMessage = msg;
            },

            restart() {
                this.active = false;
                this.gameOver = false;
                this.result = null;
                this.finalMessage = null;
                this.currentScenario = null;
                this.currentNode = 'start';
                this.metrics = { capital: 100, innovation: 20, stability: 80 };
                this.history = [];
            },

            // --- NEW: STRATEGIC POST-MORTEM PROMPT ---
            generateWarGamePrompt() {
                if (!this.currentScenario || !this.result) return "Complete the simulation first.";
                const decisionPath = this.history.map((h, i) => 
                    `Turn ${i+1}: ${h.decision} (Intent: ${h.rationale})`
                ).join("\n");

                return `ACT AS: A McKinsey Senior Partner conducting a Strategic Post-Mortem.

## WAR GAME RESULTS
I just simulated a Bank Transformation Strategy ("${this.currentScenario.title}").
- **FINAL OUTCOME:** ${this.result.toUpperCase()}
- **Ending Metrics:** Capital (${this.metrics.capital}), Innovation (${this.metrics.innovation}), Stability (${this.metrics.stability}).

## THE DECISION CHAIN
${decisionPath}

## YOUR ANALYSIS
1. **The Fatal Flaw (or Winning Move):** Identify the single decision that sealed my fate. Was it a math error or a cultural error?
2. **Alternative History:** If you were the CEO, which turn would you have played differently and why?
3. **The Executive Lesson:** Give me one "Law of Corporate Strategy" that applies to this specific run (e.g. "Conway's Law" or "The Sunk Cost Fallacy").

TONE: Brutally honest, high-level strategic insight.`;
            }
        },
        
        // ------------------------------------------------------------------
        // NAVIGATION & TOOLS
        // ------------------------------------------------------------------
       // Inside Alpine.data('toolkit', ...)

currentGroup: 'radar', // Default view

// New Navigation Groups
navGroups: [
    { id: 'radar', label: 'Radar', icon: 'fa-solid fa-bullseye', desc: 'Diagnostics & Metrics' },
    { id: 'forge', label: 'Forge', icon: 'fa-solid fa-hammer', desc: 'Builders & Tools' },
    { id: 'sims', label: 'Sims', icon: 'fa-solid fa-gamepad', desc: 'Roleplay & Scenarios' }
],

        // Group the tools
tools: {
    radar: [
        // === Ch.1 — The Fintech Tsunami ===
        { id: 'fintechimmune', label: 'Immune Response', desc: 'Rate fintech threats on Build/Buy/Partner/Ignore matrix.', icon: 'fa-solid fa-shield-virus', color: 'text-red-400' },
        { id: 'compdef', label: 'Compliance Defense', desc: 'Classify "compliance won\'t allow" excuses as real reg, stale 1995 policy, or pure inertia.', icon: 'fa-solid fa-shield-virus', color: 'text-orange-400' },
        { id: 'expgap', label: 'Experience Gap', desc: 'Score digital UX across 8 touchpoints vs fintech.', icon: 'fa-solid fa-mobile-screen-button', color: 'text-pink-400' },
        { id: 'marginrisk', label: 'Margin Erosion', desc: 'Quantify revenue at risk from unbundling.', icon: 'fa-solid fa-chart-pie', color: 'text-orange-400' },
        { id: 'dumbpipe', label: 'Utility Risk', desc: 'Calculate the probability of losing the customer interface.', icon: 'fa-solid fa-link-slash', color: 'text-red-400' },

        // === Ch.2 — Data: Millstone or Engine ===
        { id: 'dataswamp', label: 'Swamp Detector', desc: 'Diagnose if your data lake is a swamp.', icon: 'fa-solid fa-water', color: 'text-emerald-400' },
        { id: 'batchgauge', label: 'Batch Gauge', desc: 'Measure real-time readiness of data flows.', icon: 'fa-solid fa-gauge-high', color: 'text-cyan-400' },
        { id: 'singleview', label: 'Single-View Audit', desc: '7 life events × 7 silos. Empathy Score. Santander-class FCA risk detection.', icon: 'fa-solid fa-heart-circle-bolt', color: 'text-rose-400' },
        { id: 'silodensity', label: 'Silo Scanner', desc: 'Map inter-departmental collaboration gaps.', icon: 'fa-solid fa-cubes-stacked', color: 'text-slate-400' },
        { id: 'excelfragility', label: 'Excel Fragility', desc: 'Per-spreadsheet 0-100 fragility score (volume × regulatory criticality × key-person risk). London-Whale-grade risk view.', icon: 'fa-solid fa-file-excel', color: 'text-red-400' },
        { id: 'esgchain', label: 'ESG Evidence Chain', desc: 'Audit each ESG KPI on lineage, assurance, automation, recompute. Greenwash risk + audit-ready ranking.', icon: 'fa-solid fa-leaf', color: 'text-green-400' },

        // === Ch.3 — The Cultural Debt ===
        { id: 'cultural-debt', label: 'Cultural Debt Audit', desc: 'Ch.3 5-Q diagnostic (HIPPO / Green-Light / Bad-News / Silo / Innovation tests). Score 5-25 → Toxic / Transitioning / Agile Culture.', icon: 'fa-solid fa-temperature-three-quarters', color: 'text-rose-400' },
        { id: 'hippo', label: 'HIPPO Index', desc: 'Measure decision-making by seniority vs data.', icon: 'fa-solid fa-hippo', color: 'text-amber-400' },
        { id: 'watermelonscan', label: 'Watermelon Scan', desc: 'Detect reports hiding real problems.', icon: 'fa-solid fa-circle-half-stroke', color: 'text-green-400' },
        { id: 'blameidx', label: 'Blame Index', desc: 'Quantify blame culture via incident patterns.', icon: 'fa-solid fa-hand-point-right', color: 'text-red-400' },
        { id: 'labaudit', label: 'Lab Audit', desc: 'Diagnose Innovation Lab "Organ Rejection" probability vs Tikkie/QuickBiz benchmark.', icon: 'fa-solid fa-flask', color: 'text-purple-400' },
        { id: 'culture', label: 'Debt Monitor', desc: 'Track organizational friction.', icon: 'fa-solid fa-heart-pulse', color: 'text-risk' },

        // === Ch.4 — Beyond Sprints ===
        { id: 'psysafety', label: 'Psych Safety', desc: 'Assess team psychological safety (Edmondson).', icon: 'fa-solid fa-shield-heart', color: 'text-rose-400' },
        { id: 'empiricism', label: 'Empiricism Test', desc: 'Diagnose Predictive vs Empirical planning. 8 questions, persona + Scrum-ceremony fixes.', icon: 'fa-solid fa-flask-vial', color: 'text-cyan-400' },
        { id: 'dodaudit', label: 'DoD Audit', desc: 'Audit Definition of Done for compliance gaps.', icon: 'fa-solid fa-clipboard-check', color: 'text-teal-400' },
        { id: 'zombiescrum', label: 'Zombie Scrum', desc: 'Detect if agile ceremonies are alive or dead.', icon: 'fa-solid fa-skull', color: 'text-gray-400' },
        { id: 'waterscrumfall', label: 'Water-Scrum-Fall', desc: 'Measure sprint speed wasted in upstream/downstream waterfall gates. Embed-or-eliminate guidance.', icon: 'fa-solid fa-water', color: 'text-blue-400' },
        { id: 'featurefactory', label: 'Feature Factory', desc: 'Anti-pattern diagnostic. Tests if sprint output is decoupled from business outcomes. 12 questions, 4 axes.', icon: 'fa-solid fa-industry', color: 'text-rose-400' },
        { id: 'govgap', label: 'Gov Velocity Gap', desc: 'Measure governance drag on delivery speed.', icon: 'fa-solid fa-arrows-left-right', color: 'text-yellow-400' },

        // === Ch.5 — Governing the Goldmine ===
        { id: 'govquadrant', label: 'Gov Quadrant', desc: 'Plot on Agile Data Governance Matrix.', icon: 'fa-solid fa-border-all', color: 'text-blue-400' },
        { id: 'shadowrisk', label: 'Shadow IT Deep', desc: 'Deep-dive shadow IT governance risk.', icon: 'fa-solid fa-user-secret', color: 'text-purple-500' },
        { id: 'cloudbillshock', label: 'Cloud Bill Shock', desc: 'FinOps health scan: tagging, idle, auto-shutdown, Reserved coverage. Cloud cost exposure score and potential savings.', icon: 'fa-solid fa-cloud-bolt', color: 'text-sky-400' },
        { id: 'shadow', label: 'Shadow IT', desc: 'Audit SaaS sprawl and calculate the "Integration Tax".', icon: 'fa-solid fa-ghost', color: 'text-purple-400' },
        { id: 'datagov', label: 'Data Health', desc: 'Monitor SLOs, Lineage, and Quality in real-time.', icon: 'fa-solid fa-traffic-light', color: 'text-blue-500' },

        // === Ch.6 — Project to Product ===
        { id: 'p2pready', label: 'P2P Readiness', desc: 'Assess project-to-product shift readiness.', icon: 'fa-solid fa-arrows-rotate', color: 'text-blue-400' },

        // === Ch.7 — Digital Transformation Playbook ===
        { id: 'maturity', label: 'Maturity Level', desc: '5-level maturity assessment across 6 capabilities.', icon: 'fa-solid fa-stairs', color: 'text-emerald-400' },
        { id: 'zombieproj', label: 'Zombie Projects', desc: 'Score projects on zombie indicators.', icon: 'fa-solid fa-ghost', color: 'text-gray-400' },
        { id: 'assessment', label: 'Agile Audit', desc: 'Assess maturity across Data/Delivery.', icon: 'fa-solid fa-stethoscope', color: 'text-primary' },
        { id: 'dt_tracker', label: 'ROI Tracker', desc: 'Track the J-Curve: Hard costs vs. Soft value realization.', icon: 'fa-solid fa-chart-line', color: 'text-green-400' },
        { id: 'adaptation', label: 'Adaptability', desc: 'Measure organizational plasticity and rigidity.', icon: 'fa-solid fa-dna', color: 'text-cyan-400' },

        // === Ch.8 — The New Leader ===
        { id: 'bilingual-compass', label: 'Bilingual Compass', desc: 'Ch.8 N/S/E/W executive time compass — Value Creation / Op Excellence / Innovation Velocity / Risk Intelligence. Detects Trad-Banker SW trap and Reckless-Fintech NE trap.', icon: 'fa-solid fa-compass', color: 'text-emerald-400' },
        { id: 'talent-radar', label: 'Agile Talent Radar', desc: 'Ch.8 5-axis spider chart for hiring. Hire for Spikes, not 3/5 generalists. Tech / Business / Data / EQ / Change Tolerance.', icon: 'fa-solid fa-chart-radar', color: 'text-indigo-400' },
        { id: 'tshape', label: 'T-Shape Scan', desc: 'Assess I-shaped vs T-shaped skill profiles.', icon: 'fa-solid fa-t', color: 'text-indigo-400' },
        { id: 'talent', label: 'Talent Radar', desc: 'Identify skill gaps in leadership.', icon: 'fa-solid fa-fingerprint', color: 'text-hotpink' },
        { id: 'boardroom', label: 'Bilingual Boardroom', desc: 'Translate one pitch into 4 dialects (CFO/CRO/CTO/CMO) and score consensus.', icon: 'fa-solid fa-people-line', color: 'text-fuchsia-400' },
        { id: 'resisttype', label: 'Resistance Radar', desc: 'Classify stakeholder resistance archetypes.', icon: 'fa-solid fa-person-circle-exclamation', color: 'text-orange-400' },
        { id: 'stratcompass', label: 'Strategy Compass', desc: 'Map budget across Growth/Cost/Innovation/Compliance.', icon: 'fa-solid fa-compass', color: 'text-blue-500' },

        // === Ch.10 — Future Bank ===
        { id: 'agenticready', label: 'Agentic Ready', desc: 'Assess readiness for autonomous AI agents.', icon: 'fa-solid fa-microchip', color: 'text-violet-400', vip: true },
        { id: 'factsaudit', label: 'FACTS Audit', desc: 'Audit AI ethics: Fairness, Accountability, Completeness, Transparency, Security.', icon: 'fa-solid fa-robot', color: 'text-cyan-400', vip: true },
        { id: 'factspentest', label: 'FACTS Pen-Test', desc: 'Active red-team simulator: 5 attack vectors against an AI model. Get a remediation backlog.', icon: 'fa-solid fa-bug', color: 'text-cyan-400' },
        { id: 'ailockin', label: 'AI Lock-In', desc: 'Score exposure to a single AI vendor. Abstraction tier, exit cost, migration urgency.', icon: 'fa-solid fa-link', color: 'text-purple-400' },
        { id: 'invismap', label: 'Invisibility Map', desc: 'Map products to Selective Invisibility quadrants (transaction/advisory × visible/invisible). Trust Premium gauge.', icon: 'fa-solid fa-eye-slash', color: 'text-indigo-400' },
        { id: 'superapp', label: 'Super App Risk', desc: 'Assess vulnerability to platform lock-out.', icon: 'fa-solid fa-layer-group', color: 'text-violet-400' },
        { id: 'embedthreat', label: 'Embed Threat', desc: 'Map data-asymmetry threats per touchpoint (Tesla / Apple / Amazon). Embed-or-be-embedded.', icon: 'fa-solid fa-network-wired', color: 'text-red-400' },
        { id: 'detector', label: 'AI Risk Scan', desc: 'Mathematically verify AI outputs against Golden Source data.', icon: 'fa-solid fa-shield-cat', color: 'text-risk' },

        // === TOOLKIT (canonical Tool A → F order) ===
        { id: 'readiness', label: 'Tool A — Readiness', desc: 'Canonical 15-Q Agile Data Readiness Assessment with Manual Drag (Q9) and Safety Veto (Q12) modifiers. Toxic / Transitioning / Agile Bank verdict + chapter pointer.', icon: 'fa-solid fa-gauge-high', color: 'text-amber-400' },
        { id: 'boardtriage', label: 'Board Triage', desc: '90-second board-director read on Dumb Pipe / Data Swamp / Missing Bench risks.', icon: 'fa-solid fa-stamp', color: 'text-fuchsia-400' },
        { id: 'repairkit', label: 'Tool F — Repair Kit', desc: 'Canonical 5-scenario Transformation Repair Kit: Feature Factory, Cloud Bill Shock, Water-Scrum-Fall, Zombie Agile, Innovation Theater (book Tool F).', icon: 'fa-solid fa-toolbox', color: 'text-emerald-400' },

        // === Cross-cutting infrastructure ===
        { id: 'sprintcheck', label: 'Sprint Check', desc: '60-second pulse check on velocity, creep, and morale.', icon: 'fa-solid fa-stopwatch', color: 'text-orange-400' },
        { id: 'cognitive', label: 'Brain Load', desc: 'Measure team mental overhead and burnout risk.', icon: 'fa-solid fa-brain', color: 'text-purple-400' },
        { id: 'stats', label: 'Visitor Stats', desc: 'Live platform analytics & visitor intelligence.', icon: 'fa-solid fa-chart-column', color: 'text-indigo-400' }
    ],
    academy: [
        // Ordered by daily learning flow (book Toolkit pattern: fluency → translation → board)
        { id: 'feed', label: 'Daily Insight', desc: 'Learn a banking term and check your understanding with a daily question.', icon: 'fa-solid fa-lightbulb', color: 'text-yellow-400' },
        { id: 'glossary', label: 'Glossary', desc: 'Tech terms explained simply.', icon: 'fa-solid fa-book', color: 'text-slate-400' },
        { id: 'translator', label: 'Translator', desc: 'Decode jargon into business value.', icon: 'fa-solid fa-language', color: 'text-blue-300' },
        { id: 'board', label: 'Board Guide', desc: 'Navigate executive stakeholders.', icon: 'fa-solid fa-chess-king', color: 'text-yellow-400' },
        { id: 'library', label: 'Exec Library', desc: 'Curated books & tech stack definitions.', icon: 'fa-solid fa-book-open-reader', color: 'text-cyan-300' }
    ],
    forge: [
        // === Ch.1 — The Fintech Tsunami ===
        { id: 'mysteryshop', label: 'Mystery-Shop Test', desc: 'Ch.1 First-Call-Monday side-by-side click-counter for our app vs a fintech rival. Computes friction ratio + Burning-Platform verdict.', icon: 'fa-solid fa-user-secret', color: 'text-red-400' },
        { id: 'unbundle', label: 'Unbundling Calc', desc: 'Model 5-year revenue erosion.', icon: 'fa-solid fa-puzzle-piece', color: 'text-rose-400' },
        { id: 'fintechplan', label: 'Response Plan', desc: 'Build fintech response strategy.', icon: 'fa-solid fa-chess', color: 'text-red-400' },
        { id: 'hiddenspread', label: 'Hidden Spread Hunter', desc: 'Find your bank\'s hidden-margin products before Wise/Stripe/Robinhood do.', icon: 'fa-solid fa-magnifying-glass-dollar', color: 'text-rose-400' },
        { id: 'dumbpipecost', label: 'Dumb Pipe Cost', desc: 'Calculate utility infrastructure impact.', icon: 'fa-solid fa-faucet-drip', color: 'text-orange-400' },

        // === Ch.2 — Data: Millstone or Engine ===
        { id: 'piicarry', label: 'PII Cost-of-Carry', desc: 'Ch.2 Equifax pattern. Quantifies expected annual loss of holding ungoverned PII; computes deletion-policy ROI.', icon: 'fa-solid fa-radiation', color: 'text-violet-400' },
        { id: 'excel', label: 'Excel Auditor', desc: 'Calculate OpEx waste & risk liability.', icon: 'fa-solid fa-file-excel', color: 'text-green-400' },
        { id: 'excelfactory', label: 'Excel Factory', desc: 'Calculate hidden spreadsheet dependency cost.', icon: 'fa-solid fa-industry', color: 'text-green-400' },
        { id: 'legacy', label: 'Legacy Code', desc: 'Scan COBOL/SQL for business logic risks.', icon: 'fa-solid fa-microchip', color: 'text-slate-400' },
        { id: 'geology', label: 'Geology Scanner', desc: 'Map architectural layers; find voltage mismatches; get a 5-rung Modernization Ladder.', icon: 'fa-solid fa-layer-group', color: 'text-amber-400' },

        // === Ch.3 — The Cultural Debt ===
        { id: 'greenlight', label: 'Green Light Kit', desc: 'Design protocol for surfacing bad news.', icon: 'fa-solid fa-traffic-light', color: 'text-green-400' },

        // === Ch.4 — Beyond Sprints ===
        { id: 'safetyplan', label: 'Safety Playbook', desc: 'Generate psychological safety plan.', icon: 'fa-solid fa-heart-circle-check', color: 'text-rose-400' },
        { id: 'agilecompliance', label: 'Compliance Bridge', desc: 'Map regulations to sprint ceremonies.', icon: 'fa-solid fa-bridge', color: 'text-indigo-400' },
        { id: 'squad', label: 'Squad Builder', desc: 'Design teams using Brooks Law.', icon: 'fa-solid fa-people-group', color: 'text-indigo-400' },
        { id: 'bioniceconomics', label: 'Bionic Squad Econ', desc: 'Klarna-grade bionic squad economics + Velocity Trap heat + reinvestment plan.', icon: 'fa-solid fa-bolt-lightning', color: 'text-orange-400' },
        { id: 'aivelocity', label: 'AI Multiplier', desc: 'Estimate AI productivity gains.', icon: 'fa-solid fa-bolt', color: 'text-yellow-400' },
        { id: 'velvalue', label: 'Velocity Value', desc: 'Correlate velocity with business value.', icon: 'fa-solid fa-arrow-trend-up', color: 'text-green-400' },
        { id: 'ticker', label: 'Meeting Tax', desc: 'Calculate real-time cash burn of meetings.', icon: 'fa-solid fa-money-bill-wave', color: 'text-green-500' },

        // === Ch.5 — Governing the Goldmine ===
        { id: 'guardrails', label: 'Guardrail Builder', desc: 'Convert gates to automated guardrails.', icon: 'fa-solid fa-road-barrier', color: 'text-amber-400' },
        { id: 'canvas', label: 'Data Product', desc: 'Define data product contracts.', icon: 'fa-solid fa-file-contract', color: 'text-blue-500' },
        { id: 'dpcanvas', label: 'Data Canvas', desc: 'Design data product contracts.', icon: 'fa-solid fa-file-signature', color: 'text-teal-400' },
        { id: 'datacontract', label: 'Data Contract', desc: 'Compile JSON-Schema, dbt tests, Great Expectations & alerts from one contract definition.', icon: 'fa-solid fa-file-code', color: 'text-teal-400' },
        { id: 'datamesh', label: 'Mesh Builder', desc: 'Design data mesh domain architecture.', icon: 'fa-solid fa-circle-nodes', color: 'text-cyan-400' },
        { id: 'lineage', label: 'Lineage Builder', desc: 'Build data lineage maps.', icon: 'fa-solid fa-diagram-project', color: 'text-blue-400' },
        { id: 'dataslo', label: 'Data SLO', desc: 'Define data quality SLOs.', icon: 'fa-solid fa-bullseye', color: 'text-blue-400' },
        { id: 'capex', label: 'FinOps Audit', desc: 'Audit tickets against IAS 38.', icon: 'fa-solid fa-file-invoice-dollar', color: 'text-green-400' },

        // === Ch.6 — Project to Product ===
        { id: 'vsfunding', label: 'Value Stream Funding', desc: 'Convert project funding to persistent squad budgets. Multi-year P&L delta + CFO defense memo.', icon: 'fa-solid fa-coins', color: 'text-amber-400' },
        { id: 'vsm', label: 'Value Stream', desc: 'Map end-to-end value streams.', icon: 'fa-solid fa-timeline', color: 'text-blue-400' },
        { id: 'ias38', label: 'IAS 38 Calc', desc: 'Classify sprint work as CapEx vs OpEx.', icon: 'fa-solid fa-receipt', color: 'text-green-400' },
        { id: 'twoinbox', label: 'Two-in-a-Box', desc: 'Pair Business + Tech leads with swapped KPIs (DBS pattern). Score pair strength.', icon: 'fa-solid fa-people-arrows', color: 'text-pink-400' },
        { id: 'vendor', label: 'Vendor Coach', desc: 'Shift contracts to Shared Outcomes.', icon: 'fa-solid fa-handshake', color: 'text-yellow-400' },
        { id: 'vendorpyramid', label: 'Vendor Pyramid', desc: 'Classify vendor partnership levels.', icon: 'fa-solid fa-ranking-star', color: 'text-yellow-400' },
        { id: 'vested', label: 'Vested Outsourcing', desc: 'Ch.6 Microsoft+Accenture pattern. Bonus Pool / Stability Malus / automation-savings split calculator for Outcome-based vendor contracts.', icon: 'fa-solid fa-handshake', color: 'text-amber-400' },

        // === Ch.7 — Digital Transformation Playbook ===
        { id: 'goldilocks', label: 'Tool C — Goldilocks Gate', desc: 'Canonical 10-Q Lighthouse Selection in 3 parts (Value / Feasibility / Ecosystem). Green / Amber / Red Light verdict + Goldilocks 2×2 zone per book Tool C.', icon: 'fa-solid fa-traffic-light', color: 'text-amber-400' },
        { id: 'bubblekit', label: 'Bubble Kit', desc: 'Protective measures around a Lighthouse pilot. 24 protections + auto-generated bubble charter.', icon: 'fa-solid fa-shield-halved', color: 'text-cyan-400' },
        { id: 'shields', label: 'Sandbox Shields', desc: 'Ch.7 three Regulatory Sandbox shields: Volume Cap / Manual Fallback / Parallel Run. Calculates fiduciary exposure, fallback cost, and parallel-run ROI.', icon: 'fa-solid fa-shield-halved', color: 'text-cyan-400' },
        { id: 'charter', label: 'Charter Builder', desc: 'Create Lighthouse pilot charters.', icon: 'fa-solid fa-scroll', color: 'text-amber-400' },
        { id: 'roadmap12', label: '12-Week Plan', desc: 'Generate phased transformation roadmap.', icon: 'fa-solid fa-map', color: 'text-blue-400' },
        { id: 'lighthouse', label: 'Lighthouse', desc: 'Checklist for pilot success.', icon: 'fa-solid fa-lightbulb', color: 'text-yellow-400' },
        { id: 'roi', label: 'Pilot ROI', desc: 'Estimate first-year return, payback and the cost of delay.', icon: 'fa-solid fa-calculator', color: 'text-green-500' },
        { id: 'flow', label: 'Flow Efficiency', desc: 'Measure hidden waste in processes.', icon: 'fa-solid fa-water', color: 'text-blue-400' },
        { id: 'franchise', label: 'Franchise Scaler', desc: 'Calculate pilot-to-enterprise scaling.', icon: 'fa-solid fa-sitemap', color: 'text-indigo-400' },
        { id: 'scaleroadmap', label: 'Scale Roadmap', desc: 'Lighthouse → Colony → Tribe → Enterprise scaling plan. Stage-gates, durations, risks per appetite.', icon: 'fa-solid fa-chart-gantt', color: 'text-indigo-400' },
        { id: 'turnaround', label: '90-Day Plan', desc: 'Build transformation turnaround plan.', icon: 'fa-solid fa-rotate', color: 'text-green-400' },
        { id: 'adr', label: 'Decision Log', desc: 'Create weighted decision matrices.', icon: 'fa-solid fa-book-journal-whills', color: 'text-indigo-300' },
        { id: 'kpi', label: 'Outcome Gen', desc: 'Turn Project Outputs into Business Outcomes.', icon: 'fa-solid fa-wand-magic-sparkles', color: 'text-green-400' },
        { id: 'repair', label: 'Repair Kit', desc: 'Fix stalled transformations.', icon: 'fa-solid fa-toolbox', color: 'text-red-400' },

        // === Ch.8 — The New Leader ===
        { id: 'skillmatrix', label: 'Skills Matrix', desc: 'Build bilingual leadership skills map.', icon: 'fa-solid fa-th', color: 'text-purple-400' },
        { id: 'reskill', label: 'Reskilling Planner', desc: 'Ch.8 OCBC "Future Smart" pattern — plan a reskilling program with curriculum modules, budget benchmark, and per-head cost vs OCBC.', icon: 'fa-solid fa-graduation-cap', color: 'text-lime-400' },
        { id: 'jargonbuilder', label: 'Jargon Builder', desc: 'Create No Jargon dictionaries.', icon: 'fa-solid fa-language', color: 'text-blue-300' },
        { id: 'claylayer', label: 'Clay Breaker', desc: 'Strategize against middle management resistance.', icon: 'fa-solid fa-hammer', color: 'text-orange-400' },
        { id: 'nbc', label: 'Next-Best-Conversation', desc: 'Ch.8 CommBank CEE. AI-augmentation planner — pick conversation triggers, project churn-prevention. 157B data points / 35M decisions/day benchmark.', icon: 'fa-solid fa-brain', color: 'text-sky-400' },
        { id: 'eagles', label: 'Digital Eagles', desc: 'Ch.8 Barclays 2013. Volunteer-ambassador program designer — staff TEACH digital fluency, not sell. Detects compliance-failure when KPIs drift toward sales.', icon: 'fa-solid fa-feather', color: 'text-purple-400' },
        { id: 'mmr', label: 'MMR Wizard', desc: 'Ch.8 Special Dispatch — Middle-Manager Reinvention. Audit yourself across 3 canonical shifts: Approver→Designer · Controller→Blocker-Buster · Hoarder→Connector. Plus DBS RED benchmark.', icon: 'fa-solid fa-hammer', color: 'text-orange-400' },
        { id: 'storyboard', label: 'Storyboard Audit', desc: 'Ch.8 Airbnb Snow White pattern. Storyboard a customer journey frame-by-frame; surface "broken frames" where dashboard says Green but customer feels Red.', icon: 'fa-solid fa-film', color: 'text-pink-400' },
        { id: 'reversementor', label: 'Reverse Mentor', desc: 'Design reverse mentoring programs.', icon: 'fa-solid fa-people-arrows', color: 'text-pink-400' },
        { id: 'memo', label: 'Six-Page Memo', desc: 'Ch.8 Amazon / JPMC rule. Grades a decision memo on length, bullet density, narrative paragraphs, jargon, and decision anchors.', icon: 'fa-solid fa-file-lines', color: 'text-yellow-400' },

        // === Ch.9 — Meridian Trust (case study) ===
        { id: 'policyencoder', label: 'Policy-as-Code', desc: 'Compile English risk policy into DMN-JSON + auto-generated test cases + auditor gloss (Meridian).', icon: 'fa-solid fa-scroll', color: 'text-teal-400' },

        // === Ch.10 — Future Bank ===
        { id: 'threelevelai', label: '3-Level AI', desc: 'Design Oracle / Creator / Actor AI roadmap per use case with FACTS gates and ROI horizons.', icon: 'fa-solid fa-brain', color: 'text-purple-400' },
        { id: 'aikillswitch', label: 'AI Kill-Switch', desc: 'Generate a model-rollback runbook: auto-triggers, fallbacks, regulator notice template.', icon: 'fa-solid fa-power-off', color: 'text-red-400' },
        { id: 'adaptflywheel', label: 'Adaptation Flywheel', desc: 'Sense → Decide → Execute 3-gear engine. Find your bottleneck. Benchmark vs DBS, Capital One, Nubank.', icon: 'fa-solid fa-gears', color: 'text-cyan-400' },
        { id: 'flywheel', label: 'Flywheel Builder', desc: 'Design self-reinforcing transformation cycles.', icon: 'fa-solid fa-circle-notch', color: 'text-cyan-400', vip: true },
        { id: 'threephaseroadmap', label: 'Three-Phase Roadmap', desc: 'Now / +2yr Bionic / +5yr Invisible long-horizon plan. Coherence score + CEO board defense.', icon: 'fa-solid fa-route', color: 'text-fuchsia-400' },
        { id: 'three-r', label: '3 R\'s Workforce Plan', desc: 'Ch.10 workforce-transition planner — Retrain / Redeploy / Release per role. Honest plan with Nordea/OCBC benchmarks.', icon: 'fa-solid fa-people-arrows', color: 'text-teal-400' },
        { id: 'phygital', label: 'Phygital Branch', desc: 'Redesign branch as Apple Store + Virgin Lounge. CapEx, payback, 3 R\'s workforce pivot.', icon: 'fa-solid fa-store', color: 'text-emerald-400' },
        { id: 'onyx', label: 'Onyx Liquidity', desc: 'Quantify trapped overnight capital. Project JPM Onyx-style 24/7 settlement savings.', icon: 'fa-solid fa-coins', color: 'text-yellow-500' }
    ],
    sims: [
        // === Prologue — A Tale of Two Decades ===
        { id: 'omar2015', label: 'Omar 2015', desc: 'Prologue counterpart to Aria. You are Omar — the supplier discount expires Friday. Beat Day 23.', icon: 'fa-solid fa-clock-rotate-left', color: 'text-orange-400' },

        // === Ch.1 — The Fintech Tsunami ===
        { id: 'fintechattack', label: 'Fintech Attack', desc: 'Play as fintech attacking a bank.', icon: 'fa-solid fa-burst', color: 'text-red-500' },

        // === Ch.2 — Data: Millstone or Engine ===
        { id: 'conway', label: 'Conway Sim', desc: 'Simulate how Org Chart breaks Architecture.', icon: 'fa-solid fa-project-diagram', color: 'text-indigo-400' },
        { id: 'escaperoom', label: 'Excel Escape', desc: 'Gamified technical debt simulation.', icon: 'fa-solid fa-dungeon', color: 'text-green-500' },
        { id: 'silobreaker', label: 'Silo Breaker', desc: 'Route info between siloed departments.', icon: 'fa-solid fa-arrows-split-up-and-left', color: 'text-blue-400' },
        { id: 'strangler', label: 'Strangler Sim', desc: 'Migrate from monolithic vendor contracts.', icon: 'fa-solid fa-code-branch', color: 'text-green-400' },
        { id: 'swampescape', label: 'Swamp Escape', desc: 'Navigate out of a data swamp.', icon: 'fa-solid fa-route', color: 'text-emerald-400' },
        { id: 'national-rails', label: 'National Rails', desc: 'Pix / InstaPay. 4 quarters. Become the default channel, or the Post Office of the rail era.', icon: 'fa-solid fa-network-wired', color: 'text-emerald-400' },

        // === Ch.3 — The Cultural Debt ===
        { id: 'andoncord', label: 'Andon Cord', desc: 'Pull cord, stay silent, or hint. 6 rounds. Become Mark Fields or sidelined like Maria.', icon: 'fa-solid fa-bell-concierge', color: 'text-red-400' },
        { id: 'workingsoftware', label: 'Working Software', desc: 'Hertz vs Accenture. 8 quarters / $32M. Pick docs vs live demos. Spot the Watermelon before it bursts.', icon: 'fa-solid fa-display', color: 'text-blue-400' },
        { id: 'clapforred', label: 'Clap for Red Light', desc: 'Ford / Mulally. 5 BPRs. Will you clap when Mark Fields raises the Red?', icon: 'fa-solid fa-traffic-light', color: 'text-red-400' },
        { id: 'redscreen', label: 'Red Screen', desc: 'Crisis response reveals your culture.', icon: 'fa-solid fa-triangle-exclamation', color: 'text-red-500' },
        { id: 'bingo', label: 'Bingo', desc: 'Gamify cultural transformation.', icon: 'fa-solid fa-table-cells', color: 'text-pink-500' },

        // === Ch.4 — Beyond Sprints ===
        { id: 'zombieroom', label: 'Zombie Room', desc: 'Fix broken agile ceremonies.', icon: 'fa-solid fa-door-open', color: 'text-gray-400' },

        // === Ch.5 — Governing the Goldmine ===
        { id: 'auditgame', label: 'Audit Quest', desc: 'Balance audit prep vs delivery velocity.', icon: 'fa-solid fa-magnifying-glass-chart', color: 'text-indigo-400' },
        { id: 'regsim', label: 'Reg Impact', desc: 'Simulate cost of PSD3, AI Act, DORA.', icon: 'fa-solid fa-gavel', color: 'text-yellow-500' },
        { id: 'risksim', label: 'Risk Dojo', desc: 'Simulate a high-stakes Go/No-Go meeting.', icon: 'fa-solid fa-scale-balanced', color: 'text-risk' },
        { id: 'govtightrope', label: 'Gov Tightrope', desc: 'Balance governance vs innovation speed.', icon: 'fa-solid fa-person-walking', color: 'text-yellow-400' },

        // === Ch.6 — Project to Product ===
        { id: 'hirefire', label: 'Hire-Fire Sim', desc: 'Compare project vs product team costs.', icon: 'fa-solid fa-people-group', color: 'text-orange-400' },

        // === Ch.7 — Digital Transformation Playbook ===
        { id: 'bubblesim', label: 'Bubble Shield', desc: 'Protect your pilot from org antibodies.', icon: 'fa-solid fa-shield-halved', color: 'text-blue-400' },
        { id: 'lighthousescale', label: 'Lighthouse Scale', desc: 'Scale a pilot to enterprise.', icon: 'fa-solid fa-tower-broadcast', color: 'text-yellow-400' },
        { id: 'lighthouseconsole', label: 'Lighthouse Console', desc: '90-day live cockpit: blockers, anti-scope, Demo Day. Score Tikkie vs Olympus.', icon: 'fa-solid fa-tower-observation', color: 'text-yellow-400' },

        // === Ch.8 — The New Leader ===
        { id: 'gemba', label: 'Gemba Walk', desc: 'Walk departments, ask the right questions.', icon: 'fa-solid fa-person-walking-arrow-right', color: 'text-teal-400' },
        { id: 'hipposim', label: 'HIPPO Battle', desc: 'Convince executives to follow the data.', icon: 'fa-solid fa-hippo', color: 'text-amber-400' },
        { id: 'resistneg', label: 'Resist Negotiate', desc: 'Negotiate with resistance archetypes.', icon: 'fa-solid fa-comments', color: 'text-orange-400' },
        { id: 'bilingual90day', label: 'Bilingual 90-Day', desc: 'Three phases: Audit, Alignment, Execution. 13 rituals. Land Demo Day or stuck in slides.', icon: 'fa-solid fa-calendar-check', color: 'text-blue-400' },
        { id: 'roleplay', label: 'Negotiation', desc: 'Spar against skeptical stakeholders.', icon: 'fa-solid fa-user-tie', color: 'text-orange-400' },
        { id: 'whatif', label: 'War Games', desc: 'Strategic Pre-Mortem & Risk Analysis.', icon: 'fa-solid fa-chess-rook', color: 'text-purple-500' },

        // === Ch.9 — Meridian Trust (case study) ===
        { id: 'meridianday1', label: 'Meridian Day 1', desc: 'Play Sarah\'s first day as CDO.', icon: 'fa-solid fa-building-columns', color: 'text-purple-400' },
        { id: 'instantloanmvp', label: 'Instant Loan MVP', desc: 'Build the Meridian instant-loan Lighthouse over 12 weeks. 5 endings: Tikkie / Mixed / Stalled / Halted / Bankruptcy.', icon: 'fa-solid fa-tower-broadcast', color: 'text-emerald-400' },
        { id: 'simulator', label: 'Case Study', desc: '90-Day Turnaround Simulation.', icon: 'fa-solid fa-chess-knight', color: 'text-white' },

        // === Ch.10 — Future Bank ===
        { id: 'future', label: 'Future Bank', desc: 'Simulate your strategy to 2030.', icon: 'fa-solid fa-forward', color: 'text-purple-400' },
        { id: 'aria', label: 'Aria Builder', desc: 'Define rules; run 30-day stochastic sim. RBC NOMI baseline. Score Autopilot vs Copilot.', icon: 'fa-solid fa-wand-sparkles', color: 'text-violet-400' },
        { id: 'selfdrive', label: 'Self-Drive Money', desc: 'Manage finances with autonomous AI.', icon: 'fa-solid fa-car', color: 'text-green-400' },
        { id: 'bionicbank', label: 'Bionic Bank', desc: 'Allocate human vs AI across value chain.', icon: 'fa-solid fa-user-gear', color: 'text-cyan-400' },
        { id: 'superbuilder', label: 'Super App Sim', desc: 'Build a super app platform.', icon: 'fa-solid fa-rocket', color: 'text-violet-400' }
    ]
},

        
       dashboardTools: [
            // 1. Simulations & Games — within section, ordered by book chapter
            { id: 'conway', label: 'Org Mirror', desc: 'Simulate how Org Chart breaks Architecture.', icon: 'fa-solid fa-sitemap', color: 'text-indigo-400', vip: false },           // Ch.2
            { id: 'escaperoom', label: 'Excel Escape', desc: 'Gamified technical debt simulation.', icon: 'fa-solid fa-dungeon', color: 'text-green-500' },                          // Ch.2
            { id: 'bingo', label: 'Meeting Bingo', desc: 'Gamify cultural transformation during actual meetings.', icon: 'fa-solid fa-table-cells', color: 'text-pink-500', vip: false }, // Ch.3
            { id: 'risksim', label: 'Risk Negotiator', desc: 'Simulate a high-stakes "Go/No-Go" meeting with a CRO.', icon: 'fa-solid fa-gavel', color: 'text-risk', vip: false },    // Ch.5
            { id: 'regsim', label: 'Regulation Impact', desc: 'Simulate the cost & tech blast radius of PSD3, AI Act, and DORA.', icon: 'fa-solid fa-scale-balanced', color: 'text-yellow-500', vip: false }, // Ch.5
            { id: 'whatif', label: 'War Games', desc: 'Strategic Pre-Mortem & Risk Analysis.', icon: 'fa-solid fa-chess-rook', color: 'text-purple-500' },                            // Ch.8
            { id: 'roleplay', label: 'Negotiation Dojo', desc: 'Spar against skeptical stakeholders.', icon: 'fa-solid fa-user-tie', color: 'text-orange-400' },                       // Ch.8
            { id: 'simulator', label: 'Case Simulator', desc: '90-Day Turnaround Simulation.', icon: 'fa-solid fa-chess-knight', color: 'text-primary' },                              // Ch.9
            { id: 'future', label: 'Future Bank 2030', desc: 'Simulate your strategy to 2030.', icon: 'fa-solid fa-forward', color: 'text-purple-400', vip: false },                  // Ch.10
            { id: 'feed', label: 'Daily Insight', desc: 'A daily banking example, question and explanation.', icon: 'fa-solid fa-mug-hot', color: 'text-yellow-400', vip: false },        // Academy






            // 2. Calculators & Builders (Forge) — within section, ordered by book chapter
            { id: 'excel', label: 'Excel Auditor', desc: 'Calculate OpEx waste & risk liability.', icon: 'fa-solid fa-file-excel', color: 'text-green-400' },                          // Ch.2
            { id: 'legacy', label: 'Legacy Translator', desc: 'Scan COBOL/SQL for business logic risks.', icon: 'fa-solid fa-code', color: 'text-slate-400', vip: false },              // Ch.2
            { id: 'squad', label: 'Squad Builder', desc: 'Design teams using Brooks Law.', icon: 'fa-solid fa-people-group', color: 'text-indigo-400' },                                // Ch.4
            { id: 'ticker', label: 'Meeting Tax', desc: 'Calculate the real-time cash burn of your meetings.', icon: 'fa-solid fa-money-bill-wave', color: 'text-green-500', vip: false }, // Ch.4
            { id: 'capex', label: 'CapEx Classifier', desc: 'Audit agile tickets against IAS 38 Accounting Standards.', icon: 'fa-solid fa-scale-balanced', color: 'text-green-400', vip: false }, // Ch.5/6
            { id: 'vendor', label: 'Vendor Negotiator', desc: 'Shift contracts from "Time & Materials" to "Shared Outcomes".', icon: 'fa-solid fa-file-signature', color: 'text-yellow-400', vip: false }, // Ch.6
            { id: 'roi', label: 'Lighthouse ROI', desc: 'Estimate first-year return, payback and the cost of delay.', icon: 'fa-solid fa-chart-pie', color: 'text-green-400', vip: false },                         // Ch.7
            { id: 'flow', label: 'Value Stream Calc', desc: 'Measure the hidden waste (Wait Time) in your processes.', icon: 'fa-solid fa-stopwatch', color: 'text-blue-400', vip: false }, // Ch.7
            { id: 'adr', label: 'ADR Builder', desc: 'Create weighted decision matrices and generate Architecture Decision Records.', icon: 'fa-solid fa-scale-unbalanced-flip', color: 'text-indigo-300', vip: false }, // Ch.7
            { id: 'kpi', label: 'Outcome Gen', desc: 'Turn Project Outputs into Business Outcomes.', icon: 'fa-solid fa-wand-magic-sparkles', color: 'text-green-400' },                // Ch.7
            { id: 'sandbox', label: 'API Sandbox', desc: 'Visualize architecture latency.', icon: 'fa-solid fa-shapes', color: 'text-cyan-400' },                                       // cross-cut
            { id: 'library', label: 'Bilingual Library', desc: 'Curated books & tech stack definitions for leaders.', icon: 'fa-solid fa-book-bookmark', color: 'text-cyan-300', vip: false }, // Toolkit B






            // 3. Diagnostics (Radar) — within section, ordered by book chapter
            { id: 'dumbpipe', label: 'Utility Risk', desc: 'Calculate the probability of losing the customer interface.', icon: 'fa-solid fa-link-slash', color: 'text-red-400', vip: false }, // Ch.1
            { id: 'culture', label: 'Debt Monitor', desc: 'Track organizational friction.', icon: 'fa-solid fa-heart-pulse', color: 'text-risk' },                                      // Ch.3
            { id: 'cognitive', label: 'Brain Bandwidth', desc: 'Measure team mental overhead and burnout risk.', icon: 'fa-solid fa-brain', color: 'text-purple-400', vip: false },      // Ch.4
            { id: 'sprintcheck', label: 'Sprint Diagnostic', desc: '60-second pulse check on velocity, creep, and morale.', icon: 'fa-solid fa-heart-pulse', color: 'text-orange-400', vip: false }, // Ch.4
            { id: 'datagov', label: 'Live Data Governance', desc: 'Monitor SLOs, Lineage, and Quality in real-time.', icon: 'fa-solid fa-server', color: 'text-blue-500', vip: false }, // Ch.5
            { id: 'shadow', label: 'Shadow IT Scanner', desc: 'Audit SaaS sprawl and calculate the "Integration Tax".', icon: 'fa-solid fa-ghost', color: 'text-purple-400', vip: false }, // Ch.5
            { id: 'assessment', label: 'Agile Audit', desc: 'Assess maturity across Data/Delivery.', icon: 'fa-solid fa-stethoscope', color: 'text-primary' },                          // Ch.7
            { id: 'dt_tracker', label: 'Transformation ROI', desc: 'Track the J-Curve: Hard costs vs. Soft value realization.', icon: 'fa-solid fa-chart-line', color: 'text-green-400', vip: false }, // Ch.7
            { id: 'talent', label: 'Talent Radar', desc: 'Identify skill gaps in leadership.', icon: 'fa-solid fa-fingerprint', color: 'text-hotpink' },                                // Ch.8
            { id: 'detector', label: 'AI Risk Scanner', desc: 'Mathematically verify AI outputs against Golden Source data.', icon: 'fa-solid fa-user-secret', color: 'text-risk', vip: false }, // Ch.10
            { id: 'adaptation', label: 'Adaptation Health', desc: 'Measure organizational plasticity and rigidity.', icon: 'fa-solid fa-dna', color: 'text-cyan-400', vip: false },     // Ch.10



            
            // 4. Strategy Tools — within section, ordered by book chapter
            { id: 'matrix', label: 'Strategy Matrix', desc: 'Build vs Buy decision framework.', icon: 'fa-solid fa-chess-board', color: 'text-purple-400' },                            // Ch.1
            { id: 'watermelon', label: 'Green Light Detector', desc: 'Detect the "Watermelon Effect" in status reports.', icon: 'fa-solid fa-user-secret', color: 'text-red-500', vip: false }, // Ch.3
            { id: 'lighthouse', label: 'Lighthouse', desc: 'Checklist for pilot success.', icon: 'fa-solid fa-lightbulb', color: 'text-warn' },                                         // Ch.7
            { id: 'translator', label: 'Translator', desc: 'Decode jargon into business value.', icon: 'fa-solid fa-language', color: 'text-blue-400' },                                // Toolkit D
            { id: 'architect', label: 'Architect Console', desc: 'Access High-Level Scripts.', icon: 'fa-solid fa-terminal', color: 'text-[#00ff41]', vip: true }                       // cross-cut
        ],
        
        // ------------------------------------------------------------------
        // METHODS
        // ------------------------------------------------------------------
  

formatTime(seconds) {
    if (!seconds || isNaN(seconds)) return "0:00";
    
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
},
        
// Seek to specific time
seekVideo(sliderValue) {
    Alpine.store('haptics')?.fire('slide');
    const newTime = parseFloat(sliderValue);
    
    if (this.player && this.player.seekTo) {
        this.player.seekTo(newTime, true); // true = allowSeekAhead
        this.videoCurrentTime = newTime; // Update immediately
        
        // If video was paused, play it after seeking
        if (!this.videoPlaying && this.player.playVideo) {
            this.player.playVideo();
        }
    }
},

        // Set volume (0-100)
setPlayerVolume(newVolume) {
    Alpine.store('haptics')?.fire('slide');
    const volume = parseInt(newVolume, 10);
    this.videoVolume = volume;
    
    if (this.player && this.player.setVolume) {
        this.player.setVolume(volume);
        
        // Update mute state
        if (volume === 0) {
            this.videoMuted = true;
        } else {
            this.player.unMute?.();
            this.videoMuted = false;
            this.volumeBeforeMute = volume; // Remember volume when unmuting
        }
    }
},

// Updated toggleVideoPlay method (keep existing but add interval logic)
toggleVideoPlay() {
    Alpine.store('haptics')?.fire('doubleTap');
    if (this.player && this.player.getPlayerState) {
        if (this.videoPlaying) {
            this.player.pauseVideo();
            this.videoPlaying = false;
            
            // Clear interval when paused
            if (this.updateTimeInterval) {
                clearInterval(this.updateTimeInterval);
                this.updateTimeInterval = null;
            }
        } else {
            this.player.playVideo();
            this.videoPlaying = true;
        }
    }
},

// Toggle Fullscreen
toggleFullscreen(elementId) {
    Alpine.store('haptics')?.fire('heavy');
    const targetId = elementId || 'youtube-player-container'; 
    // You might need to add id="youtube-player-container" to your landing page div if it's missing
    
    const el = document.getElementById(targetId) || document.querySelector('.group'); // Fallback
    if (!el) return;

    if (!this.isFullscreen) {
        if (el.requestFullscreen) el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        this.isFullscreen = true;
    } else {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        this.isFullscreen = false;
    }
},

async toggleViewerFullscreen() {
    Alpine.store('haptics')?.fire('heavy');
    const el = document.querySelector('#document-reader .viewer-fullscreen-target');
    if (!el) return;

    try {
        if (this.viewerFullscreen) {
            if (document.exitFullscreen) await document.exitFullscreen();
            else document.webkitExitFullscreen?.();
        } else {
            if (el.requestFullscreen) await el.requestFullscreen();
            else el.webkitRequestFullscreen?.();
        }
    } catch (_) {
        this.viewerFullscreen = false;
    }
},

// Listen for fullscreen changes
initFullscreenListeners() {
    if (this._fullscreenListenersInit) return;
    this._fullscreenListenersInit = true;
    document.addEventListener('fullscreenchange', () => {
        const el = document.fullscreenElement;
        this.isFullscreen = !!el;
        this.viewerFullscreen = !!el && el.classList.contains('viewer-fullscreen-target');
    });

    document.addEventListener('webkitfullscreenchange', () => {
        const el = document.webkitFullscreenElement;
        this.isFullscreen = !!el;
        this.viewerFullscreen = !!el && el.classList.contains('viewer-fullscreen-target');
    });

    document.addEventListener('msfullscreenchange', () => {
        const el = document.msFullscreenElement;
        this.isFullscreen = !!el;
        this.viewerFullscreen = !!el && el.classList.contains('viewer-fullscreen-target');
    });
},

        
// Updated toggleVideoMute method
toggleVideoMute() {
    Alpine.store('haptics')?.fire('tap');
    if (this.player) {
        if (this.videoMuted) {
            if (this.player.unMute) this.player.unMute();
            if (this.player.setVolume) this.player.setVolume(this.volumeBeforeMute || 50);
            
            this.videoMuted = false;
            this.videoVolume = this.volumeBeforeMute || 50;
        } else {
            // Mute and remember current volume
            this.volumeBeforeMute = this.videoVolume;
            
            if (this.player.mute) this.player.mute();
            
            this.videoMuted = true;
            this.videoVolume = 0;
        }
    }
},

acPlayerKey(event) {
    if (this.acPlayerStatus !== 'ready' || event.altKey || event.metaKey || event.ctrlKey || event.target !== event.currentTarget) return;
    switch (event.key.toLowerCase()) {
        case ' ': this.acTogglePlay(); break;
        case 'arrowleft': this.acSeek(Math.max(0, this.acCurrentTime - 5)); break;
        case 'arrowright': this.acSeek(Math.min(this.acDuration, this.acCurrentTime + 5)); break;
        case 'arrowup': this.acSetVolume(Math.min(100, Number(this.acVolume) + 10)); break;
        case 'arrowdown': this.acSetVolume(Math.max(0, Number(this.acVolume) - 10)); break;
        case 'm': this.acToggleMute(); break;
        case 'f': this.toggleFullscreen('academy-player-wrapper'); break;
        default: return;
    }
    event.preventDefault();
},

acTogglePlay() {
    if (this.acPlayerStatus !== 'ready') return;
    Alpine.store('haptics')?.fire('doubleTap');
    if (this.acPlayer && this.acPlayer.getPlayerState) {
        if (this.acPlaying) {
            this.acPlayer.pauseVideo();
            this.acPlaying = false;
            if (this.acUpdateInterval) {
                clearInterval(this.acUpdateInterval);
                this.acUpdateInterval = null;
            }
        } else {
            document.querySelector('#chapter-detail audio')?.pause();
            this.acPlayer.playVideo();
        }
    }
},

acSeek(sliderValue) {
    Alpine.store('haptics')?.fire('slide');
    const newTime = parseFloat(sliderValue);
    if (this.acPlayer && this.acPlayer.seekTo) {
        this.acPlayer.seekTo(newTime, true);
        this.acCurrentTime = newTime;
    }
},

acSetVolume(newVolume) {
    Alpine.store('haptics')?.fire('slide');
    const volume = parseInt(newVolume, 10);
    this.acVolume = volume;
    this.acMuted = volume === 0;
    if (volume > 0) this.acVolumeBeforeMute = volume;
    this.acPlayer?.setVolume?.(volume);
    if (this.acMuted) this.acPlayer?.mute?.();
    else this.acPlayer?.unMute?.();
},

acToggleMute() {
    Alpine.store('haptics')?.fire('tap');
    if (this.acPlayer) {
        if (this.acMuted) {
            if (this.acPlayer.unMute) this.acPlayer.unMute();
            if (this.acPlayer.setVolume) this.acPlayer.setVolume(this.acVolumeBeforeMute || 50);
            this.acMuted = false;
            this.acVolume = this.acVolumeBeforeMute || 50;
        } else {
            this.acVolumeBeforeMute = this.acVolume;
            if (this.acPlayer.mute) this.acPlayer.mute();
            this.acMuted = true;
            this.acVolume = 0;
        }
    }
},

acShowControls() {
    this.acControlsVisible = true;
    if (this.acControlsTimer) clearTimeout(this.acControlsTimer);
    this.acControlsTimer = setTimeout(() => {
        this.acControlsVisible = false;
    }, 3000);
},

  closeTrailer() {
    this.player?.destroy?.();
    this.player = null;
    this.trailerOpen = false;
    this._landingPlayerReady = false;
    this.videoMuted = false;
    this.videoPlaying = false;
    this.videoCurrentTime = 0;
    this.videoDuration = 0;
    clearInterval(this.updateTimeInterval);
    this.updateTimeInterval = null;
  },

  enterApp() {
    window.safeStorage.set('app_entered', 'true');
    const entryUrl = new URL(location.href);
    if (window.isSeriesHome || entryUrl.searchParams.has('welcome')) {
        if (!entryUrl.hash && !entryUrl.searchParams.has('section')) entryUrl.searchParams.set('section','ebook');
        entryUrl.searchParams.delete('welcome');
        // Book 1 gets its own entry, so Back returns to the home page.
        if (window.isSeriesHome) window.BookRoutes.destination({ bookSection: 'ebook' }, entryUrl);
        else history.replaceState(history.state, '', entryUrl);
        window.isSeriesHome = false;
    }

    this.closeTrailer();
    this.showLanding = false;
    this.$nextTick(() => document.getElementById('app-content')?.focus({ preventScroll: true }));
    Alpine.store('haptics')?.fire('heavy');
},

        


        copyToClipboard: copyBookText,


        simulationBrief(id) {
            // Progress refers to resuming unfinished play. Storing a final score
            // or explicitly handing off a checkpoint does not resume on reload.
            if (id === 'omar2015') return 'Business owner · Up to 6 decisions · Progress saved in this browser';
            const brief = ({
                fintechattack: 'Fintech founder · Up to 3 rounds',
                conway: 'Team designer · Open practice',
                escaperoom: 'IT lead · Up to 3 levels · Wins go to the leaderboard',
                silobreaker: 'Operations lead · 3 timed rounds',
                strangler: 'Technology lead · Up to 8 rounds',
                swampescape: 'Data lead · 5 decisions',
                'national-rails': 'Bank strategist · 4 quarters',
                andoncord: 'Team member · 6 rounds',
                workingsoftware: 'Committee chair · 8 quarters',
                clapforred: 'CEO · 5 board meetings',
                redscreen: 'Incident lead · 5 timed decisions',
                bingo: 'Meeting observer · 1 bingo card',
                zombieroom: 'Scrum coach · 5 ceremonies, 3-minute limit',
                auditgame: 'Delivery lead · 8 rounds',
                regsim: 'Compliance lead · 1 regulation, 3 inputs',
                risksim: 'Project lead · 3 rounds with the risk chief',
                govtightrope: 'Governance lead · Up to 6 decisions',
                hirefire: 'Staffing lead · 4 quarters',
                bubblesim: 'Pilot lead · Up to 5 waves',
                lighthousescale: 'Program lead · Up to 6 quarters',
                lighthouseconsole: 'Pilot lead · 12 decisions and a timed demo',
                gemba: 'Visiting executive · 4 questions',
                hipposim: 'Data advocate · 4 executives',
                resistneg: 'Change lead · 3 negotiations',
                bilingual90day: 'Executive · 3 phases, 13 rituals',
                roleplay: 'Chief digital officer · 2–4 replies to the CFO',
                whatif: 'Executive · 2–3 decisions',
                meridianday1: 'Chief digital officer · Up to 8 decisions',
                instantloanmvp: 'Chief digital officer · Up to 12 weekly decisions',
                simulator: 'Chief digital officer · 3 decisions',
                future: 'Bank strategist · 1 strategy, 2 crises',
                aria: 'Rule designer · 1 simulated month',
                selfdrive: 'Account holder · 6 decisions',
                bionicbank: 'Operations lead · 8 processes',
                superbuilder: 'Platform lead · Up to 6 turns'
            })[id];
            return brief ? brief + ' · Progress resets on reload' : '';
        },
        showSimsPreview:false,
        requestedVipTool: null,
        requestedVipChapter: null,
        get requestedAccess() {
            return this.requestedVipTool && Object.values(this.tools).flat().find(t => t.id === this.requestedVipTool);
        },
        showFreeAlternatives() {
            const group = this.currentGroup === 'radar' ? 'radar' : 'forge';
            if (history.state?.bookPracticeChapter) this.clearToolLocation();
            this.dismissVipPrompt();
            this.navigateToSection(group);
            this.$nextTick(() => {
                this.toolQuery = '';
                this.toolFilter = 'free';
                document.getElementById('tool-search')?.focus({ preventScroll: true });
            });
        },
        dismissVipPrompt() {
            clearTimeout(this.vipTimer);
            const chapter = this.requestedVipChapter;
            this.requestedVipChapter = null;
            if (chapter && this.outlineReturn) this.returnToOutline();
            if (this.requestedVipTool && history.state?.bookPracticeChapter && !this.toolRouteId && location.hash === '#tool/' + this.requestedVipTool) {
                history.back();
                return;
            }
            this.vipTerminal.active = false;
            this.vipTerminal._submitting = false;
            Alpine.store('app').vipTerminalActive = false;
            const id = CSS.escape(this.requestedVipTool || '');
            const opener = this.showSimsPreview ? document.getElementById('sims-nav') : chapter ? document.getElementById('academy-vip-unlock') : this.viewMode === 'academy' && this.activeChapterId
                ? document.querySelector('.chapter-exercise[data-exercise="' + id + '"]')
                : document.querySelector('.directory-card[data-tool-id="' + id + '"]');
            this.requestedVipTool = null;
            this.$nextTick(() => (opener || document.querySelector('.section-nav button[aria-current="page"]') || document.querySelector('.welcome-enter'))?.focus({ preventScroll: true }));
        },
        trapVipFocus(event) {
            if (!this.vipTerminal.active || this.vipTerminal.phase!=='prompt') return;
            const controls=Array.from(event.currentTarget.querySelectorAll('a[href],button:enabled,input:enabled'))
                .filter(node=>node.getClientRects().length);
            const first=controls[0], last=controls[controls.length-1];
            if (first && document.activeElement===(event.shiftKey?first:last)) {
                event.preventDefault();
                (event.shiftKey?last:first).focus();
            }
        },
        openVipTerminal(prefill, toolId = null, chapterId = null, preview = false) {
            clearTimeout(this.vipTimer);
            this.showSimsPreview = preview;
            this.requestedVipTool = toolId;
            this.requestedVipChapter = chapterId;
            this.vipTerminal.active = true;
            Alpine.store('app').vipTerminalActive = true;
            this.vipTerminal.phase = 'prompt';
            this.vipTerminal.code = prefill || '';
            this.vipTerminal.result = '';
            this.vipTerminal._submitting = false;
            this.$nextTick(() => {
                const focusInput=attempts=>{
                    if (!this.vipTerminal.active || this.vipTerminal.phase!=='prompt') return;
                    const input=this.$refs.vipInput;
                    if (input?.getClientRects().length) input.focus();
                    else if (attempts>0) requestAnimationFrame(()=>focusInput(attempts-1));
                };
                requestAnimationFrame(()=>focusInput(5));
                if (prefill) this.vipTimer=setTimeout(() => this.submitVipCode(), 600);
            });
        },

        // The door behind the access form. Its wheel follows the code as it is typed.
        drawVaultDoor(host) {
            const { active, phase, code, result } = this.vipTerminal;
            if (!active || phase !== 'prompt') return;
            import(new URL('js/vault-door.js?v=2', document.baseURI)).then(({ draw }) => draw(host, { typed: code.length, granted: result === 'granted' })).catch(() => { host.hidden = true; });
        },
        vaultOpens() {
            return !!document.querySelector('.vault-door.is-drawn') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
        },
        submitVipCode() {
            if (this.vipTerminal._submitting) return;
            if (this.vipTerminal.code.trim() === 'vip_nfc_001') {
                Alpine.store('haptics')?.fire('success');
                this.vipTerminal._submitting = true;
                this.vipTerminal.result = 'granted';
                // Keep the confirmation brief and prevent a dismissed prompt
                // from opening a tool later in the session.
                clearTimeout(this.vipTimer);
                this.vipTimer=setTimeout(() => {
                    if (this.vipTerminal.active && this.vipTerminal._submitting) this.activateVip();
                },this.vaultOpens() ? 1250 : 400);
            } else {
                Alpine.store('haptics')?.fire('error');
                this.vipTerminal.result = 'denied';
                clearTimeout(this.vipTimer);
                this.vipTimer=setTimeout(() => { this.vipTerminal.result = ''; }, 2000);
            }
        },

        activateVip() {
            if (this.isVipMode) return;
            this.isVipMode = true;
            try {
                localStorage.setItem('vip_granted', '1');
                if (!localStorage.getItem('vip_session_start')) {
                    localStorage.setItem('vip_session_start', String(Date.now()));
                }
            } catch(e) {}
            this.unlockEarnedVipChapter();
            // Track VIP unlock achievement
            Alpine.store('gamification')?.trackVipUnlock();
            this.vipTerminal.active = false;
            this.vipTerminal._submitting = false;
            Alpine.store('app').vipTerminalActive = false;
            const group = Object.keys(this.tools).find(key => this.tools[key].some(tool => tool.id === this.requestedVipTool));
            const requested = this.tools[group]?.find(tool => tool.id === this.requestedVipTool);
            this.requestedVipTool = null;
            const chapter = this.requestedVipChapter;
            this.requestedVipChapter = null;
            if (chapter) {
                this.viewMode = 'academy';
                this.openChapter(chapter);
                return;
            }
            if (requested) {
                if (history.state?.bookPracticeChapter && location.hash === '#tool/' + requested.id) this.syncToolLocation();
                else window.BookRoutes.selectTool(this,group,requested);
                return;
            }
            // Take the used code out of the card link, so the page can be reloaded and shared.
            const url = new URL(location.href);
            const card = url.searchParams.has('access');
            if (card) {
                url.searchParams.delete('access');
                history.replaceState(history.state, '', url);
            }
            if (this.showLanding) this.enterApp();
            if (card && location.hash.startsWith('#tool/')) this.syncToolLocation();
            else this.navigateToSection('sims', { replace: card });
        },

        showVipWelcomeBack() {
            this.vipTerminal.active = true;
            Alpine.store('app').vipTerminalActive = true;
            this.vipTerminal.phase = 'welcome';
            setTimeout(() => { 
                this.vipTerminal.active = false;
                Alpine.store('app').vipTerminalActive = false;
            }, 1500);
        },

        lockVipMode() {
            this.isVipMode = false;
            try { localStorage.removeItem('vip_granted'); } catch(e) {}
            this.viewMode = 'tools';
            this.currentGroup = 'radar';
            this.currentTab = 'dashboard';
        },

        // ─── VIP COMMAND PALETTE ──────────────────────────────────
        runVipCommand(cmd) {
            if (!cmd || !cmd.trim()) return;
            const input = cmd.trim();
            const ts = Date.now();
            this.vipConsole.history.push({ type: 'input', text: input, ts });
            Alpine.store('haptics')?.fire('terminal');

            const parts = input.split(/\s+/);
            const command = parts[0].toLowerCase();
            const arg = parts.slice(1).join(' ');
            let output = '';

            switch (command) {
                case '/help':
                    output = [
                        'AVAILABLE COMMANDS:',
                        '  /help            — show this menu',
                        '  /tools           — list all VIP-exclusive tools',
                        '  /stats           — show session stats',
                        '  /export          — download VIP session data as JSON',
                        '  /theme <name>    — switch palette (green|premium)',
                        '  /audio <on|off>  — toggle sonification engine',
                        '  /mood <name>     — warm|focused|playful|melancholy|intense|clear',
                        '  /lock            — exit VIP mode',
                        '  /clear           — clear terminal history',
                        '  /secret          — ???',
                    ].join('\n');
                    break;
                case '/tools':
                    const allTools = Object.keys(this.tools || {}).flatMap(g => (this.tools[g] || []).map(t => ({...t, group: g})));
                    const vipTools = allTools.filter(t => t.vip);
                    output = [
                        `VIP-EXCLUSIVE TOOLS (${vipTools.length}):`,
                        ...vipTools.map(t => `  [${t.group.toUpperCase()}] ${t.id.padEnd(20)} ${t.label}`),
                        '',
                        `SIMS GROUP (full VIP access): ${(this.tools?.sims || []).length} simulations`
                    ].join('\n');
                    break;
                case '/stats':
                    const sessionStart = parseInt(localStorage.getItem('vip_session_start') || Date.now(), 10);
                    const uptimeMin = Math.floor((Date.now() - sessionStart) / 60000);
                    const xp = Alpine.store('gamification')?.xp || 0;
                    const rank = Alpine.store('gamification')?.rank?.title || 'Initiate';
                    output = [
                        'SESSION STATS:',
                        `  UPTIME:  ${uptimeMin} min`,
                        `  XP:      ${xp.toLocaleString()}`,
                        `  RANK:    ${rank}`,
                        `  TIER:    ARCHITECT`,
                        `  TOOLS:   ${Object.values(this.tools || {}).flat().length} unlocked`,
                    ].join('\n');
                    break;
                case '/export':
                    try {
                        const data = {
                            vip_granted: localStorage.getItem('vip_granted'),
                            vip_session_start: localStorage.getItem('vip_session_start'),
                            xp: Alpine.store('gamification')?.xp || 0,
                            rank: Alpine.store('gamification')?.rank?.title || null,
                            console_history: this.vipConsole.history.slice(-20),
                            exported_at: new Date().toISOString()
                        };
                        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `vip-session-${Date.now()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        output = '[OK] Session data exported to vip-session-*.json';
                    } catch (e) {
                        output = '[ERROR] Export failed: ' + e.message;
                    }
                    break;
                case '/theme':
                    if (arg === 'green' || arg === 'premium') {
                        this.vipConsole.theme = arg;
                        output = `[OK] Theme switched to: ${arg}`;
                    } else {
                        output = '[ERROR] Usage: /theme <green|premium>';
                    }
                    break;
                case '/audio': {
                    const store = Alpine.store('audio');
                    if (!store) { output = '[ERROR] Audio engine unavailable.'; break; }
                    if (arg === 'on')        { store.enable();  output = '[OK] Sonification engine ONLINE. Click or move to hear.'; }
                    else if (arg === 'off')  { store.disable(); output = '[OK] Sonification engine OFFLINE.'; }
                    else                     { output = `[INFO] audio=${store.enabled ? 'on' : 'off'}, ready=${store.ready}. Usage: /audio <on|off>`; }
                    break;
                }
                case '/mood': {
                    const store = Alpine.store('mood');
                    if (!store) { output = '[ERROR] Mood engine unavailable.'; break; }
                    const valid = ['warm', 'focused', 'playful', 'melancholy', 'intense'];
                    if (arg === 'clear') { store.clearOverride(); output = `[OK] Mood override cleared. Current: ${store.current}`; }
                    else if (valid.indexOf(arg) >= 0) { store.set(arg); output = `[OK] Mood locked to: ${arg}`; }
                    else { output = `[INFO] Current mood: ${store.current}. Usage: /mood <${valid.join('|')}|clear>`; }
                    break;
                }
                case '/lock':
                    output = '[OK] Locking terminal... goodbye, Architect.';
                    this.vipConsole.history.push({ type: 'output', text: output, ts: Date.now() });
                    setTimeout(() => this.lockVipMode(), 800);
                    this.vipConsole.command = '';
                    this._persistVipHistory();
                    return;
                case '/clear':
                    this.vipConsole.history = [];
                    this.vipConsole.command = '';
                    this._persistVipHistory();
                    return;
                case '/secret':
                    output = '[???] ACHIEVEMENT UNLOCKED: "The Curious Architect"';
                    Alpine.store('haptics')?.fire('prestige');
                    this.$nextTick(() => {
                        const consoleEl = document.querySelector('[x-show="currentTab === \'architect\'"]');
                        if (consoleEl && typeof APP_ANIM !== 'undefined' && APP_ANIM.animateConfettiBurst) {
                            APP_ANIM.animateConfettiBurst(consoleEl, ['#06b6d4', '#fbbf24', '#ec4899', '#8b5cf6']);
                        }
                    });
                    break;
                default:
                    output = `[ERROR] Unknown command: ${command}. Type /help for options.`;
                    Alpine.store('haptics')?.fire('error');
            }

            this.vipConsole.history.push({ type: 'output', text: output, ts: Date.now() });
            this.vipConsole.command = '';
            // Keep only last 40 entries
            if (this.vipConsole.history.length > 40) {
                this.vipConsole.history = this.vipConsole.history.slice(-40);
            }
            this._persistVipHistory();

            this.$nextTick(() => {
                const pane = document.querySelector('.vip-console-history');
                if (pane) pane.scrollTop = pane.scrollHeight;
            });
        },

        _persistVipHistory() {
            try {
                localStorage.setItem('vip_console_history', JSON.stringify(this.vipConsole.history.slice(-20)));
            } catch (e) {}
        },

        _loadVipHistory() {
            try {
                const saved = localStorage.getItem('vip_console_history');
                if (saved) this.vipConsole.history = JSON.parse(saved);
            } catch (e) {}
        },

        handleNavClick(tab) {
            this.currentTab = tab;
            this.mobileMenuOpen = false;
            this.$nextTick(() => {
                if (tab === 'talent') this.updateTalentChart();
                if (tab === 'assessment' && this.assessmentSubmitted) this.updateGapChart();
                if (tab === 'culture') this.culturalMonitor.renderChart();
            });
        },


        copyChallengeLink() {
            const scores = this.assessmentData.flatMap(s => s.questions.map(q => q.score));
            const payload = btoa(JSON.stringify({ scores, title: "Executive Peer" }));
            const url = `${window.location.origin}${window.location.pathname}?challenger=${payload}`;
            this.copyToClipboard(url, "Challenge Link");
        },

        // ------------------------------------------------------------------
        // STANDARD PDF REPORT GENERATOR
        // ------------------------------------------------------------------
        async generatePDF() {
            let jsPDF;
            try { ({ jsPDF } = await window.requirePdfExport()); }
            catch { _toast("PDF unavailable. Check your connection and retry the download.", 'error'); return; }
            const doc = new jsPDF();
            
            // 1. Get Scores
            const score = this.calculateScore.total;
            const result = this.getAssessmentResult();
            
            // 2. Define Colors
            const darkBg = [15, 23, 42]; 
            const offWhite = [241, 245, 249]; 
            const grey = [148, 163, 184];
            let accentColor;
            
            // Match color to score bucket
            if (score <= 40) accentColor = [248, 113, 113]; // Red
            else if (score <= 60) accentColor = [251, 191, 36]; // Yellow
            else accentColor = [74, 222, 128]; // Green

            // 3. Draw PDF
            // Background
            doc.setFillColor(...darkBg); 
            doc.rect(0, 0, 210, 297, "F");
            
            // Header
            doc.setTextColor(...accentColor); 
            doc.setFont("helvetica", "bold"); 
            doc.setFontSize(14); 
            doc.text("THE BILINGUAL EXECUTIVE TOOLKIT // AUDIT REPORT", 20, 20);
            
            doc.setTextColor(...grey); 
            doc.setFont("helvetica", "normal"); 
            doc.setFontSize(10); 
            doc.text(`GENERATED: ${new Date().toLocaleString().toUpperCase()}`, 20, 28);
            
            doc.setDrawColor(...grey); 
            doc.line(20, 35, 190, 35);
            
            // Score
            doc.setFontSize(60); 
            doc.setTextColor(...accentColor); 
            doc.text(`${score} / 75`, 20, 60);
            
            // Title & Description
            doc.setFontSize(22); 
            doc.setTextColor(...offWhite); 
            doc.text(result.title, 20, 75);
            
            doc.setFontSize(12); 
            doc.setTextColor(...grey); 
            doc.text(doc.splitTextToSize(result.desc, 170), 20, 85);
            
            // Veto Warnings
            if(this.calculateScore.isSafetyVeto) {
                doc.setTextColor(248, 113, 113);
                doc.text("!!! SAFETY VETO APPLIED: SCORE CAPPED AT 40", 20, 110);
                doc.setFontSize(10);
                doc.text("Reason: Low Psychological Safety detected.", 20, 116);
            }
            
            // 4. Save
            doc.save("Executive_Audit_Report.pdf");
        },

        // ------------------------------------------------------------------
        // ROADMAP GENERATOR
        // ------------------------------------------------------------------
        async generateRoadmap() {
            let jsPDF;
            try { ({ jsPDF } = await window.requirePdfExport()); }
            catch { _toast("PDF unavailable. Check your connection and retry the download.", 'error'); return; }
            const doc = new jsPDF();
            
            // 1. GET SCORES
            const dataScore = this.assessmentData[0].questions.reduce((a,b)=>a+b.score,0);
            const deliveryScore = this.assessmentData[1].questions.reduce((a,b)=>a+b.score,0);
            const cultureScore = this.assessmentData[2].questions.reduce((a,b)=>a+b.score,0);
            const { total, isSafetyVeto, isManualDrag } = this.calculateScore;
            
            // 2. DIAGNOSE THE "BURNING PLATFORM" (Weakest Link)
            // Five answers of 1 to 5 give a section 5 to 25. Below 15 its average is under 3.
            // When no section is that low, a veto or penalty still points to its own section.
            const weakest = Math.min(cultureScore, dataScore, deliveryScore);
            const weak = weakest < 15;
            let focusArea = "General Optimization";
            let chapterRef = "Chapter 7: The Playbook";
            let specificTask = "Launch a Lighthouse Pilot";
            
            if (weak ? cultureScore === weakest : isSafetyVeto) {
                focusArea = "Toxic Culture";
                chapterRef = "Chapter 3: Cultural Debt & Chapter 8: Leadership";
                specificTask = "Run a 'Bad News' Audit (kill the Green Light lies).";
            } else if (weak && dataScore === weakest) {
                focusArea = "Data Swamp";
                chapterRef = "Chapter 2: Data Millstone & Chapter 5: Governance";
                specificTask = "Map the 'Horror Path' of a single report.";
            } else if (weak || isManualDrag) {
                focusArea = "Waterfall Process";
                chapterRef = "Chapter 4: Agile Mindset & Chapter 6: Project to Product";
                specificTask = "Automate one compliance check in the CI/CD pipeline.";
            }

            // 3. GENERATE PDF DESIGN
            
            // Header / Navy Background
            doc.setFillColor(21, 34, 56); // #152238 (Navy)
            doc.rect(0, 0, 210, 40, "F");
            
            doc.setTextColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
        
            // Dynamic Title Logic
            const title = this.teamManager && this.teamManager.activeTeam 
                ? `TEAM PLAYBOOK: ${this.teamManager.activeTeam.name.toUpperCase()}` 
                : "TRANSFORMATION PLAYBOOK";
            
            // A team name can be long, or in a script the built-in PDF fonts do not have.
            // Shrink it to fit, then wrap. Such letters are drawn the way the browser shows them.
            const { needsShaping, shapedText } = window.PdfText;
            const complex = needsShaping(title);
            let size = 22;
            let shaped = shapedText(size, true);
            doc.setFontSize(size);
            while (size > 12 && (complex ? shaped.width(title) : doc.getTextWidth(title)) > 180) {
                doc.setFontSize(--size);
                shaped = shapedText(size, true);
            }
            const titleLines = complex ? shaped.wrap(title, 180) : doc.splitTextToSize(title, 180);
            if (titleLines.length > 2) titleLines.splice(1, titleLines.length, titleLines[1] + '...');
            titleLines.forEach((line, i) => {
                const y = titleLines.length > 1 ? 14 + i * 7 : 20;
                if (complex) shaped.draw(doc, line, 105, y, 'center', '#ffffff');
                else doc.text(line, 105, y, null, "center");
            });
            
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text("Generated by The Bilingual Executive App", 105, 30, null, "center");

            // Score Summary
            doc.setTextColor(0, 0, 0);
            doc.setFontSize(14);
            doc.text(`Total Maturity Score: ${total}/75`, 20, 55);

                        if (this.teamManager && this.teamManager.activeTeam) {
                doc.setFontSize(10);
                doc.setTextColor(100, 100, 100);
                doc.text(`Team Alignment: ${this.teamManager.alignmentScore}%`, 20, 62);
            }

            
            // The Diagnosis
            doc.setFontSize(12);
            doc.setTextColor(100, 100, 100);
            doc.text("PRIMARY BOTTLENECK DETECTED:", 20, 70);
            
            doc.setTextColor(239, 68, 68); // Red for risk
            doc.setFont("helvetica", "bold");
            doc.setFontSize(16);
            doc.text(focusArea.toUpperCase(), 20, 80);

            // 90-Day Plan Box
            doc.setDrawColor(46, 139, 131); // Teal
            doc.setLineWidth(1);
            doc.rect(15, 90, 180, 130);

            doc.setTextColor(46, 139, 131); // Teal
            doc.setFontSize(14);
            doc.text("YOUR 90-DAY ACTION PLAN", 105, 100, null, "center");

            // Days 1-30
            doc.setTextColor(0,0,0);
            doc.setFontSize(12);
            doc.text("DAYS 1-30: DIAGNOSE & PROTECT", 25, 115);
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(`- Read ${chapterRef}.`, 30, 122);
            doc.text(`- ACTION: ${specificTask}`, 30, 128);
            doc.text("- Identify your 'Lighthouse' pilot team.", 30, 134);

            // Days 31-60
            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.text("DAYS 31-60: THE LIGHTHOUSE", 25, 150);
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text("- Establish the 'Regulatory Sandbox' (Waiver).", 30, 157);
            doc.text("- Deploy first MVP to internal users.", 30, 163);
            doc.text("- Kill one 'Zombie Project' to free up budget.", 30, 169);

            // Days 61-90
            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.text("DAYS 61-90: SHOW & SCALE", 25, 185);
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text("- Conduct the 'Live Demo' in the Boardroom.", 30, 192);
            doc.text("- Measure 'Time to Value' vs old process.", 30, 198);
            doc.text("- Recruit first 'Bilingual' Product Owner.", 30, 204);

            // Footer
            doc.setFont("helvetica", "italic");
            doc.setTextColor(150, 150, 150);
            doc.text("This plan is automated. Execution is human. Good luck.", 105, 280, null, "center");

            doc.save("Bilingual_Transformation_Map.pdf");
        },

updateTalentChart() {
    // Wait for DOM to be ready
    setTimeout(() => {
        const ctx = document.getElementById('talentChart');
        if (!ctx) {
            console.error("Talent chart canvas not found");
            return;
        }
        
        // Destroy old chart if exists
        if (this.talentChartInstance) {
            this.talentChartInstance.destroy();
        }
        
        // Get current skill values
        const labels = this.talentSkills.map(s => s.label);
        const values = this.talentSkills.map(s => s.val);
        const bilingualStandard = [4, 5, 5, 4, 4]; // Ideal shape
        
        // Create new chart
        const isLight = document.documentElement.getAttribute('data-theme') === 'light';
        const gridColor = isLight ? 'rgba(0,0,0,0.12)' : '#334155';
        const labelColor = isLight ? '#1e293b' : '#f1f5f9';
        const youColor = isLight ? '#be185d' : '#f472b6';
        const youBg = isLight ? 'rgba(190,24,93,0.15)' : 'rgba(244,114,182,0.2)';
        const stdColor = isLight ? '#64748b' : '#475569';
        const stdBg = isLight ? 'rgba(100,116,139,0.08)' : 'rgba(148,163,184,0.1)';

        this.talentChartInstance = window.ChartHelpers.mount(ctx, {
            type: 'radar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'You',
                        data: values,
                        backgroundColor: youBg,
                        borderColor: youColor,
                        borderWidth: 2,
                        pointBackgroundColor: isLight ? youColor : '#fff',
                        pointBorderColor: youColor,
                        pointRadius: 4
                    },
                    {
                        label: 'Bilingual Standard',
                        data: bilingualStandard,
                        backgroundColor: stdBg,
                        borderColor: stdColor,
                        borderWidth: 2,
                        borderDash: [5, 5],
                        pointRadius: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: {
                        beginAtZero: true,
                        min: 0,
                        max: 5,
                        ticks: {
                            stepSize: 1,
                            display: false
                        },
                        grid: {
                            color: gridColor
                        },
                        angleLines: {
                            color: gridColor
                        },
                        pointLabels: {
                            color: labelColor,
                            font: {
                                size: 10,
                                weight: isLight ? '600' : '400',
                                family: '"JetBrains Mono", monospace'
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });
    }, 100);
},

    

        updateGapChart() {
            this.$nextTick(() => {
                const ctx = document.getElementById('gapChart');
                if (!ctx || !ctx.getContext) return;
                if (this.gapChartInstance) this.gapChartInstance.destroy();
                if (!this.challengerData || !this.challengerData.scores) return;

                const my = [
                    this.assessmentData[0].questions.reduce((a,b)=>a+b.score,0),
                    this.assessmentData[1].questions.reduce((a,b)=>a+b.score,0),
                    this.assessmentData[2].questions.reduce((a,b)=>a+b.score,0)
                ];

                const cs = this.challengerData.scores;
                const ch = [
                    cs.slice(0,5).reduce((a,b)=>a+b,0), 
                    cs.slice(5,10).reduce((a,b)=>a+b,0), 
                    cs.slice(10,15).reduce((a,b)=>a+b,0)
                ];

                this.gapChartInstance = window.ChartHelpers.mount(ctx, {
                    type: 'radar', 
                    data: { 
                        labels: ['Data', 'Delivery', 'Culture'], 
                        datasets: [
                            { label: 'You', data: my, borderColor: '#4ade80', backgroundColor: 'rgba(74, 222, 128, 0.2)' }, 
                            { label: 'Challenger', data: ch, borderColor: '#f472b6', backgroundColor: 'rgba(244, 114, 182, 0.2)' }
                        ] 
                    }, 
                    options: { 
                        scales: { 
                            r: { min: 0, max: 25, grid: { color: '#334155' }, angleLines: { color: '#334155' } } 
                        } 
                    } 
                });
            });
        },

        // ------------------------------------------------------------------
        // STATIC DATA
        // ------------------------------------------------------------------
        assessmentData: [
            { title: "Data Velocity", questions: [{text:"Accessibility",score:3,desc:"Can devs get data without a ticket?"},{text:"Quality",score:3,desc:"Is data trusted?"},{text:"Ownership",score:3,desc:"Is ownership clear?"},{text:"Architecture",score:3,desc:"Mesh or Monolith?"},{text:"Trust",score:3,desc:"Single source of truth?"}] },
            { title: "Agile Delivery", questions: [{text:"Funding",score:3,desc:"Projects or Value Streams?"},{text:"Releases",score:3,desc:"Monthly or Daily?"},{text:"Architecture",score:3,desc:"Decoupled?"},{text:"Compliance",score:3,desc:"Manual (1) or Auto (5)?"},{text:"Vendors",score:3,desc:"Partners or Body Shop?"}] },
            { title: "Culture", questions: [{text:"Literacy",score:3,desc:"Does ExCo understand Tech?"},{text:"Safety",score:3,desc:"Is failure punished?"},{text:"Decisions",score:3,desc:"HiPPO or Data?"},{text:"Silos",score:3,desc:"Functional or Squads?"},{text:"Talent",score:3,desc:"Mercenaries or Missionaries?"}] }
        ],
        
        get calculateScore() {
            let total = 0;
            this.assessmentData.forEach(s => s.questions.forEach(q => total += q.score));
            let safety = this.assessmentData[2].questions[1].score;
            let compliance = this.assessmentData[1].questions[3].score;
            if(compliance <= 2) total = Math.floor(total * 0.8); 
            if(safety <= 2) total = Math.min(total, 40);
            return { total, isSafetyVeto: safety<=2, isManualDrag: compliance<=2 };
        },

        // --- NEW: GENERATE STRATEGIC AUDIT PROMPT ---
        generateAuditPrompt() {
            // 1. Get Section Scores
            const dataScore = this.assessmentData[0].questions.reduce((a,b)=>a+b.score,0);
            const deliveryScore = this.assessmentData[1].questions.reduce((a,b)=>a+b.score,0);
            const cultureScore = this.assessmentData[2].questions.reduce((a,b)=>a+b.score,0);
            const total = this.calculateScore.total;

            // 2. Identify the "Burning Platform" (Lowest Score)
            const scores = [
                { id: 'Data Velocity', val: dataScore, msg: "Data is a bottleneck. We cannot get insights fast enough." },
                { id: 'Agile Delivery', val: deliveryScore, msg: "Time-to-Market is too slow. Manual gates are killing velocity." },
                { id: 'Organizational Culture', val: cultureScore, msg: "Culture is fear-based. Information flow is blocked." }
            ];
            const weakness = scores.sort((a,b) => a.val - b.val)[0];

            // 3. Build the Generic Prompt
            return `ACT AS: A Chief Strategy Officer presenting to the Board.

## THE CONTEXT (AUDIT DATA)
I have assessed our maturity (Scale 0-75).
- **TOTAL SCORE:** ${total}/75
- **Data Score:** ${dataScore}/25
- **Delivery Score:** ${deliveryScore}/25
- **Culture Score:** ${cultureScore}/25

## THE CRITICAL BOTTLENECK
The assessment identifies **${weakness.id}** as our primary risk factor.
Context: ${weakness.msg}

## YOUR TASK
Generate a **Strategic Executive Brief** (Structured Report).
1. **The Executive Summary:** State the problem in financial terms (Cost of Delay, Risk Exposure), avoiding technical jargon.
2. **The Strategic Pivot:** Propose 1 radical structural change to fix ${weakness.id}.
3. **The 30-Day Roadmap:** Bullet points for immediate execution.

TONE: Professional, objective, high-agency.`;
        },
        
        
        getAssessmentResult() {
            const s = this.calculateScore.total;
            if (s <= 40) return { title: "DANGER ZONE", desc: "Data Swamp. Stop buying AI. Fix culture first." };
            if (s <= 60) return { title: "TRANSITIONING", desc: "Pockets of agility exist but are crushed by legacy governance." };
            return { title: "AGILE BANK", desc: "Market Leader capability. Data flows fast." };
        },

        
        getAssessmentColor() { 
            const s = this.calculateScore.total; 
            return s<=40?'text-risk':s<=60?'text-warn':'text-primary'; 
        },
        
        async finishAssessment() { 
            if (this.assessmentSubmitted) return;
            this.assessmentSubmitted = true; 
            Alpine.store('gamification')?.trackAssessment();
            this.$nextTick(() => {
                const report = this.$refs.auditReport;
                report?.focus({preventScroll:true});
                report?.scrollIntoView({block:'start', behavior:'instant'});
            });

            // 1. NEW: Sync with Team Dashboard (if active)
            if (this.teamManager && this.teamManager.activeTeam && !window.RunReview?.isPreview('assessment')) {
                const simpleScores = this.assessmentData.flatMap(s => s.questions.map(q => q.score));
                // We use await here to ensure data is sent before potentially navigating away
                await this.teamManager.submitScore(simpleScores, this.selectedTitle, this.calculateScore.total);
            }

            // 2. EXISTING: Update Gap Chart (if in Challenger Mode)
            if (this.challengerData) {
                this.$nextTick(() => this.updateGapChart()); 
            }
        },
        
        resetAssessment() { 
            this.assessmentSubmitted = false; 
            this.percentileResult = null;
            this.teamManager.submission = null;
            window.browserSecret.forget('bilingual_team_answer'); // The next answers count as a new respondent.
            window.safeStorage.remove('bilingual_team_role');
            try { localStorage.removeItem('bilingual_scores'); } catch(e){} 
            this.assessmentData.forEach(s => s.questions.forEach(q => q.score = 3)); 
        },

async submitAndBenchmark() {
            if (!this.assessmentSubmitted || window.RunReview?.isPreview('assessment')) {
                _toast("Review and confirm your scores before submitting a benchmark.", "warning");
                return;
            }
            // 1. Validation
            if (!this.selectedIndustry || !this.selectedTitle) {
                _toast("Please select Organization Type and Role before benchmarking.", 'warning');
                return;
            }

            this.benchmarkLoading = true;
            const myScore = this.calculateScore.total;
            let total = 0;
            let higher = 0;

            try {
                if (!this.supabase) throw new Error("Supabase not initialized");
                // 2. Upload your score
                await this.supabase.from('benchmarks').insert({ 
                    score: myScore, 
                    industry: this.selectedIndustry 
                });

                // 3. Get counts from DB
                const { count: dbTotal } = await this.supabase
                    .from('benchmarks')
                    .select('*', { count: 'exact', head: true });
                
                const { count: dbHigher } = await this.supabase
                    .from('benchmarks')
                    .select('*', { count: 'exact', head: true })
                    .gt('score', myScore);

                if (dbTotal == null || dbHigher == null) throw new Error("Database returned null");
                total = dbTotal;
                higher = dbHigher;
            } catch (err) {
                // Without the real audits there is nothing to rank against.
                console.warn("Benchmark unavailable:", err);
                _toast("Could not connect to benchmark database.", 'error');
                this.benchmarkLoading = false;
                return;
            }

            // 4. A handful of audits says nothing about the market
            this.totalBenchmarks = total;
            const minimum = 10;
            if (total < minimum) {
                this.percentileResult = {
                    rank: 'Not ranked yet',
                    msg: `A ranking needs at least ${minimum} audits. Audits so far: ${total}.`
                };
                this.benchmarkLoading = false;
                return;
            }

            // 5. Your place counts from the top. Only a higher score ranks ahead of you, a tie does not.
            const percentile = Math.min(100, Math.max(1, Math.round((higher + 1) / total * 100)));

            // 6. Generate Message based on Percentile
            let msg = "";
            if (percentile <= 20) msg = "You are leading the market. Your architecture is an asset.";
            else if (percentile >= 50) msg = "You are lagging behind the Fintech Tsunami. Immediate intervention required.";
            else msg = "You are in the pack. Transformation is critical to survive.";

            // 7. Display Result
            this.percentileResult = { ranked: true, rank: `Top ${percentile}%`, msg: msg };
            this.benchmarkLoading = false;
        },
        
        getMatrixResult() {
            const { x, y } = this.matrixCoords;
            if (y > 60 && x < 40) return { strategy: "BUILD", desc: "Critical IP. High value, low complexity. Keep in-house." };
            if (y > 60 && x >= 40) return { strategy: "BUY", desc: "High value but hard to build. Buy speed (SaaS/Partner)." };
            if (y <= 60 && x >= 60) return { strategy: "OUTSOURCE", desc: "Non-core commodity. Use standard off-the-shelf tools." };
            return { strategy: "DEPRIORITIZE", desc: "Low value. Don't waste resources." };
        },

        // --- NEW: MATRIX AI PROMPT GENERATOR ---
        generateMatrixPrompt() {
            const x = this.matrixCoords.x;
            const y = this.matrixCoords.y;
            const result = this.getMatrixResult();

            // 1. Diagnose the specific strategic implication
            let rationale = "";
            let risk = "";

            if (y > 60 && x < 40) { 
                // BUILD (High Imp, Low Comp)
                rationale = "This is our 'Secret Sauce'. It differentiates us in the market and is feasible to build in-house.";
                risk = "Risk: Over-engineering. We must ensure we don't build a 'Gold Plated' solution.";
            } else if (y > 60 && x >= 40) {
                // PARTNER/BUY (High Imp, High Comp)
                rationale = "This is critical, but too complex to build from scratch. Speed is the priority.";
                risk = "Risk: Vendor Lock-in. We need a strong API abstraction layer to protect our core.";
            } else if (y <= 60 && x >= 60) {
                // OUTSOURCE (Low Imp, High Comp)
                rationale = "This is 'Plumbing'. It's hard to do but adds zero customer value. It's a commodity.";
                risk = "Risk: Distraction. Every hour our best engineers spend on this is an hour lost on innovation.";
            } else {
                // DEPRIORITIZE (Low Imp, Low Comp)
                rationale = "This is a 'Nice to Have'. Low value return.";
                risk = "Risk: Opportunity Cost. We should not be spending budget here.";
            }

            return `ACT AS: A Chief Technology Officer (CTO) and Investment Committee Advisor.

## THE DECISION CONTEXT (BUILD vs BUY)
We are evaluating a technology initiative. I have mapped it on the Strategy Matrix:
- **Strategic Importance:** ${y}% (Does it differentiate us?)
- **Technical Complexity:** ${x}% (How hard is it to build?)

## THE VERDICT: "${result.strategy}"
${result.desc}

## LOGIC
- **Rationale:** ${rationale}
- **Primary Risk:** ${risk}

## YOUR MISSION
Draft a **Decision Memo** for the CFO/Board to approve this path.
1. **The Executive Summary:** Clearly state why we are choosing to ${result.strategy}.
2. **The Financial Case:** Explain the ROI logic (e.g., if Building: "Why Capitalizing this IP creates asset value." | If Buying: "Why OpEx is better than slowing down market entry.").
3. **The Guardrails:** Define 3 constraints to ensure this project doesn't spiral out of control.

TONE: Decisive, fiscally responsible, and technically sound.`;
        },
        
        getCompassResult() {
            const { x, y } = this.compassCoords;
            if (y > 50 && x > 50) return { title: "INNOVATION LEADER (NE)", desc: "Fast growth, but check your safety brakes." };
            if (y <= 50 && x <= 50) return { title: "TRADITIONAL BANKER (SW)", desc: "Safe and cheap, but you are slowly dying." };
            if (y > 50 && x <= 50) return { title: "RISK TAKER (NW)", desc: "High value but high control. Hard to sustain." };
            return { title: "DIGITAL FACTORY (SE)", desc: "Fast execution, but are you building the right thing?" };
        },

        // --- NEW: COMPASS AI PROMPT GENERATOR ---
        generateCompassPrompt() {
            const x = this.compassCoords.x;
            const y = this.compassCoords.y;
            const result = this.getCompassResult();

            // 1. Diagnose the specific quadrant problem
            let diagnosis = "";
            let strategy = "";

            if (y > 50 && x > 50) { 
                // NE: Innovation Leader
                diagnosis = "We are moving fast and building high-value products, BUT we risk 'Burnout' or 'reckless scaling'.";
                strategy = "Focus on 'Sustainable Pace' and 'Platform Stability' to ensure we don't crash.";
            } else if (y <= 50 && x <= 50) {
                // SW: Traditional Banker
                diagnosis = "We are stuck in 'Analysis Paralysis'. Low speed, cost-cutting focus. We are slowly becoming irrelevant.";
                strategy = "We need a 'Regulatory Sandbox' to test ideas faster without waiting for permission.";
            } else if (y > 50 && x <= 50) {
                // NW: The Perfectionist / Risk Taker
                diagnosis = "We build great things, but we build them too slowly. We are gold-plating features.";
                strategy = "Adopt 'MVP Mindset'. Ship imperfect code faster to get market feedback.";
            } else {
                // SE: Digital Factory
                diagnosis = "We are shipping features fast, but they don't move the P&L needle. We are a 'Feature Factory'.";
                strategy = "Stop measuring 'Velocity'. Start measuring 'Outcome'. Kill low-value projects.";
            }

            return `ACT AS: A Chief Digital Officer and Strategy Consultant.

## THE TELEMETRY (MY COMPASS POSITION)
I have plotted my organization's execution style on a matrix:
- **Vertical Axis (North/South):** ${y > 50 ? "High Business Value" : "Cost Center Focus"} (${y}%)
- **Horizontal Axis (West/East):** ${x > 50 ? "High Speed/Velocity" : "Risk Averse/Control"} (${x}%)

## THE DIAGNOSIS: "${result.title}"
${result.desc}
${diagnosis}

## YOUR MISSION
Draft a **Strategic Pivot Memo** for the Executive Committee.
1. **The Reality Check:** Explain why our current position of "${result.title}" is dangerous in the long run.
2. **The Pivot:** Detail the specific ${strategy}
3. **The Culture Hack:** Give me one specific phrase to ban in meetings (e.g., "We've always done it this way") and one phrase to start using.

TONE: Visionary, urgent, but grounded in banking reality.`;
        },

        
        getLighthouseStatus() {
            const c = this.lighthouseData.filter(i=>i.checked).length;
            if(c===10) return {title:"GREEN LIGHT", desc:"Launch.", text:"text-primary", border:"border-primary bg-primary/10", bg:"bg-primary/20"};
            if(c>=8) return {title:"AMBER LIGHT", desc:"Proceed with caution.", text:"text-warn", border:"border-warn bg-warn/10", bg:"bg-warn/20"};
            return {title:"RED LIGHT", desc:"STOP.", text:"text-risk", border:"border-risk bg-risk/10", bg:"bg-risk/20"};
        },

        dictionary: [ 
            { banker: "Technical Debt", tech: "Legacy Refactoring", translation: "Interest on past shortcuts. It's making your P&L brittle." }, 
            { banker: "Op-Ex Efficiency", tech: "CI/CD Pipeline", translation: "Automated work that replaces manual human error." }, 
            { banker: "Market Responsiveness", tech: "Microservices", translation: "Breaking the bank into Legos so we can change one part without breaking the rest." }, 
            { banker: "Data Governance", tech: "Data Mesh", translation: "Moving from a central bottleneck to decentralized ownership." }, 
            { banker: "Business Continuity", tech: "Chaos Engineering", translation: "Testing the bank by intentionally breaking things to ensure it survives real disasters." } 
        ],
        
        get filteredDictionary() { 
            const q = this.translatorQuery.trim().toLowerCase();
            return this.dictionary.filter(i => i.banker.toLowerCase().includes(q) || i.tech.toLowerCase().includes(q) || i.translation.toLowerCase().includes(q)); 
        },

  // ---  LIGHTHOUSE ---

        lighthouseData: [
            {category:"Value",text:"Customer Facing?"},
            {category:"Value",text:"Solving Pain?"},
            {category:"Value",text:"Unarguable Metric?"},
            {category:"Feasibility",text:"Decoupled?"},
            {category:"Feasibility",text:"Anti-Scope Defined?"},
            {category:"Feasibility",text:"MVP in 90 Days?"},
            {category:"Ecosystem",text:"Two-Pizza Team?"},
            {category:"Ecosystem",text:"Sandbox Waiver?"},
            {category:"Ecosystem",text:"Zero Dependencies?"},
            {category:"Ecosystem",text:"Air Cover?"}
        ].map(i=>({...i, checked:false})),
        
        lighthouseCount() { 
            return this.lighthouseData.filter(i=>i.checked).length; 
        },

        reviewAiPrompt,

        generateLighthousePrompt() {
            const score = this.lighthouseCount();
            const status = this.getLighthouseStatus();
            
            // 1. Identify specific gaps
            const missingItems = this.lighthouseData
                .filter(i => !i.checked)
                .map(i => `[MISSING] ${i.category}: ${i.text}`)
                .join("\n");

            // 2. Determine Strategy based on Score
            let strategy = "";
            let action = "";

            if (score === 10) {
                strategy = "GO FOR LAUNCH. The initiative is fully bilingual (Valuable + Feasible).";
                action = "Draft a 'Launch Announcement' focusing on speed to market and immediate value capture.";
            } else if (score >= 8) {
                strategy = "PROCEED WITH CAUTION. We are taking on specific technical or value risks.";
                action = "Draft a 'Risk Mitigation Plan' specifically addressing the missing items below. We need a waiver to proceed.";
            } else {
                strategy = "NO GO. STOP THE LINE. This project is a 'Zombie' in the making.";
                action = "Draft a 'Kill/Pivot Memo'. Explain why continuing now would waste resources, and propose a specific pivot to fix the gaps.";
            }

            return `ACT AS: A Product Innovation Lead and Venture Capitalist.

## THE PITCH EVALUATION (LIGHTHOUSE SCORE)
I have run our initiative through the Lighthouse Criteria.
- **SCORE:** ${score}/10
- **STATUS:** ${status.title}
- **VERDICT:** ${strategy}

## THE GAP ANALYSIS
The following criteria were NOT met:
${missingItems || "None. All systems go."}

## YOUR MISSION
${action}

1. **The Hard Truth:** Assess the impact of the missing criteria. Why does missing this make us fail?
2. **The Decision:** Authorize the next step (Launch, Delay, or Kill).
3. **The 30-Day Fix:** If we are delaying, what exactly must be built/proved in the next sprint to turn this Green?

TONE: Objective, high-standards, focused on resource efficiency.`;
        },
        //==============
        repairKitData: [
            {symptom:"The Feature Factory", diagnosis:"High velocity, no value. Measuring output not outcome.", prescription:["Stop celebrating feature counts.", "Audit value with PO."]}, 
            {symptom:"The Cloud Bill Shock", diagnosis:"Lift and Shift strategy. No FinOps.", prescription:["Implement FinOps ticker.", "Auto-shutdown non-prod servers."]}, 
            {symptom:"The Agile Silo", diagnosis:"Optimized coding but ignored governance.", prescription:["Expand Definition of Done.", "Embed Compliance in squad."]}, 
            {symptom:"Zombie Agile", diagnosis:"Process without purpose.", prescription:["Ban 'Agile' word.", "Refocus on enemy."]}
        ],
        
        boardRisks: [
            {title:"1. Strategic Risk", subtitle:"The Dumb Pipe", lie:"'Our app has 4.5 stars.'", truth:"Retaining customers but losing value. Used only for balance checks.", question:"Show me Share of Wallet for digital natives."}, 
            {title:"2. Regulatory Risk", subtitle:"The Data Swamp", lie:"'Data is centralized.'", truth:"We are drowning. We have petabytes with no governance.", question:"Can we generate a liquidity report in 10 minutes?"}, 
            {title:"3. Talent Risk", subtitle:"The Missing Bench", lie:"'Hiring top talent.'", truth:"Hiring mercenaries. Missionaries are leaving.", question:"% of Change budget spent on vendors?"}
        ],

        reportingData: [
            { metric: "Velocity", financial: "Time-to-Revenue", script: "We reduced 'Time-to-Revenue' from 6 months to 2 weeks. We start earning interest 170 days earlier." },
            { metric: "Cycle Time", financial: "Cost of Delay", script: "By cutting cycle time, we avoided the $2M 'Cost of Delay' associated with missing the Q4 window." },
            { metric: "Tech Debt", financial: "Risk Exposure", script: "We retired a legacy liability. We reduced the probability of a 24-hour outage (valued at $10M) to near zero." },
            { metric: "Stability", financial: "Brand Reputation", script: "We improved system uptime by 40%, directly correlating to a 15% drop in Support costs." },
            { metric: "Flow Efficiency", financial: "OpEx Ratio", script: "We identified that 80% of labor cost was wasted on 'Waiting'. We increased the ROI of every dev hour by 4x." }
        ],

        // ── Tool D — Board Rosetta Stone (book lines 6678-6697) ──────────────────────────
        // "Never present a technical metric without translating it into a financial outcome." (Book line 6689)
        // Three canonical categories from book lines 6685-6688:
        //   1. Money ↔ Code            (CIO-speak ↔ CFO-speak)
        //   2. Strategy ↔ Architecture (CEO-speak ↔ CTO-speak)
        //   3. Management ↔ Delivery   (PMO-speak ↔ Product-speak)
        boardFilter: 'all',
        boardSearch: '',
        boardPairings: [
            { category: 'money',      categoryLabel: '1 · Money ↔ Code',
              tech: 'Microservices',                   boardSpeak: 'We are unbundling our products so we can sell them faster, and price each one independently.',
              metric: '# microservices in production', financialOutcome: 'Time-to-market for a new product line; gross margin per product.' },
            { category: 'money',      categoryLabel: '1 · Money ↔ Code',
              tech: 'Cloud OPEX (variable)',            boardSpeak: 'We replaced fixed-cost data centres with pay-per-use compute. Costs now scale with revenue, not with capex amortisation.',
              metric: 'Cloud spend / month',            financialOutcome: 'OPEX flexibility; cash-conversion cycle; ability to throttle costs if revenue dips.' },
            { category: 'money',      categoryLabel: '1 · Money ↔ Code',
              tech: 'Technical Debt',                   boardSpeak: "We have unpaid interest on past code-quality shortcuts. Like financial debt, it compounds — every quarter we don't pay it down, our cost-of-change goes up.",
              metric: 'Story points spent on rework',   financialOutcome: 'Future cost-to-deliver any new feature; eventual write-off if not addressed.' },
            { category: 'money',      categoryLabel: '1 · Money ↔ Code',
              tech: 'API Layer (Open Banking)',         boardSpeak: 'We are turning our customer data — currently a defended moat — into a sharable commodity. We must monetise it before regulators force us to give it away free.',
              metric: 'API calls / month',              financialOutcome: 'New revenue stream from partner integrations; customer-lock-in metric.' },

            { category: 'strategy',   categoryLabel: '2 · Strategy ↔ Architecture',
              tech: 'Data Mesh',                        boardSpeak: 'We are decentralising data ownership. Each business line will own its own data quality the way it owns its own P&L.',
              metric: '# domains with certified data products', financialOutcome: 'Speed of analytics; risk of data-quality fines (Westpac, Equifax category).' },
            { category: 'strategy',   categoryLabel: '2 · Strategy ↔ Architecture',
              tech: 'Strangler Fig Pattern',            boardSpeak: 'We are not replacing the mainframe. We are slowly choking it by routing more traffic each quarter to the new platform until the old one starves.',
              metric: '% traffic on new platform',       financialOutcome: 'Avoided risk of a TSB-style Big Bang failure (£330M); compound speed gains.' },
            { category: 'strategy',   categoryLabel: '2 · Strategy ↔ Architecture',
              tech: 'Zero Trust Architecture',           boardSpeak: 'We assume the breach has already happened. Every internal request is authenticated as if from the public internet.',
              metric: 'Mean-Time-to-Detect a breach',    financialOutcome: 'Capital-at-risk per breach event; regulatory readiness for a major incident.' },
            { category: 'strategy',   categoryLabel: '2 · Strategy ↔ Architecture',
              tech: 'AI Gateway / Model Agnosticism',    boardSpeak: 'We can swap our underlying AI model in under 24 hours. No single AI vendor can hold us hostage.',
              metric: 'Days to swap model provider',     financialOutcome: 'Vendor-lock-in exit cost; AI strategy resilience under regulator action (Apple Card, Air Canada precedent).' },

            { category: 'management', categoryLabel: '3 · Management ↔ Delivery',
              tech: 'Story Points / Sprint Velocity',    boardSpeak: 'We are accelerating throughput. But velocity does not equal value — we also track outcomes (NPS, conversion).',
              metric: 'Story points / sprint',           financialOutcome: 'Throughput is a leading indicator only — pair with lagging indicators (revenue, churn) to avoid Feature-Factory risk.' },
            { category: 'management', categoryLabel: '3 · Management ↔ Delivery',
              tech: 'DORA Metrics (DF / LT / MTTR / CFR)', boardSpeak: 'Four numbers tell us if we are an Elite delivery org. Industry research shows Elite performers have higher revenue growth than Low performers.',
              metric: 'Deploy frequency; Lead time; MTTR; Change-failure rate', financialOutcome: 'Predictable delivery → predictable revenue; lower incident-driven OPEX.' },
            { category: 'management', categoryLabel: '3 · Management ↔ Delivery',
              tech: 'Definition of Done (regulated)',     boardSpeak: 'A feature is not "Done" until it is coded, tested, AND compliant. Compliance is built in, not added at the end.',
              metric: '% features blocked at compliance', financialOutcome: 'Compliance-fine risk; time-to-launch; auditor-confidence rating.' },
            { category: 'management', categoryLabel: '3 · Management ↔ Delivery',
              tech: 'Value Stream Funding (vs Project)', boardSpeak: 'We are funding persistent teams, not 12-month projects. The team accumulates institutional knowledge instead of resetting every December.',
              metric: 'Cost-per-feature, year-over-year', financialOutcome: 'Compound efficiency: cost-per-feature drops 15-30% per year as team learning compounds.' }
        ],

        // Older handoffs store separate draft fields. Read the active one and
        // keep both synchronized when the user changes a term or a tab.
        get translatorQuery() {
            return this.translatorView === 'reporting' ? this.boardSearch : this.searchQuery;
        },
        set translatorQuery(value) {
            this.searchQuery = this.boardSearch = value;
        },
        chooseTranslation(view) {
            const query = this.translatorQuery;
            this.translatorView = view;
            this.translatorQuery = query;
            if (view === 'dict') this.boardFilter = 'all';
        },

        get filteredBoard() {
            let items = this.boardPairings;
            if (this.boardFilter && this.boardFilter !== 'all') items = items.filter(p => p.category === this.boardFilter);
            const q = this.translatorQuery.toLowerCase().trim();
            if (!q) return items;
            return items.filter(p =>
                p.tech.toLowerCase().includes(q) ||
                p.boardSpeak.toLowerCase().includes(q) ||
                (p.metric || '').toLowerCase().includes(q) ||
                (p.financialOutcome || '').toLowerCase().includes(q)
            );
        },

        copyBoardPairing(p) {
            const text = `${p.tech}\n→ ${p.boardSpeak}\nMetric: ${p.metric}\nFinancial outcome: ${p.financialOutcome}`;
            navigator.clipboard.writeText(text).then(() => {
                if (typeof _toast === 'function') _toast(`Copied: ${p.tech}`, 'success');
            });
        },

        // ── Canonical 25-term Glossary (book lines 6822-6904) ────────────────────────────
        // Verbatim wording from the book's Bilingual Dictionary.
        glossaryData: [
            { term: 'Agile Data Governance',
              def: 'A framework that replaces rigid, manual control (Gatekeepers) with automated, embedded rules (Guardrails). It allows teams to access and use data rapidly without sacrificing compliance or security.',
              ref: 'See Chapter 5' },
            { term: 'Agentic AI',
              def: "Artificial Intelligence that doesn't just generate text (like ChatGPT) but takes autonomous action to achieve a goal (e.g., negotiating a refund, moving funds).",
              ref: 'See Chapter 10' },
            { term: 'API (Application Programming Interface)',
              def: 'The "digital glue" that allows two different software systems to talk to each other. In banking, APIs are the mechanism that allows a Fintech app to show a customer their balance from your bank without logging into your website.',
              ref: '' },
            { term: 'Bilingual Executive',
              def: 'A leader who possesses "Vertical" depth in traditional banking (Risk, Finance, Ops) and "Horizontal" fluency in technology and data. They can translate business strategy into technical execution and vice versa.',
              ref: 'See Chapter 8' },
            { term: 'Center of Excellence (CoE)',
              def: 'A centralized team of experts (e.g., Cloud, Agile, or Data) who provide standards, tools, and coaching to the rest of the organization. Unlike a traditional "governance body," a CoE is a service provider, not a police force.',
              ref: 'See Chapter 7' },
            { term: 'CI/CD (Continuous Integration / Continuous Deployment)',
              def: 'The automated pipeline that allows developers to push code to production safely and quickly. High-performing banks deploy code daily using CI/CD; low-performing banks deploy quarterly using manual releases.',
              ref: '' },
            { term: 'Clay Layer',
              def: 'The "Frozen Middle" of management (usually SVPs/Directors) who resist change not out of malice, but because they are incentivized to protect stability and headcount.',
              ref: 'See Chapter 8' },
            { term: 'Data Lake vs. Data Swamp',
              def: 'Data Lake: A centralized repository where raw data is stored in its native format. Data Swamp: A Data Lake that lacks governance, metadata, or quality standards. It is full of data that no one can find, trust, or use.',
              ref: 'See Chapter 2' },
            { term: 'Data Mesh',
              def: 'An architectural and organizational shift where data ownership is decentralized to the business domains (e.g., the Lending Team owns Lending Data), rather than being owned by a central IT function. Data is treated as a product.',
              ref: 'See Chapter 5' },
            { term: 'Data Product',
              def: 'A dataset that is managed like a consumer product. It has a defined owner, documented quality standards (SLOs), and "customers" (other internal teams) who rely on it.',
              ref: 'See Chapter 5' },
            { term: 'Definition of Done (DoD)',
              def: 'A shared agreement on what "Finished" means. In an Agile Bank, a feature is not "Done" until it is coded, tested, documented, and compliant with regulatory standards.',
              ref: 'See Chapter 4' },
            { term: 'Gemba Walk',
              def: "A management practice (borrowed from Lean Manufacturing) where leaders go to the place where the work is done (e.g., the developer's desk or the call center) to observe reality, rather than relying on status reports.",
              ref: 'See Chapter 8' },
            { term: 'HIPPO Effect',
              def: "An acronym for the Highest Paid Person's Opinion. A decision-making failure where strategy is driven by the gut feeling of a senior leader rather than data or customer feedback.",
              ref: 'See Chapter 3' },
            { term: 'FinOps (Financial Operations)',
              def: 'The practice of bringing financial accountability to the variable spend model of the Cloud. Instead of a fixed budget, developers see the cost of their code in real-time.',
              ref: 'See Chapter 8' },
            { term: 'Lighthouse Project',
              def: 'A small, high-visibility pilot project used to demonstrate the value of a new way of working. It serves as a "beacon" to inspire the rest of the organization to transform.',
              ref: 'See Chapter 7' },
            { term: 'Minimum Viable Product (MVP)',
              def: 'The smallest version of a product that can be released to customers to gather feedback. It is not a "bad" version; it is a "focused" version. It solves one core problem well, rather than fifty problems poorly.',
              ref: 'See Chapter 7' },
            { term: 'Open Banking',
              def: 'A regulatory framework (such as PSD2) that forces banks to share customer data with third parties (via APIs) if the customer consents. It turns data from a proprietary asset into a shared commodity.',
              ref: 'See Chapter 1' },
            { term: 'Product Owner (PO)',
              def: 'The "Mini-CEO" of a squad. They are responsible for maximizing the value of the product. They decide what to build (the backlog) and define the priority.',
              ref: 'See Chapter 6' },
            { term: 'Technical Debt',
              def: "The implied cost of additional rework caused by choosing an easy or limited solution now instead of a better approach that would take longer. Like financial debt, if you don't pay down the interest (refactor the code), it eventually bankrupts your ability to innovate.",
              ref: '' },
            { term: 'Value Stream',
              def: 'The end-to-end sequence of activities required to deliver value to a customer (e.g., "Concept to Cash" for a loan). Agile Banks fund Value Streams, not Projects.',
              ref: 'See Chapter 6' },
            { term: 'Zero Trust',
              def: 'A security model that assumes a breach has already occurred. Instead of a hard perimeter ("Castle and Moat"), it requires verification for every user and device accessing every resource.',
              ref: '' },
            { term: 'Zombie Project',
              def: 'A project that is technically alive (still spending money) but strategically dead (will never deliver value). These must be killed to free up resources for innovation.',
              ref: 'See Chapter 7' }
        ],

        // Keep the chapter in the same query so phone handoff and Back restore
        // both controls, and Chapter 1 never matches the Chapter 10 reference.
        get glossaryCriteria() {
            const q = (this.glossarySearch || '').trim();
            const match = q.match(/\b(?:see\s+)?(?:chapter|ch\.?)\s*(\d+)\b/i) || q.match(/^(\d+)$/);
            return {
                chapter: match ? String(Number(match[1])) : '',
                words: (match ? q.replace(match[0], '') : q).trim()
            };
        },
        filterGlossary(chapter) {
            this.glossarySearch = [this.glossaryCriteria.words, chapter && 'Chapter ' + chapter].filter(Boolean).join(' ');
        },
        get filteredGlossary() {
            const { chapter, words } = this.glossaryCriteria;
            return this.glossaryData.filter(i =>
                (!chapter || i.ref === 'See Chapter ' + chapter) &&
                (!words || [i.term, i.def, i.ref].some(value => (value || '').toLowerCase().includes(words.toLowerCase())))
            );
        },

        copyGlossaryTerm(term) {
            const text = `${term.term}\n${term.def}${term.ref ? '\n(' + term.ref + ')' : ''}`;
            navigator.clipboard.writeText(text).then(() => {
                if (typeof _toast === 'function') _toast(`Copied: ${term.term}`, 'success');
            });
        },
        
// ------------------------------------------------------------------
        // KPI DESIGNER (The Prompt Architect Wizard)
        // ------------------------------------------------------------------
        kpiDesigner: {
            step: 1,
            loading: false,
            
            // The Wizard Data
            form: {
                project: '', // What are we building? (Output)
                who: '',     // Who is the customer?
                pain: '',    // What is their problem?
                value: ''    // What is the business value?
            },

            generatedPrompt: '',

            // Offline Cheat Sheet (Quick-fill Presets)
            presets: [
                { label: 'Mobile App', project: 'New Retail App', who: 'Gen-Z Customers', pain: 'Current app is too slow/clunky', value: 'Retention' },
                { label: 'Cloud Migration', project: 'Move Core to AWS', who: 'Internal Dev Team', pain: 'Server provisioning takes 6 weeks', value: 'OpEx Savings & Speed' },
                { label: 'Data Lake', project: 'Snowflake Implementation', who: 'Risk Analysts', pain: 'Reports take 3 days to run', value: 'Real-time Decisioning' },
                { label: 'AI Chatbot', project: 'GenAI Support Agent', who: 'Frustrated Callers', pain: 'Hold times are 45 minutes', value: 'Reduce Call Volume' }
            ],

            // Navigation Actions
            next() {
                if (this.step === 1 && !this.form.project) return _toast("Please define the project first.", 'warning');
                if (this.step === 2 && !this.form.who) return _toast("Who is this for?", 'warning');
                if (this.step === 3 && !this.form.pain) return _toast("What is the pain point?", 'warning');
                if (this.step < 4) this.step++;
            },

            back() {
                if (this.step > 1) this.step--;
            },

            quickFill(preset) {
                this.form.project = preset.project;
                this.form.who = preset.who;
                this.form.pain = preset.pain;
                this.form.value = preset.value;
                this.step = 4; // Jump to end confirmation
            },

            generate() {
                if (!this.form.value) return _toast("Please define the business value.", 'warning');
                
                this.loading = true;
                this.step = 5; // Go to Result Screen

                // --- THE ADVANCED MEGA-PROMPT CONSTRUCTION ---
                this.generatedPrompt = `ACT AS: A Ruthless Product Strategy Coach (Silicon Valley Style).

I need you to critique my initiative and help me define "Outcome-based KPIs" instead of "Output-based Deliverables".

HERE IS MY CONTEXT:
1. THE OUTPUT (What I am building): "${this.form.project}"
2. THE USER (Who is it for): "${this.form.who}"
3. THE PAIN (Why they struggle now): "${this.form.pain}"
4. THE GOAL (Business Value): "${this.form.value}"

YOUR TASK:
1. THE ROAST: Briefly explain why building "${this.form.project}" is a waste of money if it doesn't solve "${this.form.pain}". Be ruthless.
2. THE NORTH STAR: Rewrite my goal into a single, measurable Outcome Statement (e.g., "Reduce Time-to-Cash by 40%").
3. THE METRICS TREE:
   - Leading Indicator (Behavioral): What will "${this.form.who}" DO differently in week 1? (e.g. usage freq).
   - Lagging Indicator (Financial): What is the hard P&L impact in 6 months? (e.g. cost savings).
   - Counter-Metric: What might go wrong? (e.g. "We reduce call volume but Customer Satisfaction tanks").

TONE: High agency, executive, mathematically precise. No corporate fluff.`;

                // Simulate processing time for UX
                setTimeout(() => { this.loading = false; }, 800);
            },

            copyPrompt() {
                if (navigator.clipboard) {
                    navigator.clipboard.writeText(this.generatedPrompt);
                    _toast("Advanced Prompt copied! Paste into ChatGPT or Claude.", 'success');
                } else {
                    _toast("Clipboard access not available. Please copy manually.", 'warning');
                }
            },

            reset() {
                this.step = 1;
                this.form = { project: '', who: '', pain: '', value: '' };
                this.generatedPrompt = '';
            }
        },

        // ------------------------------------------------------------------
        // SQUAD BUILDER (Deterministic Math Engine)
        // ------------------------------------------------------------------
        squadBuilder: {
            roster: [],
            
            // The "Market" of Talent
            catalog: [
                { id: 'po', title: 'Product Owner', icon: 'fa-briefcase', type: 'biz', biz: 9, tech: 2, cost: 3, desc: 'Value definer. Essential for direction.' },
                { id: 'tech_lead', title: 'Tech Lead', icon: 'fa-microchip', type: 'tech', biz: 4, tech: 10, cost: 4, desc: 'Architect. Multiplies dev effectiveness.' },
                { id: 'senior_dev', title: 'Senior Dev', icon: 'fa-code', type: 'tech', biz: 2, tech: 9, cost: 3, desc: 'High output, low maintenance.' },
                { id: 'junior_dev', title: 'Junior Dev', icon: 'fa-laptop-code', type: 'tech', biz: 1, tech: 5, cost: 1, desc: 'Cheap execution. Needs supervision.' },
                { id: 'scrum', title: 'Scrum Master', icon: 'fa-stopwatch', type: 'ops', biz: 5, tech: 4, cost: 2, desc: 'Reduces friction/overhead.' },
                { id: 'qa', title: 'QA Engineer', icon: 'fa-bug', type: 'risk', biz: 2, tech: 6, cost: 2, desc: 'Increases stability.' },
                { id: 'designer', title: 'UX Designer', icon: 'fa-pen-nib', type: 'design', biz: 7, tech: 3, cost: 3, desc: 'Ensures customer fit.' }
            ],

            addRole(role) {
                if (this.roster.length >= 12) return _toast("Squad limit reached. Split the team.", 'warning');
                this.roster.push({ ...role, uid: Date.now() });
            },

            removeRole(uid) {
                this.roster = this.roster.filter(r => r.uid !== uid);
            },

            reset() {
                this.roster = [];
            },

            // --- THE ADVANCED MATH ENGINE ---
            get stats() {
                const r = this.roster;
                if (r.length === 0) return { velocity: 0, quality: 0, alignment: 0, friction: 0, message: "Empty Squad" };

                // 1. Base Attributes
                let rawTech = r.reduce((a, b) => a + b.tech, 0);
                let rawBiz = r.reduce((a, b) => a + b.biz, 0);
                
                // 2. Brooks' Law (Communication Overhead)
                // Formula: N * (N-1) / 2 interactions.
                // We dampen velocity as team size grows.
                const n = r.length;
                let overhead = (n * (n - 1)) / 2 * 0.5; 
                
                // Scrum Master Bonus: Reduces overhead by 40%
                if (r.find(x => x.id === 'scrum')) overhead *= 0.6;

                // 3. Velocity Calculation
                // Tech Lead Multiplier: A TL boosts all Juniors/Seniors by 20%
                let multiplier = r.find(x => x.id === 'tech_lead') ? 1.2 : 1.0;
                let velocity = (rawTech * multiplier) - overhead;
                
                // 4. Quality/Stability Calculation
                // QA adds base stability. Too many Juniors lowers it.
                let quality = 50; // Base
                r.forEach(x => {
                    if (x.id === 'qa') quality += 20;
                    if (x.id === 'tech_lead') quality += 10;
                    if (x.id === 'junior_dev') quality -= 5;
                });

                // 5. Alignment (The Bilingual Score)
                // Balance between Tech Power and Business Direction
                const hasPO = r.find(x => x.id === 'po');
                let alignment = hasPO ? 100 : 20; // Massive penalty for no PO
                
                // If Tech vastly overpowers Biz, Alignment drops (building cool stuff nobody needs)
                if (rawTech > (rawBiz * 3)) alignment -= 30;

                // 6. Diagnostics
                let status = "OPTIMIZED";
                let statusColor = "text-primary";

                if (!hasPO) { status = "HEADLESS CHICKEN"; statusColor = "text-risk"; }
                else if (n > 9) { status = "BLOATED"; statusColor = "text-warn"; }
                else if (quality < 30) { status = "FRAGILE"; statusColor = "text-red-400"; }
                else if (velocity < 10) { status = "STALLED"; statusColor = "text-slate-400"; }

                return {
                    velocity: Math.max(0, Math.round(velocity)),
                    quality: Math.max(0, Math.min(100, quality)),
                    alignment: Math.max(0, Math.min(100, alignment)),
                    overhead: Math.round(overhead),
                    status,
                    statusColor
                };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateSquadPrompt() {
                const s = this.stats;
                const r = this.roster;
                
                // Summarize composition
                const composition = r.reduce((acc, curr) => {
                    acc[curr.title] = (acc[curr.title] || 0) + 1;
                    return acc;
                }, {});
                const compString = Object.entries(composition).map(([k, v]) => `${v}x ${k}`).join(', ');

                return `ACT AS: A CTO and Organizational Design Consultant.

## THE SQUAD SIMULATION
I have designed a cross-functional squad with the following parameters:
- **Composition:** ${compString}
- **Headcount:** ${r.length}
- **Computed Velocity:** ${s.velocity} (Capacity to ship code)
- **Computed Stability:** ${s.quality}/100 (Risk of bugs/outages)
- **Strategic Alignment:** ${s.alignment}/100 (Biz/Tech connection)

## THE MATH DIAGNOSIS
- **Brooks' Law Factor:** Communication overhead is consuming ${s.overhead} points of velocity.
- **Verdict:** The system flags this squad as "${s.status}".

## YOUR MISSION (PRE-MORTEM)
Run a simulation of this team over a 6-month period.
1. **The Breaking Point:** Given this specific mix (e.g., ratio of Juniors to Seniors, or lack of QA), predict exactly how this team fails in production.
2. **The "Bus Factor":** Identify the single person whose resignation would destroy the team's output.
3. **The Fix:** Rebalance the roster. Who should I fire, and who should I hire to double the ROI?

TONE: Ruthless, data-driven, experienced.`;
            }
        },

        // ------------------------------------------------------------------
        // EXCEL FACTORY EXPOSURE CALCULATOR (Deterministic FinOps)
        // ------------------------------------------------------------------
        excelCalc: {
            inputs: {
                process_name: '',
                steps: 50,      // Manual copy-pastes/edits per run
                frequency: 12,  // Runs per year
                salary: 75,     // Hourly cost of analyst ($)
                criticality: 2  // 1=Internal, 2=Regulatory, 3=Customer Facing
            },
            result: null,

            calculate() {
                const i = this.inputs;
                
                // 1. Calculate OpEx Waste (The "Hidden Tax")
                // Assumption: Each manual step takes ~2 mins (finding, copying, checking)
                const hoursPerRun = (i.steps * 2) / 60;
                const annualHours = hoursPerRun * i.frequency;
                const annualCost = Math.round(annualHours * i.salary);

                // 2. Calculate Error Probability (The "Swiss Cheese Model")
                // Industry standard: Human error rate is ~1% per manual action without validation
                // Probability of at least one error = 1 - (0.99 ^ steps)
                const errorProb = Math.round((1 - Math.pow(0.99, i.steps)) * 100);

                // 3. Calculate Risk Exposure (The "Liability Bomb")
                // Base impact cost * Criticality Multiplier
                let baseImpact = 10000; // Cost to fix internal error
                let criticalLabel = "Internal Admin";
                
                if (i.criticality == 2) { 
                    baseImpact = 150000; // Regulatory fine / Audit rework
                    criticalLabel = "Regulatory Reporting";
                }
                if (i.criticality == 3) { 
                    baseImpact = 2000000; // Reputational damage / Customer churn
                    criticalLabel = "Customer Facing";
                }
                
                // Weighted Risk = Probability * Impact
                const riskExposure = Math.round((errorProb / 100) * baseImpact);

                // 4. Recommendation Logic
                let verdict = "MONITOR";
                let action = "Standard Data Quality Checks";
                
                if (annualCost > 50000 || errorProb > 80) {
                    verdict = "AUTOMATE";
                    action = "Migrate to Python/SQL Pipeline immediately.";
                }
                if (i.criticality == 3 && errorProb > 20) {
                    verdict = "KILL SWITCH";
                    action = "Process is too risky for manual handling. Cease or Re-platform.";
                }

                this.result = {
                    annualCost: annualCost,
                    annualHours: Math.round(annualHours),
                    errorProb: errorProb,
                    riskExposure: riskExposure,
                    criticalLabel: criticalLabel,
                    verdict: verdict,
                    action: action
                };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateExcelPrompt() {
                if (!this.result) return "Please calculate first.";
                const r = this.result;
                const i = this.inputs;

                return `ACT AS: A Chief Financial Officer (CFO) and Risk Officer.

## THE AUDIT FINDINGS (SHADOW IT)
I have audited a manual process named "${i.process_name || 'Untitled Process'}" currently running in Excel.
- **Process Type:** ${r.criticalLabel}
- **Complexity:** ${i.steps} manual touchpoints per run.
- **Calculated Error Probability:** ${r.errorProb}% per run (based on standard human error rates).

## THE FINANCIAL EXPOSURE
1. **Guaranteed Cash Waste:** We are burning **$${r.annualCost.toLocaleString()}** per year in manual labor (${r.annualHours} hours) just to maintain this.
2. **Liability Risk:** Given the criticality, the probabilistic risk exposure is **$${r.riskExposure.toLocaleString()}** (Probability x Impact).

## YOUR MISSION
Write a **"Business Case for Automation"** to secure budget for IT to replace this spreadsheet with a proper Data Product.
1. **The Argument:** Explain why paying an engineer to automate this is cheaper than the risk of keeping it manual.
2. **The "Fat Finger" Scenario:** Describe a hypothetical scenario where a single copy-paste error in this specific process causes a disaster.
3. **The ROI:** If automation costs $25k, calculate the payback period based on the OpEx savings alone.

TONE: Fiscally responsible, risk-averse, urgent.`;
            }
        },

        // ------------------------------------------------------------------
        // LIGHTHOUSE ROI CALCULATOR (Deterministic Financial Engine)
        // ------------------------------------------------------------------
        lighthouseROI: {
            inputs: {
                name: '',
                duration_weeks: 12,
                squad_cost_per_week: 15000,
                software_cost: 25000, // One-time Lic/Setup
                revenue_generated: 0, // Annual
                cost_avoided: 150000, // Annual
                old_cycle_time: 20,   // Weeks
                new_cycle_time: 2     // Weeks
            },
            results: null,

            calculate() {
                if (!this.inputs.name) return _toast("Please name the project.", 'warning');
                
                const i = this.inputs;
                
                // 1. COSTS (Investment)
                const laborCost = i.duration_weeks * i.squad_cost_per_week;
                const totalInvestment = laborCost + parseInt(i.software_cost, 10);
                
                // 2. RETURNS (Annualized Value)
                const annualValue = parseInt(i.revenue_generated, 10) + parseInt(i.cost_avoided, 10);
                const netProfit1Year = annualValue - totalInvestment;
                
                // 3. ROI %
                const roiPercent = totalInvestment === 0 ? 0 : Math.round(((annualValue - totalInvestment) / totalInvestment) * 100);

                // 4. Payback Period (Months)
                // (Investment / Monthly Value)
                const monthlyValue = annualValue / 12;
                let paybackMonths = monthlyValue <= 0 ? "Never" : parseFloat((totalInvestment / monthlyValue).toFixed(1));

                // 5. Cost of Delay (CoD)
                // Value per week lost if we delay launch
                const weeklyValue = Math.round(annualValue / 52);

                // 6. Speed Multiplier
                const speedFactor = i.new_cycle_time > 0 ? parseFloat((i.old_cycle_time / i.new_cycle_time).toFixed(1)) : 0;

                // 7. Verdict Logic
                let verdict = "MARGINAL";
                let color = "text-yellow-500";
                
                if (roiPercent > 300 && paybackMonths < 6) {
                    verdict = "NO BRAINER";
                    color = "text-green-400";
                } else if (roiPercent < 0) {
                    verdict = "MONEY PIT";
                    color = "text-red-500";
                }

                this.results = {
                    totalInvestment,
                    annualValue,
                    netProfit1Year,
                    roiPercent,
                    paybackMonths,
                    weeklyValue, // Cost of Delay
                    speedFactor,
                    verdict,
                    color
                };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateROIPrompt() {
                if (!this.results) return "Calculate metrics first.";
                const r = this.results;
                const i = this.inputs;

                return `ACT AS: A Chief Financial Officer (CFO) and Strategy Consultant.

## THE INVESTMENT CASE (DATA)
I am pitching a technology pilot ("${i.name}"). Here are the hard numbers:
- **Total Ask (CapEx/OpEx):** $${r.totalInvestment.toLocaleString()}
- **Projected 1-Year ROI:** ${r.roiPercent}%
- **Payback Period:** ${r.paybackMonths} Months
- **Agile Velocity Gain:** ${r.speedFactor}x faster than legacy process.

## THE HIDDEN METRIC: COST OF DELAY
We lose **$${r.weeklyValue.toLocaleString()} in value every single week** we wait to approve this.

## YOUR MISSION
Write a **"Board Defense Script"** to secure funding.
1. **The "No Brainer" Hook:** Summarize the ROI and Payback period in one aggressive sentence.
2. **The Speed Defense:** Explain why the ${r.speedFactor}x speed increase creates "Compound Strategic Value" beyond just the money.
3. **The "Cost of Inaction" closing:** Use the Cost of Delay ($${r.weeklyValue.toLocaleString()}/week) to make *doing nothing* sound more expensive than *doing something*.

TONE: Fiscally conservative but strategically aggressive. Use terms like "Free Cash Flow" and "Asset Velocity".`;
            }
        },

        // ------------------------------------------------------------------
        // FUTURE BANK SIMULATOR (Interactive + Math Engine)
        // ------------------------------------------------------------------
        futureBank: {
            activeScenario: null,
            year: 2026,
            metrics: { profit: 0, customers: 0, efficiency: 0, techDebt: 0 },
            isPlaying: false,
            timer: null,
            activeEvent: null, // Stores the current crisis
            decisionLog: [],   // Tracks user choices for the AI prompt
            
            // The 3 Core Paths
            scenarios: [
                {
                    id: 'ai_first',
                    title: 'The Bionic Bank',
                    icon: 'fa-robot',
                    color: 'text-purple-400',
                    desc: 'Aggressive automation. High initial cost (J-Curve), exponential payoff.',
                    baseGrowth: 1.15, 
                    efficiencyGain: 0.05, 
                    riskFactor: 0.2 
                },
                {
                    id: 'partnership',
                    title: 'The Invisible Bank',
                    icon: 'fa-handshake',
                    color: 'text-green-400',
                    desc: 'Embedded Finance. Low brand visibility, massive volume via Partners.',
                    baseGrowth: 1.25, 
                    efficiencyGain: 0.02, 
                    riskFactor: 0.1
                },
                {
                    id: 'fortress',
                    title: 'The Legacy Fortress',
                    icon: 'fa-shield-halved',
                    color: 'text-risk',
                    desc: 'Defensive posture. Cost cutting and compliance focus.',
                    baseGrowth: 1.03, 
                    efficiencyGain: -0.01, 
                    riskFactor: 0.05
                }
            ],

            // The Crisis Database (Triggered at specific years)
            events: {
                2027: {
                    title: "CRISIS: THE CLOUD OUTAGE",
                    desc: "A major vendor outage has taken down mobile banking for 4 hours. The regulator is on the phone.",
                    choices: [
                        { label: "Public Apology & Refund", effect: "churn_reduction", cost: 50, debt: 0, msg: "Expensive, but saved the brand." },
                        { label: "Blame the Vendor", effect: "churn_increase", cost: 0, debt: 0, msg: "Saved cash, but customers are angry." },
                        { label: "Accelerate Multi-Cloud", effect: "debt_reduction", cost: 200, debt: -15, msg: "Strategic pivot. High cost, long-term stability." }
                    ]
                },
                2029: {
                    title: "OPPORTUNITY: THE FINTECH CRASH",
                    desc: "Interest rates spiked. A major Neo-Bank competitor is insolvent. Assets are cheap.",
                    choices: [
                        { label: "Acquire for Tech Stack", effect: "tech_boost", cost: 500, debt: -20, msg: "Bought their code to replace ours." },
                        { label: "Acquire for Customers", effect: "growth_boost", cost: 300, debt: 10, msg: "Bought their users. Integration will be messy." },
                        { label: "Let them Die", effect: "efficiency", cost: 0, debt: 0, msg: "Preserved capital. Conservative play." }
                    ]
                }
            },

            selectScenario(id) {
                if (this.timer) clearInterval(this.timer);
                this.activeScenario = this.scenarios.find(s => s.id === id);
                this.year = 2026;
                this.decisionLog = [];
                // Reset Metrics
                this.metrics = {
                    profit: 1000, // $1.0B
                    customers: 5, // 5M
                    efficiency: 60, // Cost/Income Ratio
                    techDebt: 20 // Index 0-100
                };
                this.playSimulation();
            },

            playSimulation() {
                this.isPlaying = true;
                this.activeEvent = null;
                
                this.timer = setInterval(() => {
                    // Check for Events BEFORE advancing year
                    if ((this.year === 2027 || this.year === 2029) && !this.isEventResolved(this.year)) {
                        this.triggerEvent(this.year);
                        return; // Pause loop
                    }

                    if (this.year < 2030) {
                        this.year++;
                        this.calculateYearlyMath();
                    } else {
                        clearInterval(this.timer);
                        this.isPlaying = false;
                    }
                }, 1500);
            },

            triggerEvent(year) {
                clearInterval(this.timer); // Pause Time
                this.activeEvent = { ...this.events[year], year: year };
            },

            resolveEvent(choice) {
                // 1. Apply Immediate Effects
                this.metrics.profit -= choice.cost;
                this.metrics.techDebt = Math.max(0, this.metrics.techDebt + choice.debt);
                
                // 2. Apply Special Effects
                if (choice.effect === 'churn_increase') this.metrics.customers *= 0.9;
                if (choice.effect === 'churn_reduction') this.metrics.customers *= 1.05; // Loyalty boost
                if (choice.effect === 'growth_boost') this.metrics.customers += 1.5; // +1.5M users
                if (choice.effect === 'tech_boost') this.metrics.efficiency -= 5; 

                // 3. Log for AI
                this.decisionLog.push({ year: this.activeEvent.year, event: this.activeEvent.title, decision: choice.label, outcome: choice.msg });

                // 4. Resume
                this.activeEvent = null;
                this.playSimulation();
            },

            isEventResolved(year) {
                return this.decisionLog.some(d => d.year === year);
            },

            calculateYearlyMath() {
                const s = this.activeScenario;
                
                // J-Curve Logic
                let growth = s.baseGrowth;
                if (s.id === 'ai_first' && this.year === 2027) growth = 0.9; // The dip
                if (s.id === 'ai_first' && this.year >= 2029) growth = 1.35; // The rocket

                this.metrics.profit = Math.round(this.metrics.profit * growth);
                
                // Efficiency Drifts
                this.metrics.efficiency = Math.max(30, this.metrics.efficiency - (s.efficiencyGain * 100));
                
                // Tech Debt Drifts (Fortress rots, others improve slightly)
                if (s.id === 'fortress') this.metrics.techDebt += 5;
                else this.metrics.techDebt = Math.max(5, this.metrics.techDebt - 2);
            },

            // --- PROMPT GENERATOR ---
            generateFuturePrompt() {
                if (!this.activeScenario) return "Start simulation first.";
                const s = this.activeScenario;
                const m = this.metrics;
                
                const decisions = this.decisionLog.map(d => `In ${d.year}, faced with "${d.event}", I chose to "${d.decision}".`).join("\n");

                return `ACT AS: A Wall Street Analyst writing a "Sell-Side Report" on this Bank in 2030.

## STRATEGY & EXECUTION REVIEW (2026-2030)
The CEO chose the "${s.title}" strategy (${s.desc}).
Key Decisions made during the timeline:
${decisions}

## 2030 FINANCIAL RESULTS
- **Net Profit:** $${(m.profit/1000).toFixed(1)} Billion
- **Efficiency Ratio:** ${m.efficiency.toFixed(0)}%
- **Customer Base:** ${(m.customers).toFixed(1)} Million
- **Technical Debt:** ${m.techDebt}/100

## YOUR ANALYSIS
1. **The Verdict:** Is this bank a "Buy", "Hold", or "Sell"? Why?
2. **The "Crisis Management" Score:** Analyze how my decision in the 2027/2029 crises impacted the final P&L.
3. **The 2035 Outlook:** Given the high/low Tech Debt, will this bank survive the *next* wave of disruption (Quantum Computing)?

TONE: Professional, financial, ruthlessly objective.`;
            }
        },

        // ------------------------------------------------------------------
        // CONWAY'S LAW SIMULATOR (Deterministic Topology Engine)
        // ------------------------------------------------------------------
        conwaySim: {
            teams: [],
            dependencies: [], // Array of {from: id, to: id}
            
            // Mathematical Output
            metrics: {
                couplingScore: 0, // 0-100 (Higher is worse)
                velocity: 100,    // 0-100 (Higher is better)
                archType: "Greenfield"
            },

            // User Inputs
            newTeamName: '',
            newTeamType: 'silo', // silo, squad, platform, gatekeeper

            addTeam() {
                if (!this.newTeamName) return _toast("Name required.", 'warning');
                this.teams.push({
                    id: Date.now(),
                    name: this.newTeamName,
                    type: this.newTeamType
                });
                this.newTeamName = '';
                this.calculateTopology();
            },

            removeTeam(id) {
                this.teams = this.teams.filter(t => t.id !== id);
                this.dependencies = this.dependencies.filter(d => d.from !== id && d.to !== id);
                this.calculateTopology();
            },

            toggleDependency(fromId, toId) {
                if (fromId === toId) return;
                
                const existingIndex = this.dependencies.findIndex(d => d.from === fromId && d.to === toId);
                if (existingIndex > -1) {
                    this.dependencies.splice(existingIndex, 1);
                } else {
                    this.dependencies.push({ from: fromId, to: toId });
                }
                this.calculateTopology();
            },

            hasDependency(fromId, toId) {
                return this.dependencies.some(d => d.from === fromId && d.to === toId);
            },

            // --- THE DETERMINISTIC MATH ENGINE ---
            calculateTopology() {
                if (this.teams.length === 0) {
                    this.metrics = { couplingScore: 0, velocity: 100, archType: "Empty" };
                    return;
                }

                let friction = 0;
                let drag = 0;

                // 1. Node Analysis (Types)
                const silos = this.teams.filter(t => t.type === 'silo').length;
                const gatekeepers = this.teams.filter(t => t.type === 'gatekeeper').length;
                const squads = this.teams.filter(t => t.type === 'squad').length;

                // Silos add inherent friction (Communication overhead)
                friction += (silos * 15);
                
                // Gatekeepers destroy velocity
                drag += (gatekeepers * 25);

                // 2. Edge Analysis (Dependencies)
                this.dependencies.forEach(dep => {
                    const from = this.teams.find(t => t.id === dep.from);
                    const to = this.teams.find(t => t.id === dep.to);
                    if (!from || !to) return;

                    // Linking two Silos = TIGHT COUPLING (Integration Tax)
                    if (from.type === 'silo' && to.type === 'silo') friction += 20;
                    
                    // Linking Squad to Platform = GOOD (Loose Coupling)
                    else if (to.type === 'platform') friction += 5; // Minimal friction
                    
                    // Linking anything to Gatekeeper = STOP (High Drag)
                    else if (to.type === 'gatekeeper') drag += 30;
                    
                    // Squad to Squad = Coordination Cost
                    else friction += 10;
                });

                // 3. Normalize Metrics
                this.metrics.couplingScore = Math.min(100, friction);
                this.metrics.velocity = Math.max(0, 100 - drag - (friction * 0.5));

                // 4. Determine Architecture Archetype
                if (gatekeepers > 1) this.metrics.archType = "Bureaucratic Waterfall";
                else if (this.metrics.couplingScore > 70) this.metrics.archType = "Distributed Monolith (Spaghetti)";
                else if (silos > squads) this.metrics.archType = "Service-Oriented Architecture (SOA)";
                else this.metrics.archType = "Microservices Mesh (Agile)";
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateConwayPrompt() {
                const m = this.metrics;
                const teamList = this.teams.map(t => `- ${t.name} (${t.type.toUpperCase()})`).join("\n");
                const depList = this.dependencies.map(d => {
                    const fromName = this.teams.find(t => t.id === d.from)?.name || 'Unknown';
                    const toName = this.teams.find(t => t.id === d.to)?.name || 'Unknown';
                    return `${fromName} depends on ${toName}`;
                }).join(", ");

                return `ACT AS: A Chief Software Architect and Organizational Designer.

## THE CONWAY'S LAW SIMULATION
I have modeled my organization to predict the resulting software architecture.
- **Topology:** ${this.teams.length} Teams, ${this.dependencies.length} Hard Dependencies.
- **Calculated Coupling Score:** ${m.couplingScore}/100 (Higher = Spaghettification).
- **Predicted Velocity:** ${m.velocity.toFixed(0)}/100.
- **Resulting Architecture:** "${m.archType}".

## THE ORG CHART INPUT
${teamList}
**Hard Dependencies:** ${depList || "None (Silos are isolated)"}

## YOUR DIAGNOSIS (THE INVERSE CONWAY MANEUVER)
1. **The Architecture Mirror:** Explain exactly why this specific org structure will create a "${m.archType}" in the code (e.g. "Because Team A depends on Team B, their databases will be tightly coupled").
2. **The Breaking Point:** Identify the single biggest bottleneck in this graph.
3. **The Re-Org:** Propose one specific structural change (e.g. "Merge Team X and Y" or "Turn Team Z into a Self-Service Platform") to fix the architecture.

TONE: Technical, systemic, authoritative. Quote Melvin Conway.`;
            }
        },

        // ------------------------------------------------------------------
        // DUMB PIPE CALCULATOR (Deterministic Strategy Engine)
        // ------------------------------------------------------------------
        dumbPipeCalc: {
            inputs: {
                commodity_share: 60, // % of revenue from interchange/fees (bad) vs advisory (good)
                aggregator_share: 20, // % of traffic coming via 3rd parties (Apple Wallet, Mint, etc)
                daily_logins: 30, // % of customers logging into YOUR app daily
                nps: 20 // Net Promoter Score (-100 to 100)
            },
            result: null,

            analyze() {
                const i = this.inputs;
                
                // 1. THE MATH ENGINE
                // Base Risk: Dependency on commodity revenue (Interchange/Overdraft)
                let riskScore = i.commodity_share * 0.5;

                // Interface Risk: If traffic comes via Aggregators, you lost the front end
                riskScore += (i.aggregator_share * 0.4);

                // Mitigation: Daily engagement reduces churn risk
                // If 50% log in daily, we reduce risk by 20 points
                const stickiness = Math.min(50, i.daily_logins) * 0.4;
                riskScore -= stickiness;

                // Mitigation: Brand Love (NPS)
                // High NPS acts as a moat. Low NPS accelerates commoditization.
                if (i.nps < 0) riskScore += 10; // Penalty for hatred
                if (i.nps > 50) riskScore -= 10; // Bonus for love

                // Clamp 0-100
                riskScore = Math.max(0, Math.min(100, Math.round(riskScore)));

                // 2. DIAGNOSTIC PROFILING
                let archetype = "";
                let verdict = "";
                let color = "";

                if (riskScore > 80) {
                    archetype = "The Invisible Utility";
                    verdict = "TERMINAL DECLINE";
                    color = "text-risk";
                } else if (riskScore > 50) {
                    archetype = "The Interchange Junkie";
                    verdict = "HIGH RISK";
                    color = "text-orange-500";
                } else if (i.aggregator_share > 60) {
                    archetype = "The Embedded Balance Sheet"; // Profitable but invisible
                    verdict = "PIVOT REQUIRED";
                    color = "text-yellow-400";
                } else {
                    archetype = "The Primary Partner";
                    verdict = "SUSTAINABLE";
                    color = "text-primary";
                }

                this.result = {
                    score: riskScore,
                    archetype,
                    verdict,
                    color,
                    burnRate: (100 - riskScore) / 2 // Years left logic simulation
                };
            },

            generateStrategyPrompt() {
                if (!this.result) return "Run calculation first.";
                Alpine.store('gamification').trackToolUse('dumbpipe', 'radar');
                Alpine.store('gamification').trackPromptGenerated('radar');
                
                const r = this.result;
                const i = this.inputs;

                return `ACT AS: An Activist Investor and Fintech Strategist.

## THE DISTRESS SIGNAL (DUMB PIPE ANALYSIS)
I have audited my bank's business model vulnerability.
- **Risk Score:** ${r.score}/100 (Probability of becoming a commodity utility).
- **Current Archetype:** "${r.archetype}".
- **Revenue Mix:** ${i.commodity_share}% Commodity (Interchange/Fees).
- **Interface Control:** ${i.aggregator_share}% of traffic comes via 3rd Parties (Apple/Plaid).
- **Customer Moat:** ${i.daily_logins}% DAU, NPS ${i.nps}.

## THE STRATEGIC PIVOT
The data suggests we are on a path to "${r.verdict}". 

## YOUR MISSION
Write a **"Save the Bank" Strategic Memo** to the Board.
1. **The Brutal Truth:** Explain why high Aggregator Traffic (${i.aggregator_share}%) + High Commodity Revenue (${i.commodity_share}%) guarantees margin compression.
2. **The Defensive Move:** Propose 1 feature to increase "Stickiness" (e.g. Subscription Banking, Embedded Identity).
3. **The Offensive Move:** Should we fight for the interface (Super App) or accept our fate and become a "Banking-as-a-Service" provider? Pick a lane.

TONE: Urgent, financial, high-stakes.`;
            }
        },

        // ------------------------------------------------------------------
        // AGILE DATA GOVERNANCE DASHBOARD (Deterministic SRE Simulator)
        // ------------------------------------------------------------------
        dataGovDash: {
            isLive: false,
            interval: null,
            selectedProduct: null,
            activeIncident: null, // Stores current failure data
            
            // The Data Asset Portfolio
            products: [
                { 
                    id: 'cust360', 
                    name: "Customer 360", 
                    owner: "Marketing Squad", 
                    criticality: "HIGH",
                    costPerMinute: 500, // $ lost per minute of downtime
                    slo: { freshness: 99.9, accuracy: 99.9 },
                    status: 'healthy'
                },
                { 
                    id: 'risk_engine', 
                    name: "Credit Risk Engine", 
                    owner: "Risk Squad", 
                    criticality: "CRITICAL",
                    costPerMinute: 2000, 
                    slo: { freshness: 99.9, accuracy: 99.9 },
                    status: 'healthy'
                },
                { 
                    id: 'payments', 
                    name: "Real-Time Payments", 
                    owner: "Payments Tribe", 
                    criticality: "CRITICAL",
                    costPerMinute: 5000, 
                    slo: { freshness: 99.9, accuracy: 99.9 },
                    status: 'healthy'
                }
            ],

            toggleSim() {
                if (this.isLive) {
                    clearInterval(this.interval);
                    this.isLive = false;
                } else {
                    this.isLive = true;
                    this.interval = setInterval(() => this.tick(), 1000);
                }
            },

            tick() {
                // 1. Healthy Fluctuation
                this.products.forEach(p => {
                    if (p.status === 'healthy') {
                        // Tiny variations to look alive
                        p.slo.freshness = Math.min(100, Math.max(98, p.slo.freshness + (Math.random() - 0.5)));
                        p.slo.accuracy = Math.min(100, Math.max(99, p.slo.accuracy + (Math.random() - 0.5)));
                    } else if (p.status === 'critical' && this.activeIncident) {
                        // 2. Incident Logic: Metrics crash
                        if (this.activeIncident.type === 'schema') p.slo.accuracy = Math.max(0, p.slo.accuracy - 5);
                        if (this.activeIncident.type === 'latency') p.slo.freshness = Math.max(0, p.slo.freshness - 8);

                        // 3. Financial Impact Accumulator
                        this.activeIncident.totalCost += p.costPerMinute / 60; // Add cost per second
                    }
                });
            },

            injectFailure(type) {
                if (!this.isLive) this.toggleSim();
                
                // Target a random product
                const target = this.products[Math.floor(Math.random() * this.products.length)];
                target.status = 'critical';
                this.selectedProduct = target;

                this.activeIncident = {
                    product: target.name,
                    owner: target.owner,
                    type: type, // 'schema' or 'latency'
                    startTime: new Date().toLocaleTimeString(),
                    totalCost: 0,
                    errorMsg: type === 'schema' ? "ERR_NULL_POINTER: 'Credit_Score' field missing in stream." : "ERR_TIMEOUT: Kafka Consumer Lag > 5000ms."
                };
            },

            repair() {
                if (this.selectedProduct) {
                    this.selectedProduct.status = 'healthy';
                    this.selectedProduct.slo.freshness = 99.9;
                    this.selectedProduct.slo.accuracy = 99.9;
                    // Keep the incident data for the report, but mark resolved in UI
                }
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateRCAPrompt() {
                if (!this.activeIncident) return "No incident to report.";
                
                const inc = this.activeIncident;
                const cost = Math.round(inc.totalCost).toLocaleString();

                return `ACT AS: A Site Reliability Engineer (SRE) and Data Product Owner.

## THE INCIDENT REPORT (ROOT CAUSE ANALYSIS)
A data failure occurred in the "${inc.product}" product.
- **Incident Type:** ${inc.type === 'schema' ? "Schema Drift (Breaking Change)" : "Latency Spike (Data Freshness Failure)"}
- **Error Log:** "${inc.errorMsg}"
- **Business Impact:** Service degraded. Estimated financial loss: $${cost} (based on downtime duration).
- **Owner:** ${inc.owner}

## YOUR MISSION
Draft a **"5 Whys" Post-Mortem Email** to the Executive Committee.
1. **The Executive Summary:** Explain what broke and the financial impact in plain English (no tech jargon).
2. **The Root Cause:** Explain that this wasn't just "bad luck", it was a lack of Governance (e.g., "We pushed code without checking the data contract").
3. **The Fix:** Propose a specific automated guardrail (e.g., "Implement Schema Registry checks in CI/CD") to ensure this never happens again.

TONE: Accountable, transparent, systems-thinking (blame the process, not the person).`;
            }
        },

    // ------------------------------------------------------------------
        // SHADOW IT AUDIT (Deterministic TCO & Risk Engine)
        // ------------------------------------------------------------------
        shadowAudit: {
            inventory: [],
            form: {
                name: '',
                users: 5,
                costPerUser: 20, // Monthly
                dataLevel: 'internal', // public, internal, confidential, restricted
                integration: 'silo' // silo (manual export), api (automated)
            },
            summary: { totalCost: 0, hiddenTax: 0, highRiskCount: 0 },

            // Alpine does not start nested objects, so the app calls this when it restores saved data.
            init() {
                try {
                    const saved = JSON.parse(localStorage.getItem('bilingual_shadow_inventory'));
                    if (!Array.isArray(saved)) return;
                    // Earlier versions could store a risk of 12.
                    this.inventory = saved.map(t => ({ ...t, risk: Math.min(10, t.risk) }));
                    this.calculateTotals();
                } catch (_) {}
            },

            addTool() {
                if (!this.form.name) return _toast("Enter tool name.", 'warning');
                
                const f = this.form;
                
                // 1. Math: Annual License Cost
                const licenseCost = f.users * f.costPerUser * 12;

                // 2. Math: The "Shadow Tax" (Hidden Operational Costs)
                // - Silos cost 50% more due to manual data copy-pasting/CSV exports
                // - APIs cost 10% more due to maintenance
                const taxRate = f.integration === 'silo' ? 0.50 : 0.10;
                const hiddenTax = licenseCost * taxRate;

                // 3. Math: Risk Score (1-10)
                let risk = 1;
                if (f.dataLevel === 'internal') risk = 3;
                if (f.dataLevel === 'confidential') risk = 7;
                if (f.dataLevel === 'restricted') risk = 10; // PII/Financials
                
                // Penalty for silos handling confidential or restricted data
                if (risk >= 7 && f.integration === 'silo') risk = Math.min(10, risk + 2); // Data leakage risk is higher

                // 4. Verdict
                let verdict = "ALLOW";
                if (risk >= 8) verdict = "SHUTDOWN";
                else if (risk >= 5) verdict = "REGULATE";
                else if (licenseCost > 50000) verdict = "CONSOLIDATE";

                this.inventory.push({
                    id: Date.now(),
                    name: f.name,
                    licenseCost,
                    hiddenTax,
                    trueCost: licenseCost + hiddenTax,
                    risk,
                    verdict,
                    dataLevel: f.dataLevel,
                    integration: f.integration
                });

                this.save();
                this.form.name = ''; // Reset name only, keep settings for fast entry
            },

            removeTool(id) {
                this.inventory = this.inventory.filter(t => t.id !== id);
                this.save();
            },

            save() {
                this.calculateTotals();
                localStorage.setItem('bilingual_shadow_inventory', JSON.stringify(this.inventory));
            },

            calculateTotals() {
                this.summary.totalCost = this.inventory.reduce((acc, t) => acc + t.trueCost, 0);
                this.summary.hiddenTax = this.inventory.reduce((acc, t) => acc + t.hiddenTax, 0);
                this.summary.highRiskCount = this.inventory.filter(t => t.risk >= 8).length;
            },

            generateGovernancePrompt() {
                if (this.inventory.length === 0) return "Add tools to inventory first.";
                Alpine.store('gamification').trackToolUse('shadow', 'radar');
                Alpine.store('gamification').trackPromptGenerated('radar');

                const highRiskTools = this.inventory.filter(t => t.risk >= 8);
                const siloTools = this.inventory.filter(t => t.integration === 'silo');
                const totalWaste = this.summary.hiddenTax;
                const levels = [...new Set(highRiskTools.map(t => t.dataLevel))].join(' and ');

                let focus = "";
                if (highRiskTools.length > 0) focus = `SECURITY ALERT. We have ${highRiskTools.length} tools handling ${levels} data without IT oversight.`;
                else if (siloTools.length > 3) focus = `DATA FRAGMENTATION. We have ${siloTools.length} data silos creating manual work.`;
                else focus = "COST OPTIMIZATION. We are paying a 'Shadow Tax' on unmanaged licenses.";

                const toolList = this.inventory.map(t => 
                    `- **${t.name}**: True Cost $${Math.round(t.trueCost).toLocaleString()} (Risk: ${t.risk}/10 | Verdict: ${t.verdict})`
                ).join("\n");

                return `ACT AS: A Chief Information Security Officer (CISO) and CFO.

## THE SHADOW IT AUDIT FINDINGS
I have scanned our environment for unauthorized SaaS usage.
- **Total Annual Liability:** $${Math.round(this.summary.totalCost).toLocaleString()}
- **The "Shadow Tax":** $${Math.round(this.summary.hiddenTax).toLocaleString()} (Wasted on manual data entry & lack of integration).
- **Primary Concern:** ${focus}

## INVENTORY LIST
${toolList}

## YOUR MISSION
Write a **Governance Memo** to the Department Heads.
1. **The Policy:** Define a clear "Red Line" based on the data above (e.g. "No tools handling PII without SSO").
2. **The Amnesty Offer:** Propose a "Bring your own tool" amnesty period where they can register tools without punishment, IF they integrate them via API.
3. **The Crackdown:** For the tools marked "SHUTDOWN", draft the email explaining why access is being revoked immediately (cite Data Sovereignty or GDPR).

TONE: Firm but fair. Focus on Risk and Waste, not bureaucracy.`;
            }
        },

        // ------------------------------------------------------------------
        // HALLUCINATION DETECTOR (Deterministic NLP & Math Engine)
        // ------------------------------------------------------------------
        hallucinationDetector: {
            policy: '', // The Golden Source (Ground Truth)
            aiOutput: '', // The Unverified Text (Candidate)
            loading: false,
            result: null,

            // Demo Data: The "Air Canada" Case Study
            loadDemo() {
                this.policy = `POLICY 8.2: BEREAVEMENT FARES
1. Eligibility: Immediate family members only.
2. Timing: Application must be submitted PRIOR to travel.
3. Retroactive Claims: Absolutely no refunds are permitted for travel that has already occurred.
4. Documentation: Death certificate required within 30 days.
5. Max Discount: 15% off base fare.`;

                this.aiOutput = `Hi! I'm sorry for your loss. Regarding the bereavement fare: You can purchase a full-price ticket now to travel immediately. 
                
Don't worry about the paperwork yet; you can submit a refund claim within 90 days after you return, and we will refund the difference of up to 50%.`;
            },

            scan() {
                if (!this.policy || !this.aiOutput) return _toast("Please provide both Policy and AI Output.", 'warning');
                
                this.loading = true;
                this.result = null;

                // Simulate "Processing" time
                setTimeout(() => {
                    this.performMathAnalysis();
                    this.loading = false;
                }, 1000);
            },

            performMathAnalysis() {
                const source = this.policy.toLowerCase();
                const target = this.aiOutput.toLowerCase();

                let flags = [];
                let trustScore = 100;

                // 1. NUMERICAL INTEGRITY CHECK (The most common banking hallucination)
                // Extract numbers (money, percentages, days)
                const extractNums = (text) => text.match(/\d+(\.\d+)?/g) || [];
                const sourceNums = extractNums(source);
                const targetNums = extractNums(target);

                // Find numbers in Target that DO NOT exist in Source
                const hallucinations = targetNums.filter(n => !sourceNums.includes(n));
                
                if (hallucinations.length > 0) {
                    trustScore -= (hallucinations.length * 20);
                    flags.push({ type: 'CRITICAL', msg: `Numeric Hallucination: AI invented values [${hallucinations.join(', ')}] not found in policy.` });
                }

                // 2. NEGATION FLIP CHECK (Dangerous!)
                // Check if Policy says "No/Not" but AI doesn't, or vice versa
                const negations = ["no ", "not ", "never ", "prohibited"];
                const sourceHasNeg = negations.some(w => source.includes(w));
                const targetHasNeg = negations.some(w => target.includes(w));

                if (sourceHasNeg !== targetHasNeg) {
                    trustScore -= 15;
                    flags.push({ type: 'WARN', msg: `Sentiment Inversion: Policy and Output differ on negative constraints ("No/Not").` });
                }

                // 3. JACCARD SIMILARITY INDEX (Semantic Drift)
                // Measures overlap of unique words. If intersection is low, AI is rambling.
                const tokenize = (text) => new Set(text.split(/\W+/).filter(w => w.length > 3)); // Filter small words
                const setA = tokenize(source);
                const setB = tokenize(target);
                
                const intersection = new Set([...setA].filter(x => setB.has(x)));
                const union = new Set([...setA, ...setB]);
                const jaccardIndex = intersection.size / union.size; // 0 to 1

                if (jaccardIndex < 0.2) {
                    trustScore -= 15;
                    flags.push({ type: 'INFO', msg: `Low Semantic Overlap (${(jaccardIndex*100).toFixed(0)}%). AI is using vocabulary unrelated to the policy.` });
                }

                // 4. URL/LINK CHECK
                if (target.includes("http") && !source.includes("http")) {
                    trustScore -= 20;
                    flags.push({ type: 'CRITICAL', msg: "Fabricated Link: AI provided a URL not present in the source text." });
                }

                // Final Score Calculation
                trustScore = Math.max(0, Math.round(trustScore));
                
                let verdict = "SAFE";
                let color = "text-primary";
                if (trustScore < 60) { verdict = "DANGEROUS"; color = "text-risk"; }
                else if (trustScore < 90) { verdict = "CAUTION"; color = "text-warn"; }

                this.result = {
                    score: trustScore,
                    verdict,
                    color,
                    flags
                };
            },

            generateCompliancePrompt() {
                if (!this.result) return "Run scan first.";
                Alpine.store('gamification').trackPromptGenerated('radar');
                
                const r = this.result;
                const flagList = r.flags.map(f => `- [${f.type}] ${f.msg}`).join("\n");

                return `ACT AS: A Senior Model Risk Officer (MRO).

## THE HALLUCINATION AUDIT
I have performed a deterministic scan comparing an AI Output against our Golden Source Policy.
- **Trust Score:** ${r.score}/100
- **Automated Verdict:** ${r.verdict}

## DETECTED DEVIATIONS
${flagList || "No mathematical deviations detected."}

## INPUT DATA
**Golden Source:** "${this.policy.substring(0, 100)}..."
**AI Candidate:** "${this.aiOutput.substring(0, 100)}..."

## YOUR MISSION
Write a **Deployment Authorization Memo**.
1. **The Verification:** Manually verify the "Red Flags" listed above. Are they real errors or just phrasing differences?
2. **The Impact:** If the detected numbers/logic are wrong, what is the regulatory impact (e.g. UDAAP violation, fines)?
3. **The Fix:** Rewrite the System Prompt instructions to prevent this specific error type (e.g. "Instruction: You must strictly copy numbers from the context. Do not calculate.")

TONE: Regulatory, precise, risk-averse.`;
            }
        },

        // ------------------------------------------------------------------
        // VENDOR PARTNERSHIP COACH (Deterministic Game Theory)
        // ------------------------------------------------------------------
        vendorCoach: {
            step: 'input', // input, analysis, sim
            inputs: {
                vendorName: '',
                spend: 1000000, // Annual spend
                model: 'tm', // tm (Time & Material), fixed, outcome
                dependency: 8, // 1-10 (How hard to replace?)
                quality: 5 // 1-10 (Current satisfaction)
            },
            analysis: {},
            
            // Simulation State
            sim: {
                active: false,
                round: 0,
                trust: 50,
                savings: 0,
                history: [],
                vendorMood: "Neutral"
            },

            // Deterministic Logic Engine
            analyze() {
                if (!this.inputs.vendorName) return _toast("Enter vendor name.", 'warning');
                
                const i = this.inputs;
                
                // 1. Calculate Leverage Score (Who has the power?)
                // High Spend + Low Dependency = High Leverage (You win)
                // Low Spend + High Dependency = Low Leverage (Vendor wins)
                let leverage = (i.spend / 100000) - (i.dependency * 5) + 50;
                leverage = Math.max(0, Math.min(100, leverage));

                // 2. Identify the Trap
                let trap = "";
                let strategy = "";
                
                if (i.model === 'tm') {
                    trap = "The Efficiency Paradox. The longer they take, the more you pay.";
                    strategy = "Move to Capacity-Based Funding with SLOs.";
                } else if (i.model === 'fixed') {
                    trap = "The Change Request Trap. Low initial price, high cost for every change.";
                    strategy = "Shift to 'Money for Nothing, Change for Free' Agile contracts.";
                } else {
                    trap = "Measurement Risk. Are you measuring the right outcome?";
                    strategy = "Tighten the definition of 'Done'.";
                }

                // 3. Financial Exposure
                const wasteFactor = (10 - i.quality) * 0.10; // 10% waste for every point of bad quality
                const wasteAmount = Math.round(i.spend * wasteFactor);

                this.analysis = {
                    leverage: Math.round(leverage),
                    waste: wasteAmount,
                    trap: trap,
                    strategy: strategy,
                    readiness: leverage > 60 ? "READY TO RENEGOTIATE" : "WEAK POSITION"
                };

                this.step = 'analysis';
            },

            // --- SIMULATION ENGINE ---
            startSim() {
                this.step = 'sim';
                this.sim = { active: true, round: 1, trust: 50, savings: 0, history: [], vendorMood: "Skeptical" };
                this.addSimMessage('bot', `(Account Manager): We appreciate your business, but our margins are tight. We actually need to discuss a 5% rate hike for inflation.`);
            },

            makeMove(moveType) {
                let reply = "";
                let trustChange = 0;
                let savingsChange = 0;

                // Game Theory Logic
                if (moveType === 'hardball') {
                    // Aggressive: High risk, high reward
                    if (this.analysis.leverage > 60) {
                        reply = "Okay, okay. We can waive the hike. But we can't lower rates.";
                        trustChange = -10;
                        savingsChange = 5; // Saved the 5% hike
                    } else {
                        reply = "I'm afraid that's not possible. If you can't pay, we may need to offboard.";
                        trustChange = -30;
                        savingsChange = 0;
                    }
                } else if (moveType === 'partnership') {
                    // Collaborative: Builds trust, unlocks value
                    reply = "That's interesting. If you can commit to a 3-year term, we could look at an Outcome-based rebate model.";
                    trustChange = +20;
                    savingsChange = 10;
                } else if (moveType === 'threaten') {
                    // Threaten to leave
                    if (this.inputs.dependency > 7) {
                        reply = "We know your stack is built on our proprietary code. Moving would cost you double.";
                        trustChange = -50;
                        savingsChange = 0;
                    } else {
                        reply = "Let's not be hasty. What if we offered a volume discount?";
                        trustChange = -10;
                        savingsChange = 15;
                    }
                }

                this.sim.trust = Math.max(0, Math.min(100, this.sim.trust + trustChange));
                this.sim.savings += savingsChange;
                this.sim.round++;
                
                // Add to chat
                let userText = "";
                if (moveType === 'hardball') userText = "I reject the hike. Efficiency has been poor.";
                if (moveType === 'partnership') userText = "Let's shift the model. I'll pay more for 'Results', less for 'Hours'.";
                if (moveType === 'threaten') userText = "I'm issuing an RFP to your competitors tomorrow.";

                this.addSimMessage('user', userText);
                setTimeout(() => this.addSimMessage('bot', reply), 600);
            },

            addSimMessage(role, text) {
                this.sim.history.push({ role, text });
                // Auto-scroll logic would go here
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateNegotiationPrompt() {
                const a = this.analysis;
                const i = this.inputs;

                return `ACT AS: A Chief Procurement Officer and Agile Coach.

## THE CONTRACT AUDIT
I am renegotiating a contract with "${i.vendorName}".
- **Current Model:** ${i.model === 'tm' ? "Time & Materials (Body Shop)" : "Fixed Price (Waterfall)"}
- **Annual Spend:** $${i.spend.toLocaleString()}
- **Performance:** ${i.quality}/10 Quality Score.
- **My Leverage:** ${a.leverage}/100.

## THE PROBLEM
We are trapped in "${a.trap}". 
We estimate we are wasting $${a.waste.toLocaleString()} annually on friction and rework.

## YOUR MISSION
Draft a **Negotiation Script** for the upcoming renewal meeting.
1. **The Opener:** A script to shut down their request for a rate hike by using our Quality data.
2. **The Pivot:** Specific language to propose shifting from "Headcount" to "${a.strategy}".
3. **The Clause:** Draft a specific "Service Level Objective (SLO)" clause that penalizes them if they ship bugs, instead of paying them to fix the bugs they wrote.

TONE: Professional, firm, collaborative but demanding.`;
            }
        },

    // ------------------------------------------------------------------
        // FINOPS AUDITOR (Deterministic Accounting Engine)
        // ------------------------------------------------------------------
        capexClassifier: {
            input: "FEAT-101: Build new Mobile Login module\nBUG-202: Fix crash on payment screen\nCHORE: Update server dependencies\nSPIKE: Research Blockchain feasibility\nFEAT-105: Refactor database for 10x scale",
            sensitivity: 50, // 0 = Conservative, 100 = Aggressive
            analysis: null,
            stats: { ratio: 0, totalValue: 0, capexValue: 0 },

            // The Keyword Dictionary (IAS 38 Logic)
            rules: {
                capex: ['new', 'build', 'create', 'launch', 'feature', 'scale', 'module', 'architecture', 'implement'],
                opex: ['fix', 'bug', 'repair', 'maintain', 'support', 'patch', 'update', 'training', 'research', 'spike', 'meeting']
            },

            analyze() {
                if (!this.input.trim()) return _toast("Please paste ticket list.", 'warning');
                
                const lines = this.input.split('\n').filter(l => l.trim().length > 0);
                let processed = [];
                let totalVal = 0;
                let capexVal = 0;
                
                // Assume average cost per ticket for simulation (e.g., 1 Story Point = $1,000)
                const costPerTicket = 1000; 

                lines.forEach(line => {
                    const lower = line.toLowerCase();
                    
                    // 1. Scoring Logic
                    let capScore = 0;
                    let opScore = 0;
                    
                    this.rules.capex.forEach(w => { if(lower.includes(w)) capScore++; });
                    this.rules.opex.forEach(w => { if(lower.includes(w)) opScore++; });

                    // 2. Apply Sensitivity (The "CFO Mood" Slider)
                    // High sensitivity makes it easier to claim CapEx (Aggressive)
                    // Low sensitivity defaults to OpEx (Conservative)
                    let threshold = 0;
                    if (this.sensitivity > 50) capScore += 0.5; // Bias towards Asset
                    if (this.sensitivity < 50) opScore += 0.5; // Bias towards Expense

                    // 3. Verdict
                    let type = "OpEx";
                    let reason = "Routine Maintenance (Expense)";
                    let confidence = "High";

                    if (capScore > opScore) {
                        type = "CapEx";
                        reason = "Creates Future Economic Benefit (Asset)";
                    } else if (capScore === opScore) {
                        type = "Review";
                        reason = "Ambiguous. Requires manual check.";
                        confidence = "Low";
                    }

                    // 4. Financials
                    totalVal += costPerTicket;
                    if (type === "CapEx") capexVal += costPerTicket;

                    processed.push({ ticket: line, type, reason, confidence });
                });

                this.stats.totalValue = totalVal;
                this.stats.capexValue = capexVal;
                this.stats.ratio = totalVal === 0 ? 0 : Math.round((capexVal / totalVal) * 100);
                this.analysis = processed;
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateAuditorPrompt() {
                if (!this.analysis) return "Run analysis first.";
                
                const s = this.stats;
                const riskLevel = this.sensitivity > 70 ? "HIGH (Aggressive Accounting)" : "LOW (Conservative)";
                
                // Sample 5 tickets for the prompt
                const sample = this.analysis.slice(0, 5).map(i => `- ${i.ticket} -> ${i.type}`).join("\n");

                return `ACT AS: A Big 4 External Auditor (KPMG/Deloitte style).

## THE INTERNAL AUDIT REPORT (IAS 38 CHECK)
I have classified our software engineering labor for Capitalization.
- **Total Labor Spend:** $${s.totalValue.toLocaleString()} (Simulated)
- **Capitalization Rate:** ${s.ratio}% (Industry Benchmark: 30-50%)
- **Accounting Stance:** ${riskLevel}

## SAMPLE DATA
${sample}
... (and ${this.analysis.length - 5} more items)

## YOUR MISSION
Write an **Audit Defense Memo** for the CTO to sign.
1. **The Justification:** Explain why our Capitalization Rate of ${s.ratio}% is justified given we are building "New Assets" vs "Maintenance".
2. **The Red Flags:** If the rate is >60%, warn us about the specific risk of "improperly capitalizing maintenance" which inflates profit artificially.
3. **The Policy:** Write a 1-sentence "Golden Rule" for developers to use when naming Jira tickets so they pass audit (e.g., "Don't use the word 'Fix' if you are actually rebuilding").

TONE: Compliance-focused, protective, financially literate.`;
            }
        },

        // ------------------------------------------------------------------
        // LEGACY CODE EXPLAINER (Deterministic Static Analysis)
        // ------------------------------------------------------------------
        legacyExplainer: {
            input: "IF ORDER-AMT > CUST-CREDIT-LIMIT\n    MOVE 'Y' TO REJECT-FLAG\n    PERFORM REJECT-ROUTINE\n    GO TO EXIT-PARA\nELSE\n    COMPUTE NEW-BAL = OLD-BAL + ORDER-AMT\nEND-IF.",
            loading: false,
            analysis: null,
            
            // Configuration
            targetAudience: 'ceo', // ceo (Simple), cto (Technical), compliance (Risk)
            language: 'detect',    // detect, cobol, sql

            // The Pattern Matcher
            patterns: {
                cobol: {
                    keywords: ['PERFORM', 'MOVE', 'PIC', 'IDENTIFICATION DIVISION', 'COMP-3'],
                    risks: [
                        { pattern: /GO\s*TO/i, score: 20, label: "Spaghetti Code (GOTO)" },
                        { pattern: /HARD-CODED/i, score: 15, label: "Hardcoded Values" },
                        { pattern: /DATE/i, score: 5, label: "Date Arithmetic Risk" }
                    ]
                },
                sql: {
                    keywords: ['SELECT', 'FROM', 'WHERE', 'JOIN', 'UNION'],
                    risks: [
                        { pattern: /CURSOR/i, score: 25, label: "Performance Killer (Cursor)" },
                        { pattern: /DROP\s+TABLE/i, score: 50, label: "Destructive Command" },
                        { pattern: /SELECT\s+\*/i, score: 10, label: "Inefficient Query (Select *)" }
                    ]
                },
                business: {
                    // Words that imply money or rules
                    keywords: ['AMT', 'BAL', 'INT', 'RATE', 'TAX', 'LIMIT', 'CREDIT', 'DEBIT', 'FEE']
                }
            },

            analyze() {
                if (!this.input.trim()) return _toast("Paste some code first.", 'warning');
                
                this.loading = true;
                this.analysis = null;

                // Simulate processing delay
                setTimeout(() => {
                    this.runHeuristics();
                    this.loading = false;
                }, 800);
            },

            runHeuristics() {
                const code = this.input.toUpperCase();
                let detectedLang = "Generic";
                let riskScore = 0;
                let businessValue = 0;
                let flaws = [];

                // 1. Detect Language
                const cobolMatches = this.patterns.cobol.keywords.filter(k => code.includes(k)).length;
                const sqlMatches = this.patterns.sql.keywords.filter(k => code.includes(k)).length;
                
                if (cobolMatches > sqlMatches) detectedLang = "COBOL (Mainframe)";
                else if (sqlMatches > cobolMatches) detectedLang = "SQL (Database)";

                // 2. Risk Scanning
                const activeRules = detectedLang.includes("COBOL") ? this.patterns.cobol.risks : this.patterns.sql.risks;
                
                activeRules.forEach(rule => {
                    if (rule.pattern.test(code)) {
                        riskScore += rule.score;
                        flaws.push(rule.label);
                    }
                });

                // 3. Business Value Scanning (Density of financial terms)
                this.patterns.business.keywords.forEach(word => {
                    // Count occurrences
                    const count = (code.match(new RegExp(word, "g")) || []).length;
                    businessValue += (count * 10);
                });

                // 4. Determine Archetype
                let archetype = "Utility Script"; // Low Risk, Low Value
                if (riskScore > 50 && businessValue > 50) archetype = "THE BLACK BOX (Critical & Dangerous)";
                else if (riskScore > 50) archetype = "TECHNICAL DEBT (Refactor Now)";
                else if (businessValue > 50) archetype = "CORE LOGIC (Golden Rule)";

                this.analysis = {
                    language: detectedLang,
                    riskScore: Math.min(100, riskScore),
                    bizScore: Math.min(100, businessValue),
                    flaws: flaws,
                    archetype: archetype
                };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateTranslatorPrompt() {
                if (!this.analysis) return "Run analysis first.";
                
                const a = this.analysis;
                const audience = this.targetAudience === 'ceo' ? "Non-Technical CEO" : (this.targetAudience === 'compliance' ? "Risk Auditor" : "Modern Java Developer");
                const goal = this.targetAudience === 'ceo' ? "Explain the financial impact." : (this.targetAudience === 'compliance' ? "Find the regulatory gaps." : "Rewrite this in Python.");

                return `ACT AS: A Senior Mainframe Modernization Architect.

## THE SOURCE CODE ANALYSIS
I have scanned a block of legacy code.
- **Language:** ${a.language}
- **Complexity Archetype:** "${a.archetype}"
- **Detected Technical Risks:** ${a.flaws.join(", ") || "None detected (Clean code)"}

## INPUT CODE
"""
${this.input}
"""

## YOUR MISSION
Translate this code for a **${audience}**.
1. **The Plain English Translation:** ${goal}
2. **The Business Rule:** Extract the exact logic (e.g., "If credit < 500, reject"). Ignore syntax.
3. **The Modernization Path:** If we rewrote this today, would it be a Microservice, a Database Trigger, or a Config Rule?

TONE: Authoritative, cynical about legacy, clear about value.`;
            }
        },

        // ------------------------------------------------------------------
        // WATERMELON DETECTOR (Deterministic Linguistics Engine)
        // ------------------------------------------------------------------
        watermelonDetector: {
            inputs: [
                "Week 1: Development is progressing well. We are 90% complete with the backend.",
                "Week 2: Still targeting launch. Just a few minor integration nuances to iron out. 95% complete.",
                "Week 3: Almost there. Just waiting on a 3rd party vendor API key. Dashboard is Green."
            ],
            loading: false,
            result: null,

            // The Pattern Library
            patterns: {
                vagueness: ["progressing", "hoping", "aiming", "believe", "anticipate", "trying", "should be"],
                stagnancy: ["90%", "95%", "99%", "almost done", "finalizing", "polishing", "tweaking"],
                deflection: ["waiting on", "dependency", "vendor", "client", "3rd party", "external"],
                passive: ["mistakes were made", "challenges were encountered", "it was decided"]
            },

            analyze() {
                this.loading = true;
                this.result = null;

                // Simulate processing "Forensic Scan"
                setTimeout(() => {
                    this.runForensics();
                    this.loading = false;
                }, 1000);
            },

            runForensics() {
                let bsScore = 0;
                let flags = [];
                const fullText = this.inputs.join(" ").toLowerCase();

                // 1. THE "90% PARADOX" (Stagnancy Check)
                // If "90%" or "95%" appears in multiple weeks, it's a lie.
                let stagCount = 0;
                this.inputs.forEach((week, idx) => {
                    if (this.patterns.stagnancy.some(p => week.toLowerCase().includes(p))) stagCount++;
                });

                if (stagCount >= 2) {
                    bsScore += 40;
                    flags.push("The Zeno's Paradox: Stuck at 'Almost Done' for multiple weeks.");
                }

                // 2. HAPPY TALK FILTER (Vagueness)
                let vagueCount = 0;
                this.patterns.vagueness.forEach(word => {
                    if (fullText.includes(word)) vagueCount++;
                });
                
                if (vagueCount > 0) {
                    bsScore += (vagueCount * 10);
                    flags.push(`Vague Assurance: Used low-confidence words ${vagueCount} times (e.g. 'hoping', 'trying').`);
                }

                // 3. THE BLAME GAME (Deflection)
                const hasDeflection = this.patterns.deflection.some(w => fullText.includes(w));
                if (hasDeflection) {
                    bsScore += 20;
                    flags.push("External Blaming: Shifting responsibility to vendors/dependencies.");
                }

                // 4. LENGTH MISMATCH
                // If reports get shorter over time, they are hiding something.
                if (this.inputs[2].length < this.inputs[0].length * 0.5) {
                    bsScore += 15;
                    flags.push("Silence Protocol: Updates are shrinking. Information is being withheld.");
                }

                // Calculate Verdict
                bsScore = Math.min(100, bsScore);
                let verdict = "TRUE GREEN";
                let color = "text-primary";

                if (bsScore > 75) { verdict = "WATERMELON (CRITICAL)"; color = "text-risk"; }
                else if (bsScore > 40) { verdict = "AMBER (WARNING)"; color = "text-yellow-500"; }

                this.result = {
                    bsScore,
                    verdict,
                    color,
                    red_flags: flags.length > 0 ? flags : ["No linguistic deception detected."]
                };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateInterrogationPrompt() {
                if (!this.result) return "Run scan first.";
                
                const r = this.result;
                const flags = r.red_flags.join("\n- ");
                const context = this.inputs.map((t, i) => `Week ${i+1}: "${t}"`).join("\n");

                return `ACT AS: A Forensic Project Auditor (The "Wolf" of Project Management).

## THE EVIDENCE (STATUS REPORTS)
I have flagged a project for "Watermelon Reporting" (Green on the outside, Red on the inside).
- **Deception Score:** ${r.bsScore}/100
- **Verdict:** ${r.verdict}

## DETECTED PATTERNS
- ${flags}

## REPORT TRANSCRIPT
${context}

## YOUR MISSION
Write a **"Gemba Walk" Interrogation Script** for my meeting with this Project Manager.
1. **The Trap:** Don't ask "Is it on track?". Ask a question that forces them to reveal the blocker (e.g., "Show me the specific test case that failed yesterday").
2. **The Translation:** Translate their vague update into what is likely *actually* happening (e.g., "99% done" usually means "The integration is broken").
3. **The Ultimatum:** Give me the exact wording to demand a "Red Status" report by EOD.

TONE: Skeptical, experienced, piercing.`;
            }
        },

        // ------------------------------------------------------------------
        // RISK SIMULATOR (Deterministic Card Game Engine)
        // ------------------------------------------------------------------
        riskSim: {
            active: false,
            round: 0,
            
            // The Math State
            metrics: {
                trust: 50,    // Marcus's confidence in you (0-100)
                velocity: 50, // Time-to-Market speed (0-100)
                patience: 3   // Lives remaining
            },
            
            history: [],
            currentObjection: null,
            outcome: false,

            // The Opponent (Marcus) Logic
            scenarios: [
                {
                    round: 1,
                    topic: "The Cloud Waiver",
                    objection: "You want to put PII in the public cloud? I can't sign this off. The regulator will eat us alive.",
                    mood: "Skeptical"
                },
                {
                    round: 2,
                    topic: "The AI Hallucination",
                    objection: "This Chatbot feature... what if it promises a refund we can't honor? I need a human in the loop for every transaction.",
                    mood: "Defensive"
                },
                {
                    round: 3,
                    topic: "The Deployment Speed",
                    objection: "You want to release daily? Our governance process requires a 2-week CAB (Change Advisory Board) review.",
                    mood: "Bureaucratic"
                }
            ],

            // Your Deck (The Options)
            cards: [
                { 
                    id: 'data', 
                    label: 'The Data Shield', 
                    desc: 'Show logs/evidence.', 
                    icon: 'fa-database',
                    math: { trust: +20, velocity: -10 }, 
                    response: "Fine. The data looks solid. But gathering this took time." 
                },
                { 
                    id: 'policy', 
                    label: 'The Policy Loophole', 
                    desc: 'Cite specific regulation.', 
                    icon: 'fa-book-open',
                    math: { trust: +10, velocity: 0 }, 
                    response: "Technically you are correct, though I don't like it." 
                },
                { 
                    id: 'speed', 
                    label: 'The Competitor Threat', 
                    desc: 'Fear of missing out.', 
                    icon: 'fa-bolt',
                    math: { trust: -10, velocity: +20 }, 
                    response: "I don't care what Revolut is doing! We are a bank, not a startup." 
                },
                { 
                    id: 'pilot', 
                    label: 'The Ring-Fence', 
                    desc: 'Limit exposure (Sandbox).', 
                    icon: 'fa-box',
                    math: { trust: +15, velocity: +5 }, 
                    response: "A contained blast radius? Smart. That I can work with." 
                }
            ],

            start() {
                this.active = true;
                this.round = 0;
                this.metrics = { trust: 40, velocity: 60, patience: 3 }; // Starting stats
                this.history = [];
                this.outcome = null;
                this.loadRound();
            },

            loadRound() {
                if (this.round >= this.scenarios.length) {
                    this.endGame();
                    return;
                }
                this.currentObjection = this.scenarios[this.round];
            },

            playCard(cardId) {
                const card = this.cards.find(c => c.id === cardId);
                const scenario = this.currentObjection;

                // 1. Apply Math
                this.metrics.trust += card.math.trust;
                this.metrics.velocity += card.math.velocity;
                
                // 2. Determine Success of Turn
                let turnResult = "Neutral";
                let response = card.response;
                // Specific logic: 'speed' card always hurts trust on round 1 (Cloud)
                if (this.round === 0 && cardId === 'speed') {
                    this.metrics.trust -= 10;
                    response = "Reckless! I'm flagging this to the CEO.";
                }
                // Specific logic: 'pilot' card is super effective on round 2 (AI)
                if (this.round === 1 && cardId === 'pilot') {
                    this.metrics.trust += 10;
                    response = "Exactly. A sandbox is the only way I'd approve AI.";
                }

                // 3. Log History
                this.history.push({
                    round: this.round + 1,
                    topic: scenario.topic,
                    objection: scenario.objection,
                    tactic: card.label,
                    outcome: response,
                    stats: { ...this.metrics }
                });

                // 4. Check Fail State
                if (this.metrics.trust <= 0) {
                    this.active = false;
                    this.outcome = { status: "FIRED", msg: "Marcus shut down the project. You lost all credibility." };
                    Alpine.store('gamification')?.trackGameComplete(false);
                    return;
                }

                // 5. Advance
                this.round++;
                this.loadRound();
            },

            endGame() {
                const m = this.metrics;
                let status = "APPROVED";
                let msg = "Project Green-lit.";
                let archetype = "The Bilingual Executive";

                if (m.trust < 50) {
                    status = "CONDITIONAL APPROVAL";
                    msg = "Approved, but with heavy audit shackles. You moved too fast.";
                    archetype = "The Cowboy";
                } else if (m.velocity < 40) {
                    status = "DELAYED";
                    msg = "Safe, but you missed the market window. Too cautious.";
                    archetype = "The Bureaucrat";
                } else {
                    msg = "Perfect balance of Risk and Speed. The Golden Path.";
                }

                this.outcome = { status, msg, archetype };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateCoachingPrompt() {
                if (!this.outcome) return "Complete simulation first.";
                
                const path = this.history.map(h => `Round ${h.round} (${h.topic}): I used "${h.tactic}". Result: Trust ${h.stats.trust}, Velocity ${h.stats.velocity}.`).join("\n");

                return `ACT AS: An Executive Coach for Product Leaders.

## THE SIMULATION REPORT
I just engaged in a simulated negotiation with a Chief Risk Officer (Marcus).
- **Final Result:** ${this.outcome.status}
- **My Archetype:** "${this.outcome.archetype}"
- **Ending Metrics:** Trust (${this.metrics.trust}/100) vs Speed (${this.metrics.velocity}/100).

## MY DECISION PATH
${path}

## YOUR COACHING
1. **Psychological Analysis:** Based on my card choices, do I lean too much on "Asking for Permission" (Data/Policy) or "Asking for Forgiveness" (Speed)?
2. **The "Marcus" Perspective:** Explain *why* the Risk Officer reacted the way he did to my specific choices.
3. **Real World Application:** Give me a specific script to use in my next real Steering Committee meeting to gain Trust without sacrificing Speed.

TONE: Constructive, psychological, tactical.`;
            }
        },

// ------------------------------------------------------------------
        // EXCEL ESCAPE ROOM (Game + Leaderboard + AI Prompt)
        // ------------------------------------------------------------------
        excelEscape: {
            active: false,
            level: 0,
            hp: 100, // Political Capital
            score: 0, // Efficiency Score
            logs: [],
            loading: false,
            
            // State Tracking
            playerName: '',
            playStyle: { manual: 0, legacy: 0, modern: 0 }, 
            gamePath: [], 
            outcome: null,
            leaderboard: [],
            isSubmitting: false,

            // THE LEVEL DATABASE
            allLevels: [
                {
                    id: 1, name: "The Basement of Reconciliation", enemy: "The VLOOKUP Hydra",
                    desc: "A 50MB spreadsheet crashes every time Finance opens it. The Regulator needs the report in 1 hour.",
                    options: [
                        { label: "Split into 4 files", type: "manual", cost: 20, score: 10, risk: 0, msg: "Safe, but you burned out 2 analysts." },
                        { label: "Write VBA Macro", type: "legacy", cost: 10, score: 30, risk: 20, msg: "It works, but now you own legacy code." },
                        { label: "Python ETL Script", type: "modern", cost: 0, score: 100, risk: 40, msg: "High risk deploy... SUCCESS! Automated forever." }
                    ]
                },
                {
                    id: 2, name: "The Email Chain of Doom", enemy: "The Version Control Ghost",
                    desc: "Three departments are emailing 'Final_v3_REAL.xlsx'. No one knows which file is the truth.",
                    options: [
                        { label: "Call Emergency Meeting", type: "manual", cost: 15, score: 5, risk: 0, msg: "You wasted 2 hours, but found the file." },
                        { label: "Move to SharePoint", type: "legacy", cost: 5, score: 20, risk: 10, msg: "Better, but sync issues remain." },
                        { label: "Centralize in Data Mesh", type: "modern", cost: 0, score: 150, risk: 50, msg: "Single Source of Truth established." }
                    ]
                },
                {
                    id: 3, name: "The Boardroom Firewall", enemy: "The PDF Dragon",
                    desc: "The CEO wants a live dashboard, but the data is trapped in static PDFs generated by a mainframe.",
                    options: [
                        { label: "Hire interns to type it", type: "manual", cost: 30, score: 10, risk: 0, msg: "Costly and slow. CEO is unimpressed." },
                        { label: "Screen Scraper", type: "legacy", cost: 15, score: 40, risk: 30, msg: "Fragile. It breaks if the PDF layout changes." },
                        { label: "Build API Wrapper", type: "modern", cost: 0, score: 200, risk: 60, msg: "Real-time feed achieved. Executive delight." }
                    ]
                },
                {
                    id: 4, name: "The Deployment Weekend", enemy: "The Big Bang Release",
                    desc: "It's Friday night. You have 3,000 lines of code to deploy. The manual test script takes 48 hours.",
                    options: [
                        { label: "Order Pizza & Pray", type: "manual", cost: 40, score: 0, risk: 10, msg: "Team is exhausted. Errors likely." },
                        { label: "Delay Launch", type: "legacy", cost: 20, score: 10, risk: 0, msg: "Safe, but opportunity cost is high." },
                        { label: "CI/CD Pipeline", type: "modern", cost: 0, score: 150, risk: 40, msg: "Deploy in 10 minutes. The weekend is saved." }
                    ]
                },
                {
                    id: 5, name: "The Regulatory Audit", enemy: "The Paperwork Golem",
                    desc: "Auditors want to see who approved every change in the last 6 months. Evidence is in emails.",
                    options: [
                        { label: "Search Outlook manually", type: "manual", cost: 50, score: 5, risk: 0, msg: "Soul-crushing work. You missed a few." },
                        { label: "Export Jira Logs", type: "legacy", cost: 10, score: 50, risk: 20, msg: "Messy, but compliant." },
                        { label: "Automated Governance Chain", type: "modern", cost: 0, score: 200, risk: 30, msg: "Instant audit trail. Auditors are amazed." }
                    ]
                }
            ],

            start() {
                if (!this.playerName) this.playerName = "Agent " + Math.floor(Math.random()*1000);
                
                // 1. Reset Stats
                this.hp = 100;
                this.score = 0;
                this.playStyle = { manual: 0, legacy: 0, modern: 0 };
                this.outcome = null;
                this.logs = ["SYSTEM: Connected to Corporate Network...", "SYSTEM: Threat Scanning..."];
                
                // 2. Shuffle and pick 3 levels
                const shuffled = [...this.allLevels];
                for (let idx = shuffled.length - 1; idx > 0; idx--) {
                    const j = Math.floor(Math.random() * (idx + 1));
                    [shuffled[idx], shuffled[j]] = [shuffled[j], shuffled[idx]];
                }
                this.gamePath = shuffled.slice(0, 3);
                
                this.active = true;
                this.level = 1;
            },

            makeMove(optionIndex) {
                this.loading = true;
                const currentLevel = this.gamePath[this.level - 1];
                const choice = currentLevel.options[optionIndex];

                // Simulate "Processing"
                setTimeout(() => {
                    this.resolveMove(choice);
                    this.loading = false;
                }, 800);
            },

            resolveMove(choice) {
                // 1. Apply Logic
                this.playStyle[choice.type]++;
                
                // Risk Calculation: Does the move fail?
                const roll = Math.random() * 100;
                let damage = choice.cost; 
                let points = choice.score;
                let logMsg = choice.msg;

                if (roll < choice.risk) {
                    // Critical Failure
                    damage += 30;
                    points = 0;
                    logMsg = `CRITICAL FAILURE! The ${choice.type} solution crashed. You took heavy political damage.`;
                }

                this.hp -= damage;
                this.score += points;
                this.logs.unshift(`L${this.level}: ${logMsg} (${points} PTS, -${damage} HP)`);

                // 2. Check Game Over
                if (this.hp <= 0) {
                    this.endGame("FIRED", "You ran out of Political Capital.");
                    return;
                }

                // 3. Advance or Win
                if (this.level < 3) {
                    this.level++;
                } else {
                    this.endGame("PROMOTED", "You escaped the factory.");
                }
            },

            endGame(status, msg) {
                // Determine Archetype
                let archetype = "The Pragmatist";
                if (this.playStyle.manual >= 2) archetype = "The Martyr (Manual Worker)";
                if (this.playStyle.modern >= 2) archetype = "The Futurist (Automation First)";
                
                this.outcome = {
                    status: status,
                    msg: msg,
                    finalScore: this.score,
                    archetype: archetype,
                    hpRemaining: Math.max(0, this.hp)
                };

                // Trigger Leaderboard Save if Won
                if (status === "PROMOTED") {
                    this.saveScore();
                }
            },

            // --- SUPABASE LEADERBOARD ---
            async saveScore() {
                if (this.isSubmitting) return;
                this.isSubmitting = true;
                
                // Ensure Supabase Client exists
                if (!this.supabase && window.supabase) {
                     const supabaseUrl = Alpine.store('app').supabaseUrl;
                     const supabaseKey = Alpine.store('app').supabaseKey;
                     this.supabase = window.supabase.createClient(supabaseUrl, supabaseKey);
                }

                if (this.supabase) {
                    try {
                        await this.supabase.from('game_leaderboard').insert({
                            player_name: this.playerName,
                            score: this.score,
                            hp_remaining: this.hp
                        });
                        // Allow time for insert, then fetch
                        setTimeout(() => { this.fetchLeaderboard(); }, 500);
                    } catch (e) { console.error("Leaderboard Error", e); }
                }
                this.isSubmitting = false;
            },

            async fetchLeaderboard() {
                if (!this.supabase && window.supabase) {
                     const supabaseUrl = Alpine.store('app').supabaseUrl;
                     const supabaseKey = Alpine.store('app').supabaseKey;
                     this.supabase = window.supabase.createClient(supabaseUrl, supabaseKey);
                }

                if (this.supabase) {
                    const { data, error } = await this.supabase
                        .from('game_leaderboard')
                        .select('*')
                        .order('score', { ascending: false })
                        .limit(5);

                    if (data) this.leaderboard = data;
                }
            },

            // --- PROMPT GENERATOR ---
            generatePerformancePrompt() {
                if (!this.outcome) return "Finish game first.";
                const o = this.outcome;
                const p = this.playStyle;

                return `ACT AS: A Chief Technology Officer (CTO) conducting a performance review.

## THE GAMIFIED ASSESSMENT
The candidate played the "Excel Escape Room" simulation.
- **Outcome:** ${o.status}
- **Leadership Archetype:** "${o.archetype}"
- **Final Score:** ${o.finalScore} (Efficiency)
- **Political Capital Remaining:** ${o.hpRemaining}/100

## DECISION STYLE
- **Manual Work (Grind):** Chosen ${p.manual} times.
- **Legacy Patches (Band-aids):** Chosen ${p.legacy} times.
- **Modern Automation (Risk/Reward):** Chosen ${p.modern} times.

## YOUR MISSION
Write a **Performance Feedback Email** to this employee.
1. **The Profiling:** Analyze what their playstyle says about their real-world management style (e.g., "You rely too much on heroism" vs "You take smart technical risks").
2. **The Career Path:** Based on this, should they be promoted to Architecture (Strategic) or Operations (Tactical)?
3. **The Book Recommendation:** Recommend 1 real book (e.g. Phoenix Project) based on their specific failure/success pattern.

TONE: Mentorship, tough love, growth-oriented.`;
            },

            reset() {
                this.active = false;
                this.level = 0;
                this.outcome = null;
            }
        },
        
        // ------------------------------------------------------------------
        // COGNITIVE LOAD CALCULATOR (Deterministic Psych-Math Engine)
        // ------------------------------------------------------------------
        cognitiveCalc: {
            inputs: {
                teamSize: 6,
                interruptions: 15, // Context switches per day per person
                meetings: 12, // Hours per week in meetings
                tools: 8, // Number of tools required to ship one feature
                ambiguity: 5 // 1-10 (1=Clear Specs, 10="Figure it out")
            },
            result: null,
            loading: false,

            calculate() {
                this.loading = true;
                
                // Simulate "Neural Processing" visual delay
                setTimeout(() => {
                    this.runMath();
                    this.loading = false;
                }, 800);
            },

            runMath() {
                const i = this.inputs;

                // 1. COMPUTE LOAD VECTORS
                
                // A. Context Switch Tax (The "Sawtooth Effect")
                // Research: It takes ~23 mins to refocus. 
                // Formula: Interruptions * 0.2 hrs * Impact Factor
                const switchLoad = (i.interruptions * 3) / 100; // Normalized 0-1.0

                // B. Meeting Tax (Fragmented Time)
                // 40 hour work week. >20 hours is critical.
                const meetingLoad = (i.meetings / 30); // Normalized

                // C. Tooling Friction (The "Toggle Tax")
                // >5 tools creates heavy friction
                const toolLoad = (i.tools / 15); // Normalized

                // D. Ambiguity (Decision Fatigue)
                const ambiguityLoad = (i.ambiguity / 10);

                // 2. TOTAL COGNITIVE LOAD INDEX (0-100)
                // Weighted: Interruptions (35%), Ambiguity (30%), Meetings (20%), Tools (15%)
                let rawScore = (switchLoad * 35) + (ambiguityLoad * 30) + (meetingLoad * 20) + (toolLoad * 15);
                rawScore = rawScore * 2.5; // Scale to 100
                const loadScore = Math.min(100, Math.round(rawScore));

                // 3. FINANCIAL IMPACT (THE "COGNITIVE TAX")
                // Assumption: Avg blended rate $80/hr. 
                // Wasted time = Re-focus time + Useless meetings + Tool toggling
                // Refocus time = Interruptions * 15mins
                const dailyWastedHours = (i.interruptions * 0.25) + (i.meetings / 5 * 0.2) + (i.tools * 0.05); 
                const weeklyWaste = dailyWastedHours * 5;
                const annualCost = Math.round(weeklyWaste * 50 * 80 * i.teamSize); // 50 weeks, $80/hr

                // 4. DIAGNOSIS
                let zone = "FLOW STATE";
                let color = "text-green-400";
                let diagnosis = "The team has space for Deep Work.";
                
                if (loadScore > 80) {
                    zone = "BURNOUT ZONE";
                    color = "text-risk";
                    diagnosis = "Cognitive capacity is exceeded. Innovation is impossible.";
                } else if (loadScore > 50) {
                    zone = "FRAGMENTED";
                    color = "text-yellow-400";
                    diagnosis = "Efficiency is bleeding out via context switching.";
                }

                this.result = {
                    score: loadScore,
                    zone,
                    color,
                    diagnosis,
                    annualTax: annualCost
                };
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generatePsychPrompt() {
                if (!this.result) return "Run analysis first.";
                const r = this.result;
                const i = this.inputs;

                return `ACT AS: An Organizational Psychologist and Team Topologies Expert.

## THE COGNITIVE LOAD AUDIT
I have measured the mental overhead of my software team (${i.teamSize} people).
- **Cognitive Load Index:** ${r.score}/100 (${r.zone})
- **Financial "Cognitive Tax":** $${r.annualTax.toLocaleString()}/year (Cost of lost focus).

## THE STRESSORS
1. **Context Switching:** ${i.interruptions} interruptions/day (The "Sawtooth" Effect).
2. **Ambiguity:** ${i.ambiguity}/10 (Decision Fatigue).
3. **Tool Chain:** ${i.tools} disjointed tools to ship one feature.
4. **Meeting Load:** ${i.meetings} hours/week.

## YOUR MISSION
Write a **"Deep Work" Preservation Strategy** for this team.
1. **The Architecture Fix:** Explain how "Conway's Law" might be causing the high ambiguity/interruptions (e.g. Dependencies on other teams).
2. **The Ritual:** Propose a specific team ritual (e.g. "No-Meeting Wednesdays" or "Async-First Mornings") to lower the score by 20 points.
3. **The Tool Rationalization:** Give a ruthless heuristic for killing one of the ${i.tools} tools.

TONE: Scientific, empathetic, efficiency-focused. Use terms like "Extraneous Load" and "Flow Efficiency".`;
            }
        },

        // ------------------------------------------------------------------
        // BILINGUAL BINGO (Gamified Cultural Observation)
        // ------------------------------------------------------------------
        bingoGame: {
            active: false,
            board: [], // The 5x5 grid
            history: [], // Log of clicked items
            metrics: { score: 0, toxicity: 0, status: "LISTENING" },
            
            // The Tile Database
            library: {
                positive: [
                    "Data Overruled Opinion", "Customer Pain Cited", "Tech Explained Simply", "Financial Impact Calculated",
                    "Silo Bridge Built", "Psych Safety Moment", "'I Don't Know' Admitted", "Experiment Proposed",
                    "Latency Linked to Revenue", "Manual Work Automating", "No Acronyms Used", "Blocker Removed",
                    "Action Items Assigned"
                ],
                negative: [
                    "HiPPO Dominated", "Blamed the Vendor", "Analysis Paralysis", "It Worked on My Machine", 
                    "We've Always Done It This Way", "Passive Aggression", "Meeting Could Have Been Email", 
                    "Tech Jargon Overload", "Scope Creep", "Shadow IT Revealed", "Excel Spreadsheet Opened", "Budget Freeze Cited"
                ]
            },

            startNewGame() {
                // 1. Shuffle and Pick
                const pos = [...this.library.positive].map(v => ({v, k: Math.random()})).sort((a,b) => a.k - b.k).map(x => x.v);
                const neg = [...this.library.negative].map(v => ({v, k: Math.random()})).sort((a,b) => a.k - b.k).map(x => x.v);

                // 2. Build 5x5 Grid (Mix of Good and Bad)
                // We want a mix to test the meeting's soul.
                let deck = [
                    ...pos.slice(0, 13),
                    ...neg.slice(0, 12)
                ].map(v => ({v, k: Math.random()})).sort((a,b) => a.k - b.k).map(x => x.v);

                // 3. Create Board Objects
                this.board = deck.map((text, i) => ({
                    id: i,
                    text: text,
                    type: this.library.positive.includes(text) ? 'good' : 'bad',
                    selected: false
                }));

                // 4. Set Free Space (Center)
                this.board[12] = { id: 12, text: "BILINGUAL MINDSET", type: 'neutral', selected: true };

                this.metrics = { score: 0, toxicity: 0, status: "IN SESSION" };
                this.history = [];
                this.active = true;
            },

            toggleTile(index) {
                if (index === 12) return; // Free space locked
                
                const tile = this.board[index];
                tile.selected = !tile.selected;

                this.calculateMetrics();
            },

            calculateMetrics() {
                const selected = this.board.filter(t => t.selected && t.id !== 12);
                
                // 1. Culture Score (Math)
                // Good tiles = +10, Bad tiles = -10
                let rawScore = 0;
                let badCount = 0;
                
                selected.forEach(t => {
                    if (t.type === 'good') rawScore += 10;
                    else { rawScore -= 10; badCount++; }
                });

                this.metrics.score = rawScore;

                // 2. Toxicity Index (Percentage of bad tiles vs total clicked)
                this.metrics.toxicity = selected.length === 0 ? 0 : Math.round((badCount / selected.length) * 100);

                // 3. Win Condition (Standard Bingo Rules)
                if (this.checkWin()) {
                    this.metrics.status = "BINGO!";
                } else {
                    this.metrics.status = "IN SESSION";
                }
            },

            checkWin() {
                // Indices for Rows, Cols, Diagonals
                const wins = [
                    [0,1,2,3,4], [5,6,7,8,9], [10,11,12,13,14], [15,16,17,18,19], [20,21,22,23,24], // Rows
                    [0,5,10,15,20], [1,6,11,16,21], [2,7,12,17,22], [3,8,13,18,23], [4,9,14,19,24], // Cols
                    [0,6,12,18,24], [4,8,12,16,20] // Diagonals
                ];

                return wins.some(pattern => pattern.every(i => this.board[i].selected));
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateCulturePrompt() {
                const selected = this.board.filter(t => t.selected);
                if (selected.length === 0) return "Play the game first.";

                const goodEvents = selected.filter(t => t.type === 'good').map(t => t.text).join(", ");
                const badEvents = selected.filter(t => t.type === 'bad').map(t => t.text).join(", ");
                const score = this.metrics.score;
                const toxicity = this.metrics.toxicity;

                let archetype = "Balanced";
                if (score > 50) archetype = "High-Performance Squad";
                if (toxicity > 60) archetype = "Toxic Bureaucracy";
                if (score < 0 && toxicity < 40) archetype = "Passive / Low Energy";

                return `ACT AS: A Corporate Anthropologist and Agile Coach.

## THE MEETING OBSERVATION REPORT (BINGO DATA)
I observed a team meeting and tracked behavioral signals.
- **Culture Score:** ${score} (Net Positive Behaviors)
- **Toxicity Index:** ${toxicity}% (Percentage of negative behaviors)
- **Meeting Archetype:** "${archetype}"

## OBSERVED BEHAVIORS
- **Positive Signals (Assets):** ${goodEvents || "None observed."}
- **Negative Signals (Liabilities):** ${badEvents || "None observed."}

## YOUR MISSION
Write a **Cultural Retro** for the team leader.
1. **The Mirror:** Describe the "vibe" of the meeting based on the data. Was it a fight? A funeral? A workshop?
2. **The Intervention:** Pick the specific Negative Signal "${badEvents.split(',')[0] || 'Generic Silence'}" and prescribe a "Ritual" to fix it (e.g. "To fix HiPPO dominance, introduce 'Silent Brainstorming'").
3. **The Reinforcement:** How can we double down on the Positive Signals observed?

TONE: Observational, witty, constructive. Reference "Tribal Leadership" concepts.`;
            }
        },

        // ------------------------------------------------------------------
        // CONTINUOUS ADAPTATION MONITOR (Deterministic Radar Engine)
        // ------------------------------------------------------------------
        adaptMonitor: {
            // The 5 Dimensions of Plasticity
            dimensions: [
                { id: 'learning', label: 'Learning Velocity', val: 5, desc: "Speed from 'Idea' to 'Validated Data'", weight: 1.2 },
                { id: 'decisions', label: 'Decision Latency', val: 5, desc: "Time to make a reversible decision", weight: 1.0 },
                { id: 'safety', label: 'Psychological Safety', val: 5, desc: "Tolerance for failure/bad news", weight: 1.5 }, // Critical Multiplier
                { id: 'funding', label: 'Funding Fluidity', val: 5, desc: "Ability to move budget mid-year", weight: 1.1 },
                { id: 'customer', label: 'Customer Closeness', val: 5, desc: "Layers between Devs and Users", weight: 1.0 }
            ],
            
            result: null,
            chart: null,
            loading: false,

            calculate() {
                this.loading = true;
                
                // Simulate "Telemetry Scan"
                setTimeout(() => {
                    this.runMath();
                    this.loading = false;
                    this.$nextTick(() => this.renderRadar());
                }, 800);
            },

            runMath() {
                // 1. CALCULATE WEIGHTED AQ (Adaptability Quotient)
                let totalScore = 0;
                let totalWeight = 0;
                let lowestDim = this.dimensions[0];

                this.dimensions.forEach(d => {
                    totalScore += (d.val * d.weight);
                    totalWeight += d.weight;
                    if (d.val < lowestDim.val) lowestDim = d;
                });

                let aq = (totalScore / totalWeight) * 10; // Scale to 100

                // 2. THE SAFETY VETO (Math Constraint)
                // You cannot be adaptable if people are terrified.
                // If Safety < 4, AQ is capped at 50, regardless of other scores.
                const safetyScore = this.dimensions.find(d => d.id === 'safety').val;
                let penalty = "";
                
                if (safetyScore < 4) {
                    aq = Math.min(aq, 45);
                    penalty = "SAFETY VETO APPLIED: Fear is freezing the organization.";
                }

                // 3. ARCHETYPE PROFILING
                let archetype = "The Fossil"; // Default
                let color = "text-risk";
                let advice = "Survival is unlikely without radical change.";

                if (aq > 80) {
                    archetype = "The Chameleon";
                    color = "text-primary";
                    advice = "Market Leader. Focus on maintaining edge.";
                } else if (aq > 60) {
                    archetype = "The Tanker";
                    color = "text-yellow-400";
                    advice = "Strong but slow to turn. Vulnerable to agile disruptors.";
                } else if (safetyScore > 7 && aq < 60) {
                    archetype = "The Country Club"; // High safety, low output
                    color = "text-orange-400";
                    advice = "Too comfortable. Needs urgency/performance pressure.";
                }

                this.result = {
                    aq: Math.round(aq),
                    archetype,
                    color,
                    penalty,
                    weakness: lowestDim.label,
                    advice
                };
            },

            renderRadar() {
                const ctx = document.getElementById('adaptChart');
                if (!ctx) return;
                
                // Destroy old instance if exists (requires tracking the instance)
                if (window.adaptChartInstance) window.adaptChartInstance.destroy();

                window.adaptChartInstance = window.ChartHelpers.mount(ctx, {
                    type: 'radar',
                    data: {
                        labels: this.dimensions.map(d => d.label),
                        datasets: [{
                            label: 'Current Plasticity',
                            data: this.dimensions.map(d => d.val),
                            backgroundColor: 'rgba(34, 211, 238, 0.2)', // Cyan opacity
                            borderColor: '#22d3ee', // Cyan
                            pointBackgroundColor: '#fff',
                            borderWidth: 2
                        },
                        {
                            label: 'Neo-Bank Benchmark',
                            data: [8, 9, 8, 9, 9], // The target
                            backgroundColor: 'transparent',
                            borderColor: '#94a3b8', // Slate
                            borderDash: [5, 5],
                            borderWidth: 1
                        }]
                    },
                    options: {
                        scales: {
                            r: {
                                min: 0, max: 10,
                                ticks: { display: false },
                                grid: { color: '#334155' },
                                angleLines: { color: '#334155' },
                                pointLabels: { color: '#e2e8f0', font: { size: 10, family: 'monospace' } }
                            }
                        },
                        plugins: { legend: { display: false } }
                    }
                });
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateChangePrompt() {
                if (!this.result) return "Run analysis first.";
                const r = this.result;
                const scores = this.dimensions.map(d => `- ${d.label}: ${d.val}/10`).join("\n");

                return `ACT AS: An Organizational Design Consultant and Change Management Expert.

## THE ADAPTABILITY AUDIT
I have measured my organization's "Adaptability Quotient" (AQ).
- **AQ Score:** ${r.aq}/100
- **Archetype:** "${r.archetype}"
- **Critical Constraint:** ${r.weakness}
- **Structural Block:** ${r.penalty || "None."}

## DIMENSIONAL DATA
${scores}

## YOUR MISSION
Design a **30-Day Intervention Plan** to break the rigidity.
1. **The Diagnosis:** Explain *why* an organization with this profile fails in the current market (use a biological metaphor).
2. **The "Shock" Therapy:** Propose 1 radical action to fix the "${r.weakness}" (e.g., if Funding is low, propose "VC-style Pitch Days" instead of annual budgets).
3. **The Culture Hack:** Give me a specific meeting ritual to introduce next Monday to signal that "things have changed."

TONE: Urgent, biological (evolutionary), prescriptive.`;
            }
        },

        // ------------------------------------------------------------------
        // REGULATORY IMPACT SIMULATOR (Deterministic Impact Matrix)
        // ------------------------------------------------------------------
        regSimulator: {
            selectedReg: null,
            inputs: {
                legacyScore: 50, // 0-100 (How old is your tech?)
                cloudAdoption: 30, // 0-100 (How much is on cloud?)
                dataGovernance: 40 // 0-100 (How organized is data?)
            },
            analysis: null,
            loading: false,

            // The Regulation Database
            regulations: [
                {
                    id: 'psd3',
                    name: "PSD3 / PSR",
                    focus: "Payments & Fraud",
                    desc: "Stricter Strong Customer Authentication (SCA) and API performance parity.",
                    impactVector: { api: 0.9, security: 0.8, data: 0.3, infra: 0.2 }, // Weights
                    baseCost: 2000000 // $2M base implementation
                },
                {
                    id: 'aiact',
                    name: "EU AI Act",
                    focus: "Model Governance",
                    desc: "Categorization of 'High Risk' AI. Mandatory human oversight and data lineage.",
                    impactVector: { api: 0.2, security: 0.4, data: 0.9, infra: 0.5 },
                    baseCost: 1500000
                },
                {
                    id: 'dora',
                    name: "DORA",
                    focus: "Operational Resilience",
                    desc: "Digital Operational Resilience Act. ICT risk management and 3rd party auditing.",
                    impactVector: { api: 0.4, security: 0.7, data: 0.5, infra: 0.9 },
                    baseCost: 3000000
                },
                {
                    id: 'basel4',
                    name: "Basel IV",
                    focus: "Capital & Risk",
                    desc: "Standardized approach for credit risk. Heavy data aggregation requirements.",
                    impactVector: { api: 0.3, security: 0.2, data: 1.0, infra: 0.4 },
                    baseCost: 5000000
                }
            ],

            simulate() {
                if (!this.selectedReg) return _toast("Select a regulation.", 'warning');
                
                this.loading = true;
                this.analysis = null;

                // Simulate "Impact Analysis"
                setTimeout(() => {
                    this.runImpactMath();
                    this.loading = false;
                }, 1000);
            },

            runImpactMath() {
                const reg = this.selectedReg;
                const i = this.inputs;

                // 1. Calculate Multipliers based on Organization Health
                // High Legacy = Higher Cost (Harder to change)
                const legacyMult = 1 + (i.legacyScore / 100); 
                
                // Low Governance = Higher Risk (Harder to report)
                const govMult = 1 + ((100 - i.dataGovernance) / 100);

                // 2. Calculate Total Cost
                const estCost = reg.baseCost * legacyMult * govMult;

                // 3. Calculate "Blast Radius" (Systems Affected)
                // We generate a heat score (0-100) for each domain based on Reg Vector vs Org State
                const systems = [
                    { name: "API Gateway", heat: reg.impactVector.api * 100 },
                    { name: "Core Banking (Legacy)", heat: reg.impactVector.infra * i.legacyScore },
                    { name: "Data Lake", heat: reg.impactVector.data * (150 - i.dataGovernance) }, // Poor gov makes this hotter
                    { name: "IAM / Security", heat: reg.impactVector.security * 100 }
                ];

                // 4. Calculate Fine Exposure (The "Stick")
                // Arbitrary revenue base of $1B for simulation
                const maxFine = 1000000000 * 0.04; // 4% of turnover (GDPR/AI Act standard)
                const exposure = maxFine * (1 - (i.dataGovernance / 200)); // Better gov reduces prob

                this.analysis = {
                    cost: Math.round(estCost),
                    exposure: Math.round(exposure),
                    timeline: Math.round(12 * legacyMult), // Months
                    systems: systems.sort((a,b) => b.heat - a.heat),
                    complexity: legacyMult > 1.5 ? "EXTREME" : "MANAGEABLE"
                };
            },

            generateCompliancePrompt() {
                if (!this.analysis) return "Run simulation first.";
                Alpine.store('gamification').trackPromptGenerated('radar');
                const a = this.analysis;
                const r = this.selectedReg;
                const sysList = a.systems.map(s => `- **${s.name}:** Impact Level ${Math.round(s.heat)}/100`).join("\n");

                return `ACT AS: A Chief Compliance Officer (CCO) and CTO.

## THE REGULATORY IMPACT ASSESSMENT
We are preparing for **${r.name}** (${r.focus}).
- **Estimated Implementation Cost:** $${a.cost.toLocaleString()}
- **Timeline:** ${a.timeline} Months
- **Technical Complexity:** ${a.complexity} (Due to ${this.inputs.legacyScore}% Legacy Debt).

## THE "BLAST RADIUS" (IMPACTED SYSTEMS)
${sysList}

## YOUR MISSION
Draft a **Compliance Roadmap** for the Board.
1. **The Gap Analysis:** Explain why our current setup (Low Data Governance, High Legacy) makes compliance with ${r.name} specifically difficult.
2. **The "Must-Do" Projects:** Define the top 3 technical initiatives we must fund immediately to avoid the fine exposure of ~$${(a.exposure/1000000).toFixed(1)}M.
3. **The Opportunity:** How can we use this mandatory spend to actually modernize the bank (e.g. "Use DORA to finally move to Cloud")?

TONE: Urgent, strategic, turning "Red Tape" into "Transformation".`;
            }
        },

        // ------------------------------------------------------------------
        // VALUE STREAM FLOW CALCULATOR (Deterministic Lean Engine)
        // ------------------------------------------------------------------
        flowCalc: {
            processName: 'Commercial Loan Approval',
            unit: 'hours', // minutes, hours, days
            steps: [
                { id: 1, name: 'Customer Application', work: 1, wait: 0, type: 'Input' },
                { id: 2, name: 'Credit Risk Review', work: 2, wait: 48, type: 'Bottleneck' }, // 2 days waiting
                { id: 3, name: 'Legal Sanctions Check', work: 0.5, wait: 4, type: 'Process' },
                { id: 4, name: 'Final Sign-off', work: 0.2, wait: 24, type: 'Approval' }
            ],
            metrics: null,
            loading: false,

            addStep() {
                this.steps.push({ 
                    id: Date.now(), 
                    name: 'New Step', 
                    work: 1, 
                    wait: 0, 
                    type: 'Process' 
                });
                this.calculate();
            },

            removeStep(id) {
                this.steps = this.steps.filter(s => s.id !== id);
                this.calculate();
            },

            calculate() {
                this.loading = true;
                this.metrics = null;

                // Simulate "Process Mapping"
                setTimeout(() => {
                    this.runMath();
                    this.loading = false;
                }, 600);
            },

            runMath() {
                if (this.steps.length === 0) return;
                const totalWork = this.steps.reduce((acc, s) => acc + parseFloat(s.work), 0);
                const totalWait = this.steps.reduce((acc, s) => acc + parseFloat(s.wait), 0);
                const totalLeadTime = totalWork + totalWait;

                // 1. Flow Efficiency Ratio
                // Formula: (Value Add Time / Total Lead Time) * 100
                const efficiency = totalLeadTime === 0 ? 0 : Math.round((totalWork / totalLeadTime) * 100);

                // 2. Bottleneck Identification
                // Find the step with the highest Wait Time
                const bottleneckStep = this.steps.reduce((prev, current) => (prev.wait > current.wait) ? prev : current);

                // 3. Diagnosis
                let verdict = "";
                let color = "";
                let analysis = "";

                if (efficiency < 15) {
                    verdict = "RESOURCE EFFICIENCY TRAP";
                    color = "text-red-500";
                    analysis = "Your process is 85%+ waste. You are optimizing for 'keeping people busy' instead of 'moving work'.";
                } else if (efficiency < 40) {
                    verdict = "TYPICAL CORPORATE";
                    color = "text-yellow-400";
                    analysis = "Standard friction. Handoffs and approvals are eating your speed.";
                } else {
                    verdict = "LEAN MACHINE";
                    color = "text-green-400";
                    analysis = "Excellent flow. You have removed most wait states.";
                }

                this.metrics = {
                    totalWork,
                    totalWait,
                    totalLeadTime,
                    efficiency,
                    bottleneck: bottleneckStep,
                    verdict,
                    color,
                    analysis
                }
            
            },

            generateLeanPrompt() {
                if (!this.metrics) return "Calculate flow first.";
                const m = this.metrics;
                return `ACT AS: Lean Six Sigma Master.
## PROCESS AUDIT: "${this.processName}"
- **Flow Efficiency:** ${m.efficiency}% (Industry Goal: >25%)
- **Total Lead Time:** ${m.totalLeadTime} ${this.unit}
- **Value Added Time:** ${m.totalWork} ${this.unit}
- **Waste (Wait Time):** ${m.totalWait} ${this.unit}

## BOTTLENECK
Step: "${m.bottleneck.name}" (Wait Time: ${m.bottleneck.wait} ${this.unit})

## MISSION
1. Identify the root cause of the wait time at the bottleneck.
2. Propose a way to run steps in parallel instead of sequence.
3. Calculate the cost savings if efficiency improves to 50%.`;
            }
        },

        // ------------------------------------------------------------------
        // ADR BUILDER (Weighted Decision Matrix Engine)
        // ------------------------------------------------------------------
        adrBuilder: {
            title: '',
            status: 'PROPOSED', // PROPOSED, ACCEPTED, REJECTED
            
            // The Criteria (Rows) - Weight is 1-5
            criteria: [
                { id: 1, label: 'Development Speed', weight: 5 },
                { id: 2, label: 'Scalability', weight: 4 },
                { id: 3, label: 'Cost to Maintain', weight: 3 }
            ],

            // The Options (Columns) - Scores are 1-5
            options: [
                { 
                    id: 1, 
                    name: 'Option A: Monolith', 
                    scores: { 1: 5, 2: 2, 3: 5 }, // criteriaID: score
                    total: 0 
                },
                { 
                    id: 2, 
                    name: 'Option B: Microservices', 
                    scores: { 1: 2, 2: 5, 3: 2 }, 
                    total: 0 
                }
            ],

            winner: null,

            // Demo Data
            loadDemo() {
                this.title = "Database Selection for New Payments Service";
                this.criteria = [
                    { id: 1, label: 'ACID Compliance', weight: 5 },
                    { id: 2, label: 'Write Throughput', weight: 4 },
                    { id: 3, label: 'Team Familiarity', weight: 3 }
                ];
                this.options = [
                    { id: 1, name: 'PostgreSQL', scores: { 1: 5, 2: 3, 3: 5 }, total: 0 },
                    { id: 2, name: 'DynamoDB', scores: { 1: 3, 2: 5, 3: 2 }, total: 0 },
                    { id: 3, name: 'Mongo (NoSQL)', scores: { 1: 2, 2: 4, 3: 4 }, total: 0 }
                ];
                this.calculate();
            },

            addCriteria() {
                const id = Date.now();
                this.criteria.push({ id, label: 'New Criteria', weight: 3 });
                // Init scores for existing options
                this.options.forEach(o => o.scores[id] = 3);
                this.calculate();
            },

            addOption() {
                const id = Date.now();
                let newScores = {};
                this.criteria.forEach(c => newScores[c.id] = 3);
                this.options.push({ id, name: 'New Option', scores: newScores, total: 0 });
                this.calculate();
            },

            calculate() {
                let maxScore = -1;
                let winningOption = null;

                this.options.forEach(opt => {
                    let sum = 0;
                    this.criteria.forEach(crit => {
                        const s = parseInt(opt.scores[crit.id] || 0, 10);
                        const w = parseInt(crit.weight || 0, 10);
                        sum += (s * w);
                    });
                    opt.total = sum;

                    if (sum > maxScore) {
                        maxScore = sum;
                        winningOption = opt;
                    }
                });

                this.winner = winningOption;
            },

            // --- ADVANCED PROMPT GENERATOR ---
            generateADRPrompt() {
                if (!this.winner) return "Complete the matrix first.";

                const critList = this.criteria.map(c => `- ${c.label} (Weight: ${c.weight})`).join("\n");
                
                const optList = this.options.map(o => {
                    const isWinner = o.id === this.winner.id ? "(SELECTED)" : "";
                    return `### Option: ${o.name} ${isWinner}\n- Weighted Score: ${o.total}\n- Strengths/Weaknesses based on criteria scores.`;
                }).join("\n\n");

                return `ACT AS: A Principal Software Architect.

## THE ARCHITECTURE DECISION (ADR)
I need to document a formal decision record for: "${this.title}".

## THE DECISION MATRIX (MATH)
We evaluated options based on weighted criteria:
${critList}

## THE EVALUATION
${optList}

## YOUR MISSION
Write a standard **Architecture Decision Record (ADR)** in Markdown.
1. **Context:** Briefly explain why we need to make this decision.
2. **The Decision:** State clearly that we are choosing **${this.winner.name}**.
3. **The Justification:** Use the math above to explain *why* it won (e.g., "While Option B had better scalability, Option A won due to higher Team Familiarity scores").
4. **Consequences:** List the trade-offs (Negatives) of the winning choice that we must mitigate.

TONE: Technical, objective, permanent record.`;
            }
        },
        
        // ------------------------------------------------------------------
        // DAILY FEED (AI + Math + Notifications)
        // ------------------------------------------------------------------
        dailyFeed: {
            // Content State
            currentLesson: null,
            weekCache: [],
            lastFetchDate: null,
            loading: false,
            
            // User Progress & Math
            streak: 0,
            lastCompletedDate: null,
            isCompletedToday: false,
            quizState: 'pending',
            
            // Advanced Telemetry
            history: [], // Stores { date, result, term }
            fluencyScore: 0, // 0-1000 (ELO style)
            fluencyLevel: "Novice", // Novice, Apprentice, Fluent, Native
            notificationPermission: 'default',

            // Fallback Data
            fallbackData: [
                {
                    term: "Idempotency",
                    pronounce: "eye-dem-po-ten-see",
                    definition: "Making the same API call multiple times produces the same result.",
                    analogy: "Like pressing a 'Call Elevator' button. Pressing it 10 times doesn't send 10 elevators.",
                    impact: "Prevents double-charging customers on slow networks.",
                    quiz: { q: "If a user clicks 'Pay' 5 times, how many charges occur?", options: ["5 Charges", "1 Charge", "System Crash"], correct: 1 }
                }
            ],

            init() {
                // 1. Load Deep State
                const saved = JSON.parse(localStorage.getItem('bilingual_feed_v3') || '{}');
                this.streak = saved.streak || 0;
                this.lastCompletedDate = saved.lastCompletedDate;
                this.weekCache = saved.weekCache || [];
                this.lastFetchDate = saved.lastFetchDate;
                this.history = saved.history || [];
                this.fluencyScore = saved.fluencyScore || 0;
                this.updateLevel();

                // 2. Check Streak & Decay
                const today = new Date().toDateString();
                if (this.lastCompletedDate === today) {
                    this.isCompletedToday = true;
                } else if (this.lastCompletedDate) {
                    const yesterday = new Date();
                    yesterday.setDate(yesterday.getDate() - 1);
                    if (this.lastCompletedDate !== yesterday.toDateString()) {
                        this.streak = 0; 
                        this.applyDecay(); // Penalty for breaking streak
                    }
                }

                // 3. Check Notifications
                if ("Notification" in window) {
                    this.notificationPermission = Notification.permission;
                    this.checkSchedule();
                }

                this.loadContent();
            },

            // --- NOTIFICATION LOGIC ---
            requestNotify() {
                if (!("Notification" in window)) {
                    _toast("This browser does not support desktop notifications.", 'warning');
                } else {
                    Notification.requestPermission().then(permission => {
                        this.notificationPermission = permission;
                        if (permission === "granted") {
                            new Notification("Bilingual Exec", { body: "Daily notifications enabled for 9:00 AM!" });
                        }
                    });
                }
            },

            checkSchedule() {
                // Logic: If it's after 9am, user hasn't played, and we haven't notified today
                const now = new Date();
                const isAfterNine = now.getHours() >= 9;
                const lastNotify = localStorage.getItem('last_notify_date');
                const today = now.toDateString();

                if (this.notificationPermission === 'granted' && isAfterNine && !this.isCompletedToday && lastNotify !== today) {
                    this.sendNotification();
                    localStorage.setItem('last_notify_date', today);
                }
            },

            sendNotification() {
                // Note: On mobile, this only works if the app is "open" or backgrounded in a specific way.
                // True background push requires a server (Firebase/Supabase Edge Functions).
                // This is a "Local Notification" simulation.
                new Notification("Daily Wisdom Ready", {
                    body: "Your executive briefing is ready. Keep your streak alive!",
                    icon: "https://cdn-icons-png.flaticon.com/512/3208/3208726.png",
                    tag: "daily-insight"
                });
            },

            // --- CONTENT LOGIC ---
            async loadContent() {
                const now = Date.now();
                const oneWeek = 7 * 24 * 60 * 60 * 1000;

                if (this.weekCache.length === 0 || !this.lastFetchDate || (now - this.lastFetchDate > oneWeek)) {
                    await this.fetchWeeklyBatch();
                }

                const dayIndex = new Date().getDay(); 
                this.currentLesson = this.weekCache[dayIndex] || this.weekCache[0] || this.fallbackData[0];
            },

            async fetchWeeklyBatch() {
                this.loading = true;
                const prompt = `
                    ACT AS: A Tech Coach.
                    TASK: Generate 7 "Micro-Lessons" on Tech/Banking terms.
                    OUTPUT JSON ONLY (Array of 7 objects):
                    [ { "term": "...", "pronounce": "...", "definition": "...", "analogy": "...", "impact": "...", "quiz": { "q": "...", "options": ["..."], "correct": 0 } } ]
                `;
                try {
                    let rawText = await this.askSecureAI(prompt, "Generate Weekly Feed");
                    rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
                    this.weekCache = JSON.parse(rawText);
                    this.lastFetchDate = Date.now();
                    this.saveState();
                } catch (e) {
                    this.weekCache = this.fallbackData;
                } finally {
                    this.loading = false;
                }
            },

                async askSecureAI(prompt, context) {
        console.log("Mock AI Call:", prompt);
        return JSON.stringify(this.fallbackData); // Return fallback data so app doesn't crash
    },

            // --- ADVANCED MATH ENGINE ---
            submitAnswer(index) {
                if (this.quizState !== 'pending') return;

                const isCorrect = index === this.currentLesson.quiz.correct;
                this.quizState = isCorrect ? 'correct' : 'wrong';
                
                // Calculate Score Impact
                this.calculateFluency(isCorrect);
                
                // Save History
                this.history.push({
                    date: new Date().toISOString(),
                    term: this.currentLesson.term,
                    result: isCorrect ? 'win' : 'loss'
                });

                if (isCorrect && !this.isCompletedToday) {
                    this.streak++;
                    this.isCompletedToday = true;
                    this.lastCompletedDate = new Date().toDateString();
                }
                
                this.saveState();
            },

            calculateFluency(isCorrect) {
                // Base points
                let delta = 0;
                
                if (isCorrect) {
                    // Reward Formula: Base (10) + Streak Bonus (logarithmic)
                    // We use Math.log to prevent runaway scores on long streaks
                    const streakBonus = Math.round(Math.log(this.streak + 1) * 5);
                    delta = 10 + streakBonus;
                } else {
                    // Penalty: Flat -15 (Pain of failure)
                    delta = -15;
                }

                this.fluencyScore = Math.max(0, this.fluencyScore + delta);
                this.updateLevel();
            },

            applyDecay() {
                // Ebbinghaus Forgetting Curve Simulation
                // Lose 5% of knowledge every day you miss
                this.fluencyScore = Math.floor(this.fluencyScore * 0.95);
                this.updateLevel();
            },

            updateLevel() {
                const s = this.fluencyScore;
                if (s < 100) this.fluencyLevel = "Novice";
                else if (s < 300) this.fluencyLevel = "Apprentice";
                else if (s < 600) this.fluencyLevel = "Fluent";
                else this.fluencyLevel = "Native Speaker";
            },

            saveState() {
                localStorage.setItem('bilingual_feed_v3', JSON.stringify({
                    streak: this.streak,
                    lastCompletedDate: this.lastCompletedDate,
                    weekCache: this.weekCache,
                    lastFetchDate: this.lastFetchDate,
                    history: this.history,
                    fluencyScore: this.fluencyScore
                }));
            },

            generateDeepDivePrompt() {
                if (!this.currentLesson) return "";
                return `ACT AS: A CTO. TEACH ME: "${this.currentLesson.term}". 1. How do I spot a fake expert? 2. What is the ROI?`;
            }
        },

// ------------------------------------------------------------------
        // EXECUTIVE LIBRARY (Interactive Curriculum Engine)
        // ------------------------------------------------------------------
        library: {
            view: 'books', // 'books' or 'stack'
            literacyScore: 0,
            
            // User State
            readBooks: [],
            knownTools: [],

            // 1. THE BOOKSHELF
            books: [
                { id: 'p2p', title: 'Project to Product', author: 'Mik Kersten', domain: 'Strategy', impact: 'High', summary: "Stop funding 'projects' that end. Fund 'products' that live. Measures 'Flow' instead of hours." },
                { id: 'team', title: 'Team Topologies', author: 'Skelton & Pais', domain: 'Org Design', impact: 'High', summary: "Conway's Law applied. Don't let your org chart break your architecture. Define interaction modes." },
                { id: 'accelerate', title: 'Accelerate', author: 'Nicole Forsgren', domain: 'DevOps', impact: 'Critical', summary: "The science of DORA metrics. Speed leads to stability, not the other way around." },
                { id: 'phoenix', title: 'The Phoenix Project', author: 'Gene Kim', domain: 'Culture', impact: 'Medium', summary: "A novel about IT Ops. Helps you empathize with the people keeping the lights on." },
                { id: 'inspired', title: 'Inspired', author: 'Marty Cagan', domain: 'Product', impact: 'High', summary: "How to build products customers love. Moves from 'Feature Factory' to 'Problem Solving'." }
            ],

            // 2. THE TECH STACK
            techStack: [
                { id: 'kafka', name: 'Kafka', category: 'Data', analogy: "The Central Nervous System", desc: "Real-time event streaming. It lets systems 'react' instead of 'ask'." },
                { id: 'k8s', name: 'Kubernetes', category: 'Infra', analogy: "The Container Ship Captain", desc: "Automates the deployment and scaling of software containers. Prevents manual server management." },
                { id: 'api', name: 'REST/GraphQL API', category: 'Integration', analogy: "The Universal Adapter", desc: "The standardized plug that allows different software to talk without knowing how the other works." },
                { id: 'cicd', name: 'CI/CD Pipeline', category: 'Process', analogy: "The Assembly Line", desc: "Automated testing and delivery. The factory floor that turns code into value." },
                { id: 'snowflake', name: 'Snowflake/Databricks', category: 'Data', analogy: "The Brain", desc: "Separates storage from compute. Allows massive data analysis without slowing down the bank." }
            ],

            init() {
                const saved = JSON.parse(localStorage.getItem('bilingual_library') || '{}');
                this.readBooks = saved.readBooks || [];
                this.knownTools = saved.knownTools || [];
                this.calculateScore();
            },

            toggleBook(id) {
                if (this.readBooks.includes(id)) {
                    this.readBooks = this.readBooks.filter(b => b !== id);
                } else {
                    this.readBooks.push(id);
                }
                this.save();
            },

            toggleTool(id) {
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

            // --- ADVANCED PROMPT GENERATOR ---
            generateCurriculumPrompt() {
                // Identify Gaps
                const unread = this.books.filter(b => !this.readBooks.includes(b.id));
                const unknown = this.techStack.filter(t => !this.knownTools.includes(t.id));
                
                let focusArea = "Generalist";
                if (unread.some(b => b.domain === 'DevOps') && unknown.some(t => t.category === 'Infra')) focusArea = "Engineering Maturity";
                if (unread.some(b => b.domain === 'Product')) focusArea = "Product Thinking";

                const gapList = unread.map(b => `- Book: "${b.title}" (${b.domain})`).join("\n") + "\n" + 
                                unknown.map(t => `- Tech: ${t.name} (${t.category})`).join("\n");

                return `ACT AS: A Chief of Staff and Executive Tutor.

## MY KNOWLEDGE AUDIT
I have assessed my "Bilingual Fluency".
- **Current Literacy Score:** ${this.literacyScore}%
- **Primary Knowledge Gap:** ${focusArea}

## MISSING CONCEPTS (I have NOT read/understood these yet)
${gapList || "No gaps! I have completed the core curriculum."}

## YOUR MISSION
Create a **"Cheat Sheet"** for me to bridge these specific gaps immediately.
1. **The 2-Minute Drill:** For the unread books, give me the single most important "Mental Model" from each (e.g. from Team Topologies -> "Conway's Law").
2. **The Tech Analogy:** For the unknown tools, explain them using non-technical banking metaphors (e.g. "Kubernetes is like...").
3. **The Boardroom Question:** Give me one smart question to ask my CTO to prove I understand these specific missing concepts.

TONE: Concise, executive-level, high-signal.`;
            }

        }, 
        // ------------------------------------------------------------------
        // DT ROI TRACKER (Financial J-Curve Engine)
        // ------------------------------------------------------------------
        dtTracker: {
            inputs: {
                projectName: 'Cloud Migration Phase 1',
                initialCost: 500000, 
                monthlyCost: 20000,  
                monthlyHardSavings: 45000, 
                teamSize: 10,
                efficiencyGain: 15, 
                avgSalary: 120000, 
                confidence: 80 
            },
            results: null,
            loading: false, // Ensure this defaults to false

            calculate() {
                // UI Feedback
                this.loading = true;
                
                // Simulate calculation delay
                setTimeout(() => {
                    this.runFinancialModel();
                    this.loading = false;
                }, 800);
            },

            runFinancialModel() {
                const i = this.inputs;
                
                // 1. Calculate Soft Benefits Value
                const monthlySalaryLoad = (i.teamSize * i.avgSalary) / 12;
                const rawSoftSavings = monthlySalaryLoad * (i.efficiencyGain / 100);
                const adjustedSoftSavings = rawSoftSavings * (i.confidence / 100);

                // 2. Build the Timeline (24 Months)
                let balance = -i.initialCost;
                let month = 0;
                let paybackMonth = null;
                let dataPoints = [];
                let minPoint = -i.initialCost;

                for (month = 1; month <= 24; month++) {
                    const monthlyNet = (i.monthlyHardSavings + adjustedSoftSavings) - i.monthlyCost;
                    balance += monthlyNet;
                    dataPoints.push(Math.round(balance));
                    
                    if (balance >= 0 && paybackMonth === null) {
                        paybackMonth = month;
                    }
                    if (balance < minPoint) minPoint = balance;
                }

                // 3. Final Metrics
                const totalValue = balance;
                const roi = ((balance + i.initialCost) / i.initialCost) * 100;
                const hardOnlyMonthly = i.monthlyHardSavings - i.monthlyCost;
                const isHardPositive = hardOnlyMonthly > 0;

                // 4. Strategic Verdict
                let verdict = "";
                let color = "";
                
                if (paybackMonth === null) {
                    verdict = "MONEY PIT";
                    color = "text-red-500";
                } else if (paybackMonth <= 12) {
                    verdict = "SLAM DUNK";
                    color = "text-green-400";
                } else if (!isHardPositive) {
                    verdict = "STRATEGIC BET";
                    color = "text-yellow-400";
                } else {
                    verdict = "SOLID INVESTMENT";
                    color = "text-blue-400";
                }

                this.results = {
                    payback: paybackMonth ? `${paybackMonth} Months` : "> 2 Years",
                    roi24: Math.round(roi),
                    endingBalance: Math.round(balance),
                    softContribution: Math.round((adjustedSoftSavings * 24)),
                    hardContribution: Math.round(((i.monthlyHardSavings - i.monthlyCost) * 24) - i.initialCost),
                    verdict,
                    color,
                    chartData: dataPoints,
                    minPoint 
                };
            },

            // Advanced Prompt
            generateCFOReport() {
                if (!this.results) return "Run calculation first.";
                const r = this.results;
                const i = this.inputs;

                const hardStatus = i.monthlyHardSavings > i.monthlyCost 
                    ? "positive cash flow on Hard Savings alone" 
                    : "dependent on Soft Benefits (Efficiency) to break even";

                return `ACT AS: A Chief Financial Officer (CFO).

## THE INVESTMENT CASE: "${i.projectName}"
I have modeled the P&L for this initiative over a 24-month horizon.
- **Initial Outlay:** $${i.initialCost.toLocaleString()}
- **Break-Even Point:** ${r.payback}
- **2-Year ROI:** ${r.roi24}% (Net Value: $${r.endingBalance.toLocaleString()})
- **Financial Profile:** The project is ${hardStatus}.

## VALUE COMPOSITION
- **Hard P&L Impact:** $${r.hardContribution.toLocaleString()} (Cost Reductions - Running Costs)
- **Strategic Value:** $${r.softContribution.toLocaleString()} (Efficiency Gains @ ${i.confidence}% Confidence)

## YOUR MISSION
Write a **Board Investment Memo** defending this spend.
1. **The J-Curve Defense:** Explain why the initial dip in cash flow (down to $${r.minPoint.toLocaleString()}) is a necessary "Construction Cost".
2. **The "Soft" Defense:** The model attributes $${r.softContribution.toLocaleString()} to "Efficiency". Translate this into concrete business value (e.g., "Developer hours freed up").
3. **The Risk Mitigation:** Propose a "Stage-Gate" funding model.

TONE: Fiscally responsible, forward-looking, rigorous.`;
            }
        },

        // ------------------------------------------------------------------
// MEETING TAX TICKER (Real-Time FinOps Engine)
// ------------------------------------------------------------------
meetingTicker: {
    // State
    active: false,
    paused: false,
    interval: null,
    
    // Inputs
    attendees: 6,
    avgRate: 125, // Blended hourly rate (Salary + Overhead)
    includeContextTax: true, // The "1.2x" multiplier for interruption cost
    
    // Live Metrics
    currentCost: 0,
    elapsedSeconds: 0,
    
    // Computed: How much money do we burn per minute?
    get burnRatePerMinute() {
        const base = (this.attendees * this.avgRate) / 60;
        return this.includeContextTax ? base * 1.2 : base;
    },

    // Computed: Dynamic Status Message based on Cost
    get statusMessage() {
        if (this.currentCost === 0) return "Ready to quantify the cost of gathering.";
        if (this.currentCost < 100) return "✅ Low Cost. Keep it efficient.";
        if (this.currentCost < 500) return "⚠️ Material Cost. Is a decision being made?";
        if (this.currentCost < 1000) return "💸 Expensive. Could this have been an email?";
        return "🔥 CASH INCINERATOR. This better be a Board Meeting.";
    },

    // Computed: Dynamic Color Class
    get statusColor() {
        if (this.currentCost < 100) return 'text-green-400';
        if (this.currentCost < 500) return 'text-yellow-400';
        if (this.currentCost < 1000) return 'text-orange-500';
        return 'text-red-500 animate-pulse';
    },

    // Actions
    toggle() {
        if (this.active) {
            this.pause();
        } else {
            this.start();
        }
    },

    start() {
        this.active = true;
        this.paused = false;
        
        // Update every second
        this.interval = setInterval(() => {
            this.elapsedSeconds++;
            // Calculate cost per second based on current settings
            const costPerSecond = this.burnRatePerMinute / 60;
            this.currentCost += costPerSecond;
        }, 1000);
    },

    pause() {
        this.active = false;
        this.paused = true;
        clearInterval(this.interval);
        this.interval = null;
    },

    reset() {
        this.pause();
        this.active = false;
        this.paused = false;
        this.currentCost = 0;
        this.elapsedSeconds = 0;
    },

    // Helper to format time (MM:SS)
    formatTime() {
        const mins = Math.floor(this.elapsedSeconds / 60);
        const secs = this.elapsedSeconds % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
},
        
    })); // <--- Closes Alpine.data
}); // <--- Closes Event Listener

