const { Client, Collection, GatewayIntentBits, Partials, ActivityType, REST, Routes, MessageFlags } = require('discord.js');
const fs = require('fs');
const mongoose = require('mongoose'); // MongoDB için Mongoose
const { prefix } = require('./Settings/config.json');
require('dotenv').config();
require('./stayInVoice.js');
const express = require('express');

// Bot istemcisini modern intentlerle başlatın
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

// Komutları ve slash komutlarını saklamak için koleksiyonlar
client.commands = new Collection();
const slashCommands = [];

// Komut dosyalarını yükle
const commandFiles = fs.readdirSync('./commands/').filter(file => file.endsWith('.js'));
for (const file of commandFiles) {
    try {
        const command = require(`./commands/${file}`);
        if (!command?.name) {
            console.warn(`⚠️ commands/${file} dosyasında "name" alanı yok, atlandı.`);
            continue;
        }

        client.commands.set(command.name, command);

        if (command.data) {
            const dataJson = typeof command.data.toJSON === 'function'
                ? command.data.toJSON()
                : command.data;
            slashCommands.push(dataJson);
        }
    } catch (err) {
        console.error(`❌ commands/${file} yüklenirken hata:`, err);
    }
}

// -------------------------------------------------------------
// MONGODB BAĞLANTISI VE MODEL TANIMLARI (SADECE MEDMOD)
// -------------------------------------------------------------
const mongoUri = process.env.MONGO_URI;
const dbModName = process.env.MONGO_DB_MOD || 'medmod';

const modConn = mongoose.createConnection(mongoUri, { dbName: dbModName });
modConn.on('connected', () => console.log(`✅ MongoDB (${dbModName}) bağlantısı kuruldu.`));
modConn.on('error', (err) => console.error(`❌ MongoDB (${dbModName}) bağlantı hatası:`, err));

// Askida Modeli -> medmod.askidakiler
const AskidaSchema = new mongoose.Schema({
    memberId: {
        type: String,
        required: true,
        unique: true,
    },
    roles: {
        type: mongoose.Schema.Types.Mixed,
        required: true,
    },
}, {
    timestamps: false,
    collection: 'askidakiler'
});

// Sicil Modeli -> medmod.siciller
const SicilSchema = new mongoose.Schema({
    memberId: {
        type: String,
        required: true,
        unique: true
    },
    sicil: {
        type: [
            {
                Yetkili: String,
                Tip: String,
                Sebep: String,
                Zaman: Number
            }
        ],
        default: []
    },
}, {
    timestamps: false,
    collection: 'siciller'
});

// Modelleri medmod bağlantısına bağla
client.Askida = modConn.model('Askida', AskidaSchema);
client.Sicil = modConn.model('Sicil', SicilSchema);
// -------------------------------------------------------------

let slashRegistered = false;

async function registerSlashCommands() {
    if (slashRegistered) return;
    const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
    if (!token) {
        console.error('❌ Slash komutları kaydedilemedi: DISCORD_TOKEN bulunamadı.');
        return;
    }

    const rest = new REST({ version: '10' }).setToken(token);

    try {
        // İsteğe bağlı test sunucusu: .env içinde GUILD_ID varsa guild-scoped, yoksa global
        const route = process.env.GUILD_ID
            ? Routes.applicationGuildCommands(client.user.id, process.env.GUILD_ID)
            : Routes.applicationCommands(client.user.id);

        await rest.put(route, { body: slashCommands });
        slashRegistered = true;
        console.log(`✅ ${slashCommands.length} adet slash komutu kaydedildi (${process.env.GUILD_ID ? 'Guild' : 'Global'}).`);
    } catch (error) {
        console.error('❌ Slash komutları kaydedilirken hata oluştu:', error);
    }
}

// Bot hazır olduğunda çalışacak kod
client.once('clientReady', async () => {
    console.log(`Bot ${client.user.tag} olarak aktif!`);
    await registerSlashCommands();
    setStatus();
});

function setStatus() {
    const statuses = [
        { name: 'OwO ❤ MED ile ilgileniyor', type: ActivityType.Custom, state: 'OwO 💖 MED ile ilgileniyor' },
       // { name: 'OwO 💗 MED ile ilgileniyor', type: ActivityType.Custom, state: 'OwO 💗 MED ile ilgileniyor' },
        { name: 'OwO 💖 MED ile ilgileniyor', type: ActivityType.Custom, state: 'OwO MED' },
        { name: 'OwO 💖 MED ile ilgileniyor', type: ActivityType.Custom, state: 'Mutlu yıllar diler' }
    ];
    let statusIndex = 0;

    setInterval(() => {
        client.user.setActivity(statuses[statusIndex]);
        statusIndex = (statusIndex + 1) % statuses.length;
    }, 5000);
}

// Prefix komutlarını dinle
client.on('messageCreate', async message => {
    try {
        if (!message.content.startsWith(prefix) || message.author.bot || !message.guild) return;

        const args = message.content.slice(prefix.length).trim().split(/\s+/);
        const commandName = args.shift()?.toLowerCase();
        if (!commandName) return;

        const command = client.commands.get(commandName)
            || client.commands.find(x => Array.isArray(x.aliases) && x.aliases.includes(commandName));

        if (!command) return;

        if (typeof command.executeMessage === 'function') {
            await command.executeMessage(message, args, client);
        } else if (typeof command.execute === 'function') {
            await command.execute(message, args, client);
        }
    } catch (error) {
        console.error('Komut çalıştırma hatası:', error);
        await message.reply('Komut çalıştırılırken bir hata oluştu.').catch(() => {});
    }
});

// Slash komutlarını dinle
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
        if (typeof command.executeInteraction === 'function') {
            await command.executeInteraction(interaction, client);
        } else if (typeof command.execute === 'function') {
            await command.execute(interaction, client);
        }
    } catch (error) {
        console.error('Etkileşim komutu çalıştırılırken hata oluştu:', error);
        const payload = { content: 'Bu komut çalıştırılırken bir hata oluştu!', flags: MessageFlags.Ephemeral };
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp(payload).catch(() => {});
        } else {
            await interaction.reply(payload).catch(() => {});
        }
    }
});

// Özel tarih formatlama işlevi (Aynı kaldı)
Date.prototype.toTurkishFormatDate = function (format) {
    let date = this,
    day = date.getDate(),
    weekDay = date.getDay(),
    month = date.getMonth(),
    year = date.getFullYear(),
    hours = date.getHours(),
    minutes = date.getMinutes(),
    seconds = date.getSeconds();

    let monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
    let dayNames = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

    if (!format) {
        format = "dd MM yyyy | hh:ii:ss";
    }
    format = format.replace("mm", month.toString().padStart(2, "0"));
    format = format.replace("MM", monthNames[month]);

    if (format.indexOf("yyyy") > -1) {
        format = format.replace("yyyy", year.toString());
    } else if (format.indexOf("yy") > -1) {
        format = format.replace("yy", year.toString().substr(2, 2));
    }

    format = format.replace("dd", day.toString().padStart(2, "0"));
    format = format.replace("DD", dayNames[weekDay]);

    if (format.indexOf("HH") > -1) format = format.replace("HH", hours.toString().replace(/^(\d)$/, '0$1'));
    if (format.indexOf("hh") > -1) {
        if (hours > 12) hours -= 12;
        if (hours === 0) hours = 12;
        format = format.replace("hh", hours.toString().replace(/^(\d)$/, '0$1'));
    }
    if (format.indexOf("ii") > -1) format = format.replace("ii", minutes.toString().replace(/^(\d)$/, '0$1'));
    if (format.indexOf("ss") > -1) format = format.replace("ss", seconds.toString().replace(/^(\d)$/, '0$1'));
    return format;
};

// Özel tarih hesaplama işlevi (Aynı kaldı)
client.tarihHesapla = (date) => {
    const startedAt = Date.parse(date);
    var msecs = Math.abs(new Date() - startedAt);

    const years = Math.floor(msecs / (1000 * 60 * 60 * 24 * 365));
    msecs -= years * 1000 * 60 * 60 * 24 * 365;
    const months = Math.floor(msecs / (1000 * 60 * 60 * 24 * 30));
    msecs -= months * 1000 * 60 * 60 * 24 * 30;
    const weeks = Math.floor(msecs / (1000 * 60 * 60 * 24 * 7));
    msecs -= weeks * 1000 * 60 * 60 * 24 * 7;
    const days = Math.floor(msecs / (1000 * 60 * 60 * 24));
    msecs -= days * 1000 * 60 * 60 * 24;
    const hours = Math.floor(msecs / (1000 * 60 * 60));
    msecs -= hours * 1000 * 60 * 60;
    const mins = Math.floor((msecs / (1000 * 60)));
    msecs -= mins * 1000 * 60;
    const secs = Math.floor(msecs / 1000);
    msecs -= secs * 1000;

    var string = "";
    if (years > 0) string += `${years} yıl ${months} ay`;
    else if (months > 0) string += `${months} ay ${weeks > 0 ? weeks + " hafta" : ""}`;
    else if (weeks > 0) string += `${weeks} hafta ${days > 0 ? days + " gün" : ""}`;
    else if (days > 0) string += `${days} gün ${hours > 0 ? hours + " saat" : ""}`;
    else if (hours > 0) string += `${hours} saat ${mins > 0 ? mins + " dakika" : ""}`;
    else if (mins > 0) string += `${mins} dakika ${secs > 0 ? secs + " saniye" : ""}`;
    else if (secs > 0) string += `${secs} saniye`;
    else string += `saniyeler`;

    string = string.trim();
    return `\`${string} önce\``;
};

// Express.js sunucusu oluştur (Aynı kaldı)
const app = express();
const port = 3000;

app.get('/', (req, res) => res.status(200).send('Çalışma Süresi Botuna Göre Güç'));

app.listen(port, () => {
    console.log(`Sunucu ${port} portunda çalışıyor`);
});

client.login(process.env.DISCORD_TOKEN || process.env.TOKEN);
