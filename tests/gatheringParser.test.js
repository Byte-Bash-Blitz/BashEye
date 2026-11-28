const assert = require('assert');
const { parseUpdate, parseDateToken, parseTiming, codeForClan } = require('../src/gathering/parser');

const words = 'The clan discussed new projects and planned the next tasks while members shared ideas about coding contests and learning goals so everyone stayed motivated and informed about upcoming events and deadlines for the whole month together with mentors.';
const body = `${words} ${words} ${words}`;
const now = new Date('2026-09-10T10:00:00Z');
const post = (extra = {}) => {
    const f = { cd: '(CG-BC2-03Sep26)', desc: body, att: '8', tim: '1h 15m', ...extra };
    return `clan-date:${f.cd}\ndescription:${f.desc}\nattendance : ${f.att}\ntiming: ${f.tim}`;
};

// good post (the owner's format)
let r = parseUpdate(post(), { now });
assert.deepStrictEqual(r.errors, []);
assert.strictEqual(r.code, 'BC2'); assert.strictEqual(r.clanId, 'belmont');
assert.strictEqual(r.key, 'CG-BC2-03Sep26'); assert.strictEqual(r.date.iso, '2026-09-03');
assert.strictEqual(r.attendance, 8); assert.strictEqual(r.minutes, 75);

// codes
assert.strictEqual(parseUpdate(post({ cd: 'CG-BC1-03Sep26' }), { now }).clanId, 'aura7f');
assert.strictEqual(parseUpdate(post({ cd: 'CG-BC3-03Sep26' }), { now }).clanId, 'lumina');
assert.strictEqual(parseUpdate(post({ cd: 'CG-BC4-03Sep26' }), { now }).clanId, 'shadastria');
assert.strictEqual(codeForClan('lumina'), 'BC3');
assert(parseUpdate(post({ cd: 'CG-BC9-03Sep26' }), { now }).errors.some(e => /Unknown clan code/.test(e)));
assert(parseUpdate(post({ cd: 'hello' }), { now }).errors.some(e => /must look like/.test(e)));

// rules
assert(parseUpdate(post({ desc: 'too short' }), { now }).errors.some(e => /at least 100 words/.test(e)));
assert(parseUpdate(post({ att: '5' }), { now }).errors.some(e => /at least 6/.test(e)));
assert.deepStrictEqual(parseUpdate(post({ att: '6' }), { now }).errors, []);
assert(parseUpdate(post({ att: 'many' }), { now }).errors.some(e => /must be a number/.test(e)));
assert(parseUpdate(post({ tim: '45 min' }), { now }).errors.some(e => /at least 60/.test(e)));
assert.deepStrictEqual(parseUpdate(post({ tim: '60 min' }), { now }).errors, []);
assert(parseUpdate(post({ cd: 'CG-BC2-20Sep26' }), { now }).errors.some(e => /future/.test(e)));
assert(parseUpdate(post({ cd: 'CG-BC2-31Feb26' }), { now }).errors.some(e => /Invalid date/.test(e)));
const empty = parseUpdate('hello', { now }); assert.strictEqual(empty.errors.length, 4);

// multi-line description, any label order spacing/case
r = parseUpdate(`Clan-Date: CG-BC2-03Sep26\nDescription:\n${words}\n${words}\n${words}\nAttendance: 7\nTiming: 8pm to 9:30pm`, { now });
assert.deepStrictEqual(r.errors, []); assert.strictEqual(r.minutes, 90);

// timing formats
assert.strictEqual(parseTiming('75 min'), 75); assert.strictEqual(parseTiming('1.5 hours'), 90);
assert.strictEqual(parseTiming('1h 30m'), 90); assert.strictEqual(parseTiming('60'), 60);
assert.strictEqual(parseTiming('20:00-21:00'), 60); assert.strictEqual(parseTiming('11pm to 12am'), 60);
assert.strictEqual(parseTiming('soon'), null);
// owner's usual style: 8.00PM TO 9.00PM
assert.strictEqual(parseTiming('8.00PM TO 9.00PM'), 60); assert.strictEqual(parseTiming('8.00 PM to 9.00 PM'), 60);
assert.strictEqual(parseTiming('7.30PM TO 9.00PM'), 90); assert.strictEqual(parseTiming('8.00PM TO 8.45PM'), 45);
assert.deepStrictEqual(parseUpdate(post({ tim: '8.00PM TO 9.00PM' }), { now }).errors, []);

// date tokens (used by /gathering revoke)
assert.strictEqual(parseDateToken('03Sep26').label, '03Sep26'); assert.strictEqual(parseDateToken('3.9.2026').iso, '2026-09-03');
assert.strictEqual(parseDateToken('03September2026').label, '03Sep26'); assert.strictEqual(parseDateToken('99.99.99'), null);
console.log('✅ gatheringParser tests passed');
