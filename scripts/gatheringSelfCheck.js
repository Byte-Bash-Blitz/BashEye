#!/usr/bin/env node
// scripts/gatheringSelfCheck.js — run once after setup: node scripts/gatheringSelfCheck.js
// Checks env, the Supabase table/permissions and Discord channels/roles for clan gathering points.
// Changes nothing permanently (a throw-away test row is created and deleted).
require('dotenv').config();
const { Client, GatewayIntentBits, PermissionFlagsBits } = require('discord.js');
const config = require('../src/config/config');
const clanConfig = require('../src/config/clanConfig');
const database = require('../src/database/supabase');
const gcfg = require('../src/gathering/config');
const { CLAN_CODES } = require('../src/gathering/parser');

const results = [];
const ok = (m) => { results.push('ok'); console.log('✅', m); };
const bad = (m) => { results.push('bad'); console.log('❌', m); };
const warn = (m) => console.log('⚠️ ', m);

async function checkEnv() {
    ok(`Updates channel (clan-gathering-updates): ${gcfg.updatesChannelId}`);
    ok(`Test channel (cg-test): ${gcfg.testChannelId}`);
    gcfg.cbRoleId ? ok('CAPTAIN_BASH_ROLE_ID set') : warn('CAPTAIN_BASH_ROLE_ID not set (role will be matched by name "captain-bash")');
    gcfg.dryRun ? warn('GATHERING_DRY_RUN=true — no points will be given') : ok('Dry run is off (live mode)');
}

async function checkSupabase() {
    let c;
    try { c = await database.getClient(true); } catch (e) { return bad(`Supabase login failed: ${e.message}`); }
    ok('Supabase connected');
    const { error } = await c.from('clan_gatherings').select('id,clan_code,description_key,attendance_count,awarded').limit(1);
    if (error) return bad(`Table clan_gatherings: ${error.message} (run migrations/gathering_setup.sql)`);
    ok('Table clan_gatherings reachable with the new columns');
    const row = { clan_id: '__selfcheck__', clan_name: 'SELFCHECK', gathering_date: '2000-01-01', posted_by_id: '0' };
    const ins = await c.from('clan_gatherings').insert(row).select('id').single();
    if (ins.error) return bad(`Cannot insert into clan_gatherings: ${ins.error.message}`);
    const dup = await c.from('clan_gatherings').insert(row);
    dup.error && dup.error.code === '23505' ? ok('One-per-clan-per-date constraint works') : bad('Duplicate (clan, date) was NOT rejected — check the UNIQUE constraint');
    const del = await c.from('clan_gatherings').delete().eq('id', ins.data.id);
    del.error ? bad(`Cannot delete from clan_gatherings: ${del.error.message}`) : ok('Insert/delete on clan_gatherings works');
    const pd = await c.from('points').delete().eq('description', '__selfcheck_nothing__').select('id');
    pd.error ? bad(`DELETE on points not allowed: ${pd.error.message} (/gathering revoke will fail)`) : ok('DELETE on points allowed (/gathering revoke ok)');
}

async function checkDiscord() {
    const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });
    await client.login(config.discord.token);
    await new Promise(r => client.once('clientReady', r));
    ok(`Discord login as ${client.user.tag}`);
    const guild = client.guilds.cache.get(config.discord.guildId) || client.guilds.cache.first();
    if (!guild) return bad('Bot is in no guild');
    await guild.channels.fetch(); await guild.members.fetch();
    const me = await guild.members.fetchMe();

    const need = ['ViewChannel', 'SendMessages', 'AddReactions', 'ReadMessageHistory'];
    for (const [label, id] of [['clan-gathering-updates', gcfg.updatesChannelId], ['cg-test', gcfg.testChannelId]]) {
        const ch = id && guild.channels.cache.get(id);
        if (!ch) { bad(`${label}: channel not found`); continue; }
        const missing = need.filter(p => !ch.permissionsFor(me).has(PermissionFlagsBits[p]));
        missing.length ? bad(`${label}: bot missing ${missing.join(', ')}`) : ok(`${label}: permissions ok`);
    }
    for (const [code, clanId] of Object.entries(CLAN_CODES)) {
        const clan = clanConfig.CLANS[clanId];
        const role = guild.roles.cache.get(clan.roleId);
        role ? ok(`${code} ${clan.name}: role found, ${role.members.size} members would get points`) : bad(`${code} ${clan.name}: role ${clan.roleId} not found`);
    }
    guild.roles.cache.has(config.discord.organizerRoleId) ? ok('Organizer role found') : bad('Organizer role not found');
    const cb = guild.roles.cache.find(r => (gcfg.cbRoleId && r.id === gcfg.cbRoleId) || r.name.toLowerCase() === gcfg.cbRoleName);
    cb ? ok(`CB role found: ${cb.name}`) : bad('captain-bash role not found');
    client.destroy();
}

(async () => {
    console.log('--- Env ---'); await checkEnv();
    console.log('--- Supabase ---'); await checkSupabase().catch(e => bad(`Supabase check crashed: ${e.message}`));
    console.log('--- Discord ---'); await checkDiscord().catch(e => bad(`Discord check crashed: ${e.message}`));
    const fails = results.filter(r => r === 'bad').length;
    console.log(fails ? `\n${fails} problem(s) found.` : '\nAll checks passed.');
    process.exit(fails ? 1 : 0);
})();
