# Clan Gathering Points — Add-on (no old file changed)

Points for clan gatherings, triggered by a post in `clan-gathering-updates` (CB) or `cg-test` (organizer, for testing).
**No voice tracking, no attendance record, no stats channel.** All current members of the clan get the points.

All files are new. No existing file was edited. The bot is started with `node startWithGathering.js`.

## Post format
```
clan-date: CG-BC2-03Sep26
description: <min 100 words>
attendance: <count, min 6>
timing: <min 60 min>
```
+ **screenshot (mandatory)**

| Code | Clan |
|---|---|
| BC1 | Aura 7f |
| BC2 | Belmont |
| BC3 | Lumina |
| BC4 | Adepti (Shadastria) |

Labels are case-insensitive; parentheses around the code are optional. Timing accepts `60 min`, `1h 15m`, `1.5 hours`, `75`, or a range like `8pm to 9:30pm`.

## Rules
| Rule | Detail |
|---|---|
| Who triggers | **CB** (`captain-bash`) of that clan in `clan-gathering-updates` (a CB can only post for their own clan). **Organizer role** in `cg-test` (any clan, for testing) |
| Points | **3 points to every current member of the clan** (everyone with the clan role), not only attendees. Bots excluded |
| Points description | the clan-date, e.g. `CG-BC2-03Sep26` |
| Mandatory | clan-date, description >= 100 words, attendance >= 6, timing >= 60 min, screenshot |
| Date | Taken from clan-date; not in the future |
| Frequency | **Once per clan per date**. A second post for the same clan + date (other CB or same) gets no points |
| Not awarded | Members not registered in the `members` table are listed as "not awarded" |

The bot replies "Point marked: 3 points given to each member of <CLAN> (CG-BC2-03Sep26)" with the member names, and adds a ✅ reaction. If something is missing it lists exactly what and shows the format. Editing a rejected post re-checks it (for messages the bot has seen since it last started).

## Commands (organizer / Manage Server for revoke)
- `/gathering history <clan> [count]` — recent awards (anyone)
- `/gathering revoke <clan> <date e.g. 03Sep26>` — removes the points and clears the record so it can be posted again (bot needs DELETE on `points`)

## Files (all new)
- `startWithGathering.js` — start the bot with the feature. `deployGatheringCommands.js` — deploy commands incl. `/gathering`
- `src/gathering/` — `index.js`, `config.js`, `parser.js`, `service.js`, `store.js`, `commands.js`
- `migrations/gathering_setup.sql`, `.env.gathering.example`
- `scripts/gatheringSelfCheck.js`, `tests/gathering*.test.js`

## Setup
1. Run `migrations/gathering_setup.sql` in Supabase (safe to re-run; upgrades an earlier version of the table)
2. Env: `GATHERING_UPDATES_CHANNEL_ID` (clan-gathering-updates). `cg-test` (1571862305942274129) is the default test channel. Optional `CAPTAIN_BASH_ROLE_ID`, `GATHERING_DRY_RUN`
3. Bot needs View, Send Messages, Add Reactions, Read History in `clan-gathering-updates` and `cg-test`
4. `node scripts/gatheringSelfCheck.js` — fix every ❌ (it also shows how many members each clan role has)
5. Start command: `node startWithGathering.js`

## Notes
- `cg-test` gives real points unless `GATHERING_DRY_RUN=true`. Use `/gathering revoke` to undo a test, or dry run first.
- Combined gatherings: each clan's CB posts their own clan's code. No advance announcement is required any more.
- The README/working.md in the repo still say 50 words / 10 points in places for the daily progress; the running code uses 5 points / 35 words (not changed).
- Leftovers from the earlier voice-tracking version can be deleted if you already pushed them: `src/gathering/tracker.js`, `src/gathering/schedules.js`, `tests/gatheringVoiceTracker.test.js`. They are no longer used.
