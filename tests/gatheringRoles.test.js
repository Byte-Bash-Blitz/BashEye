// Only the CLAN role decides who gets points. Any other role (basher, IT Team, captain-bash, future roles) never matters.
process.env.GATHERING_UPDATES_CHANNEL_ID = '100';
const assert = require('assert');
const path = require('path').join(__dirname, '..', 'src') + '/';
const Module = require('module'); const orig = Module._load;
const points = [];
const dbStub = { getMemberByDiscordUsername: async u => u.length, awardPoints: async (id, p, d) => { points.push([id, d]); return true; } };
const storeStub = { claim: async () => ({ ok: true, row: { id: 'x' } }), finalize: async () => {}, release: async () => {}, memberIdsWithDescription: async () => new Set() };
Module._load = function (req, ...a) { if (req.endsWith('database/supabase')) return dbStub; if (req === './store') return storeStub; return orig.call(this, req, ...a); };
const svc = require(path + 'gathering/service'); const cfg = require(path + 'gathering/config');
const oldCfg = require(path + 'config/config'); const { CLANS } = require(path + 'config/clanConfig');

const roles = (defs) => { const m = new Map(defs.map(d => [d.id, d])); m.some = function (f) { return [...this.values()].some(f); }; return m; };
const mk = (name, defs) => ({ displayName: name, user: { username: name.toLowerCase(), bot: false }, roles: { cache: roles(defs) } });
const clan = (c) => ({ id: CLANS[c].roleId, name: c });
const extra = (n) => ({ id: 'role-' + n, name: n });

const members = [
    mk('Dev', [clan('belmont'), extra('basher'), extra('IT Team'), extra('Some Future Role')]),   // many other roles
    mk('Plain', [clan('belmont')]),                                                               // clan role only
    mk('NoClan', [extra('basher'), extra('IT Team')]),                                            // no clan role
];
const guildMembers = new Map(members.map(m => [m.user.username, m]));
const organizer = mk('Boss', [{ id: oldCfg.discord.organizerRoleId, name: 'Organizer' }]);
const words = 'The clan discussed new projects and planned the next tasks while members shared ideas about coding contests and learning goals so everyone stayed motivated and informed about upcoming events and deadlines for the whole month together with mentors.';
const text = (cd) => `clan-date: ${cd}\ndescription: ${words} ${words} ${words}\nattendance: 8\ntiming: 1h 15m`;
const msg = (who, content) => ({ author: { id: '1', bot: false }, member: who, content, channel: { id: cfg.testChannelId }, id: 'm',
    guild: { members: { fetch: async () => guildMembers } }, attachments: { some: f => f({ contentType: 'image/png' }) }, react: async () => {}, reply: async () => {} });

(async () => {
    await svc.handle(msg(organizer, text('CG-BC2-03Sep26')));
    const belmont = points.filter(p => p[1] === 'CG-BC2-03Sep26').map(p => p[0]).sort();
    assert.deepStrictEqual(belmont, ['Dev', 'Plain'].map(n => n.length).sort());  // Dev(3), Plain(5)
    assert.strictEqual(belmont.length, 2);
    assert(!points.some(p => p[0] === 'NoClan'.length));   // no clan role -> nothing
    console.log('✅ gatheringRoles tests passed (other roles never block or change who gets points)');
})();
