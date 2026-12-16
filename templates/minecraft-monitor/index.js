// Monitor de servere Minecraft: pagina de status pentru IP:port.
// Nota: Render nu expune porturi TCP/UDP raw, deci un server de joc propriu-zis
// nu poate primi conexiuni de Minecraft aici; monitorul insa functioneaza real.
const express = require('express');
const net = require('net');

const app = express();
app.use(express.json());

function probe(host, port, timeout = 4000) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host, port });
    const done = online => { socket.destroy(); resolve(online); };
    socket.setTimeout(timeout);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

app.post('/api/check', async (req, res) => {
  const { host, port = 25565 } = req.body || {};
  if (!host) return res.status(400).json({ error: 'Furnizeaza host.' });
  const online = await probe(String(host), Number(port));
  res.json({ host, port: Number(port), online });
});

app.get('/', (req, res) => res.send(`
  <html><head><meta charset="utf-8"><title>Minecraft Monitor</title>
  <style>body{font-family:system-ui;background:#f7f8fa;color:#1b2733;display:grid;place-items:center;min-height:100vh;margin:0}main{text-align:center}</style>
  </head><body><main><h1>Minecraft Monitor</h1><p>POST /api/check cu body {"host":"ip","port":25565}</p></main></body></html>`));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Monitor Minecraft pornit pe portul ${port}`));
