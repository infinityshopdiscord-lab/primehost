// Prime Host Discord bot template.
// Add DISCORD_TOKEN in the panel (Server > Environment) and redeploy.
// A small HTTP server keeps Render's web service healthy even before the token is set.
const http = require('http');
const { Client, GatewayIntentBits, Events } = require('discord.js');

const port = process.env.PORT || 3000;
const token = process.env.DISCORD_TOKEN;
let botStatus = 'not configured';

http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true, bot: botStatus }));
}).listen(port, () => console.log(`Health server listening on port ${port}`));

if (!token) {
  console.warn('DISCORD_TOKEN is missing. Add it in the panel under Environment, then redeploy.');
} else {
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
  const PREFIX = process.env.COMMAND_PREFIX || '!';

  client.once(Events.ClientReady, c => {
    botStatus = `online as ${c.user.tag}`;
    console.log(`Bot online as ${c.user.tag} on ${c.guilds.cache.size} servers.`);
  });

  client.on(Events.MessageCreate, async message => {
    if (message.author.bot || !message.content.startsWith(PREFIX)) return;
    const [command, ...args] = message.content.slice(PREFIX.length).trim().split(/\s+/);
    if (command === 'ping') await message.reply(`Pong! (${client.ws.ping} ms)`);
    if (command === 'say') await message.channel.send(args.join(' ') || 'Nothing to say?');
  });

  client.login(token).catch(err => {
    botStatus = 'login failed';
    console.error('Discord login failed:', err.message);
  });
}
