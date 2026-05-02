// js/components/shared/gamification.js
// v2.0 — Silent, Smart, Bug-Free Gamification Engine
// Philosophy: Track everything silently. Notify only on meaningful milestones.

document.addEventListener('alpine:init', () => {

    const STORAGE_KEY = 'bilingual_gamification_v2';
    const LEGACY_KEY = 'bilingual_gamification';  // v1 for migration
    const SYNC_INTERVAL = 30000;

    // ── Ranks (8 tiers, clearer progression) ──────────────────────────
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

    // ── Achievements (15 meaningful, not 73) ──────────────────────────
    // Each has a smart check function run on the right event, not every XP award
    const ACHIEVEMENTS = [
        { id: 'first_steps',      name: 'First Steps',       desc: 'Use your first tool',                 icon: 'fa-seedling',       xp: 25,  trigger: 'tool-open',       check: s => s.uniqueTools >= 1 },
        { id: 'bilingual',        name: 'Bilingual Executive', desc: 'Use 3+ tools from both RADAR and FORGE', icon: 'fa-language', xp: 150, trigger: 'tool-open',       check: s => s.radarTools >= 3 && s.forgeTools >= 3 },
        { id: 'triple_threat',    name: 'Triple Threat',     desc: 'Touch all 3 groups in one session',   icon: 'fa-layer-group',    xp: 100, trigger: 'session',         check: s => s.sessionGroups >= 3 },
        { id: 'architect_tier',   name: 'The Architect',     desc: 'Unlock VIP mode',                     icon: 'fa-terminal',       xp: 200, trigger: 'vip-unlock',      check: s => s.vipUnlocked },
        { id: 'deep_focus',       name: 'Deep Focus',        desc: 'Spend 10+ min in a single tool',      icon: 'fa-bullseye',       xp: 75,  trigger: 'deep-work',       check: s => s.deepWorkCount >= 1 },
        { id: 'week_warrior',     name: 'Week Warrior',      desc: '7-day streak',                         icon: 'fa-fire',           xp: 100, trigger: 'streak',          check: s => s.bestStreak >= 7 },
        { id: 'fortnight_master', name: 'Fortnight Master',  desc: '14-day streak',                        icon: 'fa-fire-flame-curved', xp: 200, trigger: 'streak',     check: s => s.bestStreak >= 14 },
        { id: 'monthly_grind',    name: 'Monthly Discipline', desc: '30-day streak',                       icon: 'fa-dragon',         xp: 500, trigger: 'streak',          check: s => s.bestStreak >= 30 },
        { id: 'sim_veteran',      name: 'Simulation Veteran', desc: 'Complete 5 different sims',           icon: 'fa-medal',          xp: 150, trigger: 'game-complete',   check: s => s.simsTools >= 5 },
        { id: 'calculator_ace',   name: 'Calculator Ace',    desc: 'Complete 10 FORGE tools',              icon: 'fa-calculator',     xp: 150, trigger: 'tool-complete',   check: s => s.forgeTools >= 10 },
        { id: 'diagnostician',    name: 'Diagnostician',     desc: 'Complete 10 RADAR assessments',        icon: 'fa-stethoscope',    xp: 150, trigger: 'tool-complete',   check: s => s.radarTools >= 10 },
        { id: 'session_champ',    name: 'Session Champion',  desc: 'Earn 500 XP in one session',           icon: 'fa-bolt',           xp: 100, trigger: 'xp-award',        check: s => s.sessionXp >= 500 },
        { id: 'comeback',         name: 'Comeback Kid',      desc: 'Return after 7+ day absence',          icon: 'fa-arrow-rotate-left', xp: 75, trigger: 'comeback',       check: s => s.comebackTriggered },
        { id: 'tool_master',      name: 'Tool Master',       desc: 'Use a single tool 10+ times',          icon: 'fa-award',          xp: 100, trigger: 'tool-open',       check: s => s.maxToolUses >= 10 },
        { id: 'completionist',    name: 'Completionist',     desc: 'Try 30+ unique tools',                 icon: 'fa-check-double',   xp: 300, trigger: 'tool-open',       check: s => s.uniqueTools >= 30 },
    ];

    // ── Helpers ────────────────────────────────────────────────────────
    const todayStr = () => new Date().toISOString().split('T')[0];
    const daysBetween = (d1, d2) => Math.floor((new Date(d2) - new Date(d1)) / 86400000);

    // ── XP values per action type ─────────────────────────────────────
    const XP_VALUES = {
        'tool-open':        8,    // silent, small
        'tool-complete':    20,   // tool finished (analyze button clicked)
        'game-complete':    40,   // sim won/finished
        'prompt-generated': 10,
        'calculation':      8,
        'chapter-read':     50,
        'pdf-viewed':       5,
        'flashcard':        2,    // per card
        'quiz-completed':   25,
        'assessment':       25,
        'cultural-checkin': 10,
        'book-read':        15,
        'team-join':        20,
    };

    // ── Default State ──────────────────────────────────────────────────
    function defaultState() {
        return {
            // Core progression (persisted)
            xp: 0,
            totalXpEarned: 0,

            // Streak tracking
            streak: 0,
            bestStreak: 0,
            lastActiveDate: null,

            // Mastery & history (persisted)
            tools: {},            // { toolId: { uses, group, firstUse, lastUse, mastered } }
            chaptersRead: [],
            achievements: [],     // earned IDs

            // Session (ephemeral, reset on load)
            session: {
                startedAt: 0,
                xpEarned: 0,
                tools: [],        // toolIds touched
                groups: [],       // groups touched
                firstTimes: [],   // toolIds used first time this session
                bilingualBonusGiven: false,
                deepWorkGiven: false,
                activeToolId: null,
                activeToolStart: 0,
            },

            // Smart flags
            vipUnlocked: false,
            comebackTriggered: false,
            quietMode: false,
            displayName: 'Executive',

            // Anti-gaming (ephemeral)
            _lastAction: null,
            _lastActionAt: 0,

            // Heatmap (persisted, capped at 90 days)
            heatmap: {},

            // Legacy counters kept for UI compat
            promptsGenerated: 0,
            calculationsRun: 0,
            gamesCompleted: 0,
            gamesWon: 0,
            pdfsViewed: 0,
            flashcardsCompleted: 0,

            // Supabase
            supabaseId: null,
            dirty: false,
        };
    }

    // Keys that should persist to localStorage (session state is ephemeral)
    const PERSISTED_KEYS = [
        'xp', 'totalXpEarned', 'streak', 'bestStreak', 'lastActiveDate',
        'tools', 'chaptersRead', 'achievements', 'vipUnlocked',
        'quietMode', 'displayName', 'heatmap',
        'promptsGenerated', 'calculationsRun', 'gamesCompleted', 'gamesWon',
        'pdfsViewed', 'flashcardsCompleted', 'supabaseId'
    ];

    // ── The Store ──────────────────────────────────────────────────────
    Alpine.store('gamification', {

        ...defaultState(),

        RANKS,
        ACHIEVEMENTS,
        XP_VALUES,

        // UI state
        showProfile: false,
        pendingToasts: [],
        leaderboard: [],
        leaderboardLoading: false,
        sessionSummary: null,  // shown when user closes a tool
        _initialized: false,
        _pendingAchievementCheck: false,
        _syncTimerId: null,

        // ──────────────────────────────────────────────────────────────
        // INIT (single-call guard + migration + comeback detection)
        // ──────────────────────────────────────────────────────────────
        init() {
            if (this._initialized) return;
            this._initialized = true;

            // Migrate from v1 if present and no v2 data
            this._migrateFromLegacy();

            // Load v2 data
            this._load();

            // Streak + comeback detection
            this._updateStreak();

            // Start new session
            this.session = {
                startedAt: Date.now(),
                xpEarned: 0,
                tools: [],
                groups: [],
                firstTimes: [],
                bilingualBonusGiven: false,
                deepWorkGiven: false,
                activeToolId: null,
                activeToolStart: 0,
            };

            // Prune heatmap to 90 days
            this._pruneHeatmap();
            this._recordActivity();

            // Start sync timer
            this._startSyncTimer();
        },

        // ──────────────────────────────────────────────────────────────
        // CORE: Unified action tracker — all activity flows through here
        // ──────────────────────────────────────────────────────────────
        trackAction(actionType, ctx) {
            if (!this._initialized) this.init();
            ctx = ctx || {};
            const now = Date.now();

            // Anti-gaming: throttle identical rapid-fire actions (<500ms apart)
            const fingerprint = `${actionType}:${ctx.toolId || ''}`;
            if (this._lastAction === fingerprint && (now - this._lastActionAt) < 500) {
                return;  // silently ignore
            }
            this._lastAction = fingerprint;
            this._lastActionAt = now;

            // Calculate XP for this action
            const baseXp = XP_VALUES[actionType] || 0;
            let xp = baseXp;
            let firstTime = false;
            let bilingualBonus = 0;

            // Tool-related tracking
            if (ctx.toolId) {
                const toolMeta = this.tools[ctx.toolId] || { uses: 0, group: ctx.group, firstUse: now, lastUse: now, mastered: false };
                toolMeta.uses++;
                toolMeta.lastUse = now;
                if (ctx.group) toolMeta.group = ctx.group;

                // First-time bonus
                if (toolMeta.uses === 1 || !this.tools[ctx.toolId]) {
                    firstTime = true;
                    xp = baseXp * 3;  // 3x for first-time use
                    if (!this.session.firstTimes.includes(ctx.toolId)) {
                        this.session.firstTimes.push(ctx.toolId);
                    }
                }

                // Mastery detection (10+ uses)
                if (toolMeta.uses >= 10 && !toolMeta.mastered) {
                    toolMeta.mastered = true;
                    this._notify({
                        type: 'mastery',
                        title: 'Tool Mastered',
                        message: `You\'ve used ${ctx.toolId} 10 times`,
                        icon: 'fa-award',
                        color: '#fbbf24'
                    });
                }

                this.tools[ctx.toolId] = toolMeta;

                // Session tracking
                if (!this.session.tools.includes(ctx.toolId)) {
                    this.session.tools.push(ctx.toolId);
                }
                if (ctx.group && !this.session.groups.includes(ctx.group)) {
                    this.session.groups.push(ctx.group);
                }

                // Bilingual bonus (first time RADAR+FORGE in same session)
                if (!this.session.bilingualBonusGiven &&
                    this.session.groups.includes('radar') &&
                    this.session.groups.includes('forge')) {
                    this.session.bilingualBonusGiven = true;
                    bilingualBonus = 50;
                    this._notify({
                        type: 'bilingual',
                        title: 'Bilingual Insight',
                        message: '+50 XP · You bridged business and tech',
                        icon: 'fa-language',
                        color: '#22d3ee'
                    });
                }

                // Track active tool for deep-work detection
                if (actionType === 'tool-open') {
                    this._endActiveTool();  // close previous if any
                    this.session.activeToolId = ctx.toolId;
                    this.session.activeToolStart = now;
                }
            }

            // Legacy counter increments (kept for UI compat)
            if (actionType === 'prompt-generated') this.promptsGenerated++;
            if (actionType === 'calculation') this.calculationsRun++;
            if (actionType === 'game-complete') {
                this.gamesCompleted++;
                if (ctx.won) this.gamesWon++;
            }
            if (actionType === 'pdf-viewed') this.pdfsViewed++;
            if (actionType === 'flashcard') this.flashcardsCompleted++;
            if (actionType === 'chapter-read' && ctx.chapterId && !this.chaptersRead.includes(ctx.chapterId)) {
                this.chaptersRead.push(ctx.chapterId);
            }

            // Award XP
            const totalXp = xp + bilingualBonus;
            this._awardXp(totalXp, firstTime, ctx);

            // Show first-time toast (if enabled)
            if (firstTime && ctx.toolId && !this.quietMode) {
                this._notify({
                    type: 'first-time',
                    title: 'First time here',
                    message: `+${xp} XP · ${ctx.toolId}`,
                    icon: 'fa-compass',
                    color: '#4ade80',
                    subtle: true
                });
            }

            // Schedule achievement check (debounced)
            this._scheduleAchievementCheck(actionType);

            // Record activity
            this._recordActivity();
            this.dirty = true;
            this._save();
        },

        // ──────────────────────────────────────────────────────────────
        // Internal XP award (silent — no toast for individual XP)
        // ──────────────────────────────────────────────────────────────
        _awardXp(amount, firstTime, ctx) {
            const oldRank = this.rank.level;
            this.xp += amount;
            this.totalXpEarned += amount;
            this.session.xpEarned += amount;

            // Rank-up is the ONE place we always notify (big milestone)
            const newRank = this.rank.level;
            if (newRank > oldRank) {
                this._notify({
                    type: 'rankup',
                    title: 'RANK UP',
                    message: this.rank.title,
                    icon: this.rank.icon,
                    color: this.rank.hex,
                    big: true
                });
                Alpine.store('haptics')?.fire('rankUp');
                Alpine.store('presence')?.trackRankUp?.(this.rank);
            }
        },

        // ──────────────────────────────────────────────────────────────
        // Deep work detection (called when user closes a tool)
        // ──────────────────────────────────────────────────────────────
        endToolSession(toolId) {
            if (!this._initialized) return;
            const summary = this._endActiveTool(toolId);
            if (summary) {
                // Show session summary if significant
                if (this.session.xpEarned >= 40 || summary.deepWork) {
                    this.sessionSummary = {
                        toolId: summary.toolId,
                        duration: summary.duration,
                        xpEarned: this.session.xpEarned,
                        toolsTouched: this.session.tools.length,
                        deepWork: summary.deepWork,
                        shownAt: Date.now()
                    };
                    // Auto-dismiss after 5s
                    setTimeout(() => {
                        if (this.sessionSummary && (Date.now() - this.sessionSummary.shownAt) >= 4800) {
                            this.sessionSummary = null;
                        }
                    }, 5000);
                }
            }
        },

        _endActiveTool(toolId) {
            if (!this.session.activeToolId) return null;
            const duration = Date.now() - this.session.activeToolStart;
            const durMin = Math.floor(duration / 60000);
            const wasActive = this.session.activeToolId;
            const deepWork = durMin >= 10 && !this.session.deepWorkGiven;

            if (deepWork) {
                this.session.deepWorkGiven = true;
                this.xp += 25;
                this.totalXpEarned += 25;
                this.session.xpEarned += 25;
                this._notify({
                    type: 'deep-work',
                    title: 'Deep Focus',
                    message: `${durMin}m in ${wasActive} · +25 XP`,
                    icon: 'fa-bullseye',
                    color: '#06b6d4'
                });
                this._scheduleAchievementCheck('deep-work');
            }

            this.session.activeToolId = null;
            this.session.activeToolStart = 0;
            return { toolId: wasActive, duration: durMin, deepWork };
        },

        dismissSessionSummary() { this.sessionSummary = null; },

        // ──────────────────────────────────────────────────────────────
        // Achievement checking — debounced, runs on meaningful triggers
        // ──────────────────────────────────────────────────────────────
        _scheduleAchievementCheck(trigger) {
            if (this._pendingAchievementCheck) return;
            this._pendingAchievementCheck = true;
            // Run on next tick so multiple rapid actions batch into 1 check
            Promise.resolve().then(() => {
                this._pendingAchievementCheck = false;
                this._checkAchievements(trigger);
            });
        },

        _checkAchievements(trigger) {
            const stats = this._buildStats();
            for (const a of ACHIEVEMENTS) {
                if (this.achievements.includes(a.id)) continue;
                // Only run checks matching the trigger (skip 'streak' on 'tool-open' etc.)
                if (a.trigger && a.trigger !== trigger && trigger !== 'force') continue;
                try {
                    if (a.check(stats)) {
                        this.achievements.push(a.id);
                        this.xp += a.xp;
                        this.totalXpEarned += a.xp;
                        this._notify({
                            type: 'achievement',
                            title: a.name,
                            message: `${a.desc} · +${a.xp} XP`,
                            icon: a.icon,
                            color: '#fbbf24',
                            big: true
                        });
                        Alpine.store('haptics')?.fire('achievement');
                        Alpine.store('presence')?.trackAchievement?.(a);
                    }
                } catch (_) { /* safe skip */ }
            }
        },

        _buildStats() {
            const tools = Object.values(this.tools);
            const radarTools = tools.filter(t => t.group === 'radar').length;
            const forgeTools = tools.filter(t => t.group === 'forge').length;
            const simsTools = tools.filter(t => t.group === 'sims').length;
            const maxToolUses = tools.reduce((max, t) => Math.max(max, t.uses || 0), 0);
            const deepWorkCount = tools.filter(t => t.uses >= 5).length;

            return {
                uniqueTools: tools.length,
                radarTools, forgeTools, simsTools,
                maxToolUses, deepWorkCount,
                bestStreak: this.bestStreak,
                streak: this.streak,
                sessionXp: this.session.xpEarned,
                sessionGroups: this.session.groups.length,
                vipUnlocked: this.vipUnlocked,
                comebackTriggered: this.comebackTriggered,
                chaptersRead: this.chaptersRead.length,
            };
        },

        // ──────────────────────────────────────────────────────────────
        // Streak + Comeback
        // ──────────────────────────────────────────────────────────────
        _updateStreak() {
            const today = todayStr();
            if (this.lastActiveDate === today) return;

            if (this.lastActiveDate) {
                const gap = daysBetween(this.lastActiveDate, today);
                if (gap === 1) {
                    this.streak++;
                    // Milestone notification (only at 7, 14, 30)
                    if ([7, 14, 30].includes(this.streak)) {
                        this._notify({
                            type: 'streak',
                            title: `${this.streak}-Day Streak`,
                            message: 'Keep it going',
                            icon: 'fa-fire',
                            color: '#fb923c',
                            big: true
                        });
                        Alpine.store('haptics')?.fire('streak');
                        this._scheduleAchievementCheck('streak');
                    }
                } else if (gap >= 7) {
                    // Comeback!
                    this.streak = 1;
                    if (!this.comebackTriggered) {
                        this.comebackTriggered = true;
                        this._notify({
                            type: 'comeback',
                            title: 'Welcome Back',
                            message: `It\'s been ${gap} days · +50 XP`,
                            icon: 'fa-arrow-rotate-left',
                            color: '#22d3ee',
                            big: true
                        });
                        this.xp += 50;
                        this.totalXpEarned += 50;
                        this._scheduleAchievementCheck('comeback');
                    }
                } else {
                    this.streak = 1;
                }
            } else {
                this.streak = 1;
            }

            if (this.streak > this.bestStreak) this.bestStreak = this.streak;
            this.lastActiveDate = today;
        },

        // ──────────────────────────────────────────────────────────────
        // VIP unlock tracking
        // ──────────────────────────────────────────────────────────────
        trackVipUnlock() {
            if (this.vipUnlocked) return;
            this.vipUnlocked = true;
            this._scheduleAchievementCheck('vip-unlock');
            this.dirty = true;
            this._save();
        },

        // ──────────────────────────────────────────────────────────────
        // Notifications (unified, respects quietMode)
        // ──────────────────────────────────────────────────────────────
        _notify(toast) {
            if (this.quietMode && !toast.big) return;  // Quiet mode suppresses non-milestone toasts

            this.pendingToasts.push({
                ...toast,
                id: Date.now() + Math.random(),
                shown: false
            });
            // Cap queue to avoid memory growth
            if (this.pendingToasts.length > 5) {
                this.pendingToasts = this.pendingToasts.slice(-5);
            }
        },

        popToast() {
            return this.pendingToasts.shift() || null;
        },

        setQuietMode(enabled) {
            this.quietMode = !!enabled;
            this.dirty = true;
            this._save();
        },

        // ──────────────────────────────────────────────────────────────
        // LEGACY SHIMS — keep 156 existing call sites working
        // ──────────────────────────────────────────────────────────────
        trackToolUse(toolId, group) {
            this.trackAction('tool-open', { toolId, group });
        },

        trackChapterComplete(chapterId) {
            this.trackAction('chapter-read', { chapterId });
        },

        trackPromptGenerated(source) {
            this.trackAction('prompt-generated', { source });
        },

        trackCalculation(source) {
            this.trackAction('calculation', { source });
        },

        trackGameComplete(won) {
            this.trackAction('game-complete', { won, toolId: this.session.activeToolId, group: 'sims' });
        },

        trackAssessment() {
            this.trackAction('assessment', { toolId: this.session.activeToolId, group: 'radar' });
        },

        trackTeamJoin() {
            this.trackAction('team-join', {});
        },

        trackBookRead() {
            this.trackAction('book-read', {});
        },

        trackPdfView() {
            this.trackAction('pdf-viewed', {});
        },

        trackFlashcard() {
            this.trackAction('flashcard', {});
        },

        trackQuizComplete(score) {
            this.trackAction('quiz-completed', { score });
        },

        trackCulturalCheckin() {
            this.trackAction('cultural-checkin', {});
        },

        trackExcelCalc() {
            this.trackAction('calculation', { source: 'Excel Audit' });
        },

        trackEscapeScore(_score) { /* no-op, score tracked via game-complete */ },
        trackFluencyReached() { /* legacy no-op */ },

        // ──────────────────────────────────────────────────────────────
        // Rank getters (cached lookup)
        // ──────────────────────────────────────────────────────────────
        get rank() {
            let r = RANKS[0];
            for (const rank of RANKS) {
                if (this.xp >= rank.xp) r = rank;
            }
            return r;
        },

        get nextRank() {
            const idx = RANKS.findIndex(r => r.level === this.rank.level);
            return idx < RANKS.length - 1 ? RANKS[idx + 1] : null;
        },

        get rankProgress() {
            if (!this.nextRank) return 100;
            const current = this.xp - this.rank.xp;
            const needed = this.nextRank.xp - this.rank.xp;
            return Math.min(100, Math.round((current / needed) * 100));
        },

        get xpToNext() {
            return this.nextRank ? this.nextRank.xp - this.xp : 0;
        },

        // ──────────────────────────────────────────────────────────────
        // Mastery & stats getters
        // ──────────────────────────────────────────────────────────────
        get uniqueToolsUsed() {
            return Object.keys(this.tools).length;
        },

        get masteredToolCount() {
            return Object.values(this.tools).filter(t => t.mastered).length;
        },

        get skillTree() {
            const radarCount = Object.values(this.tools).filter(t => t.group === 'radar').length;
            const forgeCount = Object.values(this.tools).filter(t => t.group === 'forge').length;
            const simsCount = Object.values(this.tools).filter(t => t.group === 'sims').length;
            return {
                strategic: Math.min(100, Math.round((radarCount / 20) * 100)),
                technical: Math.min(100, Math.round((forgeCount / 20) * 100)),
                battle: Math.min(100, Math.round((simsCount / 18) * 100)),
                knowledge: Math.min(100, Math.round((this.chaptersRead.length / 10) * 100)),
            };
        },

        isToolMastered(toolId) {
            return !!this.tools[toolId]?.mastered;
        },

        isToolFirstTime(toolId) {
            return !this.tools[toolId];
        },

        get achievementCount() {
            return this.achievements.length;
        },

        get achievementsList() {
            return ACHIEVEMENTS.map(a => ({
                ...a,
                unlocked: this.achievements.includes(a.id)
            }));
        },

        // Keep for profile UI
        get achievementsByCategory() {
            return { all: this.achievementsList };
        },

        get unlockedAchievements() {
            return this.achievements;  // alias for legacy HTML
        },

        // ──────────────────────────────────────────────────────────────
        // Heatmap
        // ──────────────────────────────────────────────────────────────
        _recordActivity() {
            const today = todayStr();
            this.heatmap[today] = (this.heatmap[today] || 0) + 1;
        },

        _pruneHeatmap() {
            const keys = Object.keys(this.heatmap).sort();
            if (keys.length > 90) {
                for (const k of keys.slice(0, keys.length - 90)) {
                    delete this.heatmap[k];
                }
            }
        },

        get heatmapData() {
            const days = [];
            const now = new Date();
            for (let i = 89; i >= 0; i--) {
                const d = new Date(now);
                d.setDate(d.getDate() - i);
                const key = d.toISOString().split('T')[0];
                days.push({
                    date: key,
                    count: this.heatmap[key] || 0,
                    day: d.getDay(),
                    label: d.toLocaleDateString('en', { month: 'short', day: 'numeric' }),
                });
            }
            return days;
        },

        heatmapColor(count) {
            if (count === 0) return 'bg-white/5';
            if (count <= 3) return 'bg-green-900/50';
            if (count <= 7) return 'bg-green-600/60';
            return 'bg-green-400/80';
        },

        // ──────────────────────────────────────────────────────────────
        // Persistence (v2 schema + v1 migration)
        // ──────────────────────────────────────────────────────────────
        _migrateFromLegacy() {
            // Skip if v2 data already exists
            try {
                if (localStorage.getItem(STORAGE_KEY)) return;
                const legacy = localStorage.getItem(LEGACY_KEY);
                if (!legacy) return;

                const old = JSON.parse(legacy);
                // Preserve XP and achievements from v1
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

                // Convert tool lists to new tools{} map
                const converTool = (id, group) => {
                    if (!this.tools[id]) {
                        this.tools[id] = { uses: 1, group, firstUse: Date.now(), lastUse: Date.now(), mastered: false };
                    }
                };
                (old.radarToolsUsed || []).forEach(id => converTool(id, 'radar'));
                (old.forgeToolsUsed || []).forEach(id => converTool(id, 'forge'));
                (old.simsToolsUsed || []).forEach(id => converTool(id, 'sims'));

                this._save();
                // Don't delete legacy — let user retain if downgrades happen
            } catch (_) { /* ignore */ }
        },

        _save() {
            const data = {};
            for (const key of PERSISTED_KEYS) {
                data[key] = this[key];
            }
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            } catch (_) { /* quota */ }
        },

        _load() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) return;
                const data = JSON.parse(raw);
                for (const key of PERSISTED_KEYS) {
                    if (data[key] !== undefined) this[key] = data[key];
                }
            } catch (_) { /* corrupted, start fresh */ }
        },

        // ──────────────────────────────────────────────────────────────
        // Supabase sync (unchanged from v1)
        // ──────────────────────────────────────────────────────────────
        _startSyncTimer() {
            if (this._syncTimerId) clearInterval(this._syncTimerId);
            this._syncTimerId = setInterval(() => {
                if (this.dirty) this.pushToSupabase();
            }, SYNC_INTERVAL);
        },

        async pushToSupabase() {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            try {
                const payload = {
                    user_id: this.supabaseId || this._getDeviceId(),
                    display_name: this.displayName,
                    xp: this.xp,
                    rank: this.rank.level,
                    prestige: 0,  // removed but kept for schema compat
                    streak: this.streak,
                    achievements: this.achievements,
                    stats: {
                        tools_used: Object.keys(this.tools),
                        chapters_completed: this.chaptersRead,
                        prompts_generated: this.promptsGenerated,
                        games_won: this.gamesWon,
                        total_xp_earned: this.totalXpEarned,
                    },
                    activity_heatmap: this.heatmap,
                    updated_at: new Date().toISOString(),
                };
                const { data, error } = await sb
                    .from('gamification_profiles')
                    .upsert(payload, { onConflict: 'user_id' })
                    .select()
                    .single();
                if (error) { window._handleDbError?.(error); return; }
                if (data) {
                    this.supabaseId = data.user_id;
                    this.dirty = false;
                }
            } catch (e) { window._handleDbError?.(e); }
        },

        async pullFromSupabase() {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            try {
                const deviceId = this._getDeviceId();
                const { data, error } = await sb
                    .from('gamification_profiles')
                    .select('*')
                    .eq('user_id', deviceId)
                    .single();
                if (error) { window._handleDbError?.(error); return; }
                if (data && data.xp > this.xp) {
                    this.xp = data.xp;
                    this.streak = data.streak || this.streak;
                    this.achievements = data.achievements || [];
                    if (data.stats) {
                        this.chaptersRead = data.stats.chapters_completed || this.chaptersRead;
                        this.totalXpEarned = data.stats.total_xp_earned || this.totalXpEarned;
                    }
                    this._save();
                }
            } catch (e) { window._handleDbError?.(e); }
        },

        async fetchLeaderboard() {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            this.leaderboardLoading = true;
            try {
                const { data, error } = await sb
                    .from('gamification_profiles')
                    .select('display_name, xp, rank')
                    .order('xp', { ascending: false })
                    .limit(20);
                if (!error && data) this.leaderboard = data;
            } catch (_) { /* offline */ }
            this.leaderboardLoading = false;
        },

        _getDeviceId() {
            let id = localStorage.getItem('bilingual_device_id');
            if (!id) {
                id = 'dev_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
                localStorage.setItem('bilingual_device_id', id);
            }
            return id;
        },

        setDisplayName(name) {
            this.displayName = (name || 'Executive').slice(0, 20);
            this.dirty = true;
            this._save();
        },

        resetAll() {
            const defaults = defaultState();
            for (const key of Object.keys(defaults)) this[key] = defaults[key];
            localStorage.removeItem(STORAGE_KEY);
            this._initialized = false;
            this.init();
        },

        // Legacy methods that are no longer used but kept to prevent errors
        canPrestige() { return false; },
        doPrestige() { /* removed */ },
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
        getAchievementStatus(id) { return this.achievements.includes(id); },

        // ── Legacy property aliases (for index.html + components still using old names) ──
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

        // Silent fallback toast for legacy callers using _queueToast
        _queueToast(toast) {
            // Route old format to new _notify
            const mapped = { ...toast };
            if (toast.type === 'xp') return;  // v2 doesn't toast individual XP
            if (toast.type === 'rankup' && toast.rank) {
                mapped.title = 'RANK UP'; mapped.message = toast.rank.title; mapped.icon = toast.rank.icon; mapped.color = toast.rank.hex; mapped.big = true;
            }
            if (toast.type === 'achievement' && toast.achievement) {
                mapped.title = toast.achievement.name; mapped.message = toast.achievement.desc; mapped.icon = toast.achievement.icon; mapped.color = '#fbbf24'; mapped.big = true;
            }
            if (toast.type === 'info' && !toast.title) mapped.title = 'Info';
            this._notify(mapped);
        },
    });

    // ── Profile Page Component (unchanged — reuses skill radar chart) ─
    Alpine.data('gamificationProfile', () => ({
        activeTab: 'overview',
        chartInstance: null,
        _themeHandler: null,

        init() {
            this._themeHandler = () => {
                if (this.chartInstance) this.renderSkillChart();
            };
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

                const skills = this.g.skillTree;
                const isMobile = window.innerWidth < 768;

                this.chartInstance = new Chart(canvas, {
                    type: 'radar',
                    data: {
                        labels: isMobile
                            ? ['Strategic', 'Technical', 'Battle', 'Knowledge']
                            : ['Strategic Vision', 'Technical Mastery', 'Battle Readiness', 'Knowledge Capital'],
                        datasets: [{
                            label: 'Competency',
                            data: [skills.strategic, skills.technical, skills.battle, skills.knowledge],
                            backgroundColor: accentBg,
                            borderColor: accentColor,
                            borderWidth: 2,
                            pointBackgroundColor: accentColor,
                            pointBorderColor: '#fff',
                            pointRadius: isMobile ? 3 : 4,
                        }],
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        scales: {
                            r: {
                                beginAtZero: true,
                                max: 100,
                                ticks: { display: false },
                                grid: { color: gridColor },
                                angleLines: { color: gridColor },
                                pointLabels: {
                                    color: labelColor,
                                    font: { size: isMobile ? 9 : 11, family: 'Inter', weight: isLight ? '600' : '400' },
                                },
                            },
                        },
                        plugins: { legend: { display: false } },
                    },
                });
            });
        },
    }));
});
