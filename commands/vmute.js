const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
// const db = require('quick.db'); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('vmute')
        .setDescription('Bir kullanıcıyı ses kanallarında kalıcı olarak susturur.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Susturulacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Susturma sebebi.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'vmute',
    aliases: ['seslisustur'],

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

        const rawMuteRoles = id.Mute?.muteyetkiliid;
        const muteYetkiliRolleri = Array.isArray(rawMuteRoles)
            ? rawMuteRoles
            : (rawMuteRoles ? [rawMuteRoles] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);

        // Yetki kontrolü
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(r => muteYetkiliRolleri.includes(r.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.MuteMembers)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komutu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.MuteMembers)) {
            return sendError('`Botun üyeleri ses kanalında susturma yetkisi yok!`');
        }

        if (!targetMember || !reason) {
            return sendError('`Ses kanallarında susturmak için üye ve sebep belirtmelisin!`');
        }

        if (!targetMember.voice?.channel) {
            return sendError('`Üye ses kanalında bulunmamaktadır!`');
        }

        if (targetMember.voice.mute) {
            return sendError('`Etiketlenen kullanıcı zaten ses kanallarında susturulmuş!`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        try {
            // Ses kanalında kalıcı susturma işlemi (Discord API)
            await targetMember.voice.setMute(true, reason);

            // MONGODB (Mongoose) SİCİL KAYDI
            const sicilData = {
                Yetkili: author.id,
                Tip: 'VOICE MUTE',
                Sebep: reason,
                Zaman: Date.now(),
                Süre: 'Kalıcı'
            };

            if (client.Sicil) {
                await client.Sicil.findOneAndUpdate(
                    { memberId: targetMember.id },
                    { $push: { sicil: sicilData } },
                    { upsert: true, new: true }
                );
            }

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Ses Susturma Başarılı')
                .setDescription(`${targetMember} adlı üye **kalıcı olarak** ses kanallarında susturuldu.`)
                .addFields(
                    { name: 'Sebep', value: `\`${reason}\``, inline: true }
                )
                .setTimestamp();

            if (isSlash) {
                await interactionOrMessage.reply({ embeds: [successEmbed] });
            } else {
                const msg = await interactionOrMessage.reply({ embeds: [successEmbed] });
                setTimeout(() => msg.delete().catch(() => {}), 9000);
                await interactionOrMessage.react('🔇').catch(() => {});
            }

            const logChannelId = id.Mute?.mutelogkanalid;
            const muteLogChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (muteLogChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#97ffff')
                    .setTitle('Kalıcı Ses Susturma')
                    .setDescription(
                        `**Kullanıcı:** ${targetMember} (\`${targetMember.id}\`)\n` +
                        `**Yetkili:** ${author} (\`${author.id}\`)\n` +
                        `**Sebep:** \`${reason}\`\n` +
                        `**Süre:** \`Kalıcı\``
                    )
                    .setTimestamp();
                await muteLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('vmute komutu hatası:', error);
            return sendError('`Kullanıcı ses kanalında susturulurken bir hata oluştu.`');
        }
    }
};
