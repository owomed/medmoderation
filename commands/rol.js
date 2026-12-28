const { SlashCommandBuilder, PermissionsBitField, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

module.exports = {
    // Slash komutu verisi
    data: new SlashCommandBuilder()
        .setName('rol')
        .setDescription('Belirtilen üyeye rol verir veya alır.')
        .addSubcommand(subcommand =>
            subcommand
                .setName('ver')
                .setDescription('Belirtilen üyeye rol verir.')
                .addUserOption(option =>
                    option.setName('kullanıcı')
                        .setDescription('Rol verilecek kullanıcı.')
                        .setRequired(true))
                .addRoleOption(option =>
                    option.setName('rol')
                        .setDescription('Verilecek rol.')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('al')
                .setDescription('Belirtilen üyeden rol alır.')
                .addUserOption(option =>
                    option.setName('kullanıcı')
                        .setDescription('Rolü alınacak kullanıcı.')
                        .setRequired(true))
                .addRoleOption(option =>
                    option.setName('rol')
                        .setDescription('Alınacak rol.')
                        .setRequired(true))),

    // Prefix komut bilgisi
    name: 'rol',
    aliases: ['r'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        const guild = interactionOrMessage.guild;
        if (!guild) return;

        let user, role, action, author;

        if (isSlash) {
            action = interactionOrMessage.options.getSubcommand();
            const targetUser = interactionOrMessage.options.getUser('kullanıcı', true);
            user = interactionOrMessage.options.getMember('kullanıcı')
                || await guild.members.fetch(targetUser.id).catch(() => null);
            role = interactionOrMessage.options.getRole('rol', true);
            author = interactionOrMessage.user;
        } else {
            action = args[0]?.toLowerCase();
            const rawUserId = args[1]?.replace(/[<@!>]/g, '');
            const rawRoleId = args[2]?.replace(/[<@&>]/g, '');

            user = interactionOrMessage.mentions.members.first()
                || (rawUserId && /^\d{17,20}$/.test(rawUserId)
                    ? await guild.members.fetch(rawUserId).catch(() => null)
                    : null);
            role = interactionOrMessage.mentions.roles.first()
                || (rawRoleId && /^\d{17,20}$/.test(rawRoleId)
                    ? (guild.roles.cache.get(rawRoleId) || await guild.roles.fetch(rawRoleId).catch(() => null))
                    : null);
            author = interactionOrMessage.author;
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

        const rawManageRoles = id.İsim?.manageRoles;
        const yetkiliRolleri = Array.isArray(rawManageRoles)
            ? rawManageRoles
            : (rawManageRoles ? [rawManageRoles] : []);

        const requesterMember = interactionOrMessage.member || await guild.members.fetch(author.id).catch(() => null);
        const botMember = guild.members.me || await guild.members.fetch(client.user.id);

        // Yetki kontrolü (Sadece Rol ve Sahip)
        if (!requesterMember?.roles.cache.some(r => yetkiliRolleri.includes(r.id)) && author.id !== ayar.sahip) {
            return sendError('`Bu komudu kullanmak için gerekli yetkili role sahip değilsin!`');
        }

        if (!botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return sendError('`Botun rolleri yönetme yetkisi yok!`');
        }

        // Argüman ve pozisyon kontrolü
        if (!user || !role || (action !== 'ver' && action !== 'al')) {
            return sendError('`Lütfen geçerli bir işlem (ver/al), üye ve rol belirtin!`');
        }

        if (requesterMember.id !== guild.ownerId && requesterMember.roles.highest.position <= user.roles.highest.position) {
            return sendError('`Etiketlediğin üye senden üst veya senle aynı pozisyonda!`');
        }

        if (botMember.roles.highest.position <= role.position) {
            return sendError('`Botun bu role işlem yapabilmesi için rolünün bu rolden üstte olması gerekir!`');
        }

        try {
            if (action === 'ver') {
                if (user.roles.cache.has(role.id)) {
                    return sendError('`Etiketlenen üyede bu rol zaten bulunuyor!`');
                }
                await user.roles.add(role.id);
                const successMessage = `\`${user.user.tag}\` kişisine başarıyla \`${role.name}\` rolünü verdim.`;
                return interactionOrMessage.reply({ content: successMessage });
            }

            if (action === 'al') {
                if (!user.roles.cache.has(role.id)) {
                    return sendError('`Etiketlenen üyede bu rol bulunmamaktadır!`');
                }
                await user.roles.remove(role.id);
                const successMessage = `\`${user.user.tag}\` kişisinden başarıyla \`${role.name}\` rolünü aldım.`;
                return interactionOrMessage.reply({ content: successMessage });
            }
        } catch (error) {
            console.error('Rol işlemi sırasında bir hata oluştu:', error);
            return sendError('`Rol işlemi sırasında bir hata oluştu.`');
        }
    }
};
