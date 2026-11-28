// src/gathering/config.js — settings for clan gathering points (env only; old config untouched)
module.exports = {
    updatesChannelId: process.env.GATHERING_UPDATES_CHANNEL_ID || '1412452796158181426',                     // clan-gathering-updates (CB posts here)
    testChannelId: process.env.GATHERING_TEST_CHANNEL_ID || '1571862305942274129',        // cg-test (organizer role posts here)
    cbRoleId: process.env.CAPTAIN_BASH_ROLE_ID || '',                                     // falls back to role name below
    cbRoleName: 'captain-bash',
    testRoleIds: (process.env.GATHERING_TEST_ROLE_IDS || '').split(',').map(s => s.trim()).filter(Boolean),
    testRoleNames: (process.env.GATHERING_TEST_ROLE_NAMES || 'it team').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
    dryRun: String(process.env.GATHERING_DRY_RUN || '').toLowerCase() === 'true',         // validate only: no claim, no points
    pointsEach: 3,       // every current member of the clan gets this
    minWords: 100,       // description
    minAttendance: 6,    // attendance count written by the CB
    minMinutes: 60       // timing
};
