const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('jail')
        .setDescription('Belirtilen kullanıcıyı jaile atar.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Jaile atılacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Jail sebebi.')
                .setRequired(true)),

    // Prefix komutu bilgisi
    name: 'jail',
    description: 'Belirtilen kullanıcıyı jaile atar.',
    aliases: [],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        // Yetkili rol ID'lerini al (idler.json yapısına dokunmadan)
        const jailyetkiliRolleri = id.Jail?.jailyetkiliid;
        const jailRolID = id.Jail?.jailrolid;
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

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);

        const roleList = Array.isArray(jailyetkiliRolleri) ? jailyetkiliRolleri : (jailyetkiliRolleri ? [jailyetkiliRolleri] : []);
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(role => roleList.includes(role.id))) ||
            author.id === botSahipID;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli yetkili role sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return sendError('`Botun rolleri yönetme yetkisi yok!`');
        }

        if (!member || !reason) {
            return sendError('`Jaile atabilmek için üye ve sebep belirtmelisin!`');
        }

        if (!jailRolID) {
            return sendError('`Jail rol ID ayarı bulunamadı.`');
        }

        if (member.roles.cache.has(jailRolID)) {
            return sendError('`Etiketlenen üye zaten jailde!`');
        }

        if (requesterMember && member.id !== guild.ownerId && requesterMember.roles.highest.position <= member.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!member.manageable) {
            return sendError('`Bu kullanıcının rollerini yönetemiyorum (rol hiyerarşisi).`');
        }

        // 1. Kullanıcının rollerini al ve kaydet
        const oldRoles = member.roles.cache
            .filter(r => r.id !== guild.id)
            .map(role => role.id);

        try {
            if (client.Askida) {
                await client.Askida.findOneAndUpdate(
                    { memberId: member.id },
                    {
                        roles: oldRoles,
                        kaynak: 'JAIL'
                    },
                    { upsert: true, new: true, strict: false }
                );
            }

            // 2. Kullanıcının tüm rollerini silip jail rolünü ver
            await member.roles.set([jailRolID]);

            // 3. Sicil kaydını ekle
            const sicilData = {
                Yetkili: author.id,
                Tip: 'JAIL',
                Sebep: reason,
                Zaman: Date.now()
            };

            if (client.Sicil) {
                await client.Sicil.findOneAndUpdate(
                    { memberId: member.id },
                    { $push: { sicil: sicilData } },
                    { upsert: true, new: true }
                );
            }

            const jailEmbed = new EmbedBuilder()
                .setColor('#1E1F22')
                .setTitle('Kullanıcı Hapse Atıldı')
                .setDescription(`${member} kişisi jaile atıldı. <@&${jailRolID}> rolü verildi.`)
                .addFields(
                    { name: 'Sebep', value: reason },
                    { name: 'Komutu Kullanan', value: `<@${author.id}>`, inline: true },
                    { name: 'Kanal', value: `${channel}`, inline: true },
                    { name: 'Komut', value: `/jail ${member.user.id}`, inline: true }
                )
                .setAuthor({ name: author.tag, iconURL: author.displayAvatarURL({ extension: 'png' }) })
                .setTimestamp();

            const logChannelId = id.Jail?.jaillogkanalid;
            const logChannel = logChannelId ? client.channels.cache.get(logChannelId) : null;

            const successMessage = `\`${member.user.tag}\` başarıyla jaile atıldı!`;
            if (isSlash) {
                await interactionOrMessage.reply({ content: successMessage, embeds: [jailEmbed] });
            } else {
                await interactionOrMessage.reply(successMessage);
                await channel.send({ embeds: [jailEmbed] });
            }

            if (logChannel) {
                await logChannel.send({ embeds: [jailEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Jail işlemi sırasında bir hata oluştu:', error);
            return sendError('`Jail işlemi sırasında bir hata oluştu.`');
        }
    }
};
