// src/gathering/parser.js
// Pure parser/validator for clan gathering updates. No Discord/DB calls.
//
//   clan-date: CG-BC2-03Sep26
//   description: <min 100 words>
//   attendance: 8            (count, min 6)
//   timing: 1h 15m           (min 60 min; also "75 min", "1.5 hours", "8pm to 9:30pm")
//   + screenshot (checked by the service)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// BC1 Aura 7f, BC2 Belmont, BC3 Lumina, BC4 Adepti (Shadastria)
const CLAN_CODES = { BC1: 'aura7f', BC2: 'belmont', BC3: 'lumina', BC4: 'shadastria' };
const codeForClan = (clanId) => Object.keys(CLAN_CODES).find(k => CLAN_CODES[k] === clanId) || null;

function istToday(now = new Date()) {
    return new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().split('T')[0];
}

function buildDate(day, monthIdx, year) {
    if (year < 100) year += 2000;
    const d = new Date(Date.UTC(year, monthIdx, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== monthIdx || d.getUTCDate() !== day) return null;
    return { iso: d.toISOString().split('T')[0], label: `${String(day).padStart(2, '0')}${MONTHS[monthIdx]}${String(year).slice(-2)}` };
}

/** "03Sep26", "03Sep2026", "03.09.26", "3/9/2026" -> {iso, label} | null */
function parseDateToken(str) {
    const s = String(str || '').trim();
    let m = s.match(/^(\d{1,2})\s*([A-Za-z]{3,9})\s*(\d{4}|\d{2})$/);
    if (m) {
        const idx = MONTHS.findIndex(x => x.toLowerCase() === m[2].slice(0, 3).toLowerCase());
        return idx < 0 ? null : buildDate(+m[1], idx, +m[3]);
    }
    m = s.match(/^(\d{1,2})[./\-](\d{1,2})[./\-](\d{4}|\d{2})$/);
    return m ? buildDate(+m[1], +m[2] - 1, +m[3]) : null;
}

function countWords(text) {
    return String(text || '').replace(/<@!?\d+>|<@&\d+>|<#\d+>/g, ' ').split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
}

/** minutes from "75 min", "1h 15m", "1.5 hours", "60", or a range "8pm to 9:30pm" / "20:00-21:30" */
function parseTiming(v) {
    const s = String(v || '').trim();
    const r = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:to|-|–|—)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i);
    if (r && (r[3] || r[6] || r[2] || r[5])) {
        let aMer = r[3] ? r[3].toLowerCase() : null, bMer = r[6] ? r[6].toLowerCase() : null;
        if (!aMer && bMer) aMer = bMer;
        if (!bMer && aMer) bMer = aMer;
        const toMin = (h, mi, mer) => {
            h = +h; mi = +(mi || 0);
            if (h > 23 || mi > 59) return NaN;
            if (mer === 'pm' && h < 12) h += 12;
            if (mer === 'am' && h === 12) h = 0;
            return h * 60 + mi;
        };
        const start = toMin(r[1], r[2], aMer);
        let end = toMin(r[4], r[5], bMer);
        if (isNaN(start) || isNaN(end)) return null;
        if (end <= start) end += 24 * 60;
        return end - start;
    }
    const h = s.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i);
    const m = s.match(/(\d+)\s*(?:minutes?|mins?|m)\b/i);
    if (h || m) return Math.round((h ? parseFloat(h[1]) * 60 : 0) + (m ? parseInt(m[1], 10) : 0));
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return null;
}

const LABEL_RE = /^[ \t>]*(clan[\s_-]*date|description|attendance|timings?)\s*[:：=]\s*/gim;

function sections(text) {
    const marks = [];
    let m;
    LABEL_RE.lastIndex = 0;
    while ((m = LABEL_RE.exec(text)) !== null) {
        const raw = m[1].toLowerCase().replace(/[\s_-]/g, '');
        marks.push({ key: raw.startsWith('timing') ? 'timing' : raw, labelStart: m.index, valueStart: m.index + m[0].length });
    }
    const out = {};
    marks.forEach((mk, i) => {
        const end = i + 1 < marks.length ? marks[i + 1].labelStart : text.length;
        if (!(mk.key in out)) out[mk.key] = text.slice(mk.valueStart, end).trim();
    });
    return out;
}

/**
 * @returns {{errors:string[], code:string|null, clanId:string|null, date:object|null, key:string|null,
 *            wordCount:number, attendance:number|null, minutes:number|null}}
 */
function parseUpdate(text, opts = {}) {
    const minWords = opts.minWords ?? 100, minAttendance = opts.minAttendance ?? 6, minMinutes = opts.minMinutes ?? 60;
    const errors = [];
    const sec = sections(String(text || ''));
    const res = { errors, code: null, clanId: null, date: null, key: null, hasDescription: false, wordCount: 0, attendance: null, minutes: null };

    // clan-date
    if (!sec.clandate) errors.push('Missing `clan-date:` (e.g. CG-BC2-03Sep26)');
    else {
        const m = sec.clandate.match(/CG\s*-\s*([A-Za-z]{2}\d+)\s*-\s*(\d{1,2}\s*[A-Za-z]{3,9}\s*(?:\d{4}|\d{2}))/i);
        if (!m) errors.push('`clan-date` must look like CG-BC2-03Sep26 (BC1 Aura 7f, BC2 Belmont, BC3 Lumina, BC4 Adepti)');
        else {
            const code = m[1].toUpperCase();
            const date = parseDateToken(m[2].replace(/\s+/g, ''));
            if (!CLAN_CODES[code]) errors.push(`Unknown clan code ${code} (BC1 Aura 7f, BC2 Belmont, BC3 Lumina, BC4 Adepti)`);
            else { res.code = code; res.clanId = CLAN_CODES[code]; }
            if (!date) errors.push('Invalid date in `clan-date` (use e.g. 03Sep26)');
            else if (date.iso > istToday(opts.now)) errors.push('Date is in the future');
            else res.date = date;
            if (res.code && res.date) res.key = `CG-${res.code}-${res.date.label}`;
        }
    }

    // description
    if (!sec.description) errors.push('Missing `description:`');
    else {
        res.hasDescription = true;
        res.wordCount = countWords(sec.description);
        if (res.wordCount < minWords) errors.push(`Description needs at least ${minWords} words (yours: ${res.wordCount})`);
    }

    // attendance (count)
    if (!sec.attendance) errors.push('Missing `attendance:` (number of members who attended)');
    else {
        const n = sec.attendance.match(/\d+/);
        if (!n) errors.push('`attendance` must be a number');
        else { res.attendance = parseInt(n[0], 10); if (res.attendance < minAttendance) errors.push(`Attendance must be at least ${minAttendance} (yours: ${res.attendance})`); }
    }

    // timing
    if (!sec.timing) errors.push('Missing `timing:` (e.g. 1h 15m or 8pm to 9:30pm)');
    else {
        res.minutes = parseTiming(sec.timing);
        if (res.minutes === null) errors.push('Could not read `timing` (use e.g. 75 min, 1h 15m, or 8pm to 9:30pm)');
        else if (res.minutes < minMinutes) errors.push(`Gathering must be at least ${minMinutes} minutes (yours: ${res.minutes})`);
    }
    return res;
}

module.exports = { parseUpdate, parseDateToken, parseTiming, countWords, CLAN_CODES, codeForClan, istToday };
