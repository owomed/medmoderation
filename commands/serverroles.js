const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('serverroles')
        .setDescription('Sunucudaki tüm rolleri ve üye sayılarını gösterir.'),

    // Prefix komut bilgisi
    name: 'serverroles',
    aliases: ['server-roles', 'roles', 'roller'],
    description: 'Sunucudaki rolleri ve üye sayılarını gösterir.',

    async execute(interactionOrMessage) {
        const guild = interactionOrMessage.guild;
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;

        if (!guild) {
            const replyMessage = 'Sunucu bilgileri alınırken bir hata oluştu.';
            return isSlash
                ? interactionOrMessage.reply({ content: replyMessage, flags: MessageFlags.Ephemeral })
                : interactionOrMessage.reply(replyMessage);
        }

        const sendError = async (content) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.editReply({ content }).catch(() => {})
                    : interactionOrMessage.reply(payload);
            }
            return interactionOrMessage.reply(content);
        };

        try {
            if (isSlash) {
                await interactionOrMessage.deferReply();
            }

            // Tüm üyeleri önbelleğe almak, rollerin üye sayılarını doğru hesaplamak için önemlidir.
            await guild.members.fetch();

            const roleLines = guild.roles.cache
                .filter(role => role.id !== guild.id) // @everyone rolünü hariç tut
                .sort((a, b) => b.position - a.position)
                .map(role => `\`${role.name}\`: \`${role.members.size}\` üye`);

            const totalRoles = roleLines.length;
            if (totalRoles === 0) {
                const replyMessage = 'Sunucuda @everyone rolü dışında bir rol bulunmuyor.';
                return isSlash
                    ? interactionOrMessage.editReply({ content: replyMessage })
                    : interactionOrMessage.reply(replyMessage);
            }

            const roleChunks = [];
            let currentChunk = '';

            for (const roleLine of roleLines) {
                const candidate = currentChunk ? `${currentChunk}\n${roleLine}` : roleLine;
                if (candidate.length > 1024) {
                    if (currentChunk) roleChunks.push(currentChunk);
                    currentChunk = roleLine;
                } else {
                    currentChunk = candidate;
                }
            }
            if (currentChunk) roleChunks.push(currentChunk);

            // Discord embed başına en fazla 25 field kabul eder; 20'şer field ile embed gruplarına böl
            const embeds = [];
            const fieldsPerEmbed = 20;

            for (let i = 0; i < roleChunks.length; i += fieldsPerEmbed) {
                const slice = roleChunks.slice(i, i + fieldsPerEmbed);
                const embed = new EmbedBuilder()
                    .setColor('Random')
                    .setTitle(
                        embeds.length === 0
                            ? `Sunucudaki Roller (${totalRoles} adet)`
                            : `Sunucudaki Roller (Devam ${embeds.length + 1})`
                    )
                    .setTimestamp()
                    .setFooter({
                        text: `${author.tag}`,
                        iconURL: author.displayAvatarURL({ extension: 'png' })
                    });

                if (embeds.length === 0) {
                    embed.setDescription('Aşağıda her bir rol ve sahip olan üye sayısı listelenmiştir.');
                }

                slice.forEach((chunk, idx) => {
                    const globalIndex = i + idx;
                    embed.addFields({
                        name: roleChunks.length > 1 ? `Rol Listesi (${globalIndex + 1}/${roleChunks.length})` : 'Rol Listesi',
                        value: chunk
                    });
                });

                embeds.push(embed);
            }

            if (isSlash) {
                await interactionOrMessage.editReply({ embeds: [embeds[0]] });
                for (let i = 1; i < embeds.length; i++) {
                    await interactionOrMessage.followUp({ embeds: [embeds[i]] });
                }
            } else {
                await interactionOrMessage.reply({ embeds: [embeds[0]] });
                for (let i = 1; i < embeds.length; i++) {
                    await interactionOrMessage.channel.send({ embeds: [embeds[i]] });
                }
            }
        } catch (error) {
            console.error('Roller listelenirken bir hata oluştu:', error);
            return sendError('Roller listelenirken bir hata oluştu.');
        }
    }
};
