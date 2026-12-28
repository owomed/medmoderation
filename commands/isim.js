const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');

const toRoleArray = (val) => Array.isArray(val) ? val : (val ? [val] : []);

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('isim')
        .setDescription('Kullanıcının veya kendi takma adınızı değiştirir.')
        .addStringOption(option =>
            option.setName('yeni_isim')
                .setDescription('Ayarlamak istediğiniz yeni takma ad.')
                .setRequired(true))
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('İsmini değiştirmek istediğiniz kullanıcı. (Boş bırakırsanız kendi isminiz değişir)')
                .setRequired(false)),

    // Hem slash hem de prefix için çalışacak ana fonksiyon
    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        const selfChangeRoles = toRoleArray(id.İsim?.selfChangeRoles);
        const manageRoles = toRoleArray(id.İsim?.manageRoles);

        let targetMember, newName, author, channel;

        if (isSlash) {
            author = interactionOrMessage.user;
            channel = interactionOrMessage.channel;
            const targetUser = interactionOrMessage.options.getUser('kullanıcı');
            targetMember = targetUser
                ? (interactionOrMessage.options.getMember('kullanıcı') || await guild.members.fetch(targetUser.id).catch(() => null))
                : null;
            newName = interactionOrMessage.options.getString('yeni_isim', true).trim();
        } else {
            author = interactionOrMessage.author;
            channel = interactionOrMessage.channel;

            const rawFirst = args[0]?.replace(/[<@!>]/g, '');
            const mentioned = interactionOrMessage.mentions.members.first();
            const fetchedById = (!mentioned && rawFirst && /^\d{17,20}$/.test(rawFirst))
                ? await guild.members.fetch(rawFirst).catch(() => null)
                : null;

            targetMember = mentioned || fetchedById || null;
            newName = targetMember ? args.slice(1).join(' ').trim() : args.join(' ').trim();
        }

        const sendError = async (content) => {
            if (isSlash) {
                const payload = { content, flags: MessageFlags.Ephemeral };
                return interactionOrMessage.replied || interactionOrMessage.deferred
                    ? interactionOrMessage.followUp(payload)
                    : interactionOrMessage.reply(payload);
            }
            return interactionOrMessage.reply(content);
        };

        const sendSuccess = async (embed) => {
            if (isSlash) {
                return interactionOrMessage.reply({ embeds: [embed] });
            }
            return interactionOrMessage.reply({ embeds: [embed] });
        };

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);
        if (!requesterMember || !botMember) return;

        // Yetki kontrolü
        const hasSelfChangePermission = requesterMember.roles.cache.some(role => selfChangeRoles.includes(role.id));
        const hasManagePermission = requesterMember.roles.cache.some(role => manageRoles.includes(role.id));

        if (!hasSelfChangePermission && !hasManagePermission) {
            return sendError('Bu komutu kullanma izniniz yok.');
        }

        // Botun rol yetkisi kontrolü
        if (!botMember.permissions.has(PermissionsBitField.Flags.ManageNicknames)) {
            return sendError('`Botun takma adları yönetme izni yok.`');
        }

        if (!newName || newName.length > 32) {
            return sendError('`Yeni isim 1-32 karakter arasında olmalıdır.`');
        }

        // Kendi ismini değiştirme modu
        if (!targetMember) {
            if (!hasSelfChangePermission && !hasManagePermission) {
                return sendError('`Kendi isminizi değiştirmek için gerekli yetkiye sahip değilsiniz.`');
            }

            if (requesterMember.id !== guild.ownerId && botMember.roles.highest.position <= requesterMember.roles.highest.position) {
                return sendError('`Botun rolü, sizin rolünüzden daha yüksek olmalı.`');
            }

            try {
                await requesterMember.setNickname(newName);
                const embed = new EmbedBuilder()
                    .setColor('#00ff00')
                    .setTitle('İsim Değiştirildi')
                    .setDescription(`İsminiz başarıyla **${newName}** olarak değiştirildi.`);

                return sendSuccess(embed);
            } catch (error) {
                console.error('İsim değiştirme hatası:', error);
                return sendError('`İsim değiştirilirken bir hata oluştu.`');
            }
        }

        // Başka bir kullanıcının ismini değiştirme modu
        if (!hasManagePermission) {
            return sendError('`Başka bir kullanıcının ismini değiştirmek için gerekli yetkiye sahip değilsiniz.`');
        }

        if (targetMember.id === guild.ownerId || botMember.roles.highest.position <= targetMember.roles.highest.position) {
            return sendError('`Botun rolü, hedef kullanıcının rolünden daha yüksek olmalı.`');
        }

        try {
            await targetMember.setNickname(newName);
            const embed = new EmbedBuilder()
                .setColor('#00ff00')
                .setTitle('İsim Değiştirildi')
                .setDescription(`${targetMember} kullanıcısının ismi başarıyla **${newName}** olarak değiştirildi.`);

            return sendSuccess(embed);
        } catch (error) {
            console.error('İsim değiştirme hatası:', error);
            return sendError('`İsim değiştirilirken bir hata oluştu.`');
        }
    },

    // Prefix komutu bilgisi
    name: 'isim',
    description: 'Kullanıcının veya kendi takma adınızı değiştirir.',
    aliases: ['takmaad'],
};
