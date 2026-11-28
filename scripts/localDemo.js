#!/usr/bin/env node
// scripts/localDemo.js — watch the gathering flow locally as a chat transcript. No Discord, no Supabase.
//   node scripts/localDemo.js
process.env.GATHERING_UPDATES_CHANNEL_ID = process.env.GATHERING_UPDATES_CHANNEL_ID || '1412452796158181426';
const write = (s = '') => process.stdout.write(s + '\n');
const real = { log: console.log, warn: console.warn };
console.log = console.warn = () => {};

const { MockDB } = require('../tests/mocks/mockSupabase');
const database = require('../src/database/supabase');
const db = new MockDB(); database.getClient = async () => db;
const oldCfg = require('../src/config/config'); const cfg = require('../src/gathering/config');
const { CLANS } = require('../src/config/clanConfig');
const svc = require('../src/gathering/service');
const UPDATES = cfg.updatesChannelId, TEST = cfg.testChannelId;

const ids = {};
for (const u of ['alice', 'bob', 'tharun', 'cara', 'lena']) {
    ids[u] = db.from('members').insert({ discord_username: u }).select().single().run().data.id;
}
const roles = (d) => { const m = new Map(d.map(x => [x.id, x])); m.some = function (f) { return [...this.values()].some(f); }; return m; };
const mk = (n, d) => ({ displayName: n, user: { username: n.toLowerCase(), bot: false }, roles: { cache: roles(d) } });
const R = (c) => ({ id: CLANS[c].roleId, name: c }), BASHER = { id: 'b', name: 'basher' }, CB = { id: 'cb', name: 'captain-bash' };
const tharun = mk('Tharun', [R('belmont'), BASHER, CB]);
const boss = mk('Boss', [{ id: oldCfg.discord.organizerRoleId, name: 'Organizer' }]);
const all = [mk('Alice', [R('belmont'), BASHER]), mk('Bob', [R('belmont'), BASHER]), tharun, mk('Cara', [R('belmont'), BASHER]),
             mk('Ghost', [R('belmont'), BASHER]), mk('Lena', [R('lumina'), BASHER])];
const gm = new Map(all.map(m => [m.user.username, m]));

const desc = 'Today our Belmont clan met on Discord to plan the coming coding contests and share what we learned this week. We reviewed every member project, fixed several blockers together, and decided who will mentor the new members during the next month. The team also discussed upcoming hackathons, divided the preparation tasks, and agreed on a weekly practice schedule so that everyone can improve steadily. We solved two sample problems as a group, compared different approaches, and wrote down the key lessons. Finally we set goals for the next gathering and agreed to share our progress notes in the clan channel before the next meeting date.';
const post = (cd, o = {}) => `clan-date: ${cd}\ndescription: ${o.desc ?? desc}\nattendance: ${o.att ?? 8}\ntiming: ${o.tim ?? '8.00PM TO 9.00PM'}`;
const replies = [];
const msg = (who, ch, content, img = true) => ({
    author: { id: who.user.username, bot: false }, member: who, content, channel: { id: ch }, id: 'm' + Math.random(),
    guild: { members: { fetch: async () => gm } },
    attachments: { some: f => (img ? f({ contentType: 'image/png' }) : false) },
    react: async () => {}, reply: async t => replies.push(t)
});
const short = (t) => { const s = t.replace(/\s+/g, ' '); return s.length > 110 ? s.slice(0, 107) + '...' : s; };

async function scene(title, who, chName, ch, content, img = true) {
    write(`\n── ${title} ──`);
    write(`#${chName}`);
    write(`  ${who.displayName}:`);
    content.split('\n').forEach(l => write('    ' + short(l)));
    write(img ? '    [attached: screenshot.png]' : '    (no screenshot attached)');
    await svc.handle(msg(who, ch, content, img));
    const out = replies.splice(0);
    if (!out.length) write('  BashEye: (no reply, ignored)');
    out.forEach(r => {
        write('  BashEye:');
        r.split('\n')
            .filter(l => !l.startsWith('```') && !/^(clan-date|description|attendance|timing):/.test(l) && !/^(\+ attach|Codes:|Format:)/.test(l) && l.trim())
            .forEach(l => write('    ' + l));
    });
}

(async () => {
    write('BashEye clan gathering: local demo (mock database, nothing is real)');
    write('Belmont members: Alice, Bob, Tharun (CB), Cara, Ghost (not registered)   Lumina: Lena');

    await scene('1. CB posts with no screenshot, a short description and low attendance', tharun, 'clan-gathering-updates', UPDATES,
        post('CG-BC2-03Sep26', { desc: 'We met and talked about contests and projects today.', att: 4 }), false);
    await scene('2. A normal member posts in the channel', all[0], 'clan-gathering-updates', UPDATES, post('CG-BC2-03Sep26'));
    await scene('3. CB posts a correct update', tharun, 'clan-gathering-updates', UPDATES, post('CG-BC2-03Sep26'));
    await scene('4. Same clan and date posted again', tharun, 'clan-gathering-updates', UPDATES, post('CG-BC2-03Sep26'));
    await scene('5. Organizer tests Lumina in cg-test', boss, 'cg-test', TEST, post('CG-BC3-04Sep26', { tim: '1h 15m' }));

    write('\n── Points table now ──');
    for (const p of db.rows('points')) {
        const n = Object.keys(ids).find(k => ids[k] === p.member_id);
        write(`  ${n.padEnd(8)} +${p.points}  ${p.description}`);
    }
    write('\nTry your own: edit the posts in scripts/localDemo.js and run it again.');
    console.log = real.log;
    process.exit(0);
})();
