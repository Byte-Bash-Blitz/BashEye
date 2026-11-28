# HANDOFF PROMPT — BashEye Clan Gathering Points
(Paste this whole text into a new chat together with the latest BashEye zip.)

---

## WORKING RULES (repeat these rules in every new prompt you write)
1. **Never modify existing/old files.** Only create NEW files. Old files must stay byte-identical to the owner's original zip (`BashEye-main`). New code plugs in from outside (see `startWithGathering.js`, `src/gathering/index.js`). Verify with `diff -rq` against the original zip before delivering.
2. **The project is already deployed from git.** Deliver an **update-only zip** (just the new/changed-by-me files at repo-root paths, no wrapper folder) so the owner can drop it into the repo and commit; also keep a full zip when asked. Start command on the host is `node startWithGathering.js`.
3. **Before the token/context limit hits, STOP and deliver both:** the updated full project zip (without node_modules) and a new prompt text like this one, listing updates already done and updates remaining, containing these same rules.
4. Style: terse, plain conversational language, direct task execution. Do the work, don't over-explain. One question at most per reply.

---

## Project
BashEye = Discord bot for the Byte-Bash-Blitz server (Node 20+, discord.js v14, Supabase, express). Entry: `src/index.js`; singleton client in `src/bot/client.js` (`require('./src/bot/client').client`). 4 clans: AURA 7F, BELMONT, LUMINA, SHADASTRIA (`src/config/clanConfig.js`). Existing features (do not touch): daily progress points (5 pts, min 35 words, after 11:00 AM IST), streaks, meeting scheduler with General-voice attendance, clan DM reminders.

## Feature: clan gathering points (current design — supersedes earlier voice-tracking ideas)
- **No voice tracking, no attendance record, no gathering-stats channel.**
- Post format (in `clan-gathering-updates` by a CB, or in `cg-test` (ID 1571862305942274129) by the organizer role for testing):
  ```
  clan-date: CG-BC2-03Sep26
  description: <min 100 words>
  attendance: <count, min 6>
  timing: <min 60 min>
  ```
  + screenshot (mandatory). Codes: BC1 Aura 7f, BC2 Belmont, BC3 Lumina, BC4 Adepti (Shadastria).
- **3 points to ALL current members of the clan** (everyone with the clan role, not only attendees). Points description = the clan-date (`CG-BC2-03Sep26`).
- Once per clan per date (DB UNIQUE clan+date); a second post for that date gets no points. A CB can only post for their own clan; organizer in cg-test can post for any clan.
- Reply: "Point marked: 3 points given to each member of <CLAN> (CG-BC2-03Sep26)" + member names (chunked); not-registered members listed as not awarded.

## ALREADY DONE — in `BashEye-update.zip` / `BashEye.zip` (all NEW files, old files untouched, verified by diff)
- `startWithGathering.js` (registers `/gathering` into the old slash registry at runtime, attaches listeners to the old client, then `require('./src/index')`), `deployGatheringCommands.js`
- `src/gathering/`: `index.js` (plug-in), `config.js`, `parser.js` (CG format, timing formats, date tokens), `service.js` (trigger, checks, award to all clan members), `store.js`, `commands.js` (`/gathering history`, `/gathering revoke`)
- Edited posts re-checked (only messages the bot has seen since start)
- `migrations/gathering_setup.sql` (one table `clan_gatherings`, upgrades an older version), `.env.gathering.example`, `scripts/gatheringSelfCheck.js` (not yet run with real credentials), `GATHERING_UPDATES.md`
- Tests (stubbed, pass): `tests/gatheringParser|Service|Commands|Plugin.test.js`
- Dry run `GATHERING_DRY_RUN=true`
- Removed (earlier voice version, now unused; owner may `git rm` them): `src/gathering/tracker.js`, `src/gathering/schedules.js`, `tests/gatheringVoiceTracker.test.js`
- Old docs (README/working.md) deliberately NOT edited.
- **Not tested against real Discord/Supabase.**

## REMAINING UPDATES (new files only; confirm before starting)
1. Fix anything the owner's real run of `node scripts/gatheringSelfCheck.js` reports.
2. Once testing in cg-test is done: decide if organizers may also trigger in `clan-gathering-updates`, and whether the test channel should be removed.
3. **ASK** — optional API endpoint `/gatherings/:clan` as a NEW route file.

## First steps in the new chat
1. Unzip, read `GATHERING_UPDATES.md` and `src/gathering/`.
2. Ask which remaining update to start (or take the next one in order).
3. Build in NEW files only, test, `diff -rq` against the original, re-zip (update-only zip + full zip). Keep the working rules above.
