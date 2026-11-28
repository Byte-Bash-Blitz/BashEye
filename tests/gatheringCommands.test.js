const assert = require('assert');
const Module = require('module'); const orig = Module._load;
const calls = [];
const storeStub = {
    listByClan: async (id, n) => { calls.push(['list', id, n]); return [{ description_key: 'CG-BC3-14Nov26', duration_min: 75, attendance_count: 8, awarded: ['A', 'B'], posted_by_name: 'Tharun' }]; },
    revoke: async (...a) => { calls.push(['revoke', ...a]); return { found: true, pointsRemoved: 2 }; }
};
Module._load = function (req, ...a) { if (req === './store') return storeStub; return orig.call(this, req, ...a); };
const cmd = require('../src/gathering/commands');
const config = require('../src/config/config');
const mk = (sub, opts, isOrg) => { const out = []; return { out, interaction: {
    member: { roles: { cache: { has: (id) => isOrg && id === config.discord.organizerRoleId } } },
    memberPermissions: { has: () => false }, user: { username: 'org' },
    deferReply: async () => {}, editReply: async (x) => out.push(x),
    options: { getSubcommand: () => sub, getString: (k) => opts[k], getInteger: (k) => opts[k] || null } } }; };
(async () => {
    assert.strictEqual(cmd.data.toJSON().options.length, 2);
    let t = mk('history', { clan: 'lumina' }, false); await cmd.execute(t.interaction);
    assert(JSON.stringify(t.out[0]).includes('CG-BC3-14Nov26') && JSON.stringify(t.out[0]).includes('attendance 8'));
    t = mk('revoke', { clan: 'lumina', date: '14Nov26' }, false); await cmd.execute(t.interaction);
    assert(/Access Denied/.test(t.out[0])); assert(!calls.some(c => c[0] === 'revoke'));
    t = mk('revoke', { clan: 'lumina', date: '99.99.99' }, true); await cmd.execute(t.interaction); assert(/Invalid date/.test(t.out[0]));
    t = mk('revoke', { clan: 'lumina', date: '14Nov26' }, true); await cmd.execute(t.interaction); assert(/Revoked CG-BC3-14Nov26/.test(t.out[0]));
    assert.deepStrictEqual(calls.find(c => c[0] === 'revoke').slice(1), ['lumina', '2026-11-14', 'CG-BC3-14Nov26', 77]);
    console.log('✅ gatheringCommands tests passed');
})();
