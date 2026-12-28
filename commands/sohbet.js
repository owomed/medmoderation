const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, ChannelType, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('lock')
        .setDescription('Kanalın mesaj gönderme iznini kilitler veya açar.')
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Kilitlenecek veya kilidi açılacak kanal.')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false)),

    // Prefix komut bilgisi
    name: 'lock',
    aliases: ['kilit', 'kilitle'],
    description: 'Komutun kullanıldığı kanalı kilitler veya kilidi açar.',

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        let targetChannel = interactionOrMessage.channel;
        if (isSlash) {
            targetChannel = interactionOrMessage.options.getChannel('kanal') || interactionOrMessage.channel;
        } else if (interactionOrMessage.mentions.channels.first()) {
            targetChannel = interactionOrMessage.mentions.channels.first();
        } else if (args[0]) {
            const rawChannelId = args[0].replace(/[<#>]/g, '');
            if (/^\d{17,20}$/.test(rawChannelId)) {
                targetChannel = guild.channels.cache.get(rawChannelId)
                    || await guild.channels.fetch(rawChannelId).catch(() => null)
                    || interactionOrMessage.channel;
            }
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

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(interactionOrMessage.client.user.id).catch(() => null);

        // Yetki kontrolü (MANAGE_CHANNELS izni veya bot sahibi)
        const isAuthorized =
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.ManageChannels)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendErrorEmbed('Yetkisiz Kullanım', '`Bu komutu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!targetChannel?.permissionOverwrites?.edit) {
            return sendErrorEmbed('Desteklenmeyen Kanal', '`Bu kanalın izinleri düzenlenemiyor.`');
        }

        if (!botMember?.permissionsIn(targetChannel).has(PermissionsBitField.Flags.ManageChannels)) {
            return sendErrorEmbed('Yetki Eksik', '`Bu kanalın kilidini açmak/kapatmak için Kanalları Yönet yetkim yok!`');
        }

        const everyoneRole = guild.roles.everyone;

        try {
            const currentPerms = targetChannel.permissionsFor(everyoneRole)?.has(PermissionsBitField.Flags.SendMessages) ?? true;
            const newPerms = !currentPerms;

            await targetChannel.permissionOverwrites.edit(everyoneRole, {
                SendMessages: newPerms
            });

            const action = newPerms ? 'açıldı' : 'kilitlendi';
            const actionEmoji = newPerms ? '🔓' : '🔒';
            const embedColor = newPerms ? '#00FF00' : '#FF0000';
            const embedTitle = newPerms ? 'Kanal Kilidi Açıldı' : 'Kanal Kilitlendi';

            const embed = new EmbedBuilder()
                .setColor(embedColor)
                .setTitle(embedTitle)
                .setDescription(`${targetChannel} kanalı başarıyla ${action}.`);

            await interactionOrMessage.reply({ embeds: [embed] });

            if (!isSlash) {
                await interactionOrMessage.react(actionEmoji).catch(() => {});
            }

            // Log kanalına mesaj gönderme
            const logChannelId = id.LogChannels?.modlogkanali;
            const logChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (logChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor(embedColor)
                    .setTitle('Kanal Kilit Durumu Değişti')
                    .addFields(
                        { name: 'Kanal', value: `${targetChannel}`, inline: true },
                        { name: 'Durum', value: newPerms ? 'Açıldı' : 'Kilitlendi', inline: true },
                        { name: 'Yetkili', value: `<@${author.id}>`, inline: true }
                    )
                    .setTimestamp();
                await logChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Kanal kilitleme/kilidi açma hatası:', error);
            const errorMessage = '`Kanal kilitlenirken veya kilidi açılırken bir hata oluştu.`';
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
