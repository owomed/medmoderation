const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

const MUTE_SURELERI = {
    '10m': 10 * 60 * 1000,
    '15m': 15 * 60 * 1000,
    '20m': 20 * 60 * 1000,
    '30m': 30 * 60 * 1000,
    '1h': 60 * 60 * 1000
};

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('mute')
        .setDescription('Belirtilen kullanıcıyı susturur.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Susturulacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('süre')
                .setDescription('Susturma süresi (örn: 10m, 15m, 1h).')
                .setRequired(true)
                .addChoices(
                    { name: '10 Dakika', value: '10m' },
                    { name: '15 Dakika', value: '15m' },
                    { name: '20 Dakika', value: '20m' },
                    { name: '30 Dakika', value: '30m' },
                    { name: '1 Saat', value: '1h' }
                ))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Susturma sebebi.')
                .setRequired(false)),

    // Prefix komutu bilgisi
    name: 'mute',
    aliases: [],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        // Yetki ID'lerini al (idler.json yapısına dokunmadan)
        const rawMuteRoles = id.Mute?.muteyetkilirolid;
        const muteyetkiliRolleri = Array.isArray(rawMuteRoles)
            ? rawMuteRoles
            : (rawMuteRoles ? [rawMuteRoles] : []);
        const muteRolID = id.Mute?.muterolid;
        const botSahipID = ayar.sahip;

        let member, duration, reason, author, channel;

        if (isSlash) {
            author = interactionOrMessage.user;
            channel = interactionOrMessage.channel;
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            member = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
            duration = interactionOrMessage.options.getString('süre', true);
            reason = interactionOrMessage.options.getString('sebep')?.trim() || 'Sebep belirtilmemiş';
        } else {
            author = interactionOrMessage.author;
            channel = interactionOrMessage.channel;
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            member = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
            duration = args[1]?.toLowerCase();
            reason = args.slice(2).join(' ').trim() || 'Sebep belirtilmemiş';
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

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);

        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(role => muteyetkiliRolleri.includes(role.id))) ||
            author.id === botSahipID;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli yetkili role sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return sendError('`Botun rolleri yönetme yetkisi yok!`');
        }

        if (!member || !duration) {
            return sendError('`Mute atabilmek için üye ve süre belirtmelisin!`');
        }

        if (!muteRolID) {
            return sendError('`Mute rol ID ayarı bulunamadı.`');
        }

        if (member.roles.cache.has(muteRolID)) {
            return sendError('`Etiketlenen üye zaten muteli!`');
        }

        if (requesterMember && member.id !== guild.ownerId && requesterMember.roles.highest.position <= member.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!member.manageable) {
            return sendError('`Bu kullanıcıya mute rolü veremiyorum (rol hiyerarşisi).`');
        }

        if (!MUTE_SURELERI[duration]) {
            return sendError('`Geçerli bir süre belirtmelisin! (10m, 15m, 20m, 30m, 1h)`');
        }

        const sicilData = {
            Yetkili: author.id,
            Tip: 'MUTE',
            Sebep: reason,
            Süre: duration,
            Zaman: Date.now()
        };

        try {
            if (client.Sicil) {
                await client.Sicil.findOneAndUpdate(
                    { memberId: member.id },
                    { $push: { sicil: sicilData } },
                    { upsert: true, new: true }
                );
            }

            await member.roles.add(muteRolID);

            const embed = new EmbedBuilder()
                .setColor('#1E1F22')
                .setTitle('Kullanıcı Susturuldu')
                .setDescription(`${member} kişisi \`${duration}\` süresince susturuldu.`)
                .addFields(
                    { name: 'Sebep', value: reason },
                    { name: 'Komutu Kullanan', value: `<@${author.id}>`, inline: true },
                    { name: 'Kanal', value: `${channel}`, inline: true },
                    { name: 'Komut', value: `-mute ${member.id} ${duration}`, inline: true }
                )
                .setAuthor({ name: author.tag, iconURL: author.displayAvatarURL({ extension: 'png' }) })
                .setTimestamp();

            const successMessage = `\`${member.user.tag}\` başarıyla susturuldu!`;
            if (isSlash) {
                await interactionOrMessage.reply({ content: successMessage, embeds: [embed] });
            } else {
                await interactionOrMessage.reply(successMessage);
                await channel.send({ embeds: [embed] });
            }

            const logChannelId = id.Mute?.mutelogkanalid;
            const logChannel = logChannelId ? client.channels.cache.get(logChannelId) : null;
            if (logChannel) {
                await logChannel.send({ embeds: [embed] }).catch(() => {});
            }

            // Belirtilen süre sonunda mute kaldırma işlemi
            setTimeout(async () => {
                try {
                    const freshMember = await guild.members.fetch(member.id).catch(() => null);
                    if (!freshMember || !freshMember.roles.cache.has(muteRolID)) return;

                    await freshMember.roles.remove(muteRolID);

                    const unmuteEmbed = new EmbedBuilder()
                        .setColor('#1E1F22')
                        .setTitle('Kullanıcının Mutesi Kaldırıldı')
                        .setDescription(`${freshMember} kişisinin susturulma süresi doldu ve mute kaldırıldı.`)
                        .addFields(
                            { name: 'Komutu Kullanan', value: `<@${author.id}>`, inline: true },
                            { name: 'Kanal', value: `${channel}`, inline: true }
                        )
                        .setAuthor({ name: author.tag, iconURL: author.displayAvatarURL({ extension: 'png' }) })
                        .setTimestamp();

                    await channel.send({ embeds: [unmuteEmbed] }).catch(() => {});
                    if (logChannel) {
                        await logChannel.send({ embeds: [unmuteEmbed] }).catch(() => {});
                    }
                } catch (timeoutError) {
                    console.error('Mute kaldırma işlemi sırasında hata oluştu (setTimeout):', timeoutError);
                }
            }, MUTE_SURELERI[duration]);

        } catch (error) {
            console.error('Mute işlemi sırasında bir hata oluştu:', error);
            return sendError('`Mute işlemi sırasında bir hata oluştu.`');
        }
    },
};
