const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('slowmode')
        .setDescription('Kanalın yavaş mod süresini ayarlar.')
        .addIntegerOption(option =>
            option.setName('süre')
                .setDescription('Yavaş mod süresi (saniye). 0 = kapatır.')
                .setRequired(true)
                .setMinValue(0)
                .setMaxValue(21600)),

    name: 'slowmode',
    aliases: ['yavaşmod'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const channel = interactionOrMessage.channel;
        if (!guild || !channel) return;

        let duration;
        if (isSlash) {
            duration = interactionOrMessage.options.getInteger('süre', true);
        } else {
            duration = parseInt(args[0], 10);
        }

        const sendErrorEmbed = async (title, description) => {
            const embed = new EmbedBuilder()
                .setColor('#FF0000')
                .setTitle(title)
                .setDescription(description);

            if (isSlash) {
                const payload = { embeds: [embed], flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply({ embeds: [embed] });
            setTimeout(() => msg.delete().catch(() => {}), 4000);
            return msg;
        };

        const rawModRole = id.Roles?.modYetkilisi;
        const modRoles = Array.isArray(rawModRole)
            ? rawModRole
            : (rawModRole ? [rawModRole] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(interactionOrMessage.client.user.id).catch(() => null);

        // Yetki kontrolü (hem rol hem de sunucu izni)
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(role => modRoles.includes(role.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.Administrator)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendErrorEmbed('Yetkisiz Kullanım', '`Bu komutu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissionsIn(channel).has(PermissionsBitField.Flags.ManageChannels)) {
            return sendErrorEmbed('Yetki Eksik', '`Bu kanalın yavaş modunu değiştirmek için Kanalları Yönet yetkim yok!`');
        }

        if (typeof channel.setRateLimitPerUser !== 'function') {
            return sendErrorEmbed('Desteklenmeyen Kanal', '`Bu kanal türünde yavaş mod desteklenmiyor.`');
        }

        if (Number.isNaN(duration) || duration < 0 || duration > 21600) {
            return sendErrorEmbed('Hatalı Giriş', 'Lütfen 0 ile 21600 arasında geçerli bir süre girin.');
        }

        try {
            await channel.setRateLimitPerUser(duration, 'Yavaş mod ayarlandı');

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Yavaş Mod Ayarlandı')
                .setDescription(
                    duration === 0
                        ? 'Kanalın yavaş modu **kapatıldı**.'
                        : `Kanalın yavaş mod süresi **${duration}** saniye olarak ayarlandı.`
                );

            await interactionOrMessage.reply({ embeds: [successEmbed] });

            if (!isSlash) {
                await interactionOrMessage.react('⏲️').catch(() => {});
            }
        } catch (error) {
            console.error('Yavaş mod ayarlanırken bir hata oluştu:', error);
            const errorMessage = 'Yavaş mod ayarlanırken bir hata oluştu.';
            if (isSlash) {
                const payload = { content: errorMessage, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(errorMessage);
            setTimeout(() => msg.delete().catch(() => {}), 4000);
            return msg;
        }
    },
};
