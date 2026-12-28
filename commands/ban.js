const { SlashCommandBuilder, EmbedBuilder, GuildMember, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    name: 'ban',
    aliases: ['yasakla'],
    data: new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Belirtilen kullanıcıyı sunucudan yasaklar.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Yasaklanacak kullanıcı veya kullanıcı ID si.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Yasaklama sebebi.')
                .setRequired(true)),

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        const rawBanRoles = id.Ban?.banyetkiliid;
        const banYetkiliRolleri = Array.isArray(rawBanRoles)
            ? rawBanRoles
            : (rawBanRoles ? [rawBanRoles] : []);

        let member, reason, targetId, author;

        if (isSlash) {
            author = interactionOrMessage.user;
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            targetId = targetUser.id;
            member = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetId).catch(() => null);
            reason = interactionOrMessage.options.getString('sebep', true);
        } else {
            author = interactionOrMessage.author;
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            targetId = interactionOrMessage.mentions.members.first()?.id || rawTarget;
            member = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
            reason = args.slice(1).join(' ').trim();
        }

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

        // Yetki kontrolü
        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const hasRolePermission = Boolean(requesterMember?.roles.cache.some(role => banYetkiliRolleri.includes(role.id)));
        const isBotOwner = author.id === ayar.sahip;

        if (!hasRolePermission && !isBotOwner) {
            return sendError('`Bu komudu kullanmak için gerekli yetkili role sahip değilsin!`');
        }

        // Bot yetki kontrolü
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);
        if (!botMember.permissions.has(PermissionsBitField.Flags.BanMembers)) {
            return sendError('`Botun bu komudu kullanmak için gerekli izinlere sahip değil!`');
        }

        // Sebep ve hedef kontrolü
        if (!targetId || !/^\d{17,20}$/.test(targetId) || !reason) {
            return sendError('`Banlayabilmek için üye veya ID ve sebep belirtmelisin!`');
        }

        // Pozisyon kontrolü
        if (member instanceof GuildMember && requesterMember && requesterMember.roles.highest.position <= member.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (member instanceof GuildMember && !member.bannable) {
            return sendError('`Bu kullanıcıyı rol hiyerarşisi nedeniyle yasaklayamıyorum!`');
        }

        let userToBan;
        if (member) {
            userToBan = member.user;
        } else {
            try {
                userToBan = await client.users.fetch(targetId);
            } catch {
                return sendError('`Geçerli bir kullanıcı veya ID belirtmedin!`');
            }
        }

        try {
            await guild.members.ban(userToBan.id, { reason });

            // MongoDB (Mongoose) sicil kaydı
            const sicilData = {
                Yetkili: author.id,
                Tip: 'BAN',
                Sebep: reason,
                Zaman: Date.now()
            };

            if (client.Sicil) {
                await client.Sicil.findOneAndUpdate(
                    { memberId: userToBan.id },
                    { $push: { sicil: sicilData } },
                    { upsert: true, new: true }
                );
            }

            const banEmbed = new EmbedBuilder()
                .setColor('#FF0000')
                .setTitle('Kullanıcı Yasaklandı')
                .setDescription(`${userToBan.tag || userToBan.username} (\`${userToBan.id}\`) sunucudan yasaklandı.`)
                .setImage('https://c.tenor.com/ai7K4FV5RiEAAAAC/tenor.gif')
                .addFields(
                    { name: 'Sebep', value: reason },
                    { name: 'Yasaklayan Yetkili', value: `<@${author.id}>`, inline: true }
                )
                .setTimestamp()
                .setFooter({ text: `${author.tag}`, iconURL: author.displayAvatarURL({ extension: 'png' }) });

            const logChannelId = id.Ban?.banlogkanalid;
            const logChannel = logChannelId ? client.channels.cache.get(logChannelId) : null;
            if (logChannel) {
                await logChannel.send({ embeds: [banEmbed] }).catch(() => {});
            }

            const successMsg = `\`${userToBan.tag || userToBan.username}\` adlı kullanıcı başarıyla banlandı.`;
            if (isSlash) {
                return interactionOrMessage.reply({ content: successMsg });
            }
            return interactionOrMessage.reply(successMsg);
        } catch (error) {
            console.error('Komut çalıştırma hatası:', error);
            return sendError('`Bir hata oluştu veya kullanıcı zaten banlanmış olabilir!`');
        }
    }
};
