process.env.GATHERING_UPDATES_CHANNEL_ID = '100';
const assert = require('assert');
const path = require('path').join(__dirname, '..', 'src') + '/';
const Module = require('module'); const orig = Module._load;
const EXISTING = {}; const claims = new Map(); const points = []; const released = [];
const dbStub = { getMemberByDiscordUsername: async u => u === 'ghost' ? null : u.length, awardPoints: async (id, p, d) => { points.push([id, p, d]); return true; } };
const storeStub = {
    claim: async r => { const k = r.clan_id + r.gathering_date; if (claims.has(k)) return { ok: false, duplicate: true, existing: claims.get(k) }; claims.set(k, r); return { ok: true, row: { id: k } }; },
    memberIdsWithDescription: async (d) => new Set(EXISTING[d] || []),
    finalize: async (id, patch) => { Object.assign(claims.get(id), patch); }, release: async id => { released.push(id); claims.delete(id); }
};
Module._load = function (req, ...a) { if (req.endsWith('database/supabase')) return dbStub; if (req === './store') return storeStub; return orig.call(this, req, ...a); };
const svc = require(path + 'gathering/service'); const cfg = require(path + 'gathering/config');
const oldCfg = require(path + 'config/config'); const { CLANS } = require(path + 'config/clanConfig');

const mkRoles = (defs) => { const m = new Map(defs.map(d => [d.id, d])); m.some = function (f) { return [...this.values()].some(f); }; return m; };
const mk = (name, defs) => ({ displayName: name, user: { username: name.toLowerCase(), bot: false }, roles: { cache: mkRoles(defs) } });
const clan = (c) => ({ id: CLANS[c].roleId, name: 'clan' });
const cb = mk('Tharun', [clan('belmont'), { id: 'cbrole', name: 'captain-bash' }]);
const org = mk('Boss', [{ id: oldCfg.discord.organizerRoleId, name: 'Organizer' }]);
const a = mk('Alice', [clan('belmont')]), b = mk('Bob', [clan('belmont')]), g = mk('Ghost', [clan('belmont')]);
const l = mk('Lena', [clan('lumina')]), bot = { ...mk('Botty', [clan('belmont')]), user: { username: 'botty', bot: true } };
const guildMembers = new Map([a, b, g, l, bot, cb].map(m => [m.user.username, m]));

const words = 'The clan discussed new projects and planned the next tasks while members shared ideas about coding contests and learning goals so everyone stayed motivated and informed about upcoming events and deadlines for the whole month together with mentors.';
const text = (cd = 'CG-BC2-03Sep26', extra = '') => `clan-date:(${cd})\ndescription:${words} ${words} ${words}\nattendance : 8\ntiming: 1h 15m${extra}`;
const replies = [];
const msg = (member, channelId, content, img = true) => ({ author: { id: '1', bot: false }, member, content, channel: { id: channelId }, id: 'm1',
    guild: { members: { fetch: async () => guildMembers } }, attachments: { some: f => img ? f({ contentType: 'image/png' }) : false },
    react: async () => {}, reply: async t => replies.push(t) });
const last = () => replies.splice(0).join('\n');

(async () => {
    assert.strictEqual(cfg.testChannelId, '1571862305942274129');
    // channels
    assert.strictEqual(svc.channelKind({ channel: { id: '100' } }), 'updates');
    assert.strictEqual(svc.channelKind({ channel: { id: '1571862305942274129' } }), 'test');
    assert.strictEqual(svc.channelKind({ channel: { id: '5', parentId: '100' } }), 'updates');
    assert.strictEqual(svc.channelKind({ channel: { id: '5' } }), null);

    // ignored silently: normal member in either channel, CB in cg-test, organizer in updates channel
    await svc.handle(msg(a, '100', text())); await svc.handle(msg(cb, '1571862305942274129', text())); await svc.handle(msg(org, '100', text()));
    assert.strictEqual(replies.length, 0);

    // rejected: no screenshot / bad fields (no points)
    await svc.handle(msg(cb, '100', text(), false)); const rej = last(); assert(/Screenshot is mandatory/.test(rej));
    assert(/Description words counted: 1\d\d \(min 100\)/.test(rej));   // count is shown on a rejected post even when the words are fine
    await svc.handle(msg(cb, '100', 'hello')); assert(/not accepted/.test(last()));
    // CB of Belmont cannot post for Lumina
    await svc.handle(msg(cb, '100', text('CG-BC3-03Sep26'))); assert(/not in LUMINA/.test(last()));
    assert.strictEqual(points.length, 0);

    // accepted: CB, own clan -> ALL current Belmont members (not bots, not other clans), description = clan-date
    await svc.handle(msg(cb, '100', text()));
    const ok = last(); assert(!/\bwords?\b/i.test(ok));   // never shown on an accepted post
    assert(/Point marked/.test(ok) && /BELMONT \(CG-BC2-03Sep26\)/.test(ok));
    assert(/Alice/.test(ok) && /Bob/.test(ok) && /Tharun/.test(ok) && !/Lena/.test(ok) && !/Botty/.test(ok));
    assert(/Ghost \(not registered\)/.test(ok));
    assert.strictEqual(points.length, 3); // Alice, Bob, Tharun (Ghost not registered, bot excluded)
    assert(points.every(p => p[1] === 3 && p[2] === 'CG-BC2-03Sep26'));

    // second CB / same clan + date: no more points
    await svc.handle(msg(cb, '100', text())); assert(/already has points marked/.test(last())); assert.strictEqual(points.length, 3);
    // edit of an already-marked date: silent
    await svc.handle(msg(cb, '100', text()), { isEdit: true }); assert.strictEqual(replies.length, 0); assert.strictEqual(points.length, 3);

    // organizer in cg-test can post for any clan
    await svc.handle(msg(org, '1571862305942274129', text('CG-BC3-04Sep26')));
    const t = last(); assert(/LUMINA \(CG-BC3-04Sep26\)/.test(t) && /Lena/.test(t) && !/Alice/.test(t));
    assert.strictEqual(points.length, 4); assert.strictEqual(points[3][2], 'CG-BC3-04Sep26');

    // members who already have this description (e.g. given manually earlier) are not paid twice
    EXISTING['CG-BC2-06Sep26'] = ['5']; // Alice's id
    const pb = points.length;
    await svc.handle(msg(org, '1571862305942274129', text('CG-BC2-06Sep26')));
    const dup = last(); assert(/Already had points for CG-BC2-06Sep26: Alice/.test(dup) && /Bob/.test(dup));
    assert.strictEqual(points.length, pb + 2); // Bob + Tharun only
    EXISTING['CG-BC2-07Sep26'] = ['5', '3', '6'];
    await svc.handle(msg(org, '1571862305942274129', text('CG-BC2-07Sep26')));
    assert(/Everyone in BELMONT already had points/.test(last())); assert.strictEqual(points.length, pb + 2);

    // dry run: nothing saved, no points
    cfg.dryRun = true; const before = [points.length, claims.size];
    await svc.handle(msg(org, '1571862305942274129', text('CG-BC2-05Sep26')));
    assert(/DRY RUN/.test(last())); assert.deepStrictEqual([points.length, claims.size], before);
    cfg.dryRun = false;
    console.log('✅ gatheringService tests passed');
})();
