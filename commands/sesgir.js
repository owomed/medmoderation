const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, ChannelType, MessageFlags } = require('discord.js');
const { joinVoiceChannel, entersState, VoiceConnectionStatus } = require('@discordjs/voice');
const idler = require('../Settings/idler.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('sesgir')
        .setDescription('Botu belirli bir ses kanalına bağlar.'),

    // Prefix komut bilgisi
    name: 'sesgir',
    aliases: ['sesgir'],

    async execute(interactionOrMessage) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        // Botun bağlanacağı kanalın ID'si (idler.json'a dokunmadan mevcut ID korundu)
        const targetChannelId = '1235643294973956158';
        const targetChannel = guild.channels.cache.get(targetChannelId)
            || await guild.channels.fetch(targetChannelId).catch(() => null);

        const sendError = async (content, msTime = 5000) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.editReply({ content }).catch(() => {})
                    : interactionOrMessage.reply(payload);
            }
            const msg = await interactionOrMessage.reply(content);
            setTimeout(() => msg.delete().catch(() => {}), msTime);
            return msg;
        };

        const botMember = guild.members.me || await guild.members.fetch(interactionOrMessage.client.user.id).catch(() => null);
        if (!botMember) {
            return sendError('`Bot sunucu üyesi bilgisi alınamadı.`');
        }

        // Kanal kontrolü ve izinler
        if (!targetChannel || targetChannel.type !== ChannelType.GuildVoice) {
            return sendError('`Belirtilen ID\'de geçerli bir ses kanalı bulunamadı.`');
        }

        const permissions = targetChannel.permissionsFor(botMember);
        if (!permissions?.has(PermissionsBitField.Flags.Connect) || !permissions?.has(PermissionsBitField.Flags.Speak)) {
            return sendError('`Belirtilen kanala bağlanmak için gerekli izinlere sahip değilim.`');
        }

        // Eğer bot zaten ses kanalındaysa
        if (botMember.voice?.channelId === targetChannel.id) {
            return sendError('`Zaten bu ses kanalına bağlıyım!`');
        }

        if (botMember.voice?.channel) {
            return sendError('`Zaten bir ses kanalına bağlıyım!`');
        }

        try {
            if (isSlash) {
                await interactionOrMessage.deferReply();
            }

            const connection = joinVoiceChannel({
                channelId: targetChannel.id,
                guildId: guild.id,
                adapterCreator: guild.voiceAdapterCreator,
                selfDeaf: false,
                selfMute: false,
            });

            connection.on(VoiceConnectionStatus.Disconnected, async () => {
                try {
                    await Promise.race([
                        entersState(connection, VoiceConnectionStatus.Signalling, 5000),
                        entersState(connection, VoiceConnectionStatus.Connecting, 5000),
                    ]);
                } catch {
                    connection.destroy();
                }
            });

            await entersState(connection, VoiceConnectionStatus.Ready, 30000);

            const successEmbed = new EmbedBuilder()
                .setColor('#00FF00')
                .setDescription(`Başarıyla ${targetChannel} ses kanalına bağlandım.`);

            if (isSlash) {
                await interactionOrMessage.editReply({ embeds: [successEmbed] });
            } else {
                await interactionOrMessage.reply({ embeds: [successEmbed] });
            }
            console.log(`Bot ${targetChannel.name} kanalına bağlandı.`);
        } catch (error) {
            console.error('Ses kanalına bağlanırken bir hata oluştu:', error);
            return sendError('`Ses kanalına bağlanırken bir hata oluştu.`');
        }
    }
};
