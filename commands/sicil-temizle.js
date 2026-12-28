const { SlashCommandBuilder, MessageFlags } = require('discord.js');
// const db = require("quick.db"); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash command data
    data: new SlashCommandBuilder()
        .setName('sicil-temizle')
        .setDescription('Belirtilen üyenin sicilini veritabanından temizler.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Sicili temizlenecek kullanıcı.')
                .setRequired(true)),

    // Prefix command info
    name: 'sicil-temizle',
    aliases: ['siciltemizle'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;

        let targetUser, member, author;

        if (isSlash) {
            author = interactionOrMessage.user;
            targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            member = interactionOrMessage.options.getMember('kullanıcı')
                || (guild ? await guild.members.fetch(targetUser.id).catch(() => null) : null);
        } else {
            author = interactionOrMessage.author;
            const rawId = args[0]?.replace(/[<@!>]/g, '');
            member = interactionOrMessage.mentions.members.first()
                || (guild && rawId && /^\d{17,20}$/.test(rawId)
                    ? await guild.members.fetch(rawId).catch(() => null)
                    : null);
            targetUser = member?.user
                || interactionOrMessage.mentions.users.first()
                || (rawId && /^\d{17,20}$/.test(rawId)
                    ? await client.users.fetch(rawId).catch(() => null)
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

        // Yetki kontrolü (sadece bot sahibi)
        if (author.id !== ayar.sahip) {
            return sendError('`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        // Kullanıcı kontrolü
        if (!targetUser) {
            return sendError('`Sicil temizleyebilmek için bir üye belirtmelisin!`');
        }

        try {
            // ⭐️ MONGODB SİCİL TEMİZLEME İŞLEMLERİ
            const sicilResult = client.Sicil
                ? await client.Sicil.deleteOne({ memberId: targetUser.id })
                : { deletedCount: 0 };

            const askidaResult = client.Askida
                ? await client.Askida.deleteOne({ memberId: targetUser.id })
                : { deletedCount: 0 };

            const tag = targetUser.tag || targetUser.username || targetUser.id;

            if (sicilResult.deletedCount === 0 && askidaResult.deletedCount === 0) {
                const notFoundMessage = `\`${tag}\` kullanıcısının sicili veya askıda kaydı bulunamadı.`;
                return interactionOrMessage.reply({ content: notFoundMessage });
            }

            const successMessage = `\`${tag}\` kullanıcısının sicili ve askıdaki rolleri başarıyla temizlendi!`;
            return interactionOrMessage.reply({ content: successMessage });
        } catch (error) {
            console.error('Sicil temizleme işlemi sırasında bir hata oluştu:', error);
            return sendError('`Sicil temizleme işlemi sırasında bir hata oluştu.`');
        }
    }
};
