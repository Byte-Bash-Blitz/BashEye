// Offline end-to-end test: the REAL parser, service, store, commands and the bot's REAL points code
// (awardPoints / member lookup) run against an in-memory mock database. No Supabase, no Discord.
//   node tests/gatheringOffline.test.js
process.env.GATHERING_UPDATES_CHANNEL_ID = '100';
const assert = require('assert');
const say = (...a) => process.stdout.write(a.join(' ') + '\n');
const realLog = { log: console.log, warn: console.warn, error: console.error };
console.log = console.warn = () => {};          // silence the bot's own chatty logging

const { MockDB } = require('./mocks/mockSupabase');
const database = require('../src/database/supabase');      // the bot's real DB layer (old file, untouched)
const db = new MockDB();
database.getClient = async () => db;                        // runtime patch: use the mock instead of Supabase

const oldCfg = require('../src/config/config');
const cfg = require('../src/gathering/config');
const { countWords } = require('../src/gathering/parser');
const { CLANS } = require('../src/config/clanConfig');
const svc = require('../src/gathering/service');
const commands = require('../src/gathering/commands');
const BOT = oldCfg.points.organiserIdBot;
const TEST_CH = cfg.testChannelId;

// ---- seed members table (Ghost is NOT registered) ----
const reg = {};
for (const u of ['alice', 'bob', 'tharun', 'cara', 'lena']) { const r = db.from('members').insert({ discord_username: u }).select().single().run(); reg[u] = r.data.id; }
// a manual award (other organiser) that already exists for Alice
db.rows('points').push({ id: 'manual-1', member_id: reg.alice, organiser_id: 5, points: 3, description: 'CG-BC2-28Apr26', created_at: '2026-05-07T10:03:00Z' });

// ---- fake Discord ----
const roles = (defs) => { const m = new Map(defs.map(d => [d.id, d])); m.some = function (f) { return [...this.values()].some(f); }; return m; };
const member = (name, defs) => ({ displayName: name, user: { username: name.toLowerCase(), bot: false }, roles: { cache: roles(defs) } });
const clanRole = (c) => ({ id: CLANS[c].roleId, name: c });
const CB = { id: 'cbrole', name: 'captain-bash' };
const cb1 = member('Tharun', [clanRole('belmont'), CB]);
const cb2 = member('Cara', [clanRole('belmont'), CB]);                 // 2nd CB of Belmont
const organizer = member('Boss', [{ id: oldCfg.discord.organizerRoleId, name: 'Organizer' }]);
const everyone = [member('Alice', [clanRole('belmont')]), member('Bob', [clanRole('belmont')]), cb1, cb2,
                  member('Ghost', [clanRole('belmont')]), member('Lena', [clanRole('lumina')]),
                  { ...member('Robo', [clanRole('belmont')]), user: { username: 'robo', bot: true } }];
const guildMembers = new Map(everyone.map(m => [m.user.username, m]));

const words = 'The clan discussed new projects and planned the next tasks while members shared ideas about coding contests and learning goals so everyone stayed motivated and informed about upcoming events and deadlines for the whole month together with mentors.';
const post = (cd, o = {}) => `clan-date: ${cd}\ndescription: ${o.desc ?? words + ' ' + words + ' ' + words}\nattendance: ${o.att ?? 8}\ntiming: ${o.tim ?? '8.00PM TO 9.00PM'}`;
let replies = [];
const msg = (who, ch, content, img = true) => ({ author: { id: who.user.username, bot: false }, member: who, content, channel: { id: ch }, id: 'm' + Math.random(),
    guild: { members: { fetch: async () => guildMembers } }, attachments: { some: f => img ? f({ contentType: 'image/png' }) : false },
    react: async () => {}, reply: async t => replies.push(t) });
const out = () => replies.splice(0).join('\n');
const pointsFor = (desc) => db.rows('points').filter(p => p.description === desc);
const names = (desc) => pointsFor(desc).map(p => Object.keys(reg).find(k => reg[k] === p.member_id)).sort();
const interaction = (sub, opts, isOrg) => { const o = []; return { o, i: { member: { roles: { cache: { has: id => isOrg && id === oldCfg.discord.organizerRoleId } } },
    memberPermissions: { has: () => false }, user: { username: 'boss' }, deferReply: async () => {}, editReply: async x => o.push(x),
    options: { getSubcommand: () => sub, getString: k => opts[k], getInteger: k => opts[k] || null } } }; };

(async () => {
    const step = (n, t) => say(`\n[${n}] ${t}`);
    const ok = (t) => say('    ✔', t);

    step(1, 'Rejected posts change nothing in the DB');
    await svc.handle(msg(cb1, '100', post('CG-BC2-03Sep26'), false));              assert(/Screenshot is mandatory/.test(out()));
    await svc.handle(msg(cb1, '100', post('CG-BC2-03Sep26', { desc: 'too short', att: 4, tim: '45 min' })));
    const r1 = out(); assert(/Description words counted: 2 \(min 100\)/.test(r1)); assert(/at least 100 words/.test(r1) && /at least 6/.test(r1) && /at least 60/.test(r1));
    await svc.handle(msg(cb1, '100', post('CG-BC3-03Sep26')));                      assert(/not in LUMINA/.test(out()));
    await svc.handle(msg(everyone[0], '100', post('CG-BC2-03Sep26')));              assert.strictEqual(out(), '');  // normal member: ignored
    await svc.handle(msg(cb1, '999', post('CG-BC2-03Sep26')));                      assert.strictEqual(out(), '');  // other channel: ignored
    assert.strictEqual(db.rows('clan_gatherings').length, 0); assert.strictEqual(db.rows('points').length, 1);
    ok('no screenshot / short text / wrong clan / normal member / wrong channel -> 0 new rows');

    step(2, 'CB posts a valid update (8.00PM TO 9.00PM)');
    await svc.handle(msg(cb1, '100', post('CG-BC2-03Sep26')));
    const r2 = out(); say('    bot says:', r2.split('\n').join(' | '));
    assert(!/\bwords?\b/i.test(r2));   // word count is only shown on rejected posts
    assert(/Point marked:\*\* 3 points given to each member of BELMONT \(CG-BC2-03Sep26\)/.test(r2) && /Ghost \(not registered\)/.test(r2));
    assert.deepStrictEqual(names('CG-BC2-03Sep26'), ['alice', 'bob', 'cara', 'tharun']);   // ALL clan members, bots/other clans/unregistered excluded
    assert(pointsFor('CG-BC2-03Sep26').every(p => p.points === 3 && p.organiser_id === BOT));
    const g = db.rows('clan_gatherings')[0];
    assert.strictEqual(g.description_key, 'CG-BC2-03Sep26'); assert.strictEqual(g.attendance_count, 8); assert.strictEqual(g.duration_min, 60);
    assert.strictEqual(g.status, 'completed'); assert.strictEqual(g.posted_by_name, 'Tharun');
    ok('4 point rows (+3, organiser ' + BOT + ', description CG-BC2-03Sep26) for Alice, Bob, Tharun, Cara');
    ok('Ghost (unregistered) skipped, Lena (other clan) and the bot account excluded');
    ok('clan_gatherings row saved: attendance 8, 60 min, completed');

    step(3, 'Same clan + date again (same CB, then the other CB) -> no extra points');
    await svc.handle(msg(cb1, '100', post('CG-BC2-03Sep26'))); assert(/already has points marked/.test(out()));
    await svc.handle(msg(cb2, '100', post('CG-BC2-03Sep26'))); assert(/already has points marked/.test(out()));
    await svc.handle(msg(cb2, '100', post('CG-BC2-03Sep26')), { isEdit: true }); assert.strictEqual(out(), '');
    assert.strictEqual(pointsFor('CG-BC2-03Sep26').length, 4); assert.strictEqual(db.rows('clan_gatherings').length, 1);
    ok('still 4 rows, 1 gathering row (one award per clan per date)');

    step(4, 'Date that was already given manually (other organiser) -> not paid twice');
    await svc.handle(msg(cb2, '100', post('CG-BC2-28Apr26')));
    const r4 = out(); say('    bot says:', r4.split('\n').join(' | '));
    assert(/Already had points for CG-BC2-28Apr26: Alice/.test(r4));
    assert.deepStrictEqual(names('CG-BC2-28Apr26'), ['alice', 'bob', 'cara', 'tharun']); // manual row for Alice + 3 new
    assert.strictEqual(pointsFor('CG-BC2-28Apr26').length, 4);
    ok('Alice keeps her single manual row; Bob, Tharun, Cara got +3');

    step(5, 'Organizer tests in cg-test (any clan)');
    await svc.handle(msg(organizer, TEST_CH, post('CG-BC3-04Sep26')));
    assert(/LUMINA \(CG-BC3-04Sep26\)/.test(out())); assert.deepStrictEqual(names('CG-BC3-04Sep26'), ['lena']);
    await svc.handle(msg(cb1, TEST_CH, post('CG-BC1-04Sep26'))); assert.strictEqual(out(), '');   // CB is ignored in cg-test
    ok('organizer paid Lumina (Lena); a CB posting in cg-test is ignored');

    step(6, 'Dry run saves nothing');
    cfg.dryRun = true; const before = [db.rows('points').length, db.rows('clan_gatherings').length];
    await svc.handle(msg(organizer, TEST_CH, post('CG-BC2-10Sep26'))); assert(/DRY RUN/.test(out()));
    cfg.dryRun = false; assert.deepStrictEqual([db.rows('points').length, db.rows('clan_gatherings').length], before);
    ok('DRY RUN reply, DB unchanged');

    step(7, '/gathering history');
    let a = interaction('history', { clan: 'belmont' }, false); await commands.execute(a.i);
    const hist = JSON.stringify(a.o[0]); assert(hist.includes('CG-BC2-03Sep26') && hist.includes('attendance 8')); say('    ' + hist.slice(hist.indexOf('CG-BC2-03Sep26'), hist.indexOf('CG-BC2-03Sep26') + 70).replace(/\\n/g, ' '));
    ok('history lists the award');

    step(8, '/gathering revoke (organizer) then post again');
    a = interaction('revoke', { clan: 'belmont', date: '03Sep26' }, false); await commands.execute(a.i); assert(/Access Denied/.test(a.o[0]));
    assert.strictEqual(pointsFor('CG-BC2-03Sep26').length, 4);
    a = interaction('revoke', { clan: 'belmont', date: '03Sep26' }, true); await commands.execute(a.i); say('    bot says:', a.o[0]);
    assert(/Revoked CG-BC2-03Sep26. 4 points entries removed/.test(a.o[0]));
    assert.strictEqual(pointsFor('CG-BC2-03Sep26').length, 0); assert(!db.rows('clan_gatherings').some(r => r.description_key === 'CG-BC2-03Sep26'));
    await svc.handle(msg(cb1, '100', post('CG-BC2-03Sep26'))); assert(/Point marked/.test(out()));
    assert.deepStrictEqual(names('CG-BC2-03Sep26'), ['alice', 'bob', 'cara', 'tharun']);
    ok('non-organizer denied; organizer revoke removed 4 rows + the record; re-post paid again');

    step(9, 'Final points table');
    const totals = {}; for (const p of db.rows('points')) { const n = Object.keys(reg).find(k => reg[k] === p.member_id); totals[n] = (totals[n] || 0) + p.points; }
    for (const p of db.rows('points')) { const n = Object.keys(reg).find(k => reg[k] === p.member_id); say('   ', n.padEnd(7), '+' + p.points, p.description, p.organiser_id === BOT ? '(bot)' : '(manual)'); }
    say('    totals:', JSON.stringify(totals));
    assert.deepStrictEqual(totals, { alice: 6, bob: 6, tharun: 6, cara: 6, lena: 3 });

    console.log = realLog.log; console.warn = realLog.warn;
    say('\n✅ OFFLINE END-TO-END TEST PASSED (mock database, no Supabase, no Discord)');
    process.exit(0);
})().catch(e => { console.log = realLog.log; console.error('\n❌ OFFLINE TEST FAILED:', e); process.exit(1); });
