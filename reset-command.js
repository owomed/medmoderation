const fs = require('node:fs');
const path = require('node:path');
const { REST, Routes } = require('discord.js');
const ayar = require('./Settings/config.json');

const TOKEN = process.env.DISCORD_TOKEN || process.env.TOKEN || process.env.BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID || process.env.APPLICATION_ID || ayar.clientId || ayar.clientID;
const GUILD_ID = process.env.GUILD_ID || ayar.guildId || ayar.guildID;

if (!TOKEN) {
    console.error('Env içinde token bulunamadı (DISCORD_TOKEN veya TOKEN tanımlı olmalı).');
    process.exit(1);
}
if (!CLIENT_ID) {
    console.error('CLIENT_ID bulunamadı (Render Env veya Settings/config.json içine ekle).');
    process.exit(1);
}

const shouldDeploy = process.argv.includes('--deploy');
const rest = new REST({ version: '10' }).setToken(TOKEN);

function collectSlashCommands() {
    const commandsDir = path.join(__dirname, 'commands');
    if (!fs.existsSync(commandsDir)) return [];

    const files = fs.readdirSync(commandsDir).filter(f => f.endsWith('.js'));
    const seenNames = new Map();
    const commands = [];

    for (const file of files) {
        const cmd = require(path.join(commandsDir, file));
        if (!cmd?.data?.toJSON) continue;

        const json = cmd.data.toJSON();
        if (seenNames.has(json.name)) {
            console.warn(`UYARI: Çakışan slash adı "${json.name}" -> ${seenNames.get(json.name)} ve ${file}`);
        } else {
            seenNames.set(json.name, file);
        }
        commands.push(json);
    }
    return commands;
}

(async () => {
    try {
        console.log(`Sahip ID (config.json): ${ayar.sahip || 'tanımsız'}`);

        // 1. Global sıfırla
        await rest.put(Routes.applicationCommands(CLIENT_ID), { body: [] });
        console.log('Global slash komutları sıfırlandı.');

        // 2. Guild varsa sıfırla
        if (GUILD_ID) {
            await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: [] });
            console.log(`Guild (${GUILD_ID}) slash komutları sıfırlandı.`);
        }

        // 3. İsteğe bağlı yeniden yükle
        if (shouldDeploy) {
            const commands = collectSlashCommands();
            const route = GUILD_ID
                ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
                : Routes.applicationCommands(CLIENT_ID);

            const registered = await rest.put(route, { body: commands });
            console.log(`${registered.length} slash komutu yeniden yüklendi.`);
        }
    } catch (err) {
        console.error('İşlem hatası:', err);
        process.exit(1);
    }
})();
