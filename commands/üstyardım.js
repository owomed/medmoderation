const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('üstyardım')
        .setDescription('Üst düzey yetkili komutlarını gösterir.'),

    // Prefix komut bilgisi
    name: 'üstyardım',
    aliases: ['hrhelp'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        if (!guild || !author) return;

        const sendError = async (content, msTime = 3000) => {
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

        // Yetki kontrolü
        const rawKickRoles = id.Kick?.kickyetkiliid;
        const kickYetkiliIDs = Array.isArray(rawKickRoles)
            ? rawKickRoles
            : (rawKickRoles ? [rawKickRoles] : []);

        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(role => kickYetkiliIDs.includes(role.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.Administrator)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komutu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        const prefix = ayar.prefix || '-';
        const p = (cmd) => `${prefix}${cmd}`;
        const authorTag = author.tag || author.username || author.id;

        try {
            const embed = new EmbedBuilder()
                .setColor('#93ffb5')
                .setAuthor({
                    name: `${guild.name} Üst Yardım Menüsü`,
                    iconURL: guild.iconURL({ extension: 'png', size: 256 }) || undefined
                })
                .setDescription('Aşağıda üst düzey yetkililere özel komutlar listelenmiştir.')
                .addFields(
                    {
                        name: '🔨 Yönetim Komutları',
                        value: [
                            `\`${p('ban')} @üye <sebep>\` -> Üyeyi sunucudan yasaklar.`,
                            `\`${p('kick')} @üye <sebep>\` -> Üyeyi sunucudan atar.`,
                            `\`${p('unban')} <id>\` -> Belirttiğiniz ID'nin yasağını kaldırır.`,
                            `\`${p('siciltemizle')} @üye\` -> Kişinin tüm cezalarını temizler.`,
                        ].join('\n'),
                    },
                    {
                        name: '🛠️ Yardımcı Komutlar',
                        value: [
                            `\`${p('çek')} @üye\` -> Üyeyi bulunduğunuz kanala çekersiniz.`,
                            `\`${p('git')} @üye\` -> Üyenin bulunduğu ses kanalına gidersiniz.`,
                            `\`${p('rol')} <al/ver> @üye @rol\` -> Üyeye rol verir veya rol alır.`,
                            `\`${p('rolgöster')} <id>\` -> Belirttiğiniz rol ile ilgili bilgi verir.`,
                            `\`${p('sesdurum')} @üye\` -> Kişinin hangi kanalda olduğu hakkında bilgi verir.`,
                            `\`${p('sicil')} @üye\` -> Kişinin cezaları hakkında bilgi verir.`,
                            `\`${p('ekle')} <url>\` -> Sunucuya emoji ekler.`
                        ].join('\n'),
                    },
                )
                .setTimestamp()
                .setFooter({
                    text: `${authorTag} tarafından istendi. | Daha fazla komut için ${p('yardım')} yazabilirsiniz.`,
                    iconURL: author.displayAvatarURL({ extension: 'png', size: 256 })
                });

            await interactionOrMessage.reply({ embeds: [embed] });
        } catch (error) {
            console.error('Yardım menüsü gönderilirken bir hata oluştu:', error);
            return sendError('`Yardım menüsü gönderilirken bir hata oluştu.`');
        }
    }
};
