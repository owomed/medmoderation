const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('vunmute')
        .setDescription('Bir kullanıcının ses kanallarındaki susturmasını kaldırır.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Susturması kaldırılacak kullanıcı.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'vunmute',
    aliases: ['vsesaç'],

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

        // Yetki kontrolü (hem rol hem de sunucu izni)
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(r => muteYetkiliRolleri.includes(r.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.MuteMembers)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.MuteMembers)) {
            return sendError('`Botun üyelerin ses susturmasını kaldırma yetkisi yok!`');
        }

        if (!targetMember) {
            return sendError('`Ses kanallarında susturulmasını kaldırmak için bir kullanıcı belirtmelisin!`');
        }

        if (!targetMember.voice?.channel) {
            return sendError('`Üye ses kanalında bulunmamaktadır!`');
        }

        if (!targetMember.voice.mute) {
            return sendError('`Etiketlenen kullanıcı zaten ses kanallarında susturulmamış!`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        try {
            await targetMember.voice.setMute(false, `Yetkili (${author.tag || author.id}) tarafından susturulması kaldırıldı.`);

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Susturma Kaldırıldı')
                .setDescription(`${targetMember} kullanıcısının ses kanallarındaki susturulması başarıyla kaldırıldı.`);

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
                    .setColor('#97ffff')
                    .setTitle('Ses Susturma Kaldırıldı')
                    .addFields(
                        { name: 'Kullanıcı', value: `${targetMember} (\`${targetMember.id}\`)`, inline: true },
                        { name: 'Yetkili', value: `${author} (\`${author.id}\`)`, inline: true }
                    )
                    .setTimestamp();
                await muteLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('vunmute işlemi sırasında bir hata oluştu:', error);
            return sendError('`Ses susturması kaldırılırken bir hata oluştu.`');
        }
    }
};
