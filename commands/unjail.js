const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
// const db = require('quick.db'); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('unjail')
        .setDescription('Bir kullanıcının jailini kaldırır.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Jaili kaldırılacak kullanıcı.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'unjail',
    aliases: ['jail-kaldır', 'jailkaldır'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
        const guild = interactionOrMessage.guild;
        const client = interactionOrMessage.client;
        if (!guild) return;

        let targetMember;
        if (isSlash) {
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            targetMember = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
        } else {
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            targetMember = interactionOrMessage.mentions.members.first()
                || (rawTarget && /^\d{17,20}$/.test(rawTarget)
                    ? await guild.members.fetch(rawTarget).catch(() => null)
                    : null);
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

        const rawJailRoles = id.Jail?.jailyetkiliid;
        const jailYetkiliRolleri = Array.isArray(rawJailRoles)
            ? rawJailRoles
            : (rawJailRoles ? [rawJailRoles] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);

        // Yetki kontrolü
        const isAuthorized =
            Boolean(requesterMember?.roles.cache.some(r => jailYetkiliRolleri.includes(r.id))) ||
            Boolean(requesterMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) ||
            author.id === ayar.sahip;

        if (!isAuthorized) {
            return sendError('`Bu komudu kullanmak için gerekli izinlere sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return sendError('`Botun rolleri yönetme yetkisi yok!`');
        }

        if (!targetMember) {
            return sendError('`Jailden çıkarabilmek için bir üye belirtmelisin!`');
        }

        const jailRoleId = id.Jail?.jailrolid;
        if (!jailRoleId) {
            return sendError('`Jail rol ID ayarı bulunamadı.`');
        }

        if (!targetMember.roles.cache.has(jailRoleId)) {
            return sendError('`Etiketlenen üye zaten jailde bulunmuyor!`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!targetMember.manageable) {
            return sendError('`Bu kullanıcıya rol hiyerarşisi nedeniyle işlem yapamıyorum!`');
        }

        try {
            // MONGODB (Mongoose) İŞLEMLERİ
            const askidaData = client.Askida
                ? await client.Askida.findOne({ memberId: targetMember.id, kaynak: 'JAIL' })
                : null;
            const savedRoles = Array.isArray(askidaData?.roles) ? askidaData.roles : null;

            if (savedRoles && savedRoles.length > 0) {
                const validRoles = savedRoles.filter(roleId => {
                    const roleObj = guild.roles.cache.get(roleId);
                    return roleObj
                        && roleObj.id !== guild.id
                        && roleObj.id !== jailRoleId
                        && !roleObj.managed
                        && roleObj.position < botMember.roles.highest.position;
                });

                await targetMember.roles.set(validRoles, `Unjail yetkili: ${author.tag || author.id}`)
                    .catch(err => console.error('Roller geri verilirken hata oluştu:', err));
            } else {
                await targetMember.roles.remove(jailRoleId, `Unjail yetkili: ${author.tag || author.id}`)
                    .catch(err => console.error('Jail rolü kaldırılırken hata oluştu:', err));
            }

            if (client.Askida) {
                await client.Askida.deleteOne({ memberId: targetMember.id, kaynak: 'JAIL' });
            }

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setTitle('Jail Kaldırıldı')
                .setDescription(`${targetMember} kullanıcısının jailliği başarıyla kaldırıldı ve eski rolleri geri verildi.`);

            if (isSlash) {
                await interactionOrMessage.reply({ embeds: [successEmbed] });
            } else {
                const msg = await interactionOrMessage.reply({ embeds: [successEmbed] });
                setTimeout(() => msg.delete().catch(() => {}), 9000);
                await interactionOrMessage.react('✅').catch(() => {});
            }

            const logChannelId = id.Jail?.jaillogkanalid;
            const logChannel = logChannelId
                ? (guild.channels.cache.get(logChannelId) || await guild.channels.fetch(logChannelId).catch(() => null))
                : null;

            if (logChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#f4a460')
                    .setTitle('Jail Kaldırıldı')
                    .addFields(
                        { name: 'Kullanıcı', value: `${targetMember} (\`${targetMember.id}\`)`, inline: true },
                        { name: 'Yetkili', value: `${author} (\`${author.id}\`)`, inline: true }
                    )
                    .setTimestamp();
                await logChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
        } catch (error) {
            console.error('Unjail işlemi sırasında bir hata oluştu:', error);
            return sendError('`Unjail işlemi sırasında bir hata oluştu.`');
        }
    }
};
