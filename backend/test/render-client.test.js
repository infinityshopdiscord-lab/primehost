const test = require('node:test');
const assert = require('node:assert/strict');
process.env.RENDER_API_KEY = 'test-token';
process.env.RENDER_OWNER_ID = 'owner-test';
const render = require('../src/lib/render');

test('lists Render services and unwraps service records', async () => {
  const oldFetch = global.fetch;
  global.fetch = async (url, options) => {
    assert.match(String(url), /\/services\?limit=100/);
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    return new Response(JSON.stringify([{ service: { id: 'srv_1', name: 'demo', type: 'web_service' }, cursor: 'next' }]), { status: 200 });
  };
  try { const rows = await render.listServices(); assert.equal(rows[0].id, 'srv_1'); }
  finally { global.fetch = oldFetch; }
});

test('creates a web service using workspace configuration', async () => {
  const oldFetch = global.fetch;
  global.fetch = async (url, options) => {
    assert.equal(String(url), 'https://api.render.com/v1/services');
    assert.equal(options.method, 'POST');
    const body = JSON.parse(options.body);
    assert.equal(body.type, 'web_service');
    assert.equal(body.ownerId, 'owner-test');
    assert.equal(body.name, 'demo-app');
    assert.deepEqual(body.serviceDetails.envSpecificDetails, { buildCommand: 'npm install', startCommand: 'npm start' });
    return new Response(JSON.stringify({ service: { id: 'srv_new', name: body.name, type: body.type } }), { status: 201 });
  };
  try { const service = await render.createWebService({ name: 'demo-app', repo: 'https://github.com/acme/demo', runtime: 'node' }); assert.equal(service.id, 'srv_new'); }
  finally { global.fetch = oldFetch; }
});

test('maps restart to Render restart endpoint', async () => {
  const oldFetch = global.fetch;
  global.fetch = async (url, options) => {
    assert.equal(String(url), 'https://api.render.com/v1/services/srv_1/restart');
    assert.equal(options.method, 'POST');
    return new Response(JSON.stringify({ status: 'restarted' }), { status: 200 });
  };
  try { const result = await render.serviceAction('srv_1', 'restart'); assert.equal(result.status, 'restarted'); }
  finally { global.fetch = oldFetch; }
});

test('maps redeploy to Render deploy endpoint', async () => {
  const oldFetch = global.fetch;
  global.fetch = async (url, options) => { assert.equal(String(url), 'https://api.render.com/v1/services/srv_1/deploys'); assert.equal(options.method, 'POST'); return new Response(JSON.stringify({ deployId: 'dep_2' }), { status: 202 }); };
  try { const result = await render.serviceAction('srv_1', 'redeploy'); assert.equal(result.deployId, 'dep_2'); }
  finally { global.fetch = oldFetch; }
});
