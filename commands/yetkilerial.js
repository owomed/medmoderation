const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const idler = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('yetkileri-al')
        .setDescription('Etiketlenen kişiden yetkili rollerini alır. (Sadece bot sahibi)')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Yetkileri alınacak kişi.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'yetkileri-al',
    aliases: ['yetkilerial', 'aletykileri'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild || !author) return;

        const sendError = async (content, msTime = 3000) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload).catch(() => {})
                    : interactionOrMessage.reply(payload).catch(() => {});
            }
            const msg = await interactionOrMessage.reply(content).catch(() => null);
            if (msg) setTimeout(() => msg.delete().catch(() => {}), msTime);
            return msg;
        };

        // Bot sahibi kontrolü
        if (author.id !== ayar.sahip) {
            return sendError('`Bu komutu sadece bot sahibi kullanabilir!`');
        }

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

        if (!targetMember) {
            return sendError('`Lütfen yetkilerini almak istediğiniz kişiyi etiketleyin.`');
        }

        const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);
        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return sendError('`Botun rolleri yönetme yetkisi yok!`');
        }

        const rawYetkiliRolleri = idler.yetkililerinhepsi;
        const yetkiliRolleri = Array.isArray(rawYetkiliRolleri) ? rawYetkiliRolleri : [];

        const alinanRoller = targetMember.roles.cache.filter(role =>
            yetkiliRolleri.includes(role.id) &&
            role.id !== guild.id &&
            !role.managed &&
            role.position < botMember.roles.highest.position
        );

        if (alinanRoller.size === 0) {
            return sendError('`Bu kişide alınabilecek yetkili rol bulunamadı.`');
        }

        try {
            await targetMember.roles.remove(alinanRoller, `Yetkileri alındı - Sahip: ${author.tag || author.id}`);

            const successEmbed = new EmbedBuilder()
                .setColor('#FF0000')
                .setTitle('Yetkiler Alındı')
                .setDescription(`${targetMember} kullanıcısından yetkili rolleri başarıyla alındı.`)
                .addFields(
                    { name: 'İşlem Yapan', value: `${author}`, inline: true },
                    { name: 'Alınan Roller', value: alinanRoller.map(role => role.name).join(', ') || 'Yok', inline: true }
                )
                .setTimestamp();

            await interactionOrMessage.reply({ embeds: [successEmbed] });
        } catch (error) {
            console.error('Yetki alırken bir hata oluştu:', error);
            return sendError('`Rolleri alırken bir hata oluştu.`');
        }
    }
};
