const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {createHash, webcrypto} = require('node:crypto');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise(setImmediate); };

// A page without a DOM: stores, timers, storage and the clock are under the test's control.
function page({saved = {}, now = '2026-12-24T10:00:00', ...values} = {}) {
    const stores = {}, factories = {}, toasts = [], timers = [], clock = {at: new Date(now).getTime()};
    class Clock extends Date {
        constructor(...args) { super(...(args.length ? args : [clock.at])); }
        static now() { return clock.at; }
    }
    const localStorage = {
        getItem: key => Object.hasOwn(saved, key) ? saved[key] : null,
        setItem: (key, value) => { saved[key] = String(value); },
        removeItem: key => { delete saved[key]; }
    };
    const listeners = {};
    const listen = (name, fn) => { if (name === 'alpine:init') fn(); else (listeners[name] ||= []).push(fn); };
    const env = {
        console: {log() {}, warn() {}, error() {}}, localStorage, crypto: webcrypto, TextEncoder, URL, Date: Clock,
        navigator: {userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140', maxTouchPoints: 0},
        location: {href: 'http://localhost/', hash: '', search: '', pathname: '/'},
        document: {addEventListener: listen, removeEventListener() {}, hidden: false, querySelector: () => null, getElementById: () => null, activeElement: null, documentElement: {dataset: {}}},
        setTimeout: () => 0, clearTimeout() {}, clearInterval() {}, queueMicrotask,
        setInterval: fn => timers.push(fn),
        CustomEvent: class {},
        Alpine: {
            data: (name, fn) => { factories[name] = fn; },
            store: (name, value) => value === undefined ? stores[name] : (stores[name] = value),
            nextTick: fn => fn?.()
        },
        ...values
    };
    env.window = env;
    env.addEventListener = listen;
    env.removeEventListener = env.dispatchEvent = () => {};
    env._toast = (text, type) => toasts.push([text, type]);
    vm.createContext(env);
    const load = (...files) => files.forEach(file => vm.runInContext(read(file), env, {filename: file}));
    load('js/components/shared/storage-helpers.js');
    return {env, stores, factories, toasts, timers, clock, saved, listeners, load,
        tick(ms) { clock.at += ms; timers.forEach(fn => fn()); }};
}

// A small stand-in for the database. "updated" says whether the new functions exist yet.
function database({updated, deny, tables = {}, now = () => new Date()} = {}) {
    const calls = [], rows = {guestbook_entries: [], guestbook_reactions: [], guestbook_stats: [{total_entries: 1}], team_results: [], ...tables};
    const missing = {code: 'PGRST202', message: 'Could not find the function in the schema cache'};
    const functions = {
        guestbook_delete({p_id, p_token}) {
            for (const table of ['guestbook_entries', 'guestbook_reactions']) {
                const at = rows[table].findIndex(row => row.id === p_id && row.delete_token === p_token);
                if (at >= 0) {
                    rows[table].splice(at, 1);
                    rows.guestbook_entries = rows.guestbook_entries.filter(row => row.parent_id !== p_id);
                    return true;
                }
            }
            return false;
        },
        team_result_save({p_key, p_team_id, p_role, p_scores, p_total}) {
            const id = createHash('sha256').update(p_key + p_team_id).digest('hex').slice(0, 32);
            rows.team_results = rows.team_results.filter(row => row.id !== id);
            rows.team_results.push({id, team_id: p_team_id, role: p_role, scores: p_scores, total_score: p_total});
        }
    };
    const query = table => {
        const tests = [];
        let action = 'select', body, one = false, head = false, columns = '*';
        const chain = {
            select(names = '*', options) { columns = names; head = !!options?.head; return chain; },
            insert(value) { action = 'insert'; body = value; return chain; },
            upsert(value) { action = 'upsert'; body = value; return chain; },
            update(value) { action = 'update'; body = value; return chain; },
            delete() { action = 'delete'; return chain; },
            eq(key, value) { tests.push(row => row[key] === value); return chain; },
            is(key, value) { tests.push(row => (row[key] ?? null) === value); return chain; },
            in(key, list) { tests.push(row => list.includes(row[key])); return chain; },
            gte(key, value) { tests.push(row => new Date(row[key]) >= new Date(value)); return chain; },
            neq() { return chain; }, or() { return chain; }, order() { return chain; }, range() { return chain; }, limit() { return chain; },
            single() { one = true; return chain; },
            then(done, fail) { return Promise.resolve().then(run).then(done, fail); }
        };
        function run() {
            calls.push({table, action, columns, body});
            const refusal = deny?.(table, action, columns, body);
            if (refusal) return {data: null, error: refusal};
            if (updated && table.startsWith('guestbook_e') && action === 'select' && columns === '*')
                return {data: null, error: {code: '42501', message: 'permission denied'}};
            if (updated && ['update', 'delete', 'upsert'].includes(action))
                return {data: null, error: {code: '42501', message: 'permission denied'}};
            const list = rows[table] ||= [], match = list.filter(row => tests.every(fn => fn(row)));
            if (action === 'insert') {
                const row = {id: table + (list.length + 1) + '-' + calls.length, created_at: now().toISOString(), ...body};
                list.push(row);
                return {data: one ? {...row} : null, error: null};
            }
            if (action === 'upsert') {
                rows[table] = list.filter(row => row.id !== body.id).concat({...body});
                return {data: null, error: null};
            }
            if (action === 'delete') { rows[table] = list.filter(row => !match.includes(row)); return {data: null, error: null}; }
            if (head) return {data: null, count: match.length, error: null};
            return {data: one ? match[0] ?? null : match.map(row => ({...row})), error: null};
        }
        return chain;
    };
    const channels = [];
    return {
        calls, rows, channels,
        client: {
            from: query,
            rpc: async (name, args) => {
                calls.push({rpc: name, args});
                return updated ? {data: functions[name](args) ?? null, error: null} : {data: null, error: missing};
            },
            channel(name) {
                const channel = {name, handlers: [], on(_, filter, fn) { channel.handlers.push([filter, fn]); return channel; }, subscribe: () => channel};
                channels.push(channel);
                return channel;
            }
        }
    };
}

async function guestbook(options = {}) {
    const p = page(options.page);
    const db = database({...options, now: () => new Date(p.clock.at)});
    const actions = [];
    p.stores.app = {supabase: db.client};
    p.stores.gamification = {displayName: 'Mona', rank: {hex: '#fff', title: 'Analyst'}, trackAction: name => actions.push(name)};
    p.load('js/components/shared/guestbook.js');
    const book = p.stores.guestbook;
    await book.init();
    const post = async (text, replyingTo = null) => {
        book.newMessage = text;
        book.replyingTo = replyingTo;
        await book.postEntry();
        await settle();
    };
    return {...p, db, book, post, actions};
}

for (const updated of [false, true]) {
    const state = updated ? 'after' : 'before';
    test(`guestbook messages, replies and reactions work ${state} the database update`, async () => {
        const {book, post, db, toasts, tick, saved, actions} = await guestbook({updated});
        await post('Hello');
        assert.deepEqual(toasts, []);
        assert.equal(book.newMessage, '');
        assert.deepEqual(plain(book.entries.map(entry => entry.message)), ['Hello']);
        assert.equal(book.stats.today_entries, 1);
        assert.deepEqual(plain(actions), ['Guestbook post']);
        assert.match(db.rows.guestbook_entries[0].delete_token, /^[0-9a-f]{32}$/);
        assert.equal(db.rows.guestbook_entries[0].delete_token, saved.bilingual_guestbook_key);

        // The visitor's own reply joins its message at once.
        tick(31000);
        const id = book.entries[0].id;
        await post('Welcome', id);
        assert.deepEqual(plain(book.entries[0]._replies.map(reply => reply.message)), ['Welcome']);

        await book.toggleReaction(id, 'heart');
        assert.equal(book.getReactionCount(id, 'heart'), 1);
        assert.equal(book.hasMyReaction(id, 'heart'), true);
        await book.toggleReaction(id, 'heart');
        assert.equal(book.getReactionCount(id, 'heart'), 0);
        assert.equal(db.rows.guestbook_reactions.length, 0);

        // A deleted reply and a deleted message leave the screen and the database.
        await book.deleteEntry(book.entries[0]._replies[0].id);
        assert.equal(book.entries[0]._replies.length, 0);
        await book.deleteEntry(id);
        assert.equal(book.entries.length, 0);
        assert.equal(db.rows.guestbook_entries.length, 0);
        assert.deepEqual(toasts, []);
    });
}

test('a double click on Delete or on a reaction shows no false error', async () => {
    let heart;
    const {book, post, db, toasts} = await guestbook({updated: true, deny: (table, action) =>
        table === 'guestbook_reactions' && action === 'insert' && (heart ? {code: '23505', message: 'duplicate key'} : void (heart = true))});
    await post('Hello');
    const id = book.entries[0].id;
    await Promise.all([book.toggleReaction(id, 'heart'), book.toggleReaction(id, 'heart')]);
    assert.equal(book.getReactionCount(id, 'heart'), 1);
    await Promise.all([book.toggleReaction(id, 'heart'), book.toggleReaction(id, 'heart')]);
    assert.equal(book.getReactionCount(id, 'heart'), 0);
    await Promise.all([book.deleteEntry(id), book.deleteEntry(id)]);
    assert.equal(book.entries.length, 0);
    assert.equal(db.rows.guestbook_entries.length, 0);
    assert.deepEqual(toasts, []);
});

test('a guestbook read never asks for the delete tokens', async () => {
    const {db, post} = await guestbook({updated: true});
    await post('Hello');
    for (const call of db.calls.filter(call => call.action === 'select' && call.table?.startsWith('guestbook_') && call.table !== 'guestbook_stats')) {
        assert.notEqual(call.columns, '*');
        assert.doesNotMatch(call.columns, /delete_token/);
    }
});

test('a refused guestbook message stays in the box and the visitor learns why', async () => {
    let refusal;
    const {book, post, toasts, actions, env} = await guestbook({updated: true, deny: (table, action) => table === 'guestbook_entries' && action === 'insert' && refusal});
    const reasons = [
        [{code: '42501', message: 'new row violates row-level security policy'}, /not taking messages/],
        [{code: '54000', message: 'Slow down — wait a few seconds between posts.'}, /wait a few seconds/i],
        [{code: '54000', message: 'Slow down. The guestbook is busy.'}, /busy right now/],
        [{code: '54000', message: 'Daily post limit reached (30).'}, /30 messages a day/],
        [{code: '23505', message: 'duplicate key'}, /already posted/],
        [{code: '23503', message: 'violates foreign key constraint'}, /was deleted/],
        [{message: 'TypeError: Failed to fetch'}, /connection/]
    ];
    for (const [error, expected] of reasons) {
        refusal = error;
        toasts.length = 0;
        await post('Hello');
        assert.equal(toasts.length, 1);
        assert.match(toasts[0][0], expected);
        assert.doesNotMatch(toasts[0][0], /—|row-level|constraint/);
        assert.equal(toasts[0][1], 'error');
        assert.equal(book.newMessage, 'Hello');
        assert.equal(book.isRateLimited, false);
    }
    assert.deepEqual(plain(actions), []);
    env.Alpine.store('app').supabase = null;
    toasts.length = 0;
    await post('Hello');
    assert.match(toasts[0][0], /unavailable/);
});

test('another browser cannot remove a message once the database is updated', async () => {
    const {book, db, toasts} = await guestbook({updated: true, tables: {guestbook_entries: [
        {id: 'e1', user_id: 'dev_other', message: 'Hi', parent_id: null, delete_token: 'f'.repeat(32), created_at: '2026-12-24T09:00:00'}
    ]}});
    await book.deleteEntry('e1');
    assert.equal(db.rows.guestbook_entries.length, 1);
    assert.equal(book.entries.length, 1);
    assert.match(toasts[0][0], /not deleted/);
});

test('the guestbook wait counts down and ends without another click', async () => {
    const {book, post, tick} = await guestbook({updated: true});
    await post('Hello');
    assert.equal(book.isRateLimited, true);
    assert.equal(book.rateLimitRemaining, 30);
    // Alpine redraws only when a stored field changes, never because time passes.
    const numbers = () => JSON.stringify(Object.values(Object.getOwnPropertyDescriptors(book)).map(field => field.value).filter(value => typeof value === 'number'));
    const before = numbers();
    tick(12000);
    assert.notEqual(numbers(), before);
    assert.equal(book.rateLimitRemaining, 18);
    tick(18000);
    assert.equal(book.isRateLimited, false);
    assert.equal(book.rateLimitRemaining, 0);
});

test('realtime removes a reaction by its row ID and drops a deleted reply', async () => {
    const {book, db} = await guestbook({updated: true, tables: {
        guestbook_entries: [
            {id: 'e1', user_id: 'dev_other', message: 'Hi', parent_id: null, created_at: '2026-12-24T09:00:00'},
            {id: 'e2', user_id: 'dev_other', message: 'Reply', parent_id: 'e1', created_at: '2026-12-24T09:01:00'}
        ],
        guestbook_reactions: [{id: 'r1', entry_id: 'e1', user_id: 'dev_other', emoji: 'heart'}]
    }});
    const send = (channel, event, payload) => db.channels.find(item => item.name === channel).handlers
        .filter(([filter]) => [event, '*'].includes(filter.event)).forEach(([, fn]) => fn({eventType: event, ...payload}));
    assert.equal(book.getReactionCount('e1', 'heart'), 1);
    send('guestbook-reactions', 'DELETE', {new: {}, old: {id: 'r1'}});
    assert.equal(book.getReactionCount('e1', 'heart'), 0);
    assert.equal(book.entries[0]._replies.length, 1);
    send('guestbook-entries', 'DELETE', {old: {id: 'e2'}});
    assert.equal(book.entries[0]._replies.length, 0);
});

test('a browser secret is random, survives a reload and works without storage', () => {
    const saved = {};
    const first = page({saved}).env.browserSecret, again = page({saved}).env.browserSecret;
    const key = first.get('k');
    assert.match(key, /^[0-9a-f]{32}$/);
    assert.equal(again.get('k'), key);
    assert.notEqual(page().env.browserSecret.get('k'), key);
    first.forget('k');
    assert.notEqual(first.get('k'), key);

    const blocked = page({localStorage: {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); }}}).env.browserSecret;
    assert.equal(blocked.get('k'), blocked.get('k'));
});

function toolkit(options) {
    const p = page(options.page), db = database(options);
    p.stores.app = {supabase: db.client, initTheme() {}};
    p.load('js/app.js');
    // app.js defines its own stores and toast. Give it this test's client and listener.
    p.stores.app.supabase = db.client;
    p.env._toast = (text, type) => p.toasts.push([text, type]);
    const app = p.factories.toolkit();
    app.supabase = app.teamManager.supabase = db.client;
    app.teamManager.updateTeamCharts = () => {};
    app.teamManager.activeTeam = {id: '11111111-1111-4111-8111-111111111111', name: 'Board', join_code: 'ABC123'};
    return {...p, db, app, team: app.teamManager};
}

for (const updated of [false, true]) {
    test(`a corrected audit replaces the person's first score ${updated ? 'after' : 'before'} the database update`, async () => {
        const saved = {};
        const {app, team, db} = toolkit({updated, page: {saved}});
        const scores = () => plain(db.rows.team_results.map(row => row.total_score)).sort((a, b) => a - b);
        await team.submitScore([3], 'CFO', 45);
        assert.equal(team.submission.status, 'saved');
        await team.submitScore([5], 'CFO', 75);
        assert.deepEqual(scores(), [75]);
        assert.equal(team.memberResults.length, 1);
        assert.equal(team.alignmentScore, 100);

        // The same person after a reload.
        const later = toolkit({updated, page: {saved}, tables: db.rows});
        // The role box is empty then, so the role of the first answers stays.
        await later.team.submitScore([4], '', 60);
        assert.deepEqual(plain(later.db.rows.team_results.map(row => [row.role, row.total_score])), [['CFO', 60]]);

        // Reset hands the screen to the next respondent.
        app.assessmentData ||= [];
        app.resetAssessment();
        await team.submitScore([1], '', 15);
        assert.deepEqual(scores(), [15, 75]);
        assert.deepEqual(plain(db.rows.team_results.map(row => row.role)).sort(), ['Anonymous', 'CFO']);
    });
}

test('the audit says that a second person on the same screen must start again', () => {
    const saved = read('index.html').match(/<div x-show="teamManager\.submission\?\.status === 'saved'">([\s\S]*?)<\/div>/)[1];
    assert.match(saved, /colleague/);
    assert.match(saved, /@click="selectedTitle=''; resetAssessment\(\);/);
});

test('the file that closes the chat counter stays out of the migrations folder', () => {
    const files = fs.readdirSync(path.join(root, 'supabase/migrations'));
    assert.ok(!files.some(file => /revoke execute on function public\.chat_rate_check/.test(read('supabase/migrations/' + file))));
    assert.match(read('supabase/lock_chat_counter.sql'), /revoke execute on function public\.chat_rate_check/);
});

test('a score sent before the database update is still found and replaced after it', async () => {
    const saved = {}, before = toolkit({updated: false, page: {saved}});
    await before.team.submitScore([3], 'CFO', 45);
    const tables = {team_results: before.db.rows.team_results.map(row => ({...row, id: row.id.replaceAll('-', '')}))};
    const after = toolkit({updated: true, page: {saved}, tables});
    await after.team.submitScore([5], 'CFO', 75);
    assert.deepEqual(plain(after.db.rows.team_results.map(row => row.total_score)), [75]);
});

test('a refused score can be retried and never exposes its key in the row', async () => {
    let refuse = true;
    const {team, db, saved} = toolkit({updated: false, deny: (table, action) => refuse && action === 'upsert' && {code: '42501', message: 'denied'}});
    await team.submitScore([3], 'CFO', 45);
    assert.equal(team.submission.status, 'error');
    refuse = false;
    await team.saveSubmission();
    assert.equal(team.submission.status, 'saved');
    assert.equal(db.rows.team_results.length, 1);
    assert.doesNotMatch(JSON.stringify(db.rows.team_results), new RegExp(saved.bilingual_team_answer));
});

test('a paused or unreachable database is recognised by its codes', () => {
    const {env} = toolkit({});
    for (const error of [{message: 'Project paused'}, {code: 'PGRST001', message: 'Could not connect with the database'}, {message: 'TypeError: Failed to fetch'}, {message: 'TypeError: Load failed'}, {code: '503'}])
        assert.equal(env._isDbPausedError(error), true, JSON.stringify(error));
    for (const error of [null, {code: '42501', message: 'permission denied'}, {code: 'PGRST116', message: 'no rows'}])
        assert.equal(env._isDbPausedError(error), false, JSON.stringify(error));
});

function gamification(options) {
    const p = page(options);
    p.stores.app = {supabase: null};
    p.load('js/components/shared/gamification.js');
    p.stores.gamification.init();
    return {...p, game: p.stores.gamification};
}

test('consecutive visits keep the streak on the visitor\'s own calendar', () => {
    const visit = (saved, now) => gamification({saved, now}).game.streak;
    // Late evenings and early mornings, where the UTC day is another day in most time zones.
    const saved = {};
    assert.equal(visit(saved, '2026-12-21T23:30:00'), 1);
    assert.equal(visit(saved, '2026-12-22T00:30:00'), 2);
    assert.equal(visit(saved, '2026-12-23T20:30:00'), 3);
    assert.equal(visit(saved, '2026-12-23T22:00:00'), 3);
    assert.equal(visit(saved, '2026-12-25T10:00:00'), 1);
});

test('a page left open past midnight extends the streak, and a date from the UTC day keeps it', () => {
    const {game, clock} = gamification({now: '2026-12-22T21:00:00'});
    game.trackAction('Guestbook post');
    clock.at = new Date('2026-12-23T09:00:00').getTime();
    game.trackAction('Guestbook post');
    assert.equal(game.streak, 2);
    game.lastActiveDate = '2026-12-24';
    game._updateStreak();
    assert.equal(game.streak, 2);
});

test('every recorded action fills today\'s activity cell', () => {
    const {game, saved} = gamification({now: '2026-12-23T23:30:00'});
    game.trackAction('Guestbook post');
    game.trackQuizComplete(100);
    const today = game.heatmapData.at(-1);
    assert.deepEqual([today.date, today.count], ['2026-12-23', 2]);
    assert.equal(game.heatmapData.length, 90);
    assert.ok(game.xp > 0);
    assert.match(JSON.stringify(saved), /2026-12-23/);
});

const analytics = {
    visitor_stats_summary: [{total_unique_visitors: 220}],
    visitor_tool_popularity: [{tool_id: 'dashboard', use_count: 300}, {tool_id: 'expgap', use_count: 40}],
    visitor_daily_trend: [{day: '2026-12-22', visitors: 1}],
    visitor_hourly_distribution: [{hour: 0, event_count: 7}, {hour: 23, event_count: 9}]
};

test('visitor statistics leave out the tool list and use the reader\'s own hours', async () => {
    const p = page(), db = database({tables: plain(analytics)});
    p.stores.app = {supabase: db.client};
    p.load('js/components/shared/visitor-stats.js');
    const stats = p.stores.visitorStats;
    await stats.fetchDashboard();
    assert.equal(stats.dashboardLoaded, true);
    assert.equal(stats.loadFailed, false);
    assert.deepEqual(plain(stats.toolPopularity.map(tool => tool.tool_id)), ['expgap']);
    const shift = -Math.round(new Date().getTimezoneOffset() / 60);
    assert.deepEqual(plain(stats.hourlyDist.map(row => row.hour)), [(shift + 24) % 24, (23 + shift) % 24]);
    assert.equal(stats.formatDay('2026-12-22'), 'Dec 22');
});

test('failed visitor statistics say so and a refresh keeps the last good numbers', async () => {
    let down = true;
    const p = page(), db = database({tables: plain(analytics), deny: () => down && {code: '500', message: 'boom'}});
    p.stores.app = {supabase: db.client};
    p.load('js/components/shared/visitor-stats.js');
    const stats = p.stores.visitorStats;
    await stats.fetchDashboard();
    assert.deepEqual([stats.dashboardLoaded, stats.loadFailed], [false, true]);
    down = false;
    await stats.refreshDashboard();
    assert.deepEqual([stats.dashboardLoaded, stats.loadFailed], [true, false]);
    down = true;
    await stats.refreshDashboard();
    assert.deepEqual([stats.dashboardLoaded, stats.loadFailed], [true, true]);
    assert.equal(stats.summary.total_unique_visitors, 220);
});

function presence(options = {}) {
    const sent = [];
    const p = page({fetch: async (url, request) => { sent.push([request.method, url.split('/rest/v1/')[1].split('?')[0], JSON.parse(request.body), request.keepalive]); }, ...options.page});
    const db = database({tables: {presence_sessions: [], presence_activity_feed: []}, ...options});
    p.stores.app = {supabase: db.client, supabaseUrl: 'http://localhost', supabaseKey: 'public'};
    p.stores.gamification = {displayName: 'Mona', rank: {title: 'Analyst'}, xp: 0};
    p.load('js/components/shared/presence.js');
    return {...p, db, sent, live: p.stores.presence};
}

test('leaving reports the visitor offline and in the activity list, once', () => {
    const {live, sent} = presence();
    live.sessionId = 's1';
    live._goOffline();
    live._goOffline();
    assert.deepEqual(sent.map(([method, table, body, keepalive]) => [method, table, body.status || body.event_type, keepalive]),
        [['PATCH', 'presence_sessions', 'offline', true], ['POST', 'presence_activity_feed', 'leave', true]]);
});

test('a chosen Idle status outlasts mouse moves while an automatic one does not', () => {
    const {live} = presence();
    live._startIdleDetection();
    live.setStatus('idle');
    live._idleResetHandler();
    assert.equal(live.myStatus, 'idle');
    live.setStatus('online');
    live.myStatus = 'idle';
    live._idleResetHandler();
    assert.equal(live.myStatus, 'online');
});

test('a failed presence read is not reported as an empty room', async () => {
    let down = true;
    const {live, db} = presence({deny: () => down && {code: '500', message: 'boom'}});
    await live._fetchOnlineUsers();
    assert.equal(live.loadFailed, true);
    down = false;
    await live._fetchOnlineUsers();
    assert.equal(live.loadFailed, false);
    assert.ok(db.calls.length);
});

test('tablets are counted as tablets', async () => {
    const devices = [
        ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5, 'tablet'],
        ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 0, 'desktop'],
        ['Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 Chrome/140 Safari/537.36', 5, 'tablet'],
        ['Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36', 5, 'mobile'],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', 5, 'mobile'],
        ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', 0, 'desktop']
    ];
    for (const [userAgent, maxTouchPoints, expected] of devices) {
        const {db, post} = await guestbook({updated: true, page: {navigator: {userAgent, maxTouchPoints}}});
        await post('Hello');
        assert.equal(db.rows.guestbook_entries[0].device_type, expected, userAgent);
    }
});

function detector() {
    const p = page();
    p.stores.gamification = {trackToolUse() {}};
    p.load('js/components/shared/ai-detector.js');
    const model = Object.values(p.factories)[0]();
    model.$nextTick = fn => fn?.();
    return (policy, aiOutput) => {
        Object.assign(model, {policy, aiOutput});
        model.performMathAnalysis();
        return plain(model.result);
    };
}

test('the detector compares whole amounts, whatever their spelling', () => {
    const check = detector();
    const policy = amount => `Customers may withdraw ${amount} every calendar month without additional approval.`;
    for (const [source, answer, score] of [
        ['$1,500 or $2,300', '$1,300 or $2,500', 60],
        ['$50,000', '$50000', 100],
        ['$50000', '$50,000.00', 100],
        ['٥٠٬٠٠٠', '50,000', 100],
        ['1,500,000', '1500000', 100],
        ['5%', '15%', 80],
        ['12345678901234567891', '12345678901234567892', 80]
    ]) assert.equal(check(policy(source), policy(answer)).score, score, source + ' / ' + answer);
});

test('the detector reads Arabic words and never calls identical texts unrelated', () => {
    const check = detector();
    const arabic = 'يمكن للعميل سحب الأموال خلال تسعين يوما من تاريخ الشراء';
    assert.equal(check(arabic, arabic).score, 100);
    assert.ok(check(arabic, 'الطقس مشمس والبحر هادئ والسماء صافية تماما').score < 100);
    assert.equal(check('Pay fee now', 'Pay fee now').score, 100);
});

test('a pasted number with two thousands groups is accepted, a single ambiguous one is not', () => {
    const {load, listeners} = page({Event});
    load('js/components/shared/numeric-paste.js');
    for (const [raw, expected] of [['1,250,000', '1250000'], ['12,500,000', '12500000'], ['-1,250,000', '-1250000'], ['1,250,000.50', '1250000.50'],
        ['1,250', null], ['1,25,000', null], ['1,2500,000', null]]) {
        let message = '';
        const field = {value: '', validity: {valid: true}, matches: () => true, addEventListener() {}, reportValidity() {}, dispatchEvent() {}, setCustomValidity: text => { message = text; }};
        listeners.paste[0]({target: field, clipboardData: {getData: () => raw}, preventDefault() {}});
        assert.equal(field.value, expected ?? '', raw);
        assert.equal(!!message, expected === null, raw);
    }
});

test('a pitch earns a term only as a whole word', () => {
    const p = page();
    p.load('js/components/shared/dialect-engine.js');
    const translate = (text, id = 'cfo') => p.env.DialectEngine.translate(text, id);
    const pitch = device => `We should launch the ${device} app for young customers in Cairo this quarter.`;
    assert.deepEqual(plain(translate(pitch('Android')).hits), []);
    assert.equal(translate(pitch('Android')).winProb, translate(pitch('iPhone')).winProb);
    assert.deepEqual(plain(translate('The ROI, the NPVs and a short payback period justify this.').hits), ['ROI', 'NPV', 'payback period']);
    assert.equal(translate('ROI NPV payback period CAPEX vs OPEX cost of delay basis points').score, 100);
    const threat = text => translate(text).threatCoverage;
    assert.equal(threat('This document defines the plan.'), threat('This document describes the plan.'));
    assert.ok(threat('This avoids regulatory fines.') > threat('This document describes the plan.'));
});

function dataGov() {
    const p = page();
    p.stores.gamification = {trackToolUse() {}, trackPromptGenerated() {}};
    p.load('js/components/shared/data-gov.js');
    const model = p.factories.dataGovComponent();
    model.$nextTick = fn => fn?.();
    model.$refs = {};
    return {...p, model};
}

test('each failed data product keeps its own cost and post-mortem', () => {
    const {model, tick, toasts, env} = dataGov();
    env._toast = (text, type) => toasts.push([text, type]);
    model.injectFailure('schema');
    const first = model.selectedProduct;
    tick(1000);
    tick(1000);
    const cost = model.activeIncident.totalCost;
    assert.equal(cost, first.costPerMinute / 60 * 2);
    model.injectFailure('latency');
    const second = model.selectedProduct;
    assert.notEqual(second.id, first.id);
    assert.equal(model.activeIncident.totalCost, 0);
    tick(1000);
    model.selectedProduct = first;
    assert.equal(model.activeIncident.totalCost, first.costPerMinute / 60 * 3);
    assert.ok(model.generateRCAPrompt().includes(`"${first.name}" product`));
    assert.match(model.generateRCAPrompt(), /Schema Drift/);
    model.injectFailure('schema');
    assert.equal(model.products.filter(product => product.status === 'critical').length, 3);
    model.injectFailure('schema');
    assert.match(toasts[0][0], /already down/);
    assert.equal(model.activeIncident.totalCost, 0);
});

test('a checkpoint with two failed products restores a cost for each of them', () => {
    const checkpoints = require('../js/mascot/amr-tool-checkpoints.js');
    const {model} = dataGov();
    const inputs = {
        products: [{slo: {freshness: 0, accuracy: 99.9}, status: 'critical'}, {slo: {freshness: 98.5, accuracy: 99.6}, status: 'healthy'}, {slo: {freshness: 99.9, accuracy: 40}, status: 'critical'}],
        selectedProduct: 'payments', activeIncident: {type: 'schema', startTime: '3:14:11 AM', totalCost: 2750}
    };
    const copy = checkpoints.preview('datagov', model, {v: 2, inputs, open: []});
    Object.assign(model, copy.patch);
    copy.afterApply();
    assert.equal(model.activeIncident.totalCost, 2750);
    assert.equal(model.activeIncident.product, 'Real-Time Payments');
    model.selectedProduct = model.products[0];
    assert.equal(model.activeIncident.totalCost, 0);
    assert.equal(model.activeIncident.type, 'latency');
    model.selectedProduct = model.products[1];
    assert.equal(model.activeIncident, null);
});

test('the chat counter uses the server key when it is set and the public key otherwise', async () => {
    const real = globalThis.fetch, saved = {...process.env};
    try {
        for (const [secret, expected] of [['', 'public-key'], ['server-key', 'server-key']]) {
            Object.assign(process.env, {CHAT_API_KEY: 'chat', SUPABASE_ANON_KEY: 'public-key', SUPABASE_SERVICE_ROLE_KEY: secret});
            const {default: handler} = await import('data:text/javascript,' + encodeURIComponent(read('api/chat.js') + '\n// ' + expected));
            let counter;
            globalThis.fetch = async (url, options) => {
                if (!String(url).includes('chat_rate_check')) throw new Error('unexpected request');
                counter = options.headers;
                return new Response(JSON.stringify([{allowed: false, ip_count: 25}]), {status: 200});
            };
            const reply = await handler(new Request('http://localhost/api/chat', {method: 'POST', body: JSON.stringify({message: 'Hello'})}));
            assert.equal(reply.status, 429);
            assert.equal(counter.apikey, expected);
            assert.equal(counter.Authorization, 'Bearer ' + expected);
            assert.doesNotMatch(await reply.text(), /server-key/);
        }
    } finally {
        globalThis.fetch = real;
        for (const key of ['CHAT_API_KEY', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
            if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
        }
    }
});
