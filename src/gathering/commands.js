// src/gathering/commands.js — /gathering history | revoke
const { SlashCommandBuilder, EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const config = require('../config/config');
const clanConfig = require('../config/clanConfig');
const store = require('./store');
const { parseDateToken, codeForClan } = require('./parser');

const clanChoices = Object.values(clanConfig.CLANS).map(c => ({ name: c.name, value: c.id }));

const data = new SlashCommandBuilder()
    .setName('gathering')
    .setDescription('Clan gathering records')
    .addSubcommand(sc => sc.setName('history')
        .setDescription('Recent gatherings of a clan')
        .addStringOption(o => o.setName('clan').setDescription('Clan').setRequired(true).addChoices(...clanChoices))
        .addIntegerOption(o => o.setName('count').setDescription('How many (default 5, max 15)').setMinValue(1).setMaxValue(15)))
    .addSubcommand(sc => sc.setName('revoke')
        .setDescription('🔧 [Organizer] Undo points for a gathering so it can be posted again')
        .addStringOption(o => o.setName('clan').setDescription('Clan').setRequired(true).addChoices(...clanChoices))
        .addStringOption(o => o.setName('date').setDescription('Gathering date, e.g. 03Sep26').setRequired(true)));

function isOrganizer(interaction) {
    return interaction.member.roles.cache.has(config.discord.organizerRoleId) ||
        interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
}

async function execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const sub = interaction.options.getSubcommand();
    const clan = clanConfig.getClanById(interaction.options.getString('clan'));
    const code = codeForClan(clan.id);

    if (sub === 'history') {
        const rows = await store.listByClan(clan.id, interaction.options.getInteger('count') || 5);
        if (!rows.length) return interaction.editReply(`No gatherings recorded for ${clan.name} yet.`);
        const lines = rows.map(r => {
            const mins = r.duration_min || 0;
            return `**${r.description_key || r.gathering_date}** • ${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''} • attendance ${r.attendance_count}\n` +
                `🎁 ${(r.awarded || []).length} members got points • by ${r.posted_by_name}`;
        });
        return interaction.editReply({ embeds: [new EmbedBuilder().setColor('#5865F2')
            .setTitle(`📊 ${clan.name} (${code}) — recent gatherings`).setDescription(lines.join('\n\n').slice(0, 4000))] });
    }

    // revoke
    if (!isOrganizer(interaction)) return interaction.editReply('🚫 Access Denied.');
    const date = parseDateToken(interaction.options.getString('date'));
    if (!date) return interaction.editReply('❌ Invalid date. Use e.g. 03Sep26');

    const res = await store.revoke(clan.id, date.iso, `CG-${code}-${date.label}`, config.points.organiserIdBot);
    if (!res.found) return interaction.editReply(`Nothing recorded for ${clan.name} on ${date.label}.`);
    return interaction.editReply(`✅ Revoked CG-${code}-${date.label}. ${res.pointsRemoved} points entries removed. It can be posted again.`);
}

module.exports = { data, execute, isOrganizer };
