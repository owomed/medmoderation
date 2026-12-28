const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('git')
        .setDescription('Belirtilen kullanıcının yanına sesli kanalda gider.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Yanına gitmek istediğiniz kullanıcı.')
                .setRequired(true)),

    // Hem slash hem de prefix için çalışacak ana fonksiyon
    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        let member, author, channel;

        if (isSlash) {
            author = interactionOrMessage.user;
            channel = interactionOrMessage.channel;
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            member = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
        } else {
            author = interactionOrMessage.author;
            channel = interactionOrMessage.channel;
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            member = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
        }

        const sendError = async (content, ms = 4000) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.editReply({ content }).catch(() => {})
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(content);
            setTimeout(() => msg.delete().catch(() => {}), ms);
            return msg;
        };

        // Üye kontrolü
        if (!member) {
            return sendError('`Gidebilmek için bir üye belirtmelisin!`', 3000);
        }

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const targetMember = await guild.members.fetch(member.id).catch(() => null);
        if (!requesterMember || !targetMember) {
            return sendError('`Üye bilgileri alınamadı.`', 3000);
        }

        // Ses kanalı kontrolü
        if (!requesterMember.voice.channel || !targetMember.voice.channel || requesterMember.voice.channel.id === targetMember.voice.channel.id) {
            return sendError('`Etiketlenen üye veya sen seste bulunmamaktasın!`', 5000);
        }

        // Bot yetki kontrolü
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);
        if (!botMember.permissions.has(PermissionsBitField.Flags.MoveMembers)) {
            return sendError('`Botun sesli kanallar arasında taşıma yetkisi yok.`', 4000);
        }

        // Yönetici yetkisi kontrolü
        if (requesterMember.permissions.has(PermissionsBitField.Flags.Administrator)) {
            try {
                await requesterMember.voice.setChannel(targetMember.voice.channel.id);
                const replyMessage = '`Başarılı bir şekilde etiketlenen üyenin yanına gidildi.`';
                if (isSlash) {
                    return interactionOrMessage.reply({ content: replyMessage });
                }
                const msg = await interactionOrMessage.reply(replyMessage);
                setTimeout(() => msg.delete().catch(() => {}), 7000);
                return msg;
            } catch (error) {
                console.error('Yönetici olarak taşıma hatası:', error);
                return sendError('`Bir hata oluştu, kullanıcı taşınamadı.`', 4000);
            }
        }

        // Onay mekanizması
        if (isSlash) {
            await interactionOrMessage.deferReply({ flags: MessageFlags.Ephemeral });
        }

        const embed = new EmbedBuilder()
            .setDescription(`${targetMember}, ${author} seni yanına çekmek istiyor. Gitmek istiyor musun?`)
            .setFooter({ text: 'Onaylamak için 15 saniyen var.' })
            .setColor('Blue');

        const confirmationMessage = await channel.send({ content: `${targetMember}`, embeds: [embed] });
        await confirmationMessage.react('✅').catch(() => {});

        const filter = (reaction, user) => reaction.emoji.name === '✅' && user.id === targetMember.id;

        try {
            const collected = await confirmationMessage.awaitReactions({ filter, max: 1, time: 15_000, errors: ['time'] });
            const reaction = collected.first();
            if (!reaction) return;

            const freshTarget = await guild.members.fetch(targetMember.id).catch(() => null);
            const freshRequester = await guild.members.fetch(requesterMember.id).catch(() => null);

            if (!freshTarget?.voice.channel || !freshRequester?.voice.channel) {
                const msgText = '`Kullanıcılardan biri ses kanalından ayrıldı.`';
                await confirmationMessage.delete().catch(() => {});
                return isSlash ? interactionOrMessage.editReply(msgText) : channel.send(msgText);
            }

            await freshRequester.voice.setChannel(freshTarget.voice.channel.id);
            const replyMessage = '`Başarılı bir şekilde etiketlenen üyenin yanına gidildi.`';
            await confirmationMessage.delete().catch(() => {});

            if (isSlash) {
                return interactionOrMessage.editReply(replyMessage);
            }
            const msg = await channel.send(replyMessage);
            setTimeout(() => msg.delete().catch(() => {}), 7000);
        } catch (error) {
            await confirmationMessage.delete().catch(() => {});
            if (error instanceof Map || error?.name === 'Error' || !error?.code) {
                const replyMessage = '`Onaylanma süresi doldu.`';
                return isSlash ? interactionOrMessage.editReply(replyMessage) : channel.send(replyMessage);
            }
            console.error('Taşıma işlemi sırasında hata:', error);
            const replyMessage = '`Kullanıcı taşınırken bir hata oluştu.`';
            return isSlash ? interactionOrMessage.editReply(replyMessage) : channel.send(replyMessage);
        }
    },

    // Prefix komutu bilgisi
    name: 'git',
    description: 'Belirtilen kullanıcının yanına sesli kanalda gider.',
    aliases: ['goto'],
};
