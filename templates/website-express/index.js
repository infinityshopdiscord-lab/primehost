// Website Express: editeaza public/index.html direct din File Manager.
const express = require('express');
const path = require('path');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/hello', (req, res) => res.json({ ok: true, from: 'PrimeHosting' }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Website pornit pe portul ${port}`));
