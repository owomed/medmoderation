const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('unban')
        .setDescription('Bir kullanıcının sunucudaki yasağını kaldırır.')
        .addStringOption(option =>
            option.setName('kullanıcıid')
                .setDescription('Yasağı kaldırılacak kullanıcının ID\'si.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'unban',
    aliases: [],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild) return;

        const rawTarget = isSlash
            ? interactionOrMessage.options.getString('kullanıcıid', true)
            : args[0];
        const targetId = rawTarget?.replace(/[<@!>]/g, '').trim();

        const sendError = async (content, msTime = 3000) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(content);
            setTimeout(() => msg.delete().catch(() => {}), msTime);
            return msg;
        };

        const rawBanRoles = id.Ban?.banyetkiliid;
        const banYetkiliRolleri = Array.isArray(rawBanRoles)
            ? rawBanRoles
            : (rawBanRoles ? [rawBanRoles] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);

        // Yetki kontrolü (hem rol hem de sunucu izni)
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(r => banYetkiliRolleri.includes(r.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.BanMembers)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komutu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.BanMembers)) {
            return sendError('`Botun üyelerin yasağını kaldırma yetkisi yok!`');
        }

        if (!targetId || !/^\d{17,20}$/.test(targetId)) {
            return sendError('`Geçerli bir kullanıcı ID\'si belirtmelisin!`');
        }

        try {
            const banEntry = await guild.bans.fetch(targetId).catch(() => null);
            if (!banEntry) {
                return sendError('`Bu ID\'ye sahip bir kullanıcı banlanmamış!`');
            }

            const bannedUser = banEntry.user;
            const authorTag = author.tag || author.username || author.id;
            const bannedTag = bannedUser.tag || bannedUser.username || bannedUser.id;

            await guild.bans.remove(targetId, `Ban yetkili: ${authorTag}`);

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Yasak Kaldırıldı')
                .setDescription(`\`${bannedTag}\` kullanıcısının sunucu yasağı başarıyla kaldırıldı.`);

            if (isSlash) {
                await interactionOrMessage.reply({ embeds: [successEmbed] });
            } else {
                const msg = await interactionOrMessage.reply({ embeds: [successEmbed] });
                setTimeout(() => msg.delete().catch(() => {}), 7000);
                await interactionOrMessage.react('✅').catch(() => {});
            }

            // Log kanalına gönderim
            const logChannelId = id.Ban?.banlogkanalid;
            const banLogChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (banLogChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#f4a460')
                    .setTitle('Yasak Kaldırıldı')
                    .setDescription(
                        `**Kullanıcı:** \`${bannedTag}\` (\`${bannedUser.id}\`)\n` +
                        `**Yetkili:** ${author} (\`${author.id}\`)`
                    )
                    .setTimestamp();
                await banLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Unban komutu hatası:', error);
            return sendError('`Yasak kaldırılırken bir hata oluştu.`');
        }
    }
};
