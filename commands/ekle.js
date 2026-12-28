const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('ekle')
        .setDescription('Sunucuya emoji ekler.')
        .addStringOption(option =>
            option.setName('url')
                .setDescription('Emoji resmi URL\'si.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('isim')
                .setDescription('Eklemek istediğiniz emojinin ismi.')
                .setRequired(true)),

    // Hem slash hem de prefix için çalışacak ana fonksiyon
    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        // İzin verilen rollerin ve kullanıcıların ID'lerini belirle
        const allowedRoleIDs = ['1216094391060529393', '1188389290292551740', '1236317902295138304'];
        const allowedUserIDs = ['711933653482995817', ayar.sahip].filter(Boolean);

        let emojiUrl, emojiName, author;

        if (isSlash) {
            emojiUrl = interactionOrMessage.options.getString('url', true).trim();
            emojiName = interactionOrMessage.options.getString('isim', true).trim();
            author = interactionOrMessage.user;
        } else {
            const [url, ...nameParts] = args;
            emojiUrl = url?.trim();
            emojiName = nameParts.join(' ').trim();
            author = interactionOrMessage.author;
        }

        const sendReply = async (content, ephemeral = false) => {
            if (isSlash) {
                const payload = ephemeral ? { content, flags: MessageFlags.Ephemeral } : { content };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            return interactionOrMessage.reply(content);
        };

        // Yetki kontrolü
        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const hasRolePermission = Boolean(requesterMember?.roles.cache.some(role => allowedRoleIDs.includes(role.id)));
        const hasUserPermission = allowedUserIDs.includes(author.id);

        if (!hasRolePermission && !hasUserPermission) {
            return sendReply('`Bu komutu kullanma izniniz yok.`', true);
        }

        // Bot izin kontrolü
        const botMember = guild.members.me || await guild.members.fetch(interactionOrMessage.client.user.id);
        const canManageEmojis = botMember.permissions.has(PermissionsBitField.Flags.ManageGuildExpressions)
            || botMember.permissions.has(PermissionsBitField.Flags.ManageEmojisAndStickers);

        if (!canManageEmojis) {
            return sendReply('`Botun emoji ekleme yetkisi yok.`', true);
        }

        // URL ve isim kontrolü
        if (!emojiUrl || !/^https?:\/\//i.test(emojiUrl)) {
            return sendReply('`Geçerli bir http/https emoji URL\'si girmelisin.`', true);
        }

        if (!emojiName || emojiName.length < 2 || emojiName.length > 32 || !/^[\w-]+$/.test(emojiName)) {
            return sendReply('`Emoji ismi 2-32 karakter arasında olmalı ve sadece alfanümerik karakterler, tire veya alt çizgi içermelidir.`', true);
        }

        try {
            if (isSlash) {
                await interactionOrMessage.deferReply();
            }

            const createdEmoji = await guild.emojis.create({ attachment: emojiUrl, name: emojiName });
            const successContent = `\`Emoji başarıyla eklendi!\` ${createdEmoji}`;

            if (isSlash) {
                return interactionOrMessage.editReply({ content: successContent });
            }
            return interactionOrMessage.reply(successContent);
        } catch (error) {
            console.error('Emoji eklenirken bir hata oluştu:', error);
            const errorContent = `Emoji eklenirken bir hata oluştu: \`${error.message}\``;
            if (isSlash && interactionOrMessage.deferred) {
                return interactionOrMessage.editReply({ content: errorContent });
            }
            return sendReply(errorContent, true);
        }
    },

    // Prefix komutu bilgisi
    name: 'ekle',
    description: 'Sunucuya emoji ekler.',
    aliases: ['addemoji'],
};
