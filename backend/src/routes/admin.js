const render = require('../lib/render');
const bcrypt = require('bcryptjs');

module.exports = async function adminRoutes(app) {
  const { prisma } = app;
  app.addHook('preHandler', app.requireAdmin);

  app.get('/stats', async () => {
    const [users, services, grants, recentEvents] = await Promise.all([
      prisma.user.count(), prisma.managedService.count(), prisma.serviceGrant.count(),
      prisma.auditEvent.findMany({ take: 8, orderBy: { createdAt: 'desc' }, include: { user: { select: { username: true } } } })
    ]);
    return { users, services, grants, recentEvents };
  });
  app.get('/users', async () => prisma.user.findMany({ select: { id: true, email: true, username: true, role: true, isDisabled: true, createdAt: true, _count: { select: { services: true, grants: true } } }, orderBy: { createdAt: 'desc' } }));
  app.post('/users', async (request, reply) => {
    const { email, username, password, role } = request.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanUsername = String(username || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail) || cleanUsername.length < 3 || typeof password !== 'string' || password.length < 10) return reply.code(400).send({ error: 'Provide a valid email, username (3+ chars) and password (10+ chars).' });
    if (!['user', 'admin'].includes(role || 'user')) return reply.code(400).send({ error: 'Invalid role.' });
    try { const user = await prisma.user.create({ data: { email: cleanEmail, username: cleanUsername, password: await bcrypt.hash(password, 12), role: role || 'user' }, select: { id: true, email: true, username: true, role: true, createdAt: true } }); return reply.code(201).send({ user }); }
    catch { return reply.code(409).send({ error: 'Email or username already exists.' }); }
  });
  app.patch('/users/:id', async (request, reply) => {
    const { role, isDisabled } = request.body || {};
    const data = {};
    if (role !== undefined) { if (!['user', 'admin'].includes(role)) return reply.code(400).send({ error: 'Invalid role.' }); if (request.params.id === request.currentUser.id && role !== 'admin') return reply.code(400).send({ error: 'You cannot remove your own admin role.' }); data.role = role; }
    if (isDisabled !== undefined) { if (request.params.id === request.currentUser.id && isDisabled) return reply.code(400).send({ error: 'You cannot disable your own account.' }); data.isDisabled = Boolean(isDisabled); }
    try { return { user: await prisma.user.update({ where: { id: request.params.id }, data, select: { id: true, email: true, username: true, role: true, isDisabled: true } }) }; }
    catch { return reply.code(404).send({ error: 'User not found.' }); }
  });
  app.get('/services', async () => prisma.managedService.findMany({ include: { owner: { select: { id: true, username: true, email: true } }, grants: { include: { user: { select: { id: true, username: true, email: true } } } } }, orderBy: { createdAt: 'desc' } }));
  app.post('/services/sync', async (request, reply) => {
    try {
      const remote = await render.listServices();
      let imported = 0;
      for (const service of remote) {
        const exists = await prisma.managedService.findUnique({ where: { renderServiceId: service.id } });
        const firstAdmin = request.currentUser.id;
        const details = service.serviceDetails || {};
        const data = { name: service.name || 'Imported service', type: service.type || 'web_service', runtime: details.runtime || 'unknown', status: service.suspended === 'suspended' ? 'suspended' : 'available', url: details.url || null, dashboardUrl: service.dashboardUrl || null, repo: service.repo || null, branch: service.branch || null, region: details.region || null, plan: details.plan || details.buildPlan || null, metadata: service };
        if (exists) { await prisma.managedService.update({ where: { id: exists.id }, data }); }
        else { await prisma.managedService.create({ data: { ...data, renderServiceId: service.id, ownerId: firstAdmin } }); imported++; }
      }
      await prisma.auditEvent.create({ data: { userId: request.currentUser.id, action: 'render.sync', details: { imported } } });
      return { success: true, imported, totalRemote: remote.length };
    } catch (error) { return reply.code(error.statusCode || 502).send({ error: error.message }); }
  });
  app.post('/grants', async (request, reply) => {
    const { userId, serviceId, fullAccess = true } = request.body || {};
    if (!userId || !serviceId) return reply.code(400).send({ error: 'userId and serviceId are required.' });
    const [user, service] = await Promise.all([prisma.user.findUnique({ where: { id: userId } }), prisma.managedService.findUnique({ where: { id: serviceId } })]);
    if (!user || !service) return reply.code(404).send({ error: 'User or service not found.' });
    if (user.role === 'admin') return reply.code(400).send({ error: 'Administrators already have access to every service.' });
    const grant = await prisma.serviceGrant.upsert({ where: { userId_serviceId: { userId, serviceId } }, create: { userId, serviceId, fullAccess: Boolean(fullAccess) }, update: { fullAccess: Boolean(fullAccess) } });
    await prisma.auditEvent.create({ data: { userId: request.currentUser.id, action: 'service.grant', target: serviceId, details: { grantedTo: userId, fullAccess: Boolean(fullAccess) } } });
    return { grant };
  });
  app.delete('/grants/:id', async (request, reply) => {
    try { await prisma.serviceGrant.delete({ where: { id: request.params.id } }); return { success: true }; }
    catch { return reply.code(404).send({ error: 'Access grant not found.' }); }
  });
  app.get('/events', async () => prisma.auditEvent.findMany({ take: 100, orderBy: { createdAt: 'desc' }, include: { user: { select: { username: true, email: true } } } }));
};
