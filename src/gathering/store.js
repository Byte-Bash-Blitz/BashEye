// src/gathering/store.js — Supabase-only storage for clan gathering awards
const database = require('../database/supabase');

async function client() { return database.getClient(true); }

/** Atomically claim (clan, date). The UNIQUE constraint is the one-award-per-clan-per-day guard. */
async function claim(record) {
    const c = await client();
    const { data, error } = await c.from('clan_gatherings').insert(record).select().single();
    if (!error) return { ok: true, row: data };
    if (error.code === '23505') {
        const { data: existing } = await c.from('clan_gatherings').select('*')
            .eq('clan_id', record.clan_id).eq('gathering_date', record.gathering_date).maybeSingle();
        return { ok: false, duplicate: true, existing };
    }
    throw error;
}

async function finalize(id, patch) {
    const c = await client();
    const { error } = await c.from('clan_gatherings').update(patch).eq('id', id);
    if (error) throw error;
}

async function release(id) {
    const c = await client();
    await c.from('clan_gatherings').delete().eq('id', id);
}

async function listByClan(clanId, limit = 10) {
    const c = await client();
    const { data, error } = await c.from('clan_gatherings').select('*')
        .eq('clan_id', clanId).eq('status', 'completed')
        .order('gathering_date', { ascending: false }).limit(limit);
    if (error) throw error;
    return data || [];
}

/** member ids that already hold points with this exact description, from ANY organiser (manual rows included) */
async function memberIdsWithDescription(description) {
    const c = await client();
    const { data, error } = await c.from('points').select('member_id').eq('description', description);
    if (error) throw error;
    return new Set((data || []).map(r => String(r.member_id)));
}

/** Undo an award: delete the CG-<code>-<date> points rows and the gathering row. */
async function revoke(clanId, dateIso, description, organiserId) {
    const c = await client();
    const { data: row } = await c.from('clan_gatherings').select('*')
        .eq('clan_id', clanId).eq('gathering_date', dateIso).maybeSingle();
    if (!row) return { found: false };
    const { data: removed, error } = await c.from('points').delete()
        .eq('organiser_id', organiserId).eq('description', description).select('id');
    if (error) throw error;
    const { error: delErr } = await c.from('clan_gatherings').delete().eq('id', row.id);
    if (delErr) throw delErr;
    return { found: true, row, pointsRemoved: (removed || []).length };
}

module.exports = { claim, finalize, release, listByClan, revoke, memberIdsWithDescription };
