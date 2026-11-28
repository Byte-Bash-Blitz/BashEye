// src/gathering/service.js
// Clan gathering points. A CB (clan-gathering-updates) or the organizer role (cg-test) posts:
//   clan-date: CG-BC2-03Sep26 / description / attendance / timing + screenshot
// All CURRENT members of that clan get the points (not attendance based).
const oldConfig = require('../config/config');
const clanConfig = require('../config/clanConfig');
const database = require('../database/supabase');
const store = require('./store');
const cfg = require('./config');
const { parseUpdate } = require('./parser');

const TEMPLATE =
    '```\nclan-date: CG-BC2-03Sep26\ndescription: <min 100 words>\nattendance: <count, min 6>\ntiming: <min 60 min, e.g. 1h 15m>\n```' +
    '+ attach a screenshot.\nCodes: BC1 Aura 7f • BC2 Belmont • BC3 Lumina • BC4 Adepti';

class GatheringService {
    /** which gathering channel is this message in? 'updates' | 'test' | null */
    channelKind(message) {
        const ids = [message.channel.id, message.channel.parentId];
        if (cfg.updatesChannelId && ids.includes(cfg.updatesChannelId)) return 'updates';
        if (cfg.testChannelId && ids.includes(cfg.testChannelId)) return 'test';
        return null;
    }

    isTriggerChannel(message) { return this.channelKind(message) !== null; }

    isCB(member) {
        return member.roles.cache.some(r =>
            (cfg.cbRoleId && r.id === cfg.cbRoleId) || r.name.toLowerCase() === cfg.cbRoleName);
    }

        isOrganizer(member) {
        return member.roles.cache.has(oldConfig.discord.organizerRoleId) ||
            member.roles.cache.some(r => cfg.testRoleIds.includes(r.id) || cfg.testRoleNames.includes(r.name.toLowerCase()));
    }

    async handle(message, { isEdit = false } = {}) {
        try {
            const kind = this.channelKind(message);
            if (!kind) return;

            // Ignore normal chat: only react to messages that look like an update (a field label) or carry an image
            const looksLikeUpdate = /clan[\s_-]*date\s*[:=]|description\s*[:=]|attendance\s*[:=]|timing\s*[:=]/i.test(message.content || '') ||
                message.attachments.some(a => a.contentType && a.contentType.startsWith('image/'));
            if (!looksLikeUpdate) return;

            let member = message.member;
            if (!member && message.guild) member = await message.guild.members.fetch(message.author.id).catch(() => null);
            if (!member) return;

            // Who may trigger: organizer in cg-test, CB in clan-gathering-updates. Everyone else is ignored silently.
                        if (kind === 'test' ? !this.isOrganizer(member) : !this.isCB(member)) {
                // Tell people who tried to post a gathering update without the right role (normal chatter stays ignored)
                if (!isEdit && /clan[\s_-]*date\s*[:：=]/i.test(message.content || '')) {
                    await this.reply(message, kind === 'test'
                        ? '❌ **Role not match** — only the organizer or IT team role can post gathering updates in this channel. No points given.'
                        : '❌ **Role not match** — only the Captain Bash (captain-bash) of the clan can post gathering updates in this channel. No points given.');
                }
                return;
            }

            const errors = [];

            // 1. Screenshot (mandatory)
            const hasImage = message.attachments.some(a => a.contentType && a.contentType.startsWith('image/'));
            if (!hasImage) errors.push('Screenshot is mandatory — attach an image');

            // 2. Fields
            const parsed = parseUpdate(message.content || '', cfg);
            errors.push(...parsed.errors);

            // 3. A CB can only post for their own clan
            const clan = parsed.clanId ? clanConfig.getClanById(parsed.clanId) : null;
            if (clan && kind === 'updates' && !member.roles.cache.has(clan.roleId)) {
                errors.push(`You are not in ${clan.name}. A CB can only post for their own clan`);
            }

            // 4. All current clan members (not attendance based)
            let clanMembers = [];
            if (clan) {
                const all = await message.guild.members.fetch();
                clanMembers = [...all.values()].filter(m => !m.user.bot && m.roles.cache.has(clan.roleId));
                if (clanMembers.length === 0) errors.push(`No members found with the ${clan.name} role`);
            }

            if (errors.length) {
                return this.reply(message,
                    `❌ **Gathering update not accepted** — no points given.\n${errors.map(e => `• ${e}`).join('\n')}\n📝 Description words counted: ${parsed.wordCount} (min ${cfg.minWords})\n\nFormat:\n${TEMPLATE}`);
            }

            // Dry run: show what would happen, change nothing
            if (cfg.dryRun) {
                return this.replyChunks(message,
                    `🧪 **DRY RUN — all checks passed.** Nothing saved, no points given.\n` +
                                        `Would give ${cfg.pointsEach} points (${parsed.key}) to all ${clanMembers.length} ${clan.name} members:`,
                    clanMembers.map(m => m.displayName));
            }

            // 5. One award per clan per date (atomic claim)
            const claim = await store.claim({
                clan_id: clan.id,
                clan_name: clan.name,
                clan_code: parsed.code,
                gathering_date: parsed.date.iso,
                description_key: parsed.key,
                attendance_count: parsed.attendance,
                duration_min: parsed.minutes,
                posted_by_id: message.author.id,
                posted_by_name: member.displayName,
                message_id: message.id,
                channel_id: message.channel.id,
                points_each: cfg.pointsEach,
                status: 'processing'
            });
            if (!claim.ok) {
                if (isEdit) return; // edited post for a clan/date already marked: stay silent
                const by = claim.existing?.posted_by_name || 'someone';
                return this.reply(message,
                    `⚠️ ${clan.name} already has points marked for **${parsed.date.label}** (${parsed.key}, updated by ${by}). No points awarded again.`);
            }

            // 6. Award to every current clan member (skip anyone who already has this exact description, any organiser)
            const had = await store.memberIdsWithDescription(parsed.key);
            const awarded = [], skipped = [], already = [];
            for (const m of clanMembers) {
                const memberId = await database.getMemberByDiscordUsername(m.user.username);
                if (!memberId) { skipped.push({ name: m.displayName, reason: 'not registered' }); continue; }
                if (had.has(String(memberId))) { already.push(m.displayName); continue; }
                const ok = await database.awardPoints(memberId, cfg.pointsEach, parsed.key);
                if (ok) awarded.push(m.displayName);
                else skipped.push({ name: m.displayName, reason: 'error' });
            }

            if (awarded.length === 0 && already.length === 0) {
                await store.release(claim.row.id); // let them retry
                return this.reply(message, '❌ No points could be awarded (members not registered or DB error). Nothing was recorded — fix and post again.');
            }

            await store.finalize(claim.row.id, { status: 'completed', awarded, skipped, already });
            try { await message.react('✅'); } catch (_) {}

            if (awarded.length) {
                await this.replyChunks(message,
                    `✅ **Point marked:** ${cfg.pointsEach} points given to each member of ${clan.name} (${parsed.key})`, awarded);
            } else {
                await this.reply(message, `ℹ️ Everyone in ${clan.name} already had points for ${parsed.key}. No new points given.`);
            }
            if (already.length && awarded.length) await this.reply(message, `ℹ️ Already had points for ${parsed.key}: ${already.join(', ')}`);
            if (skipped.length) {
                await this.reply(message, `⚠️ Not awarded: ${skipped.map(s => `${s.name} (${s.reason})`).join(', ')}`);
            }
        } catch (err) {
            console.error('❌ Gathering handler error:', err);
            await this.reply(message, '❌ Something went wrong processing this update. Nothing was lost — try again or ping an admin.' + this.debugHint(message, err));
        }
    }

    /** In the cg-test channel only: show the real error so problems can be fixed fast. */
    debugHint(message, err) {
        if (this.channelKind(message) !== 'test') return '';
        return `\nDebug (cg-test only): ${String((err && (err.message || err.code)) || err).slice(0, 300)}`;
    }

    /** header + one bullet per name, split into several messages when long */
    async replyChunks(message, header, names) {
        const chunks = [];
        let cur = header;
        for (const n of names) {
            const line = `\n• ${n}`;
            if ((cur + line).length > 1900) { chunks.push(cur); cur = `(continued)${line}`; }
            else cur += line;
        }
        chunks.push(cur);
        for (const c of chunks) await this.reply(message, c);
    }

    async reply(message, text) {
        try { await message.reply(text.length > 2000 ? text.slice(0, 1997) + '...' : text); }
        catch (e) { console.error('Gathering reply failed:', e.message); }
    }
}

module.exports = new GatheringService();
