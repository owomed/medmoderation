const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('avatar')
        .setDescription('Etiketlediğiniz kullanıcının profil fotoğrafını gösterir.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Avatarını görmek istediğiniz kullanıcı.')
                .setRequired(false)),

    // Hem slash hem de prefix için çalışacak ana fonksiyon
    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        let user;

        if (isSlash) {
            user = interactionOrMessage.options.getUser('kullanıcı') || interactionOrMessage.user;
        } else {
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');

            user = interactionOrMessage.mentions.users.first()
                || (rawTarget ? client.users.cache.get(rawTarget) : null)
                || (rawTarget ? client.users.cache.find(u => u.username.toLowerCase().includes(rawTarget.toLowerCase())) : null)
                || (rawTarget && /^\d{17,20}$/.test(rawTarget) ? await client.users.fetch(rawTarget).catch(() => null) : null)
                || interactionOrMessage.author;
        }

        const avatarURL = user.displayAvatarURL({ extension: 'png', size: 1024 });

        const avatarEmbed = new EmbedBuilder()
            .setColor('#ffac00')
            .setAuthor({ name: `${user.tag} adlı kullanıcının profil fotoğrafı!` })
            .setImage(avatarURL);

        await interactionOrMessage.reply({ embeds: [avatarEmbed] });
    },

    // Prefix komutu bilgisi
    name: 'avatar',
    description: 'Etiketlediğiniz kullanıcının profil fotoğrafını gösterir.',
    aliases: ['foto'],
};
