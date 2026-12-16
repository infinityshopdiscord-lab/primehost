// Bot Discord minimal, gata de deploy. Adauga DISCORD_TOKEN in
// Environment (Render Dashboard > serviciu > Environment) si apoi Redeploy.
const { Client, GatewayIntentBits, Events } = require('discord.js');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Lipseste DISCORD_TOKEN. Adauga-l in Environment si da Redeploy.');
  process.exit(0);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });

const PREFIX = process.env.COMMAND_PREFIX || '!';

client.once(Events.ClientReady, c => {
  console.log(`Bot pornit ca ${c.user.tag} pe ${c.guilds.cache.size} servere.`);
});

client.on(Events.MessageCreate, async message => {
  if (message.author.bot || !message.content.startsWith(PREFIX)) return;
  const [command, ...args] = message.content.slice(PREFIX.length).trim().split(/\s+/);
  if (command === 'ping') await message.reply(`Pong! (${client.ws.ping} ms)`);
  if (command === 'say') await message.channel.send(args.join(' ') || 'Ce sa zic?');
});

client.login(token);
