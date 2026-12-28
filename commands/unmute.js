const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('unmute')
        .setDescription('Bir kullanıcının metin kanallarındaki susturmasını kaldırır.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Susturması kaldırılacak kullanıcı.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'unmute',
    aliases: ['susturma-kaldır', 'susturmakaldır'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild) return;

        let targetMember;
        if (isSlash) {
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            targetMember = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
        } else {
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            targetMember = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
        }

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

        const rawMuteRoles = id.Mute?.muteyetkiliid;
        const muteYetkiliRolleri = Array.isArray(rawMuteRoles)
            ? rawMuteRoles
            : (rawMuteRoles ? [rawMuteRoles] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);

        // Yetki kontrolü
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(r => muteYetkiliRolleri.includes(r.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return sendError('`Botun rolleri yönetme yetkisi yok!`');
        }

        if (!targetMember) {
            return sendError('`Metin kanallarından susturmayı kaldırmak için bir üye belirtmelisin!`');
        }

        const muteRoleId = id.Mute?.muterolid;
        if (!muteRoleId) {
            return sendError('`Mute rol ID ayarı bulunamadı.`');
        }

        if (!targetMember.roles.cache.has(muteRoleId)) {
            return sendError('`Etiketlenen üyenin metin kanallarında susturulması bulunmamaktadır!`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!targetMember.manageable) {
            return sendError('`Bu kullanıcıya rol hiyerarşisi nedeniyle işlem yapamıyorum!`');
        }

        try {
            await targetMember.roles.remove(muteRoleId, `Susturma yetkili (${author.tag || author.id}) tarafından kaldırıldı.`);

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Susturma Kaldırıldı')
                .setDescription(`${targetMember} kullanıcısının metin kanallarındaki susturulması başarıyla kaldırıldı.`);

            if (isSlash) {
                await interactionOrMessage.reply({ embeds: [successEmbed] });
            } else {
                const msg = await interactionOrMessage.reply({ embeds: [successEmbed] });
                setTimeout(() => msg.delete().catch(() => {}), 9000);
                await interactionOrMessage.react('✅').catch(() => {});
            }

            const logChannelId = id.Mute?.mutelogkanalid;
            const muteLogChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (muteLogChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#f4a460')
                    .setTitle('Susturma Kaldırıldı')
                    .addFields(
                        { name: 'Kullanıcı', value: `${targetMember} (\`${targetMember.id}\`)`, inline: true },
                        { name: 'Yetkili', value: `${author} (\`${author.id}\`)`, inline: true }
                    )
                    .setTimestamp();
                await muteLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Unmute işlemi sırasında bir hata oluştu:', error);
            return sendError('`Susturma kaldırılırken bir hata oluştu.`');
        }
    }
};
