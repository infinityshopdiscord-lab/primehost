const BASE = 'https://api.render.com/v1';

function config() {
  const token = process.env.RENDER_API_KEY;
  const ownerId = process.env.RENDER_OWNER_ID;
  if (!token) throw new Error('Render integration is not configured. Add RENDER_API_KEY in the backend environment.');
  return { token, ownerId };
}

async function renderRequest(path, options = {}) {
  const { token } = config();
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!response.ok) {
    const message = data?.message || data?.error || `Render API returned ${response.status}`;
    const error = new Error(message);
    error.statusCode = response.status;
    throw error;
  }
  return data;
}

function unwrapService(item) { return item?.service || item; }
function toLocal(service, ownerId) {
  const details = service.serviceDetails || {};
  return {
    renderServiceId: service.id,
    name: service.name || 'Unnamed service',
    type: service.type || 'web_service',
    runtime: details.runtime || service.runtime || 'unknown',
    status: service.suspended === 'suspended' ? 'suspended' : (service.serviceDetails?.url ? 'available' : 'unknown'),
    url: details.url || null,
    dashboardUrl: service.dashboardUrl || null,
    repo: service.repo || null,
    branch: service.branch || null,
    region: details.region || null,
    plan: details.plan || details.buildPlan || null,
    metadata: service,
    ownerId
  };
}

async function listServices() {
  const all = [];
  let cursor;
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ limit: '100', includePreviews: 'false' });
    if (cursor) query.set('cursor', cursor);
    const data = await renderRequest(`/services?${query}`);
    const rows = Array.isArray(data) ? data : (data.items || []);
    all.push(...rows.map(unwrapService));
    cursor = rows.at(-1)?.cursor;
    if (!cursor || rows.length < 100) break;
  }
  return all;
}

async function createWebService(input) {
  const { ownerId } = config();
  if (!ownerId) throw new Error('Add RENDER_OWNER_ID (your Render workspace ID) before creating services.');
  const body = {
    type: 'web_service',
    name: input.name,
    ownerId,
    repo: input.repo,
    branch: input.branch || 'main',
    autoDeployTrigger: 'commit',
    serviceDetails: {
      runtime: input.runtime,
      region: input.region || 'frankfurt',
      plan: input.plan || 'free',
      envSpecificDetails: {
        buildCommand: input.buildCommand || 'npm install',
        startCommand: input.startCommand || 'npm start'
      }
    }
  };
  const data = await renderRequest('/services', { method: 'POST', body: JSON.stringify(body) });
  return unwrapService(data);
}

async function serviceAction(renderServiceId, action) {
  const routes = { start: 'resume', stop: 'suspend', restart: 'restart', redeploy: 'deploy' };
  const endpoint = routes[action];
  if (!endpoint) throw new Error('Unsupported service action.');
  const path = endpoint === 'deploy' ? `/services/${encodeURIComponent(renderServiceId)}/deploys` : `/services/${encodeURIComponent(renderServiceId)}/${endpoint}`;
  return renderRequest(path, { method: 'POST', body: endpoint === 'deploy' ? JSON.stringify({ clearCache: 'do_not_clear' }) : undefined });
}

async function deleteService(renderServiceId) {
  return renderRequest(`/services/${encodeURIComponent(renderServiceId)}`, { method: 'DELETE' });
}

async function listDeploys(renderServiceId) {
  return renderRequest(`/services/${encodeURIComponent(renderServiceId)}/deploys?limit=20`);
}

module.exports = { renderRequest, listServices, createWebService, serviceAction, deleteService, listDeploys, toLocal };
