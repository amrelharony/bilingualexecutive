/**
 * Ultra-Advanced Guestbook — Alpine.store('guestbook')
 * Real-time entries, reactions, threads, sentiment, profanity filter.
 */
document.addEventListener('alpine:init', () => {

    const PER_PAGE = 15;
    const RATE_LIMIT_MS = 30_000;
    const EMOJIS = ['fire', 'heart', 'thumbsup', 'clap', 'rocket', 'lightbulb'];
    const EMOJI_DISPLAY = { fire: '🔥', heart: '❤️', thumbsup: '👍', clap: '👏', rocket: '🚀', lightbulb: '💡' };

    const POSITIVE_WORDS = [
        'amazing', 'awesome', 'beautiful', 'best', 'brilliant', 'cool', 'excellent', 'fantastic',
        'good', 'great', 'happy', 'helpful', 'impressive', 'incredible', 'inspiring', 'like',
        'love', 'nice', 'outstanding', 'perfect', 'remarkable', 'superb', 'terrific', 'thank',
        'thanks', 'useful', 'valuable', 'wonderful', 'wow', 'bravo', 'kudos', 'stellar',
        'exceptional', 'powerful', 'elegant', 'intuitive', 'game-changer', 'top-notch'
    ];
    const NEGATIVE_WORDS = [
        'awful', 'bad', 'boring', 'broken', 'bug', 'confusing', 'crash', 'difficult',
        'disappointing', 'dislike', 'error', 'fail', 'frustrating', 'hate', 'horrible',
        'issue', 'lag', 'missing', 'poor', 'problem', 'slow', 'terrible', 'ugly',
        'useless', 'waste', 'worst', 'annoying', 'clunky'
    ];
    const PROFANITY_LIST = [
        'fuck', 'shit', 'ass', 'damn', 'bitch', 'crap', 'dick', 'piss', 'bastard',
        'hell', 'idiot', 'stupid', 'dumb', 'moron', 'retard', 'slut', 'whore'
    ];

    function getDeviceId() {
        var store = window.safeStorage;
        let id = store ? store.get('bilingual_device_id') : null;
        if (!id) {
            id = 'dev_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
            if (store) store.set('bilingual_device_id', id);
        }
        return id;
    }

    function detectDevice() {
        const ua = navigator.userAgent;
        // Current iPads call themselves Macintosh. Android tablets leave out "Mobile".
        if (/Tablet|iPad/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
            (/Android/i.test(ua) && !/Mobi/i.test(ua))) return 'tablet';
        if (/Mobi/i.test(ua)) return 'mobile';
        return 'desktop';
    }

    // The delete token stays private in the database, so every read names its columns.
    const ENTRY_COLUMNS = 'id,user_id,display_name,avatar_color,rank_title,message,sentiment,parent_id,device_type,is_pinned,created_at';
    const REACTION_COLUMNS = 'id,entry_id,user_id,emoji,created_at';
    const getDeleteToken = () => window.browserSecret.get('bilingual_guestbook_key');

    // Only the browser that wrote a message or reaction holds its token.
    async function removeRow(sb, table, id) {
        const { data, error } = await sb.rpc('guestbook_delete', { p_id: id, p_token: getDeleteToken() });
        if (error?.code === 'PGRST202') {
            // The database update that adds the function has not been run yet.
            const direct = await sb.from(table).delete().eq('id', id).eq('user_id', getDeviceId());
            if (direct.error) throw direct.error;
        } else if (error) throw error;
        else if (!data) {
            // False also comes back when the row is already gone, for example after a double click.
            const left = await sb.from(table).select('id').eq('id', id);
            if (left.error || left.data.length) throw left.error || new Error('Not removed');
        }
    }

    function postProblem(error) {
        const reason = error?.message || '';
        switch (error?.code) {
            case '54000':
                if (/daily/i.test(reason)) return 'You have reached the limit of 30 messages a day. Please come back tomorrow.';
                if (/lifetime/i.test(reason)) return 'You have reached the limit of messages for one person.';
                if (/busy/i.test(reason)) return 'The guestbook is busy right now. Please try again in a minute.';
                return 'Please wait a few seconds before you post again.';
            case '23505': return 'You already posted this message. Please write something new.';
            case '23503': return 'That message was deleted, so it cannot take a reply.';
            case '42501': return 'The guestbook is not taking messages right now. Please try again later.';
            default: return 'Your message was not posted. Check your connection and try again.';
        }
    }

    Alpine.store('guestbook', {

        entries: [],
        reactions: {},
        stats: { total_entries: 0, unique_authors: 0, today_entries: 0, positive_count: 0, neutral_count: 0, negative_count: 0 },
        totalCount: 0,
        page: 0,
        loading: false,
        readError: '',
        retryAppend: false,
        _readVersion: 0,
        _searchTimer: null,
        _loadedQuery: '',
        hasMore: true,
        showPanel: false,
        newMessage: '',
        replyingTo: null,
        filter: 'all',
        sortBy: 'newest',
        searchQuery: '',
        lastPostTime: 0,
        _now: Date.now(),
        _posting: false,
        _initialized: false,
        _channel: null,
        _reactChannel: null,

        EMOJIS,
        EMOJI_DISPLAY,

        async init() {
            if (this._initialized) return;

            const sb = Alpine.store('app')?.supabase;
            if (!sb) { this.readError = 'Guestbook is unavailable. Check your connection and retry.'; return; }

            this._initialized = true;
            await this.fetchEntries();
            await this.fetchStats();
            this._subscribeRealtime();
        },

        // ── Fetch Entries ──────────────────────────────────────────────
        async fetchEntries(append = false) {
            clearTimeout(this._searchTimer);
            const version = ++this._readVersion;
            this.readError = '';
            this.retryAppend = append;
            const queryKey = JSON.stringify([this.filter, this.sortBy, this.searchQuery.trim()]);
            if (this._loadedQuery !== queryKey) this.entries = [];
            const sb = Alpine.store('app')?.supabase;
            if (!sb) {
                this.readError = 'Guestbook is unavailable. Check your connection and retry.';
                this.loading = false;
                return;
            }
            this.loading = true;

            try {
                let query = sb.from('guestbook_entries')
                    .select(ENTRY_COLUMNS)
                    .is('parent_id', null);

                if (this.filter === 'pinned') query = query.eq('is_pinned', true);
                if (this.filter === 'mine') query = query.eq('user_id', getDeviceId());

                // Filter before applying the page range. Quoting keeps commas and
                // parentheses in a search term out of the PostgREST filter grammar.
                const term = this.searchQuery.trim();
                if (term) {
                    const pattern = JSON.stringify('%' + term.replace(/[\\%_*]/g, '\\$&') + '%');
                    query = query.or('message.ilike.' + pattern + ',display_name.ilike.' + pattern);
                }

                if (this.sortBy === 'newest') query = query.order('is_pinned', { ascending: false }).order('created_at', { ascending: false });
                else if (this.sortBy === 'oldest') query = query.order('created_at', { ascending: true });

                const offset = append ? this.entries.length : 0;
                query = query.order('id', { ascending: false }).range(offset, offset + PER_PAGE);

                const { data, error } = await query;
                if (version !== this._readVersion) return;
                if (error) throw error;

                if (data) {
                    this._loadedQuery = queryKey;
                    if (append) {
                        this.entries = [...this.entries, ...data.slice(0, PER_PAGE)];
                    } else {
                        this.entries = data.slice(0, PER_PAGE);
                    }
                    this.hasMore = data.length > PER_PAGE;

                    const entryIds = data.slice(0, PER_PAGE).map(e => e.id);
                    this.retryAppend = false;
                    if (entryIds.length) await this._fetchReactionsForEntries(entryIds);
                    await this._fetchReplies(entryIds);
                }
            } catch (e) {
                if (version !== this._readVersion) return;
                this.readError = 'Could not load guestbook entries. Check your connection and retry.';
                window._handleDbError?.(e);
            } finally {
                if (version === this._readVersion) this.loading = false;
            }
        },

        search(value) {
            this.searchQuery = value;
            this._readVersion++;
            clearTimeout(this._searchTimer);
            this.readError = '';
            this.loading = true;
            this.entries = [];
            this._searchTimer = setTimeout(() => this.refresh(), 280);
        },

        retryRead() {
            if (!this._initialized) return this.init();
            return this.fetchEntries(this.retryAppend);
        },

        async _fetchReplies(parentIds) {
            if (!parentIds.length) return;
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            try {
                const { data } = await sb.from('guestbook_entries')
                    .select(ENTRY_COLUMNS)
                    .in('parent_id', parentIds)
                    .order('created_at', { ascending: true });
                if (data) {
                    data.forEach(reply => {
                        const parent = this.entries.find(e => e.id === reply.parent_id);
                        if (parent) {
                            if (!parent._replies) parent._replies = [];
                            if (!parent._replies.find(r => r.id === reply.id)) {
                                parent._replies.push(reply);
                            }
                        }
                    });
                }
            } catch (_) {}
        },

        async _fetchReactionsForEntries(entryIds) {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            try {
                const { data } = await sb.from('guestbook_reactions')
                    .select(REACTION_COLUMNS)
                    .in('entry_id', entryIds);
                if (data) entryIds.forEach(id => { this.reactions[id] = data.filter(r => r.entry_id === id); });
            } catch (_) {}
        },

        async fetchStats() {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            try {
                // The view has no count for today. Ask for entries since the reader's own midnight.
                const midnight = new Date();
                midnight.setHours(0, 0, 0, 0);
                const [{ data }, today] = await Promise.all([
                    sb.from('guestbook_stats').select('*').single(),
                    sb.from('guestbook_entries').select('id', { count: 'exact', head: true }).gte('created_at', midnight.toISOString())
                ]);
                if (data) this.stats = { ...data, today_entries: today.count || 0 };
            } catch (_) {}
        },

        // ── Post Entry ─────────────────────────────────────────────────
        async postEntry() {
            const msg = (this.newMessage || '').trim();
            if (!msg || this._posting) return;
            if (msg.length > 500) return;

            if (Date.now() - this.lastPostTime < RATE_LIMIT_MS) return;

            if (this._profanityCheck(msg)) {
                this._filteredMessage = true;
                setTimeout(() => { this._filteredMessage = false; }, 3000);
                return;
            }

            const sb = Alpine.store('app')?.supabase;
            if (!sb) { window._toast?.('Guestbook is unavailable. Check your connection and retry.', 'error'); return; }

            const gam = Alpine.store('gamification');
            const parentId = this.replyingTo || null;
            const payload = {
                user_id: getDeviceId(),
                display_name: gam?.displayName || 'Executive',
                avatar_color: gam?.rank?.hex || '#94a3b8',
                rank_title: gam?.rank?.title || 'Intern',
                message: msg,
                sentiment: this._analyzeSentiment(msg),
                parent_id: parentId,
                device_type: detectDevice(),
                delete_token: getDeleteToken(),
            };

            this._posting = true;
            try {
                const { error } = await sb.from('guestbook_entries').insert(payload);
                if (error) throw error;
                this.newMessage = '';
                this.replyingTo = null;
                this._startWait();
                gam?.trackAction?.('Guestbook post');
                // A reply joins its message in place, wherever the reader has scrolled to.
                if (parentId) await this._fetchReplies([parentId]);
                else await this.fetchEntries();
                this.fetchStats();
            } catch (e) {
                window._toast?.(postProblem(e), 'error');
            } finally {
                this._posting = false;
            }
        },

        // Alpine cannot see the clock move, so the countdown writes the time to a field.
        _startWait() {
            this.lastPostTime = this._now = Date.now();
            const timer = setInterval(() => {
                this._now = Date.now();
                if (!this.isRateLimited) clearInterval(timer);
            }, 1000);
        },

        async deleteEntry(entryId) {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            try {
                await removeRow(sb, 'guestbook_entries', entryId);
                this._dropEntry(entryId);
                this.fetchStats();
            } catch (_) {
                window._toast?.('Your message was not deleted. Please try again.', 'error');
            }
        },

        _dropEntry(entryId) {
            this.entries = this.entries.filter(e => e.id !== entryId);
            this.entries.forEach(e => {
                if (e._replies) e._replies = e._replies.filter(r => r.id !== entryId);
            });
        },

        // ── Reactions ──────────────────────────────────────────────────
        async toggleReaction(entryId, emoji) {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;
            const userId = getDeviceId();
            const existing = (this.reactions[entryId] || []).find(r => r.user_id === userId && r.emoji === emoji);

            try {
                if (existing) {
                    await removeRow(sb, 'guestbook_reactions', existing.id);
                    this.reactions[entryId] = (this.reactions[entryId] || []).filter(r => r.id !== existing.id);
                } else {
                    const { data, error } = await sb.from('guestbook_reactions')
                        .insert({ entry_id: entryId, user_id: userId, emoji, delete_token: getDeleteToken() })
                        .select(REACTION_COLUMNS)
                        .single();
                    if (error?.code === '23505') return; // A double click: the first one already saved it.
                    if (error) throw error;
                    if (!this.reactions[entryId]) this.reactions[entryId] = [];
                    // Realtime can deliver the same reaction before this reply does.
                    if (!this.reactions[entryId].find(r => r.id === data.id)) this.reactions[entryId].push(data);
                }
            } catch (_) {
                window._toast?.('Your reaction was not saved. Please try again.', 'error');
            }
        },

        getReactionCount(entryId, emoji) {
            return (this.reactions[entryId] || []).filter(r => r.emoji === emoji).length;
        },

        hasMyReaction(entryId, emoji) {
            const userId = getDeviceId();
            return (this.reactions[entryId] || []).some(r => r.user_id === userId && r.emoji === emoji);
        },

        getTotalReactions(entryId) {
            return (this.reactions[entryId] || []).length;
        },

        // ── Load More ──────────────────────────────────────────────────
        async loadMore() {
            if (!this.hasMore || this.loading) return;
            await this.fetchEntries(true);
        },

        // ── Refresh (filter/sort change) ───────────────────────────────
        async refresh() {
            this.page = 0;
            this.hasMore = true;
            await this.fetchEntries();
        },

        // ── Realtime ───────────────────────────────────────────────────
        _subscribeRealtime() {
            const sb = Alpine.store('app')?.supabase;
            if (!sb) return;

            this._channel = sb.channel('guestbook-entries')
                .on('postgres_changes',
                    { event: 'INSERT', schema: 'public', table: 'guestbook_entries' },
                    (payload) => {
                        if (!payload.new) return;
                        const entry = payload.new;
                        if (entry.parent_id) {
                            const parent = this.entries.find(e => e.id === entry.parent_id);
                            if (parent) {
                                if (!parent._replies) parent._replies = [];
                                if (!parent._replies.find(r => r.id === entry.id)) {
                                    parent._replies.push(entry);
                                }
                            }
                        } else {
                            if (this.searchQuery.trim() || this.filter !== 'all' || this.sortBy !== 'newest') {
                                this.refresh();
                            } else if (!this.entries.find(e => e.id === entry.id)) {
                                this.entries.unshift(entry);
                            }
                        }
                        this.fetchStats();
                    }
                )
                .on('postgres_changes',
                    { event: 'DELETE', schema: 'public', table: 'guestbook_entries' },
                    (payload) => {
                        if (!payload.old) return;
                        this._dropEntry(payload.old.id);
                        this.fetchStats();
                    }
                )
                .subscribe();

            this._reactChannel = sb.channel('guestbook-reactions')
                .on('postgres_changes',
                    { event: '*', schema: 'public', table: 'guestbook_reactions' },
                    (payload) => {
                        if (payload.eventType === 'INSERT' && payload.new) {
                            const r = payload.new;
                            if (!this.reactions[r.entry_id]) this.reactions[r.entry_id] = [];
                            if (!this.reactions[r.entry_id].find(x => x.id === r.id)) {
                                this.reactions[r.entry_id].push(r);
                            }
                        } else if (payload.eventType === 'DELETE' && payload.old) {
                            // A delete carries only the row ID, not the entry it belonged to.
                            for (const id in this.reactions) {
                                this.reactions[id] = this.reactions[id].filter(x => x.id !== payload.old.id);
                            }
                        }
                    }
                )
                .subscribe();
        },

        // ── Sentiment Analysis ─────────────────────────────────────────
        _analyzeSentiment(text) {
            const lower = text.toLowerCase();
            const words = lower.split(/\W+/);
            let score = 0;
            words.forEach(w => {
                if (POSITIVE_WORDS.includes(w)) score++;
                if (NEGATIVE_WORDS.includes(w)) score--;
            });
            if (score > 0) return 'positive';
            if (score < 0) return 'negative';
            return 'neutral';
        },

        // ── Profanity Filter ───────────────────────────────────────────
        _profanityCheck(text) {
            const lower = text.toLowerCase();
            return PROFANITY_LIST.some(word => {
                const regex = new RegExp('\\b' + word + '\\b', 'i');
                return regex.test(lower);
            });
        },

        _filteredMessage: false,

        // ── Computed ───────────────────────────────────────────────────
        get filteredEntries() {
            let result = [...this.entries];
            if (this.searchQuery.trim()) {
                const q = this.searchQuery.trim().toLowerCase();
                result = result.filter(e =>
                    (e.message || '').toLowerCase().includes(q) ||
                    (e.display_name || '').toLowerCase().includes(q)
                );
            }
            return result;
        },

        get isRateLimited() {
            return this._now - this.lastPostTime < RATE_LIMIT_MS;
        },

        get rateLimitRemaining() {
            const remaining = Math.ceil((RATE_LIMIT_MS - (this._now - this.lastPostTime)) / 1000);
            return Math.max(0, remaining);
        },

        isMyEntry(entry) {
            return entry.user_id === getDeviceId();
        },

        sentimentIcon(sentiment) {
            if (sentiment === 'positive') return 'fa-face-smile';
            if (sentiment === 'negative') return 'fa-face-frown';
            return 'fa-face-meh';
        },

        sentimentColor(sentiment) {
            if (sentiment === 'positive') return '#22c55e';
            if (sentiment === 'negative') return '#ef4444';
            return '#94a3b8';
        },

        timeAgo(isoStr) {
            const diff = Date.now() - new Date(isoStr).getTime();
            const mins = Math.floor(diff / 60000);
            if (mins < 1) return 'just now';
            if (mins < 60) return mins + 'm ago';
            const hrs = Math.floor(mins / 60);
            if (hrs < 24) return hrs + 'h ago';
            const days = Math.floor(hrs / 24);
            if (days < 30) return days + 'd ago';
            return Math.floor(days / 30) + 'mo ago';
        },

        togglePanel() {
            this.showPanel = !this.showPanel;
        },
    });
});
