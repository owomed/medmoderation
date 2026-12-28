const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('rolgöster')
        .setDescription('Belirtilen roldeki üyeleri listeler.')
        .addRoleOption(option =>
            option.setName('rol')
                .setDescription('Listelenecek rol.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'rolgöster',
    aliases: ['rol-göster', 'rolgoster', 'rol-goster'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        let role, author;

        if (isSlash) {
            role = interactionOrMessage.options.getRole('rol', true);
            author = interactionOrMessage.user;
        } else {
            const rawRoleId = args[0]?.replace(/[<@&>]/g, '');
            role = interactionOrMessage.mentions.roles.first()
                || (rawRoleId && /^\d{17,20}$/.test(rawRoleId)
                    ? (guild.roles.cache.get(rawRoleId) || await guild.roles.fetch(rawRoleId).catch(() => null))
                    : null);
            author = interactionOrMessage.author;
        }

        const sendError = async (content, msTime = 3000) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.editReply({ content }).catch(() => {})
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(content);
            setTimeout(() => msg.delete().catch(() => {}), msTime);
            return msg;
        };

        const rawRoleIds = id.Roles?.roleyetkiliid;
        const yetkiliRolleri = Array.isArray(rawRoleIds)
            ? rawRoleIds
            : (rawRoleIds ? [rawRoleIds] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);

        // Yetki kontrolü (Sadece Rol ve Sahip)
        if (!requesterMember?.roles.cache.some(r => yetkiliRolleri.includes(r.id)) && author.id !== ayar.sahip) {
            return sendError('`Bu komudu kullanmak için gerekli yetkili role sahip değilsin!`');
        }

        // Rol argümanı kontrolü
        if (!role) {
            return sendError('`Rol görüntüleyebilmek için bir rol etiketlemeli veya rol ID\'si girmelisin.`');
        }

        try {
            if (isSlash) {
                await interactionOrMessage.deferReply();
            }

            await guild.members.fetch();
            const freshRole = guild.roles.cache.get(role.id) || role;
            const membersWithRole = freshRole.members;
            const total = membersWithRole.size;

            if (total === 0) {
                const replyMessage = `\`• ${freshRole.name}\` rolüne sahip hiç kimse bulunamadı.`;
                return isSlash
                    ? interactionOrMessage.editReply({ content: replyMessage })
                    : interactionOrMessage.reply(replyMessage);
            }

            const lines = membersWithRole.map(member => `<@${member.id}> \`(${member.user.tag})\``);
            const chunks = [];
            let currentChunk = '';

            for (const line of lines) {
                if ((currentChunk + (currentChunk ? '\n' : '') + line).length > 1900) {
                    if (currentChunk) chunks.push(currentChunk);
                    currentChunk = line;
                } else {
                    currentChunk += (currentChunk ? '\n' : '') + line;
                }
            }
            if (currentChunk) chunks.push(currentChunk);

            const mainEmbed = new EmbedBuilder()
                .setColor(freshRole.hexColor === '#000000' ? '#1E1F22' : freshRole.hexColor)
                .setTitle(`\`${freshRole.name}\` Rolüne Sahip Üyeler`)
                .setDescription(`Bu rolde toplam **${total}** üye bulunuyor.`)
                .setTimestamp();

            if (isSlash) {
                await interactionOrMessage.editReply({ embeds: [mainEmbed] });
            } else {
                await interactionOrMessage.reply({ embeds: [mainEmbed] });
            }

            for (const chunk of chunks) {
                const chunkEmbed = new EmbedBuilder().setDescription(chunk);
                await interactionOrMessage.channel.send({ embeds: [chunkEmbed] });
            }
        } catch (error) {
            console.error('Rol listeleme işlemi sırasında bir hata oluştu:', error);
            return sendError('`Rol listeleme işlemi sırasında bir hata oluştu.`');
        }
    }
};
