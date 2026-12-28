const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const id = require('../Settings/idler.json');
const ayar = require('../Settings/config.json');

const yetkiliRolleri = [
    "1189127683653783552", "1236282803675467776", "1236290869716455495",
    "833410743951949825", "1236297871020658751", "1238576058119487539",
    "1236294590626267197", "1236314485547860069", "1236317902295138304",
    "1236394142788091995", "1238598132745506856", "1238598537948954824",
    "1234829842889838643", "1236391984415903815", "1236395447711694940",
    "1236396201180659803"
];

const askidaRolID = "1267447176422752360";

module.exports = {
    data: new SlashCommandBuilder()
        .setName('askıda')
        .setDescription('Belirtilen kullanıcıyı askıya alır veya askıdan çıkarır.')
        .addUserOption(option =>
            option.setName('kullanıcı')
                .setDescription('Askıya alınacak veya askıdan çıkarılacak kullanıcı.')
                .setRequired(true)),
    name: 'askıda',
    aliases: ['askida'],

    async execute(interactionOrMessage, args = []) {
        const isSlash = Boolean(interactionOrMessage.isChatInputCommand?.() || interactionOrMessage.isCommand?.());
        const client = interactionOrMessage.client;
        let replied = false;

        try {
            if (isSlash) {
                await interactionOrMessage.deferReply({ flags: MessageFlags.Ephemeral });
                replied = true;
            }

            const guild = interactionOrMessage.guild;
            const author = isSlash ? interactionOrMessage.user : interactionOrMessage.author;
            const channel = interactionOrMessage.channel;
            const callerMember = interactionOrMessage.member || await guild?.members.fetch(author.id).catch(() => null);

            let member = null;
            if (isSlash) {
                member = interactionOrMessage.options.getMember('kullanıcı');
            } else {
                const rawId = args[0]?.replace(/[<@!>]/g, '');
                member = interactionOrMessage.mentions.members.first()
                    || (rawId ? await guild.members.fetch(rawId).catch(() => null) : null);
            }

            const yetkiliAlimRolID = id.YetkiliAlim?.yetkilialim;
            const botSahipID = ayar.sahip;

            const isAuthorized = author.id === botSahipID || Boolean(callerMember?.roles.cache.has(yetkiliAlimRolID));

            if (!isAuthorized) {
                const replyMessage = '`Bu komutu sadece bot sahibi veya yetkili alım rolüne sahip kişiler kullanabilir.`';
                return replied
                    ? interactionOrMessage.editReply({ content: replyMessage })
                    : interactionOrMessage.reply({ content: replyMessage, flags: MessageFlags.Ephemeral });
            }

            if (!member) {
                const replyMessage = '`Lütfen geçerli bir kullanıcı etiketleyin.`';
                return replied
                    ? interactionOrMessage.editReply({ content: replyMessage })
                    : interactionOrMessage.reply({ content: replyMessage, flags: MessageFlags.Ephemeral });
            }

            const memberId = member.id;
            const askidaRecord = await client.Askida.findOne({ memberId });

            // Kullanıcı zaten askıdaysa (Askıdan Çıkarma İşlemi)
            if (askidaRecord) {
                if (!member.roles.cache.has(askidaRolID)) {
                    await askidaRecord.deleteOne();
                    const replyContent = `${member} kullanıcısı zaten askıda değil. Veri tabanındaki fazladan kayıt temizlendi.`;
                    return replied
                        ? interactionOrMessage.editReply({ content: replyContent })
                        : channel.send(replyContent);
                }

                const rolesToRestore = Array.isArray(askidaRecord.roles) ? askidaRecord.roles : [];
                if (rolesToRestore.length > 0) {
                    await member.roles.add(rolesToRestore).catch(err => console.error('Askı rolleri geri verilemedi:', err));
                }
                await member.roles.remove(askidaRolID).catch(err => console.error('Askı rolü kaldırılamadı:', err));
                await askidaRecord.deleteOne();

                const replyContent = `${member} \`kullanıcısının rolleri geri verildi ve askıdan çıkarıldı.\``;
                return replied
                    ? interactionOrMessage.editReply({ content: replyContent })
                    : channel.send(replyContent);
            }

            // Kullanıcı askıda değilse (Askıya Alma İşlemi)
            const alinacakRoller = member.roles.cache
                .filter(r => yetkiliRolleri.includes(r.id))
                .map(r => r.id);

            if (alinacakRoller.length === 0) {
                const replyContent = "Bu kullanıcıda askıya alınacak yetkili rolleri bulunamadı.";
                return replied
                    ? interactionOrMessage.editReply({ content: replyContent })
                    : channel.send(replyContent);
            }

            await client.Askida.create({
                memberId,
                roles: alinacakRoller
            });

            await member.roles.remove(alinacakRoller).catch(err => console.error('Yetkili rolleri alınamadı:', err));
            await member.roles.add(askidaRolID).catch(err => console.error('Askı rolü verilemedi:', err));

            const replyContent = `${member} kullanıcısı askıya alındı. *\`Rolleri kaydedildi ve askıya özel rol verildi.\`*`;
            return replied
                ? interactionOrMessage.editReply({ content: replyContent })
                : channel.send(replyContent);

        } catch (error) {
            console.error('Komut çalıştırılırken bir hata oluştu:', error);
            const replyContent = 'Komut çalıştırılırken beklenmedik bir hata oluştu. Bot geliştiricisine danışın.';
            return replied
                ? interactionOrMessage.editReply({ content: replyContent })
                : interactionOrMessage.reply({ content: replyContent, flags: MessageFlags.Ephemeral });
        }
    },
};
