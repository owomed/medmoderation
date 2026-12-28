const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json'); // Bu dosya hâlâ diğer ID'ler için kullanılabilir.
const ayar = require('../Settings/config.json');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('sil')
        .setDescription('Belirtilen sayıda mesajı siler.')
        .addIntegerOption(option =>
            option.setName('miktar')
                .setDescription('Silinecek mesaj sayısı (1-500).')
                .setRequired(true)
                .setMinValue(1)
                .setMaxValue(500)),

    name: 'sil',
    aliases: ['clear', 'temizle', 'delete'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const channel = interactionOrMessage.channel;
        if (!guild || !channel) return;

        // Mevcut ID'ler korundu
        const allowedRoleId = '1236394142788091995'; // Komutu kullanma izni olan rol ID'si
        const logChannelId = '1237313793437204512'; // Log kanalının ID'si

        let amount;
        if (isSlash) {
            amount = interactionOrMessage.options.getInteger('miktar', true);
        } else {
            amount = parseInt(args[0], 10);
        }

        const sendErrorEmbed = async (title, description, msTime = 5000) => {
            const embed = new EmbedBuilder()
                .setColor('#FF0000')
                .setTitle(title)
                .setDescription(description);

            if (isSlash) {
                const payload = { embeds: [embed], flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.editReply({ embeds: [embed] }).catch(() => {})
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply({ embeds: [embed] });
            setTimeout(() => msg.delete().catch(() => {}), msTime);
            return msg;
        };

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(interactionOrMessage.client.user.id).catch(() => null);

        // Yetki kontrolü
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.has(allowedRoleId)) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.Administrator)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendErrorEmbed('Yetkisiz Kullanım', '`Bu komutu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissionsIn(channel).has(PermissionsBitField.Flags.ManageMessages)) {
            return sendErrorEmbed('Yetki Eksik', '`Bu kanalda mesaj silmek için Mesajları Yönet yetkim yok!`');
        }

        if (typeof channel.bulkDelete !== 'function') {
            return sendErrorEmbed('Desteklenmeyen Kanal', '`Bu kanal türünde toplu mesaj silme desteklenmiyor.`');
        }

        if (Number.isNaN(amount) || amount < 1 || amount > 500) {
            return sendErrorEmbed('Hatalı Giriş', 'Lütfen 1 ile 500 arasında bir sayı girin.');
        }

        if (isSlash) {
            await interactionOrMessage.deferReply({ flags: MessageFlags.Ephemeral });
        } else {
            // Komut mesajını da hesaba katmamak için temizlemeyi dene
            await interactionOrMessage.delete().catch(() => {});
        }

        let deletedMessagesCount = 0;
        const skippedIds = new Set();

        try {
            let remaining = amount;
            let safetyLoops = 0;

            while (remaining > 0 && safetyLoops < 15) {
                safetyLoops++;

                const fetchedMessages = await channel.messages.fetch({ limit: Math.min(remaining, 100) });
                if (fetchedMessages.size === 0) break;

                const deletableMessages = fetchedMessages.filter(m => !m.pinned && !skippedIds.has(m.id));
                if (deletableMessages.size === 0) break;

                const twoWeeksAgo = Date.now() - 1209600000;
                const recentMessages = deletableMessages.filter(m => m.createdTimestamp > twoWeeksAgo);
                const oldMessages = deletableMessages.filter(m => m.createdTimestamp <= twoWeeksAgo);

                let progressed = 0;

                if (recentMessages.size > 0) {
                    const deleted = await channel.bulkDelete(recentMessages, true);
                    deletedMessagesCount += deleted.size;
                    remaining -= deleted.size;
                    progressed += deleted.size;

                    for (const [idKey] of recentMessages) {
                        if (!deleted.has(idKey)) skippedIds.add(idKey);
                    }
                }

                for (const msg of oldMessages.values()) {
                    if (remaining <= 0) break;
                    try {
                        await msg.delete();
                        deletedMessagesCount++;
                        remaining--;
                        progressed++;
                    } catch (err) {
                        skippedIds.add(msg.id);
                        console.error(`Mesaj silinemedi ${msg.id}:`, err);
                    }
                }

                if (progressed === 0) break;
            }

            const embed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Mesajlar Silindi')
                .setDescription(`\`${deletedMessagesCount}\` adet mesaj başarıyla silindi.`)
                .setTimestamp();

            if (isSlash) {
                await interactionOrMessage.editReply({ embeds: [embed] });
                setTimeout(() => interactionOrMessage.deleteReply().catch(() => {}), 5000);
            } else {
                const msg = await channel.send({ embeds: [embed] });
                setTimeout(() => msg.delete().catch(() => {}), 5000);
            }

            const logChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (logChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#00FF00')
                    .setTitle('Mesajlar Silindi')
                    .setDescription(`\`${deletedMessagesCount}\` adet mesaj silindi.`)
                    .addFields(
                        { name: 'Kanal', value: `${channel}`, inline: true },
                        { name: 'Silen', value: `<@${author.id}>`, inline: true }
                    )
                    .setTimestamp();
                await logChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Mesajları silerken bir hata oluştu:', error);
            return sendErrorEmbed('Hata', 'Mesajlar silinirken bir hata oluştu.');
        }
    }
};
