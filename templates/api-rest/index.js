// API REST de start: extinde-l direct din File Manager.
const express = require('express');
const app = express();
app.use(express.json());

const notes = [];
let nextId = 1;

app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));
app.get('/notes', (req, res) => res.json(notes));
app.post('/notes', (req, res) => {
  const note = { id: nextId++, text: String(req.body?.text || '').slice(0, 500), createdAt: new Date().toISOString() };
  notes.push(note);
  res.status(201).json(note);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API pornit pe portul ${port}`));
