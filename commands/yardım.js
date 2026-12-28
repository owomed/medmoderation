const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('yardım')
        .setDescription('Botun tüm komutlarını gösterir.'),

    // Prefix komut bilgisi
    name: 'yardım',
    aliases: ['help'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        if (!guild || !author) return;

        const prefix = ayar.prefix || '';
        const p = (cmd) => `${prefix}${cmd}`;
        const authorTag = author.tag || author.username || author.id;

        try {
            const embed = new EmbedBuilder()
                .setColor('#93ffb5')
                .setAuthor({
                    name: `${guild.name} Yardım Menüsü`,
                    iconURL: guild.iconURL({ extension: 'png', size: 256 }) || undefined
                })
                .setDescription('Aşağıdan ihtiyacın olan komut kategorisine göz atabilirsin.')
                .addFields(
                    {
                        name: '🔧 Moderasyon Komutları',
                        value: [
                            `\`${p('jail')} @üye <sebep>\` -> Üyenin tüm rollerini alarak cezalıya atar.`,
                            `\`${p('tempjail')} @üye <süre> <sebep>\` -> Üyeyi süreli olarak jaile atar.`,
                            `\`${p('unjail')} @üye\` -> Üyenin cezalılığını kaldırır.`,
                            `\`${p('unmute')} @üye\` -> Üyenin metin susturmasını açar.`,
                            `\`${p('vmute')} @üye <sebep>\` -> Üyeyi sesli kanallarda susturur.`,
                            `\`${p('vunmute')} @üye\` -> Üyenin ses susturmasını kaldırır.`,
                            `\`${p('tempvmute')} @üye <süre> <sebep>\` -> Üyeyi süreli ses susturması yapar.`,
                            `\`${p('warn')} @üye <sebep>\` -> Üyeyi özelden uyarır.`,
                            `\`${p('lock')}\` -> Bulunduğunuz kanalı kilitler veya açar.`,
                            `\`${p('sil')} <sayı>\` -> Belirtilen sayıda mesajı siler.`
                        ].join('\n'),
                    },
                    {
                        name: '⭐ Kullanıcı ve Sunucu Komutları',
                        value: [
                            `\`${p('avatar')} [üye]\` -> Avatarınızı veya belirtilen üyenin avatarını gösterir.`,
                            `\`${p('sicil')} @üye\` -> Kişinin cezaları hakkında bilgi verir.`,
                            `\`${p('ping')}\` -> Bot ve API gecikmesini gösterir.`,
                            `\`${p('serverinfo')}\` -> Sunucu hakkında bilgi gösterir.`,
                            `\`${p('serverroles')}\` -> Sunucu rolleri hakkında bilgi verir.`,
                            `\`${p('isim')} <yeni isim>\` -> Kendi isminizi değiştirirsiniz.`,
                            `\`${p('isim')} @üye <yeni isim>\` -> Üyenin ismini değiştirirsiniz.`
                        ].join('\n'),
                    },
                )
                .setTimestamp()
                .setFooter({
                    text: `${authorTag} tarafından istendi.`,
                    iconURL: author.displayAvatarURL({ extension: 'png', size: 256 })
                });

            await interactionOrMessage.reply({ embeds: [embed] });
        } catch (error) {
            console.error('Yardım menüsü gönderilirken bir hata oluştu:', error);
            const errorMessage = '`Yardım menüsü gönderilirken bir hata oluştu.`';

            if (isSlash) {
                const payload = { content: errorMessage, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload).catch(() => {})
                    : interactionOrMessage.reply(payload).catch(() => {});
            }

            const msg = await interactionOrMessage.reply(errorMessage).catch(() => null);
            if (msg) setTimeout(() => msg.delete().catch(() => {}), 3000);
            return msg;
        }
    }
};
