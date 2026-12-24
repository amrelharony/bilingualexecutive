// js/components/shared/gamification.js
// v2.1 — Silent Gamification Engine (minimal baseline)

document.addEventListener('alpine:init', () => {

    const STORAGE_KEY = 'bilingual_gamification_v2';
    const LEGACY_KEY = 'bilingual_gamification';

    const RANKS = [
        { level: 1, title: 'Intern',         xp: 0,      icon: 'fa-id-badge',       hex: '#94a3b8' },
        { level: 2, title: 'Analyst',        xp: 300,    icon: 'fa-chart-line',     hex: '#60a5fa' },
        { level: 3, title: 'Manager',        xp: 1000,   icon: 'fa-people-group',   hex: '#22d3ee' },
        { level: 4, title: 'Director',       xp: 2500,   icon: 'fa-chess-rook',     hex: '#4ade80' },
        { level: 5, title: 'Vice President', xp: 6000,   icon: 'fa-crown',          hex: '#34d399' },
        { level: 6, title: 'SVP',            xp: 12000,  icon: 'fa-gem',            hex: '#fbbf24' },
        { level: 7, title: 'C-Suite',        xp: 25000,  icon: 'fa-building-columns', hex: '#f472b6' },
        { level: 8, title: 'Chairman',       xp: 50000,  icon: 'fa-trophy',         hex: '#facc15' },
    ];

    const ACHIEVEMENTS = [
        { id: 'first_steps',      name: 'First Steps',       desc: 'Use your first tool',                     icon: 'fa-seedling',   xp: 25,  trigger: 'tool-open',     check: s => s.uniqueTools >= 1 },
        { id: 'bilingual',        name: 'Bilingual Executive', desc: 'Use 3+ RADAR and 3+ FORGE tools',       icon: 'fa-language',   xp: 150, trigger: 'tool-open',     check: s => s.radarTools >= 3 && s.forgeTools >= 3 },
        { id: 'triple_threat',    name: 'Triple Threat',     desc: 'Touch all 3 groups in one session',       icon: 'fa-layer-group', xp: 100, trigger: 'session',       check: s => s.sessionGroups >= 3 },
        { id: 'architect_tier',   name: 'The Architect',     desc: 'Unlock VIP mode',                         icon: 'fa-terminal',   xp: 200, trigger: 'vip-unlock',    check: s => s.vipUnlocked },
        { id: 'week_warrior',     name: 'Week Warrior',      desc: '7-day streak',                             icon: 'fa-fire',       xp: 100, trigger: 'streak',        check: s => s.bestStreak >= 7 },
        { id: 'fortnight_master', name: 'Fortnight Master',  desc: '14-day streak',                            icon: 'fa-fire-flame-curved', xp: 200, trigger: 'streak', check: s => s.bestStreak >= 14 },
        { id: 'monthly_grind',    name: 'Monthly Discipline', desc: '30-day streak',                           icon: 'fa-dragon',     xp: 500, trigger: 'streak',        check: s => s.bestStreak >= 30 },
        { id: 'sim_veteran',      name: 'Simulation Veteran', desc: 'Complete 5 different sims',               icon: 'fa-medal',      xp: 150, trigger: 'game-complete', check: s => s.completedSims >= 5 },
        { id: 'calculator_ace',   name: 'Calculator Ace',    desc: 'Use 10 FORGE tools',                       icon: 'fa-calculator', xp: 150, trigger: 'tool-open',     check: s => s.forgeTools >= 10 },
        { id: 'diagnostician',    name: 'Diagnostician',     desc: 'Use 10 RADAR tools',                       icon: 'fa-stethoscope', xp: 150, trigger: 'tool-open',    check: s => s.radarTools >= 10 },
        { id: 'session_champ',    name: 'Session Champion',  desc: 'Earn 500 XP in one session',               icon: 'fa-bolt',       xp: 100, trigger: 'xp-award',      check: s => s.sessionXp >= 500 },
        { id: 'deep_focus',       name: 'Deep Focus',        desc: 'Spend 10+ min in a single tool',          icon: 'fa-bullseye',   xp: 75,  trigger: 'deep-work',     check: s => s.deepWorkTriggered },
        { id: 'tool_master',      name: 'Regular Practice',  desc: 'Use a single tool 10+ times',              icon: 'fa-repeat',     xp: 100, trigger: 'tool-open',     check: s => s.maxToolUses >= 10 },
        { id: 'completionist',    name: 'Completionist',     desc: 'Try 30+ unique tools',                     icon: 'fa-check-double', xp: 300, trigger: 'tool-open',   check: s => s.uniqueTools >= 30 },
        { id: 'comeback',         name: 'Comeback Kid',      desc: 'Return after 7+ days away',                icon: 'fa-arrow-rotate-left', xp: 75, trigger: 'comeback', check: s => s.comebackTriggered },
    ];

    // The visitor's own calendar day. The UTC day changes in the middle of an evening or a night.
    const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const todayStr = () => dayKey(new Date());
    const practiceName = id => Object.hasOwn(window.TAB_LABELS || {}, id) ? window.TAB_LABELS[id] : 'this tool';

    // An action's feedback belongs to its current surface, independently of
    // mascot visibility, motion preferences, XP and the private chat history.
    const tones = {
        info:    {color:'#67e8f9', icon:'fa-circle-info'},
        success: {color:'#86efac', icon:'fa-circle-check'},
        warning: {color:'#fcd34d', icon:'fa-triangle-exclamation'},
        error:   {color:'#fda4af', icon:'fa-circle-exclamation'}
    };
    let noticeId = 0;
    const dialogNotices = new WeakMap();
    function notifyDialog(toast) {
        const dialog = document.activeElement?.closest?.('dialog[open]') ||
            Array.from(document.querySelectorAll?.('dialog[open]') || []).at(-1);
        if (!dialog) return false;
        // Retire any page-level message when its successor belongs in the dialog.
        window.dispatchEvent?.(new Event('amr-dialog-feedback'));
        let notice = dialogNotices.get(dialog);
        if (!notice) {
            const el = document.createElement('div');
            el.className = 'amr-action-notice';
            el.setAttribute('role','status');
            el.setAttribute('aria-atomic','true');
            const clear = () => {
                clearTimeout(notice.timer);
                dialog.removeEventListener('close',clear);
                dialogNotices.delete(dialog);
                el.remove();
            };
            notice = {el, clear};
            dialogNotices.set(dialog,notice);
            dialog.addEventListener('close',clear);
            const chatBar = dialog.id === 'amr-chat' && dialog.querySelector('.amr-chat-bar');
            if (chatBar) chatBar.after(el);
            else dialog.appendChild(el);
        }
        // Closely spaced callbacks for the same action can disagree. Preserve
        // a failure for the same interval used by the page notification queue.
        const now = Date.now();
        if (now < notice.protectUntil && ['info','success'].includes(toast.type)) return true;
        notice.protectUntil = ['warning','error'].includes(toast.type) ? now + 400 : 0;
        clearTimeout(notice.timer);
        notice.el.dataset.tone = toast.type;
        notice.el.textContent = toast.message;
        notice.timer = setTimeout(notice.clear, toast.type === 'success' ? 3000 : 6000);
        return true;
    }

    Alpine.store('gamification', {
        xp: 0,
        totalXpEarned: 0,
        streak: 0,
        bestStreak: 0,
        lastActiveDate: null,
        tools: {},
        chaptersRead: [],
        achievements: [],
        heatmap: {},
        promptsGenerated: 0,
        calculationsRun: 0,
        gamesCompleted: 0,
        completedSims: [],
        gamesWon: 0,
        pdfsViewed: 0,
        flashcardsCompleted: 0,
        supabaseId: null,
        dirty: false,
        vipUnlocked: false,
        comebackTriggered: false,
        quietMode: false,
        displayName: 'Executive',
        session: null,
        sessionSummary: null,
        _lastFp: null,
        _lastFpAt: 0,
        showProfile: false,
        pendingToasts: [],
        leaderboard: [],
        leaderboardLoading: false,

        RANKS,
        ACHIEVEMENTS,

        _initialized: false,

        init() {
            if (this._initialized) return;
            this._initialized = true;
            this._migrateFromLegacy();
            this._load();
            this.session = {
                startedAt: Date.now(), xpEarned: 0, tools: [], groups: [],
                bilingualGiven: false, deepWorkGiven: false,
                activeToolId: null, activeToolStart: 0
            };
            this._updateStreak();
            this._pruneHeatmap();
        },

        _migrateFromLegacy() {
            try {
                if (localStorage.getItem(STORAGE_KEY)) return;
                const legacy = localStorage.getItem(LEGACY_KEY);
                if (!legacy) return;
                const old = JSON.parse(legacy);
                if (typeof old.xp === 'number') this.xp = old.xp;
                if (typeof old.totalXpEarned === 'number') this.totalXpEarned = old.totalXpEarned;
                if (typeof old.streak === 'number') this.streak = old.streak;
                if (typeof old.bestStreak === 'number') this.bestStreak = old.bestStreak;
                if (old.lastActiveDate) this.lastActiveDate = old.lastActiveDate;
                if (Array.isArray(old.chaptersCompleted)) this.chaptersRead = old.chaptersCompleted;
                if (old.heatmap && typeof old.heatmap === 'object') this.heatmap = old.heatmap;
                if (typeof old.promptsGenerated === 'number') this.promptsGenerated = old.promptsGenerated;
                if (typeof old.calculationsRun === 'number') this.calculationsRun = old.calculationsRun;
                if (typeof old.gamesCompleted === 'number') this.gamesCompleted = old.gamesCompleted;
                if (typeof old.gamesWon === 'number') this.gamesWon = old.gamesWon;
                if (typeof old.pdfsViewed === 'number') this.pdfsViewed = old.pdfsViewed;
                if (typeof old.flashcardsCompleted === 'number') this.flashcardsCompleted = old.flashcardsCompleted;
                const addTool = (id, group) => {
                    if (!this.tools[id]) this.tools[id] = { uses: 1, group: group, firstUse: Date.now(), lastUse: Date.now() };
                };
                (old.radarToolsUsed || []).forEach(id => addTool(id, 'radar'));
                (old.forgeToolsUsed || []).forEach(id => addTool(id, 'forge'));
                (old.simsToolsUsed || []).forEach(id => addTool(id, 'sims'));
                this._save();
            } catch (_) {}
        },

        _pruneHeatmap() {
            const keys = Object.keys(this.heatmap).sort();
            if (keys.length > 90) {
                for (const k of keys.slice(0, keys.length - 90)) delete this.heatmap[k];
            }
        },

        _load() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) return;
                const data = JSON.parse(raw);
                Object.assign(this, data);
                this.completedSims = Array.isArray(data.completedSims)
                    ? [...new Set(data.completedSims.filter(id => typeof id === 'string' && id))] : [];
            } catch (_) {}
        },

        _save() {
            const data = {
                xp: this.xp, totalXpEarned: this.totalXpEarned,
                streak: this.streak, bestStreak: this.bestStreak,
                lastActiveDate: this.lastActiveDate,
                tools: this.tools, chaptersRead: this.chaptersRead,
                achievements: this.achievements, heatmap: this.heatmap,
                promptsGenerated: this.promptsGenerated,
                calculationsRun: this.calculationsRun,
                gamesCompleted: this.gamesCompleted,
                completedSims: this.completedSims,
                gamesWon: this.gamesWon,
                pdfsViewed: this.pdfsViewed,
                flashcardsCompleted: this.flashcardsCompleted,
                vipUnlocked: this.vipUnlocked,
                comebackTriggered: this.comebackTriggered,
                quietMode: this.quietMode,
                displayName: this.displayName,
            };
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
        },

        _updateStreak() {
            const today = todayStr();
            if (this.lastActiveDate === today) return;

            if (this.lastActiveDate) {
                const last = new Date(this.lastActiveDate);
                const cur = new Date(today);
                const gap = Math.floor((cur - last) / 86400000);
                if (gap === 1) {
                    this.streak++;
                    this.bestStreak = Math.max(this.bestStreak,this.streak);
                    if ([7,14,30].includes(this.streak)) this._checkAchievements('streak');
                } else if (gap < 0) {
                    // Saved under the UTC day by an earlier version, or before a flight west. Keep the streak.
                } else if (gap >= 7) {
                    this.streak = 1;
                    if (!this.comebackTriggered) {
                        this.comebackTriggered = true;
                        this.xp += 50;
                        this.totalXpEarned += 50;
                        this._checkAchievements('comeback');
                    }
                } else {
                    this.streak = 1;
                }
            } else {
                this.streak = 1;
            }
            if (this.streak > this.bestStreak) this.bestStreak = this.streak;
            this.lastActiveDate = today;
            this._save(); // A visit counts even when nothing else is recorded.
        },

        trackAction(actionType, ctx) {
            if (!this._initialized) this.init();
            this._updateStreak(); // The page may have stayed open past midnight.
            ctx = ctx || {};
            const now = Date.now();

            // Anti-gaming: throttle identical rapid actions (<500ms)
            const fp = actionType + ':' + (ctx.toolId || '');
            if (this._lastFp === fp && (now - this._lastFpAt) < 500) return;
            this._lastFp = fp;
            this._lastFpAt = now;

            const XP = { 'tool-open': 8, 'tool-complete': 20, 'game-complete': 40, 'prompt-generated': 10, 'calculation': 8, 'chapter-read': 50, 'pdf-viewed': 5, 'flashcard': 2, 'quiz-completed': 25, 'assessment': 25, 'cultural-checkin': 10, 'book-read': 15, 'team-join': 20 };
            let amount = XP[actionType] || 0;

            let firstTime = false;
            if (ctx.toolId) {
                const t = this.tools[ctx.toolId] || { uses: 0, group: ctx.group, firstUse: Date.now(), lastUse: Date.now() };
                firstTime = t.uses === 0;
                t.uses++;
                t.lastUse = Date.now();
                if (ctx.group) t.group = ctx.group;

                // Opening or retrying a tool shows practice, not proficiency.
                const label = practiceName(ctx.toolId);
                if (t.uses === 10 && !t.practiceMilestone) {
                    t.practiceMilestone = true;
                    if (this.achievements.includes('tool_master')) {
                        this._notify({ title: 'Practice recorded', message: '10 uses of ' + label, icon: 'fa-repeat', color: '#22d3ee', subtle: true });
                    }
                }
                this.tools[ctx.toolId] = t;

                if (firstTime) amount *= 3;

                // Session tracking
                if (this.session) {
                    if (this.session.tools.indexOf(ctx.toolId) === -1) this.session.tools.push(ctx.toolId);
                    if (ctx.group && !this.session.groups.includes(ctx.group)) {
                        this.session.groups.push(ctx.group);
                        this._checkAchievements('session');
                    }

                    // Bilingual bonus (RADAR + FORGE in same session)
                    if (!this.session.bilingualGiven &&
                        this.session.groups.indexOf('radar') !== -1 &&
                        this.session.groups.indexOf('forge') !== -1) {
                        this.session.bilingualGiven = true;
                        amount += 50;
                    }
                }

                // Track active tool for deep-work detection
                if (actionType === 'tool-open' && this.session) {
                    this.session.activeToolId = ctx.toolId;
                    this.session.activeToolStart = Date.now();
                }
            }

            if (actionType === 'prompt-generated') this.promptsGenerated++;
            if (actionType === 'calculation') this.calculationsRun++;
            if (actionType === 'game-complete') { this.gamesCompleted++; if (ctx.won) this.gamesWon++; }
            if (actionType === 'pdf-viewed') this.pdfsViewed++;
            if (actionType === 'flashcard') this.flashcardsCompleted++;
            if (actionType === 'chapter-read' && ctx.chapterId && !this.chaptersRead.includes(ctx.chapterId)) {
                this.chaptersRead.push(ctx.chapterId);
            }

            const oldRank = this.rank.level;
            this.xp += amount;
            this.totalXpEarned += amount;
            if (this.session) this.session.xpEarned = (this.session.xpEarned || 0) + amount;
            const newRank = this.rank.level;
            if (newRank > oldRank && actionType !== 'chapter-read') {
                this._notify({ rank:true, message:'New rank · ' + this.rank.title, icon:this.rank.icon, color:this.rank.hex, subtle:true });
            }

            // Check achievements matching this action
            this._checkAchievements(actionType,ctx.toolId);
            if (amount && this.session?.xpEarned >= 500) this._checkAchievements('xp-award');

            const today = todayStr();
            this.heatmap[today] = (this.heatmap[today] || 0) + 1;
            this.dirty = true;
            this._save();
        },

        _checkAchievements(trigger,toolId) {
            const stats = this._buildStats();
            for (let i = 0; i < ACHIEVEMENTS.length; i++) {
                const a = ACHIEVEMENTS[i];
                if (this.achievements.indexOf(a.id) !== -1) continue;
                const practice=a.id==='tool_master' && this.tools[toolId]?.uses>=10;
                if (!practice && a.trigger && a.trigger !== trigger && trigger !== 'force') continue;
                try {
                    if (a.check(stats)) {
                        this.achievements.push(a.id);
                        this.xp += a.xp;
                        this.totalXpEarned += a.xp;
                        const description=practice ? '10 uses of '+practiceName(toolId) : a.desc;
                        this._notify({ title: a.name, message: description + ' · +' + a.xp + ' XP', icon: a.icon, color: '#fbbf24', big: !practice, subtle:practice });
                    }
                } catch (_) {}
            }
        },

        _buildStats() {
            const toolIds = Object.keys(this.tools);
            let radarTools = 0, forgeTools = 0, simsTools = 0, maxToolUses = 0;
            for (let i = 0; i < toolIds.length; i++) {
                const t = this.tools[toolIds[i]];
                if (t.group === 'radar') radarTools++;
                else if (t.group === 'forge') forgeTools++;
                else if (t.group === 'sims') simsTools++;
                if ((t.uses || 0) > maxToolUses) maxToolUses = t.uses || 0;
            }
            return {
                uniqueTools: toolIds.length,
                radarTools, forgeTools, simsTools, maxToolUses,
                completedSims: this.completedSims.length,
                bestStreak: this.bestStreak,
                sessionXp: (this.session && this.session.xpEarned) || 0,
                sessionGroups: ['sims', 'radar', 'forge'].filter(group => this.session?.groups.includes(group)).length,
                vipUnlocked: this.vipUnlocked,
                deepWorkTriggered: !!(this.session && this.session.deepWorkGiven),
                comebackTriggered: this.comebackTriggered || false,
            };
        },

        _notify(t) {
            if (t.type) return this._queueToast(t);
            // Practice, streaks and badges remain in Profile. Never compete
            // with a result, a chapter completion or a request for help.
            if (!t.rank || this.quietMode || this.pendingToasts.length ||
                window.AmrLife?.mode !== 'playful' || window.AmrInterruptions?.paused() ||
                !window.AmrStage?.eligible() || window.AmrStage?.busy()) return;
            this.pendingToasts.push({...t, id:++noticeId});
        },

        _queueToast({type, message}) {
            if (!message) return;
            if (!Object.hasOwn(tones,type)) type = 'info';
            const toast = {operational:true, type, message, id:++noticeId, ...tones[type]};
            if (notifyDialog(toast)) {
                this.pendingToasts = [];
                return;
            }
            // One current action outcome. Don't bury a failure under a
            // generic confirmation fired in the same update.
            const previous = this.pendingToasts[0];
            if (['error','warning'].includes(previous?.type) && ['info','success'].includes(type)) return;
            this.pendingToasts = [toast];
        },

        popToast() {
            const toast = this.pendingToasts.shift();
            if (!toast) return null;
            if (toast.operational) return notifyDialog(toast) ? null : toast;
            if (this.quietMode || window.AmrInterruptions?.paused() ||
                !window.AmrStage?.eligible() || window.AmrStage?.busy()) return null;
            return toast;
        },

        endToolSession(_toolId) {
            if (!this._initialized || !this.session || !this.session.activeToolId) return;
            const durMin = Math.floor((Date.now() - this.session.activeToolStart) / 60000);
            const wasTool = this.session.activeToolId;
            let deepWork = false;
            if (durMin >= 10 && !this.session.deepWorkGiven) {
                this.session.deepWorkGiven = true;
                this.xp += 25;
                this.totalXpEarned += 25;
                this.session.xpEarned = (this.session.xpEarned || 0) + 25;
                deepWork = true;
                this._checkAchievements('deep-work');
                this._checkAchievements('xp-award');
            }
            this.session.activeToolId = null;
            this.session.activeToolStart = 0;
            // Session summary card (only if significant)
            if (this.session.xpEarned >= 40 || deepWork) {
                this.sessionSummary = {
                    toolId: wasTool,
                    duration: durMin,
                    xpEarned: this.session.xpEarned,
                    toolsTouched: this.session.tools.length,
                    deepWork: deepWork,
                    shownAt: Date.now()
                };
                setTimeout(() => {
                    if (this.sessionSummary && (Date.now() - this.sessionSummary.shownAt) >= 4800) {
                        this.sessionSummary = null;
                    }
                }, 5000);
            }
            this._save();
        },
        dismissSessionSummary() { this.sessionSummary = null; },
        trackVipUnlock() {
            if (this.vipUnlocked) return;
            this.vipUnlocked = true;
            this._checkAchievements('vip-unlock');
            this._save();
        },
        setQuietMode(b) { this.quietMode = !!b; this._save(); },

        // Legacy shims
        trackToolUse(toolId, group) { this.trackAction('tool-open', { toolId, group }); },
        trackChapterComplete(chapterId) { this.trackAction('chapter-read', { chapterId }); },
        trackPromptGenerated(s) { this.trackAction('prompt-generated', { source: s }); },
        trackCalculation(s) { this.trackAction('calculation', { source: s }); },
        // A tool visit or a repeated win is not another distinct completed simulation.
        recordSimulation(id) {
            if (!id || this.completedSims.includes(id)) return;
            this.completedSims.push(id);
            this._checkAchievements('game-complete');
            this._save();
        },
        trackGameComplete(won) { this.trackAction('game-complete', { won, group: 'sims' }); },
        trackAssessment() { this.trackAction('assessment', { group: 'radar' }); },
        trackTeamJoin() { this.trackAction('team-join', {}); },
        trackBookRead() { this.trackAction('book-read', {}); },
        trackPdfView() { this.trackAction('pdf-viewed', {}); },
        trackFlashcard() { this.trackAction('flashcard', {}); },
        trackQuizComplete(s) { this.trackAction('quiz-completed', { score: s }); },
        trackCulturalCheckin() { this.trackAction('cultural-checkin', {}); },
        trackExcelCalc() { this.trackAction('calculation', { source: 'Excel' }); },
        trackEscapeScore() {},
        trackFluencyReached() {},

        // Getters
        get rank() {
            let r = RANKS[0];
            for (const rk of RANKS) if (this.xp >= rk.xp) r = rk;
            return r;
        },
        get nextRank() {
            const idx = RANKS.findIndex(r => r.level === this.rank.level);
            return idx < RANKS.length - 1 ? RANKS[idx + 1] : null;
        },
        get rankProgress() {
            if (!this.nextRank) return 100;
            const cur = this.xp - this.rank.xp;
            const need = this.nextRank.xp - this.rank.xp;
            return Math.min(100, Math.round((cur / need) * 100));
        },
        get xpToNext() { return this.nextRank ? this.nextRank.xp - this.xp : 0; },
        get uniqueToolsUsed() { return Object.keys(this.tools).length; },
        get skillTree() {
            const ts = Object.values(this.tools);
            return {
                strategic: Math.min(100, Math.round((ts.filter(t => t.group === 'radar').length / 20) * 100)),
                technical: Math.min(100, Math.round((ts.filter(t => t.group === 'forge').length / 20) * 100)),
                battle: Math.min(100, Math.round((ts.filter(t => t.group === 'sims').length / 18) * 100)),
                knowledge: Math.min(100, Math.round((this.chaptersRead.length / 10) * 100)),
            };
        },
        get achievementCount() { return this.achievements.length; },
        get achievementsByCategory() { return {}; },
        get unlockedAchievements() { return this.achievements; },
        get heatmapData() {
            const days = [];
            const now = new Date();
            for (let i = 89; i >= 0; i--) {
                const d = new Date(now);
                d.setDate(d.getDate() - i);
                const key = dayKey(d);
                days.push({ date: key, count: this.heatmap[key] || 0, day: d.getDay(), label: d.toLocaleDateString('en', { month: 'short', day: 'numeric' }) });
            }
            return days;
        },
        heatmapColor(c) {
            if (c === 0) return 'bg-white/5';
            if (c <= 3) return 'bg-green-900/50';
            if (c <= 7) return 'bg-green-600/60';
            return 'bg-green-400/80';
        },

        // Legacy stubs
        canPrestige() { return false; },
        doPrestige() {},
        get dailyQuests() { return []; },
        get dailyQuestsProgress() { return []; },
        get weeklyQuest() { return null; },
        get weeklyQuestProgress() { return null; },
        get streakMultiplier() { return 1; },
        get comboMultiplier() { return 1; },
        get comboCount() { return 0; },
        get totalMultiplier() { return 1; },
        get isPowerHour() { return false; },
        get prestige() { return 0; },
        get chaptersCompleted() { return this.chaptersRead; },
        get toolsUsed() { return Object.keys(this.tools); },
        get radarToolsUsed() { return Object.entries(this.tools).filter(([, m]) => m.group === 'radar').map(([id]) => id); },
        get forgeToolsUsed() { return Object.entries(this.tools).filter(([, m]) => m.group === 'forge').map(([id]) => id); },
        get simsToolsUsed() { return Object.entries(this.tools).filter(([, m]) => m.group === 'sims').map(([id]) => id); },
        get maxCombo() { return 0; },
        get nightOwl() { return false; },
        get earlyBird() { return false; },
        get culturalCheckins() { return 0; },
        get booksRead() { return 0; },
        get excelCalcs() { return this.calculationsRun; },
        get escapeHighScore() { return 0; },
        get gamesLost() { return Math.max(0, this.gamesCompleted - this.gamesWon); },
        get quizzesCompleted() { return 0; },
        get questsCompleted() { return 0; },
        get weeklyCompleted() { return 0; },
        get fluencyReached() { return false; },
        get teamJoined() { return false; },
        getAchievementStatus(id) { return this.achievements.includes(id); },

        // Supabase (no-op)
        async pushToSupabase() {},
        async pullFromSupabase() {},
        async fetchLeaderboard() {},
        setDisplayName(n) { this.displayName = (n || 'Executive').slice(0, 20); this._save(); },
        resetAll() {
            localStorage.removeItem(STORAGE_KEY);
            this._initialized = false;
            this.init();
        },
    });

    Alpine.data('gamificationProfile', () => ({
        activeTab: 'overview',
        chartInstance: null,
        _themeHandler: null,
        init() {
            this._themeHandler = () => { if (this.chartInstance) this.renderSkillChart(); };
            window.addEventListener('theme-changed', this._themeHandler);
        },
        destroy() {
            if (this._themeHandler) window.removeEventListener('theme-changed', this._themeHandler);
            if (this.chartInstance) { this.chartInstance.destroy(); this.chartInstance = null; }
        },
        get g() { return Alpine.store('gamification'); },
        renderSkillChart() {
            this.$nextTick(() => {
                const canvas = document.getElementById('skillRadarChart');
                if (!canvas) return;
                if (this.chartInstance) this.chartInstance.destroy();
                const isLight = document.documentElement.getAttribute('data-theme') === 'light';
                const gridColor = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.08)';
                const labelColor = isLight ? '#334155' : 'rgba(255,255,255,0.7)';
                const accentColor = isLight ? '#15803d' : '#4ade80';
                const accentBg = isLight ? 'rgba(21,128,61,0.15)' : 'rgba(74,222,128,0.15)';
                const s = this.g.skillTree;
                const isMobile = window.innerWidth < 768;
                this.chartInstance = window.ChartHelpers.mount(canvas, {
                    type: 'radar',
                    data: {
                        labels: isMobile ? ['Strategic','Technical','Battle','Knowledge'] : [['Strategic','Vision'],['Technical','Mastery'],['Battle','Readiness'],['Knowledge','Capital']],
                        datasets: [{
                            label: 'Competency',
                            data: [s.strategic, s.technical, s.battle, s.knowledge],
                            backgroundColor: accentBg, borderColor: accentColor, borderWidth: 2,
                            pointBackgroundColor: accentColor, pointBorderColor: '#fff',
                            pointRadius: isMobile ? 3 : 4,
                        }]
                    },
                    options: {
                        responsive: true, maintainAspectRatio: true,
                        scales: { r: { beginAtZero: true, max: 100, ticks: { display: false }, grid: { color: gridColor }, angleLines: { color: gridColor }, pointLabels: { color: labelColor, font: { size: isMobile ? 9 : 11 } } } },
                        plugins: { legend: { display: false } }
                    }
                });
            });
        }
    }));
});
