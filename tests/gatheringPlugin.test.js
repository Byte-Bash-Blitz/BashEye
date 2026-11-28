// The plug-in must add /gathering and listeners without touching the old bot code.
const assert = require('assert');
const { EventEmitter } = require('events');
const slashCommands = require('../src/handlers/slashCommands');
const before = slashCommands.getCommandData().map(c => c.name);
assert(!before.includes('gathering'));

const gathering = require('../src/gathering');
gathering.register(slashCommands);
const after = slashCommands.getCommandData().map(c => c.name);
assert(after.includes('gathering'));
before.forEach(n => assert(after.includes(n), `old command ${n} must stay`));
assert.strictEqual(after.length, before.length + 1);

const client = new EventEmitter(); client.guilds = { cache: new Map() };
gathering.attach(client);
assert.strictEqual(client.listenerCount('messageCreate'), 1);
assert.strictEqual(client.listenerCount('messageUpdate'), 1);
// bot / unrelated-channel messages are ignored (updates channel not configured here)
client.emit('messageCreate', { author: { bot: true }, channel: { id: '1' } });
client.emit('messageCreate', { author: { bot: false }, channel: { id: '1' } }); // other channel: ignored
console.log('✅ gatheringPlugin tests passed');
setTimeout(() => process.exit(0), 50);
