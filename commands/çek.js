const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, ButtonBuilder, ActionRowBuilder, ButtonStyle, MessageFlags } = require('discord.js');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('çek')
        .setDescription('Bir üyeyi bulunduğunuz sesli kanala çekmek için istek gönderir.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Yanınıza çekmek istediğiniz kişi.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'çek',
    aliases: ['çek'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild || !author) return;

        const sendError = async (content, msTime = 5000) => {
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

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);
        if (!requesterMember || !botMember) {
            return sendError('`Üye bilgileri alınamadı.`', 3000);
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

        const requesterVoice = requesterMember.voice?.channel;
        const targetVoice = targetMember?.voice?.channel;

        // Ses kanalı kontrolleri
        if (!requesterVoice || !targetMember || !targetVoice || requesterVoice.id === targetVoice.id) {
            return sendError('`Etiketlenen üye veya sen bir ses kanalında değilsin ya da aynı kanaldasınız!`');
        }

        if (targetMember.id === author.id) {
            return sendError('`Kendini çekemezsin!`');
        }

        const botCanMoveToRequester = requesterVoice.permissionsFor(botMember)?.has(PermissionsBitField.Flags.MoveMembers);
        if (!botCanMoveToRequester) {
            return sendError('`Hedef ses kanalına üye taşımak için Üyeleri Taşı yetkim yok!`');
        }

        try {
            const canDirectPull =
                requesterMember.permissions.has(PermissionsBitField.Flags.Administrator) ||
                Boolean(requesterVoice.permissionsFor(requesterMember)?.has(PermissionsBitField.Flags.MoveMembers));

            // Yüksek yetkili ise direkt çekme
            if (canDirectPull) {
                await targetMember.voice.setChannel(requesterVoice, `Çek komutu: ${author.tag || author.id}`);
                const successEmbed = new EmbedBuilder()
                    .setColor('#00FF00')
                    .setDescription(`${targetMember} kullanıcısı başarıyla bulunduğun odaya çekildi.`);

                return await interactionOrMessage.reply({ embeds: [successEmbed] });
            }

            // Yüksek yetkisi yoksa onay isteme
            const token = `${Date.now()}_${author.id}_${targetMember.id}`;
            const acceptButton = new ButtonBuilder()
                .setCustomId(`pull_accept_${token}`)
                .setLabel('Kabul Et')
                .setStyle(ButtonStyle.Success);

            const declineButton = new ButtonBuilder()
                .setCustomId(`pull_decline_${token}`)
                .setLabel('Reddet')
                .setStyle(ButtonStyle.Danger);

            const row = new ActionRowBuilder().addComponents(acceptButton, declineButton);

            const confirmationEmbed = new EmbedBuilder()
                .setColor('#FFD700')
                .setDescription(`${targetMember}, ${author} seni yanına çekmek istiyor. Gitmek ister misin?`);

            const sentMessage = await interactionOrMessage.reply({
                content: `${targetMember}`,
                embeds: [confirmationEmbed],
                components: [row],
                fetchReply: true
            });

            const collector = sentMessage.createMessageComponentCollector({
                filter: i => i.user.id === targetMember.id,
                time: 15_000,
                max: 1
            });

            collector.on('collect', async i => {
                if (i.customId === `pull_accept_${token}`) {
                    const freshRequester = await guild.members.fetch(author.id).catch(() => null);
                    const freshTarget = await guild.members.fetch(targetMember.id).catch(() => null);
                    const freshVoice = freshRequester?.voice?.channel;

                    if (!freshVoice || !freshTarget?.voice?.channel) {
                        const failEmbed = new EmbedBuilder()
                            .setColor('#FF0000')
                            .setDescription('İstek onaylandı ancak kullanıcı veya istek sahibi ses kanalında değil.');
                        return await i.update({ embeds: [failEmbed], components: [] }).catch(() => {});
                    }

                    await freshTarget.voice.setChannel(freshVoice, `Onaylı çek komutu: ${author.tag || author.id}`);
                    const finalEmbed = new EmbedBuilder()
                        .setColor('#00FF00')
                        .setDescription(`İstek onaylandı! ${freshTarget} kullanıcısı ${freshRequester} tarafından çekildi.`);
                    await i.update({ embeds: [finalEmbed], components: [] }).catch(() => {});
                } else if (i.customId === `pull_decline_${token}`) {
                    const finalEmbed = new EmbedBuilder()
                        .setColor('#FF0000')
                        .setDescription(`İstek reddedildi. ${targetMember} kullanıcısı ${requesterMember} tarafından çekilmedi.`);
                    await i.update({ embeds: [finalEmbed], components: [] }).catch(() => {});
                }
            });

            collector.on('end', async collected => {
                if (collected.size === 0) {
                    const timeoutEmbed = new EmbedBuilder()
                        .setColor('#FFD700')
                        .setDescription(`İşlem zaman aşımına uğradı. ${targetMember} kullanıcısı yanıt vermedi.`);
                    await sentMessage.edit({ embeds: [timeoutEmbed], components: [] }).catch(() => {});
                }
            });
        } catch (error) {
            console.error('Çekme işlemi sırasında bir hata oluştu:', error);
            return sendError('`Çekme işlemi sırasında bir hata oluştu.`', 3000);
        }
    }
};
