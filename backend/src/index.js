require('dotenv').config();
const Fastify = require('fastify');
const cors = require('@fastify/cors');
const jwt = require('@fastify/jwt');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const app = Fastify({ logger: true, bodyLimit: 1024 * 1024 });
const port = Number(process.env.PORT || 3001);
const jwtSecret = process.env.JWT_SECRET || '';
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174').split(',').map(s => s.trim()).filter(Boolean);

async function start() {
  await app.register(cors, { origin(origin, cb) { if (!origin || origins.includes(origin)) return cb(null, true); cb(new Error('Origin not allowed'), false); }, credentials: true });
  await app.register(jwt, { secret: jwtSecret, sign: { expiresIn: '12h' } });
  app.decorate('prisma', prisma);
  app.decorateRequest('currentUser', null);
  app.decorate('authenticate', async request => {
    await request.jwtVerify();
    const user = await prisma.user.findUnique({ where: { id: request.user.id }, select: { id: true, role: true, isDisabled: true } });
    if (!user || user.isDisabled) { const e = new Error('Unauthorized'); e.statusCode = 401; throw e; }
    request.currentUser = user;
  });
  app.decorate('requireAdmin', async request => {
    await app.authenticate(request);
    if (request.currentUser.role !== 'admin') { const e = new Error('Administrator access required.'); e.statusCode = 403; throw e; }
  });
  await app.register(require('./routes/auth'), { prefix: '/api/auth' });
  await app.register(require('./routes/services'), { prefix: '/api/services' });
  await app.register(require('./routes/admin'), { prefix: '/api/admin' });
  app.get('/api/health', async () => ({ status: 'ok', service: 'Prime Hosting API', timestamp: new Date().toISOString(), renderConfigured: Boolean(process.env.RENDER_API_KEY), databaseConfigured: Boolean(process.env.DATABASE_URL) }));
  app.setErrorHandler((error, request, reply) => {
    request.log.error(error);
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 500;
    reply.code(status).send({ error: status === 500 ? 'Internal server error.' : error.message });
  });
  await app.listen({ port, host: '0.0.0.0' });
  app.log.info(`Prime Hosting API listening on ${port}`);
}
async function shutdown() { await app.close(); await prisma.$disconnect(); process.exit(0); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
start().catch(async e => { app.log.error(e); await prisma.$disconnect(); process.exit(1); });
