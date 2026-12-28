const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    // Slash Command Data
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Botun pingini gösterir.'),

    // Prefix Command Data
    name: 'ping',
    aliases: ['p'],
    description: 'Botun pingini gösterir.',

    async execute(interactionOrMessage) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());

        // Başlangıç mesajını gönder ve zaman damgasını al
        const initialReply = await interactionOrMessage.reply({
            content: 'Ping hesaplanıyor...',
            fetchReply: true
        });

        const replyTimestamp = initialReply?.createdTimestamp ?? Date.now();
        const messageLatency = Math.max(0, replyTimestamp - interactionOrMessage.createdTimestamp);
        const apiLatency = Math.round(interactionOrMessage.client.ws.ping);

        const embed = new EmbedBuilder()
            .setColor('Random')
            .setTitle('Pong! 🏓')
            .setDescription('Botun gecikme süreleri aşağıdadır.')
            .addFields(
                { name: 'Mesaj Gecikmesi', value: `\`${messageLatency}ms\``, inline: true },
                { name: 'API Gecikmesi', value: `\`${apiLatency}ms\``, inline: true }
            )
            .setTimestamp();

        if (isSlash) {
            await interactionOrMessage.editReply({ content: null, embeds: [embed] });
        } else {
            await initialReply.edit({ content: null, embeds: [embed] });
        }
    }
};
