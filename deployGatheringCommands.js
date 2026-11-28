// deployGatheringCommands.js — like deployCommands.js but also includes /gathering.
// (Use this instead of deployCommands.js, otherwise /gathering gets removed from the server.)
require('dotenv').config();
const slashCommands = require('./src/handlers/slashCommands');
require('./src/gathering').register(slashCommands);
const { deployCommands } = require('./src/commands/deploy');

deployCommands().then(() => { console.log('✅ Commands deployed (including /gathering)'); process.exit(0); })
    .catch((e) => { console.error('❌ Failed to deploy commands:', e); process.exit(1); });
