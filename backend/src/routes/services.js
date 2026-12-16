const render = require('../lib/render');

module.exports = async function serviceRoutes(app) {
  const { prisma } = app;
  app.addHook('preHandler', app.authenticate);

  async function accessTo(user, id) {
    if (user.role === 'admin') return prisma.managedService.findUnique({ where: { id } });
    return prisma.managedService.findFirst({ where: { id, OR: [{ ownerId: user.id }, { grants: { some: { userId: user.id, fullAccess: true } } }] } });
  }

  app.get('/', async request => {
    const where = request.currentUser.role === 'admin' ? {} : { OR: [{ ownerId: request.currentUser.id }, { grants: { some: { userId: request.currentUser.id, fullAccess: true } } }] };
    return prisma.managedService.findMany({ where, include: { owner: { select: { id: true, username: true } } }, orderBy: { updatedAt: 'desc' } });
  });

  app.post('/', async (request, reply) => {
    const body = request.body || {};
    const name = String(body.name || '').trim();
    const repo = String(body.repo || '').trim();
    const branch = String(body.branch || 'main').trim();
    const runtime = String(body.runtime || 'node').toLowerCase();
    if (name.length < 3 || name.length > 50) return reply.code(400).send({ error: 'Service name must be 3–50 characters.' });
    if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/.test(repo)) return reply.code(400).send({ error: 'Use a valid public or connected GitHub repository URL.' });
    if (!['node', 'python'].includes(runtime)) return reply.code(400).send({ error: 'Runtime must be Node.js or Python.' });
    if (body.region && !['frankfurt', 'oregon', 'ohio', 'singapore', 'virginia'].includes(body.region)) return reply.code(400).send({ error: 'Unsupported Render region.' });
    if (body.plan && !['free', 'starter', 'standard'].includes(body.plan)) return reply.code(400).send({ error: 'Unsupported plan selection.' });
    if (request.currentUser.role !== 'admin') {
      const ownedCount = await prisma.managedService.count({ where: { ownerId: request.currentUser.id } });
      const limit = Math.max(1, Number(process.env.MAX_SERVICES_PER_USER || 3));
      if (ownedCount >= limit) return reply.code(429).send({ error: `Your account has reached the service limit (${limit}). Contact an administrator if you need more.` });
    }
    const slug = `${name.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${require('crypto').randomBytes(3).toString('hex')}`;
    let remote;
    try {
      remote = await render.createWebService({ name: slug, repo, branch, runtime, region: body.region, plan: body.plan, buildCommand: body.buildCommand, startCommand: body.startCommand });
      const details = remote.serviceDetails || {};
      const service = await prisma.managedService.create({ data: {
        renderServiceId: remote.id, name: remote.name || name, type: remote.type || 'web_service', runtime,
        status: remote.suspended === 'suspended' ? 'suspended' : 'created', url: details.url || null,
        dashboardUrl: remote.dashboardUrl || null, repo, branch, region: body.region || 'frankfurt', plan: body.plan || 'free',
        metadata: remote, ownerId: request.currentUser.id
      } });
      await prisma.auditEvent.create({ data: { userId: request.currentUser.id, action: 'service.create', target: service.id, details: { name: service.name, renderServiceId: remote.id } } });
      return reply.code(201).send({ service });
    } catch (error) {
      if (remote?.id) await render.deleteService(remote.id).catch(() => {});
      return reply.code(error.statusCode || 502).send({ error: error.message });
    }
  });

  app.get('/:id', async (request, reply) => {
    const service = await accessTo(request.currentUser, request.params.id);
    if (!service) return reply.code(404).send({ error: 'Service not found or access denied.' });
    return { service };
  });

  app.get('/:id/deploys', async (request, reply) => {
    const service = await accessTo(request.currentUser, request.params.id);
    if (!service) return reply.code(404).send({ error: 'Service not found or access denied.' });
    try { return await render.listDeploys(service.renderServiceId); }
    catch (error) { return reply.code(error.statusCode || 502).send({ error: error.message }); }
  });

  app.post('/:id/action', async (request, reply) => {
    const service = await accessTo(request.currentUser, request.params.id);
    if (!service) return reply.code(404).send({ error: 'Service not found or access denied.' });
    const action = String(request.body?.action || '');
    if (action === 'delete' && request.currentUser.role !== 'admin') return reply.code(403).send({ error: 'Only administrators can delete Render services.' });
    try {
      if (action === 'delete') {
        await render.deleteService(service.renderServiceId);
        await prisma.managedService.delete({ where: { id: service.id } });
      } else {
        await render.serviceAction(service.renderServiceId, action);
        const status = action === 'start' ? 'resuming' : action === 'stop' ? 'suspending' : action === 'redeploy' ? 'deploying' : 'restarting';
        await prisma.managedService.update({ where: { id: service.id }, data: { status } });
      }
      await prisma.auditEvent.create({ data: { userId: request.currentUser.id, action: `service.${action}`, target: service.id } });
      return { success: true, status: action === 'delete' ? 'deleted' : 'accepted' };
    } catch (error) { return reply.code(error.statusCode || 502).send({ error: error.message }); }
  });
};
