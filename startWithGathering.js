// startWithGathering.js — start the bot WITH clan gathering points.
// Same as `node src/index.js`, plus the gathering feature. No existing file is modified.
require('dotenv').config();
const discordClient = require('./src/bot/client');           // existing singleton (also used by src/index.js)
const slashCommands = require('./src/handlers/slashCommands');
const gathering = require('./src/gathering');

gathering.register(slashCommands);
gathering.attach(discordClient.client);

require('./src/index');                                       // original startup
