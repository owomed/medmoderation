const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
// const db = require("quick.db"); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('kick')
        .setDescription('Belirtilen kullanıcıyı sunucudan atar.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Sunucudan atılacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Atılma sebebi.')
                .setRequired(true)),

    // Prefix komutu bilgisi (slash komutlarına ek olarak)
    name: 'kick',
    description: 'Belirtilen kullanıcıyı sunucudan atar.',
    aliases: [],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        // Yetki ID'lerini al (idler.json yapısına dokunmadan)
        const rawKickRoles = id.Kick?.kickyetkiliid;
        const kickYetkiliRolleri = Array.isArray(rawKickRoles)
            ? rawKickRoles
            : (rawKickRoles ? [rawKickRoles] : []);
        const botSahipID = ayar.sahip;

        let member, reason, author, channel;

        if (isSlash) {
            author = interactionOrMessage.user;
            channel = interactionOrMessage.channel;
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            member = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
            reason = interactionOrMessage.options.getString('sebep', true).trim();
        } else {
            author = interactionOrMessage.author;
            channel = interactionOrMessage.channel;
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            member = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
            reason = args.slice(1).join(' ').trim();
        }

        const sendError = async (content, ms = 3000) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(content);
            setTimeout(() => msg.delete().catch(() => {}), ms);
            return msg;
        };

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);

        // Yetki Kontrolü
        const isAuthorized =
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.KickMembers)) ||
            Boolean(requesterMember?.roles.cache.some(role => kickYetkiliRolleri.includes(role.id))) ||
            author.id === botSahipID;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        // Botun yetkisi kontrolü
        if (!botMember?.permissions.has(PermissionsBitField.Flags.KickMembers)) {
            return sendError('`Botun bu komudu kullanmak için gerekli izinlere sahip değil!`');
        }

        // Üye ve sebep kontrolü
        if (!member || !reason) {
            return sendError('`Sunucudan atabilmek için üye ve sebep belirtmelisin!`');
        }

        // Pozisyon kontrolü
        if (requesterMember && member.id !== guild.ownerId && requesterMember.roles.highest.position <= member.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!member.kickable) {
            return sendError('`Bu kullanıcıyı rol hiyerarşisi nedeniyle sunucudan atamıyorum!`');
        }

        // MONGODB (Mongoose) SİCİL KAYDI
        const sicilData = {
            Yetkili: author.id,
            Tip: 'KICK',
            Sebep: reason,
            Zaman: Date.now()
        };

        try {
            const targetTag = member.user.tag;
            const targetId = member.id;

            await member.kick(reason);

            if (client.Sicil) {
                await client.Sicil.findOneAndUpdate(
                    { memberId: targetId },
                    { $push: { sicil: sicilData } },
                    { upsert: true, new: true }
                );
            }

            const kickEmbed = new EmbedBuilder()
                .setColor('#FFA500')
                .setTitle('Kullanıcı Sunucudan Atıldı')
                .setDescription(`${member} (\`${targetId}\`) sunucudan atıldı.`)
                .setImage('https://c.tenor.com/LHPd4SzpeU8AAAAC/tenor.gif')
                .addFields(
                    { name: 'Sebep', value: reason },
                    { name: 'Komutu Kullanan', value: `<@${author.id}>`, inline: true },
                    { name: 'Kanal', value: `${channel}`, inline: true },
                    { name: 'Komut', value: `/kick ${targetId}`, inline: true }
                )
                .setAuthor({ name: author.tag, iconURL: author.displayAvatarURL({ extension: 'png' }) })
                .setTimestamp();

            const logChannelId = id.Kick?.kicklogkanalid;
            const logChannel = logChannelId ? client.channels.cache.get(logChannelId) : null;

            const successMessage = `\`${targetTag}\` başarıyla atıldı!`;
            if (isSlash) {
                await interactionOrMessage.reply({ content: successMessage, embeds: [kickEmbed] });
            } else {
                await interactionOrMessage.reply({ embeds: [kickEmbed] });
                const successEmoji = id.Emojiler?.başarılıemojiid;
                if (successEmoji) {
                    await interactionOrMessage.react(successEmoji).catch(() => {});
                }
            }

            if (logChannel) {
                await logChannel.send({ embeds: [kickEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Kick işlemi sırasında bir hata oluştu:', error);
            return sendError('`Kick işlemi sırasında bir hata oluştu!`', 9000);
        }
    },
};
