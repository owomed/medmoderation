const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
// const db = require("quick.db"); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('sicil')
        .setDescription('Bir kullanıcının ceza geçmişini gösterir.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Sicili gösterilecek kullanıcı.')
                .setRequired(false)),

    // Prefix komut bilgisi
    name: 'sicil',
    aliases: ['ceza-bilgi', 'sicil-göster', 'ceza'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild) return;

        let user;
        if (isSlash) {
            user = interactionOrMessage.options.getUser('kullanıcı') || interactionOrMessage.user;
        } else {
            const rawId = args[0]?.replace(/[<@!>]/g, '');
            user = interactionOrMessage.mentions.users.first()
                || guild.members.cache.get(rawId)?.user
                || (rawId && /^\d{17,20}$/.test(rawId)
                    ? await client.users.fetch(rawId).catch(() => null)
                    : null)
                || interactionOrMessage.author;
        }

        const member = await guild.members.fetch(user.id).catch(() => null);

        const sendError = async (content) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(content);
            setTimeout(() => msg.delete().catch(() => {}), 3000);
            return msg;
        };

        try {
            if (!client.Sicil) {
                return sendError('`Sicil veritabanı modeli bulunamadı.`');
            }

            // MONGODB VERİ ÇEKME İŞLEMİ
            const sicilData = await client.Sicil.findOne({ memberId: user.id });
            console.log('SICIL_DEBUG:', {
    modelDb: client.Sicil?.db?.name,
    modelCol: client.Sicil?.collection?.name,
    queriedId: user.id,
    found: Boolean(sicilData),
    length: Array.isArray(sicilData?.sicil) ? sicilData.sicil.length : null
});
            const tumSicil = Array.isArray(sicilData?.sicil) ? sicilData.sicil : [];

            const süresiz = tumSicil.filter(ceza =>
                ceza.Tip === 'BAN' ||
                ceza.Tip === 'KICK' ||
                ceza.Tip === 'JAIL'
            );

            const süreli = tumSicil.filter(ceza => ceza.Tip === 'MUTE');
            const uyarılar = tumSicil.filter(ceza => ceza.Tip === 'UYARI');

            const formatAndChunk = (penals, typeLabel) => {
                if (!penals.length) {
                    return [`Bu üye hiç ${typeLabel} cezası almamış.`];
                }

                const lines = penals.slice().reverse().map((value, index) => {
                    const responsibleUser = `<@${value.Yetkili}>${guild.members.cache.has(value.Yetkili) ? '' : ' (Sunucuda Yok)'}`;
                    const durationInfo = value.Süre ? `(\`${value.Süre}\` boyunca)` : '';
                    const ts = value.Zaman ? `<t:${Math.floor(Number(value.Zaman) / 1000)}:R>` : 'Bilinmiyor';
                    const sebep = value.Sebep || 'Sebep belirtilmemiş';

                    return `\`${index + 1}.\` **[${value.Tip}]** ${ts} ${durationInfo} (\`${sebep}\`) nedeniyle ${responsibleUser} tarafından cezalandırıldı.`;
                });

                const chunks = [];
                let current = '';

                for (const line of lines) {
                    const safeLine = line.length > 1020 ? `${line.slice(0, 1017)}...` : line;
                    const candidate = current ? `${current}\n${safeLine}` : safeLine;
                    if (candidate.length > 1024) {
                        if (current) chunks.push(current);
                        current = safeLine;
                    } else {
                        current = candidate;
                    }
                }
                if (current) chunks.push(current);
                return chunks;
            };

            const süresizChunks = formatAndChunk(süresiz, 'süresiz');
            const süreliChunks = formatAndChunk(süreli, 'süreli');
            const uyarıChunks = formatAndChunk(uyarılar, 'uyarı');

            const displayName = member ? member.displayName : user.username;
            const embed = new EmbedBuilder()
                .setColor('#ffac00')
                .setAuthor({
                    name: `${displayName} Sicil Bilgileri`,
                    iconURL: user.displayAvatarURL({ extension: 'png', size: 1024 })
                });

            if (tumSicil.length === 0) {
                embed.setDescription(`**${displayName}** adlı kullanıcının **hiçbir sicil kaydı bulunmamaktadır.**`);
            } else {
                embed.setDescription(`**${displayName}** adlı kullanıcının ceza geçmişi (**${tumSicil.length}** adet) aşağıda listelenmiştir.`);
                embed.addFields(
                    { name: 'Süreli Ceza Bilgileri (Mute)', value: süreliChunks[0] },
                    { name: 'Süresiz Ceza Bilgileri (Ban, Kick, Jail)', value: süresizChunks[0] },
                    { name: 'Uyarı Bilgileri', value: uyarıChunks[0] }
                );
            }

            await interactionOrMessage.reply({ embeds: [embed] });

            // İlk chunk'lar dışında kalan taşmaları ek embed olarak gönder
            const overflowChunks = [
                ...süreliChunks.slice(1),
                ...süresizChunks.slice(1),
                ...uyarıChunks.slice(1)
            ];

            for (const chunk of overflowChunks) {
                const followUpEmbed = new EmbedBuilder()
                    .setColor('#ffac00')
                    .setDescription(chunk.slice(0, 4096));
                await interactionOrMessage.channel.send({ embeds: [followUpEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Sicil sorgulama sırasında hata oluştu:', error);
            return sendError('`Sicil bilgileri alınırken bir hata oluştu.`');
        }
    }
};
