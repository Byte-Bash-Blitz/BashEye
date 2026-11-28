// tests/mocks/mockSupabase.js — tiny in-memory stand-in for the Supabase client (offline tests only)
// Supports the calls the bot uses: from().select/insert/update/delete/upsert + eq/ilike/like/in/order/limit/single/maybeSingle
let seq = 1;

class MockDB {
    constructor() {
        this.tables = { members: [], points: [], clan_gatherings: [] };
        this.unique = { clan_gatherings: ['clan_id', 'gathering_date'] };
    }
    from(table) { if (!this.tables[table]) this.tables[table] = []; return new Query(this, table); }
    rows(table) { return this.tables[table]; }
}

class Query {
    constructor(db, table) {
        this.db = db; this.table = table; this.op = 'select';
        this.filters = []; this.payload = null; this.returning = false;
        this.orderBy = null; this.max = null; this.mode = null;
    }
    select() { if (this.op !== 'select') this.returning = true; return this; }
    insert(p) { this.op = 'insert'; this.payload = p; return this; }
    update(p) { this.op = 'update'; this.payload = p; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c, v) { this.filters.push(r => String(r[c]) === String(v)); return this; }
    in(c, arr) { this.filters.push(r => arr.map(String).includes(String(r[c]))); return this; }
    like(c, pat) { const re = new RegExp('^' + pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); this.filters.push(r => re.test(String(r[c]))); return this; }
    ilike(c, pat) { const re = new RegExp('^' + pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i'); this.filters.push(r => re.test(String(r[c]))); return this; }
    order(c, { ascending = true } = {}) { this.orderBy = { c, ascending }; return this; }
    limit(n) { this.max = n; return this; }
    single() { this.mode = 'single'; return this; }
    maybeSingle() { this.mode = 'maybe'; return this; }

    then(resolve, reject) { try { resolve(this.run()); } catch (e) { reject ? reject(e) : resolve({ data: null, error: { message: e.message } }); } }

    shape(rows) {
        if (this.mode === 'single') return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { code: 'PGRST116', message: `expected 1 row, got ${rows.length}` } };
        if (this.mode === 'maybe') return { data: rows[0] || null, error: null };
        return { data: rows, error: null };
    }

    run() {
        const t = this.db.tables[this.table];
        const match = (r) => this.filters.every(f => f(r));
        if (this.op === 'insert' || this.op === 'upsert') {
            const list = Array.isArray(this.payload) ? this.payload : [this.payload];
            const inserted = [];
            for (const row of list) {
                const keys = this.db.unique[this.table];
                if (keys && t.some(r => keys.every(k => String(r[k]) === String(row[k])))) {
                    return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint on ${this.table}` } };
                }
                const now = new Date().toISOString();
                const full = { id: this.table === 'members' ? seq++ : `${this.table}-${seq++}`, created_at: now, updated_at: now, ...row };
                t.push(full); inserted.push({ ...full });
            }
            return this.returning || this.mode ? this.shape(inserted) : { data: null, error: null };
        }
        if (this.op === 'update') {
            const hit = t.filter(match); hit.forEach(r => Object.assign(r, this.payload));
            return this.returning ? this.shape(hit.map(r => ({ ...r }))) : { data: null, error: null };
        }
        if (this.op === 'delete') {
            const hit = t.filter(match);
            this.db.tables[this.table] = t.filter(r => !hit.includes(r));
            return this.returning ? this.shape(hit.map(r => ({ ...r }))) : { data: null, error: null };
        }
        let rows = t.filter(match).map(r => ({ ...r }));
        if (this.orderBy) rows.sort((a, b) => (a[this.orderBy.c] > b[this.orderBy.c] ? 1 : -1) * (this.orderBy.ascending ? 1 : -1));
        if (this.max != null) rows = rows.slice(0, this.max);
        return this.shape(rows);
    }
}

module.exports = { MockDB };
