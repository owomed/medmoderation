const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const ms = require('ms');
// const db = require('quick.db'); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('tempvmute')
        .setDescription('Bir kullanıcıyı belirtilen süre boyunca ses kanallarında susturur.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Susturulacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('süre')
                .setDescription('Susturma süresi (örn: 1m, 1h, 1d).')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Susturma sebebi.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'tempvmute',
    aliases: ['vsürelimute', 'süreli-vmute', 'temp-vmute'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild) return;

        let targetMember, duration, reason;
        if (isSlash) {
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            targetMember = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
            duration = interactionOrMessage.options.getString('süre', true).trim();
            reason = interactionOrMessage.options.getString('sebep', true).trim();
        } else {
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            targetMember = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
            duration = args[1]?.trim();
            reason = args.slice(2).join(' ').trim();
        }

        const sendErrorEmbed = async (title, description, msTime = 3000) => {
            const embed = new EmbedBuilder()
                .setColor('#FF0000')
                .setTitle(title)
                .setDescription(description);

            if (isSlash) {
                const payload = { embeds: [embed], flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply({ embeds: [embed] });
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
            return sendErrorEmbed('Yetkisiz Kullanım', '`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.MuteMembers)) {
            return sendErrorEmbed('Yetki Eksik', '`Botun üyeleri ses kanalında susturma yetkisi yok!`');
        }

        if (!targetMember || !duration || !reason) {
            return sendErrorEmbed('Eksik Bilgi', '`Ses kanallarında susturmak için üye, süre(1s,1m,1h,1d) ve sebep belirtmelisin!`');
        }

        const durationMs = typeof ms === 'function' ? ms(duration) : NaN;
        if (!Number.isFinite(durationMs) || durationMs <= 0) {
            return sendErrorEmbed('Geçersiz Süre', '`Geçerli bir süre belirtmelisin! (örn: 1m, 1h, 1d)`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendErrorEmbed('İşlem Başarısız', '`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!targetMember.voice?.channel) {
            return sendErrorEmbed('İşlem Başarısız', '`Etiketlenen kullanıcı bir ses kanalında değil!`');
        }

        if (targetMember.voice.mute) {
            return sendErrorEmbed('İşlem Başarısız', '`Etiketlenen kullanıcı zaten ses kanalında susturulmuş!`');
        }

        try {
            // Ses kanalında susturma işlemi (Discord API)
            await targetMember.voice.setMute(true, reason);

            // MONGODB (Mongoose) SİCİL KAYDI
            const sicilData = {
                Yetkili: author.id,
                Tip: 'TEMPV MUTE',
                Sebep: reason,
                Zaman: Date.now(),
                Süre: duration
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
                .setDescription(`${targetMember} adlı üye başarıyla ses kanallarında susturuldu.`)
                .addFields(
                    { name: 'Süre', value: `\`${duration}\``, inline: true },
                    { name: 'Sebep', value: `\`${reason}\``, inline: true }
                )
                .setTimestamp();

            await interactionOrMessage.reply({ embeds: [successEmbed] });

            if (!isSlash) {
                await interactionOrMessage.react('🔇').catch(() => {});
            }

            const logChannelId = id.Mute?.mutelogkanalid;
            const muteLogChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (muteLogChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#97ffff')
                    .setTitle('Geçici Ses Susturma')
                    .setDescription(
                        `**Kullanıcı:** ${targetMember} (\`${targetMember.id}\`)\n` +
                        `**Yetkili:** ${author} (\`${author.id}\`)\n` +
                        `**Sebep:** \`${reason}\`\n` +
                        `**Süre:** \`${duration}\``
                    )
                    .setTimestamp();
                await muteLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }

            // Susturma süresi bittiğinde kaldırma işlemi
            setTimeout(async () => {
                try {
                    const member = await guild.members.fetch(targetMember.id).catch(() => null);
                    if (member && member.voice?.channel && member.voice.mute) {
                        await member.voice.setMute(false, 'Süre dolduğu için susturulması kaldırıldı.');

                        const freshLogChannel = logChannelId
                            ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                            : null;

                        if (freshLogChannel?.isTextBased?.()) {
                            const unMuteEmbed = new EmbedBuilder()
                                .setColor('#55FF55')
                                .setTitle('Ses Susturma Sona Erdi')
                                .setDescription(`${member} kullanıcısının ses susturması sona erdi.`)
                                .setTimestamp();
                            await freshLogChannel.send({ embeds: [unMuteEmbed] }).catch(() => {});
                        }
                    }
                } catch (timeoutError) {
                    console.error('tempvmute rollback hatası:', timeoutError);
                }
            }, durationMs);
        } catch (error) {
            console.error('tempvmute komutu hatası:', error);
            const errorMessage = '`Kullanıcı ses kanalında susturulurken bir hata oluştu.`';
            if (isSlash) {
                const payload = { content: errorMessage, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(errorMessage);
            setTimeout(() => msg.delete().catch(() => {}), 3000);
            return msg;
        }
    }
};
