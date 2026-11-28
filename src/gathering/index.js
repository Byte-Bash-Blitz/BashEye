// src/gathering/index.js — plugs clan gathering points into the existing bot WITHOUT editing any old file.
// Used by startWithGathering.js / deployGatheringCommands.js
const gatheringService = require('./service');
const commands = require('./commands');

/** Adds /gathering to the existing slash command registry (runtime only, old file untouched). */
function register(slashCommands) {
    slashCommands.commands.set('gathering', commands);
}

/** Attaches listeners to the existing discord.js client (call before the bot logs in). */
function attach(client) {
    client.on('messageCreate', async (message) => {
        try {
            if (message.author.bot || !gatheringService.isTriggerChannel(message)) return;
            await gatheringService.handle(message);
        } catch (e) { console.error('❌ gathering messageCreate:', e); }
    });

    // Edited update (fixing a rejected post). Works for messages the bot has seen since it started.
    client.on('messageUpdate', async (oldMessage, newMessage) => {
        try {
            if (newMessage.partial) newMessage = await newMessage.fetch();
            if (!newMessage.author || newMessage.author.bot) return;
            if (!newMessage.editedTimestamp) return; // embed refresh, not a real edit
            if (!gatheringService.isTriggerChannel(newMessage)) return;
            await gatheringService.handle(newMessage, { isEdit: true });
        } catch (e) { console.error('❌ gathering messageUpdate:', e); }
    });
}

module.exports = { register, attach };
