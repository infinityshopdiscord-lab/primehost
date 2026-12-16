const bcrypt = require('bcryptjs');

module.exports = async function authRoutes(app) {
  const { prisma } = app;
  app.post('/register', async (request, reply) => {
    const { email, username, password } = request.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanUsername = String(username || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail) || cleanUsername.length < 3 || cleanUsername.length > 24) return reply.code(400).send({ error: 'Enter a valid email and username (3–24 characters).' });
    if (typeof password !== 'string' || password.length < 10 || password.length > 128) return reply.code(400).send({ error: 'Password must be 10–128 characters.' });
    const existing = await prisma.user.findFirst({ where: { OR: [{ email: cleanEmail }, { username: cleanUsername }] } });
    if (existing) return reply.code(409).send({ error: 'Email or username is already registered.' });
    const user = await prisma.user.create({ data: { email: cleanEmail, username: cleanUsername, password: await bcrypt.hash(password, 12) }, select: { id: true, email: true, username: true, role: true, createdAt: true } });
    const token = app.jwt.sign({ id: user.id, role: user.role });
    return reply.code(201).send({ token, user });
  });
  app.post('/login', async (request, reply) => {
    const email = String(request.body?.email || '').trim().toLowerCase();
    const password = String(request.body?.password || '');
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.isDisabled || !(await bcrypt.compare(password, user.password))) return reply.code(401).send({ error: 'Email or password is incorrect.' });
    const safeUser = { id: user.id, email: user.email, username: user.username, role: user.role, createdAt: user.createdAt };
    return { token: app.jwt.sign({ id: user.id, role: user.role }), user: safeUser };
  });
  app.get('/me', { preHandler: app.authenticate }, async request => ({ user: await prisma.user.findUnique({ where: { id: request.currentUser.id }, select: { id: true, email: true, username: true, role: true, createdAt: true } }) }));
};
