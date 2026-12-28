const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
// const db = require('quick.db'); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('warn')
        .setDescription('Bir kullanıcıyı uyarır ve siciline kaydeder.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Uyarılacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Uyarı sebebi.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'warn',
    aliases: ['uyar'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild) return;

        let targetMember, reason;
        if (isSlash) {
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            targetMember = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
            reason = interactionOrMessage.options.getString('sebep', true).trim();
        } else {
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            targetMember = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
            reason = args.slice(1).join(' ').trim();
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

        const rawWarnRoles = id.Warn?.warnyetkiliid;
        const warnYetkiliRolleri = Array.isArray(rawWarnRoles)
            ? rawWarnRoles
            : (rawWarnRoles ? [rawWarnRoles] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);

        // Yetki kontrolü
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(r => warnYetkiliRolleri.includes(r.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.Administrator)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!targetMember || !reason) {
            return sendError('`Uyarmak için bir üye ve sebep belirtmelisin!`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        try {
            // MONGODB (Mongoose) SİCİL KAYDI
            const sicilData = {
                Yetkili: author.id,
                Tip: 'UYARI',
                Sebep: reason,
                Zaman: Date.now(),
                Süre: 'Yok'
            };

            if (client.Sicil) {
                await client.Sicil.findOneAndUpdate(
                    { memberId: targetMember.id },
                    { $push: { sicil: sicilData } },
                    { upsert: true, new: true }
                );
            }

            // Kullanıcıya DM gönderme
            const dmEmbed = new EmbedBuilder()
                .setColor('#FFD700')
                .setTitle('Sunucu Uyarısı')
                .setDescription(`**${guild.name}** sunucusundan ${author} tarafından \`${reason}\` sebebiyle uyarıldın!`)
                .setTimestamp();

            await targetMember.send({ embeds: [dmEmbed] }).catch(() => {});

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Uyarı Başarılı')
                .setDescription(`${targetMember} kullanıcısı başarılı bir şekilde uyarıldı!`);

            if (isSlash) {
                await interactionOrMessage.reply({ embeds: [successEmbed] });
            } else {
                const msg = await interactionOrMessage.reply({ embeds: [successEmbed] });
                setTimeout(() => msg.delete().catch(() => {}), 9000);
                await interactionOrMessage.react('⚠️').catch(() => {});
            }

            // Log kanalına gönderim
            const logChannelId = id.Warn?.warnlogkanalid;
            const warnLogChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (warnLogChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#00ff66')
                    .setTitle('Kullanıcı Uyarıldı')
                    .addFields(
                        { name: 'Kullanıcı', value: `${targetMember} (\`${targetMember.id}\`)`, inline: true },
                        { name: 'Yetkili', value: `${author} (\`${author.id}\`)`, inline: true },
                        { name: 'Sebep', value: `\`${reason}\``, inline: false }
                    )
                    .setTimestamp();
                await warnLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Warn komutu hatası:', error);
            return sendError('`Kullanıcı uyarılırken bir hata oluştu.`');
        }
    }
};
