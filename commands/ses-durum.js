const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('nerede')
        .setDescription('Etiketlenen üyenin ses kanalındaki durumunu gösterir.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Ses durumuna bakılacak kullanıcı.')
                .setRequired(true)),

    // Prefix komut bilgisi
    name: 'nerede',
    aliases: ['ses-bilgi', 'sesbilgi', 'ses-durum', 'sesdurum'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        let member, author;

        if (isSlash) {
            author = interactionOrMessage.user;
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            member = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
        } else {
            author = interactionOrMessage.author;
            const rawTarget = args[0]?.replace(/[<@!>]/g, '');
            member = interactionOrMessage.mentions.members.first()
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

        const rawRoleIds = id.Roles?.roleyetkiliid;
        const yetkiliRolleri = Array.isArray(rawRoleIds)
            ? rawRoleIds
            : (rawRoleIds ? [rawRoleIds] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);

        // Yetki kontrolü (Sadece Rol ve Sahip)
        if (!requesterMember?.roles.cache.some(r => yetkiliRolleri.includes(r.id)) && author.id !== ayar.sahip) {
            return sendError('`Bu komudu kullanmak için gerekli yetkili role sahip değilsin!`');
        }

        // Üye kontrolü
        if (!member) {
            return sendError('`Ses durumuna bakmak istediğiniz üyeyi belirtiniz!`');
        }

        // Ses kanalı kontrolü
        const voiceChannel = member.voice?.channel;
        if (!voiceChannel) {
            return sendError('`Üye ses kanalında bulunmamaktadır!`');
        }

        // Durumları kontrol et
        const isMuted = member.voice.selfMute || member.voice.serverMute;
        const isDeafened = member.voice.selfDeaf || member.voice.serverDeaf;

        const micStatus = isMuted ? 'Kapalı 🔇' : 'Açık 🎤';
        const deafStatus = isDeafened ? 'Kapalı 🎧' : 'Açık 👂';
        const streamStatus = member.voice.streaming ? 'Açık 🔴' : 'Kapalı 🟢';
        const cameraStatus = member.voice.selfVideo ? 'Açık 📷' : 'Kapalı ⚫';

        const replyMessage = `\`Etiketlenen üye ${voiceChannel.name} adlı ses kanalında. Kullanıcının mikrofon durumu (${micStatus}), kulaklık durumu (${deafStatus}), yayın durumu (${streamStatus}) ve kamera durumu (${cameraStatus}) şeklindedir.\``;

        if (isSlash) {
            await interactionOrMessage.reply({ content: replyMessage });
        } else {
            const msg = await interactionOrMessage.reply(replyMessage);
            setTimeout(() => msg.delete().catch(() => {}), 7000);
        }
    }
};
