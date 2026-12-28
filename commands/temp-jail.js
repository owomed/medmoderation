const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const ms = require('ms');
// const db = require('quick.db'); // quick.db kaldırıldı
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('tempjail')
        .setDescription('Bir kullanıcıyı belirtilen süre boyunca geçici olarak jaile atar.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Jaile atılacak kullanıcı.')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('süre')
                .setDescription('Jail süresi (örn: 1m, 1h, 1d).')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('sebep')
                .setDescription('Jail sebebi.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'tempjail',
    aliases: ['sürelijail', 'süreli-jail', 'temp-jail'],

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

        if (!targetMember || !duration || !reason) {
            return sendError('`Jaile atmak için üye, süre(1s,1m,1h,1d) ve sebep belirtmelisin!`');
        }

        const durationMs = typeof ms === 'function' ? ms(duration) : NaN;
        if (!Number.isFinite(durationMs) || durationMs <= 0) {
            return sendError('`Geçerli bir süre belirtmelisin! (örn: 1m, 1h, 1d)`');
        }

        const jailRoleId = id.Jail?.jailrolid;
        if (!jailRoleId) {
            return sendError('`Jail rol ID ayarı bulunamadı.`');
        }

        if (targetMember.roles.cache.has(jailRoleId)) {
            return sendError('`Etiketlenen üye zaten jailde!`');
        }

        if (requesterMember && targetMember.id !== guild.ownerId && requesterMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Etiketlediğin kullanıcı senden üst veya senle aynı pozisyonda!`');
        }

        if (!targetMember.manageable) {
            return sendError('`Bu kullanıcıya rol hiyerarşisi nedeniyle jail uygulayamıyorum!`');
        }

        const jailLogChannelId = id.Jail?.jaillogkanalid;

        try {
            // Kullanıcının mevcut rollerini al (jail rolü ve @everyone hariç)
            const oldRoles = targetMember.roles.cache
                .filter(r => r.id !== guild.id && r.id !== jailRoleId && r.position < botMember.roles.highest.position && !r.managed)
                .map(r => r.id);

            // MONGODB (Mongoose) İŞLEMLERİ
            const sicilData = {
                Yetkili: author.id,
                Tip: 'TEMPJAIL',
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

            if (client.Askida) {
                await client.Askida.findOneAndUpdate(
                    { memberId: targetMember.id },
                    {
                        roles: oldRoles,
                        kaynak: 'JAIL'
                    },
                    { upsert: true, new: true }
                );
            }

            // Rol ataması
            await targetMember.roles.set([jailRoleId], `Tempjail (${duration}): ${reason}`);

            const successMessage = `\`${targetMember.user.tag}\` kullanıcısı başarıyla \`${duration}\` boyunca jaile atıldı.`;
            await interactionOrMessage.reply({ content: successMessage });

            const jailLogChannel = jailLogChannelId
                ? (guild.channels.cache.get(jailLogChannelId) || await guild.channels.fetch(jailLogChannelId).catch(() => null))
                : null;

            if (jailLogChannel?.isTextBased?.()) {
                const logEmbed = new EmbedBuilder()
                    .setColor('#FF5555')
                    .setTitle('Geçici Jail')
                    .setDescription(
                        `**Kullanıcı:** ${targetMember} (\`${targetMember.id}\`)\n` +
                        `**Yetkili:** ${author} (\`${author.id}\`)\n` +
                        `**Sebep:** \`${reason}\`\n` +
                        `**Süre:** \`${duration}\``
                    )
                    .setTimestamp();
                await jailLogChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }

            // Jail süresi bittiğinde
            setTimeout(async () => {
                try {
                    const member = await guild.members.fetch(targetMember.id).catch(() => null);
                    if (!member || !member.roles.cache.has(jailRoleId)) return;

                    const askidaData = client.Askida
                        ? await client.Askida.findOne({ memberId: member.id, kaynak: 'JAIL' })
                        : null;
                    const savedRoles = Array.isArray(askidaData?.roles) ? askidaData.roles : null;

                    if (savedRoles && savedRoles.length > 0) {
                        const currentBot = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);
                        const validRoles = savedRoles.filter(roleId => {
                            const roleObj = guild.roles.cache.get(roleId);
                            return roleObj && roleObj.id !== guild.id && roleObj.id !== jailRoleId && !roleObj.managed
                                && (!currentBot || roleObj.position < currentBot.roles.highest.position);
                        });

                        await member.roles.set(validRoles, 'Tempjail süresi doldu');
                        if (client.Askida) {
                            await client.Askida.deleteOne({ memberId: member.id, kaynak: 'JAIL' });
                        }
                    } else {
                        await member.roles.remove(jailRoleId, 'Tempjail süresi doldu');
                    }

                    const unjailEmbed = new EmbedBuilder()
                        .setColor('#55FF55')
                        .setTitle('Geçici Jail Sona Erdi')
                        .setDescription(`${member} kullanıcısının jailliği sona erdi. Otomatik olarak rolleri geri verildi.`);

                    if (jailLogChannel?.isTextBased?.()) {
                        await jailLogChannel.send({ embeds: [unjailEmbed] }).catch(() => {});
                    }
                } catch (timeoutError) {
                    console.error('Tempjail rollback hatası:', timeoutError);
                }
            }, durationMs);
        } catch (error) {
            console.error('Tempjail komutu hatası:', error);
            return sendError('`Kullanıcı jaile atılırken bir hata oluştu.`');
        }
    }
};
