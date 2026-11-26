import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

describe('Microservice HTTP API', () => {
  const server = createApp({ rateLimitMax: 20, rateLimitWindowMs: 10_000 });
  let baseUrl = '';

  before(async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('responds with health and readiness probes', async () => {
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    const body = (await health.json()) as { status: string };
    assert.equal(body.status, 'ok');

    const ready = await fetch(`${baseUrl}/readyz`);
    assert.equal(ready.status, 200);
  });

  it('creates an item and serves subsequent reads from cache', async () => {
    const createRes = await fetch(`${baseUrl}/v1/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Payment Gateway Service' }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { data: { id: string; name: string } };
    assert.equal(created.data.name, 'Payment Gateway Service');

    const getRes = await fetch(`${baseUrl}/v1/items/${created.data.id}`);
    assert.equal(getRes.status, 200);
    const fetched = (await getRes.json()) as { data: { id: string }; cached: boolean };
    assert.equal(fetched.data.id, created.data.id);
    assert.equal(fetched.cached, true);
  });

  it('validates input and returns 400 for blank names', async () => {
    const res = await fetch(`${baseUrl}/v1/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    });
    assert.equal(res.status, 400);
  });

  it('enforces sliding-window rate limiting', async () => {
    const limitedServer = createApp({ rateLimitMax: 2, rateLimitWindowMs: 60_000 });
    await new Promise<void>((resolve) => limitedServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = limitedServer.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}/healthz`;

    try {
      assert.equal((await fetch(url)).status, 200);
      assert.equal((await fetch(url)).status, 200);
      assert.equal((await fetch(url)).status, 429);
    } finally {
      await new Promise<void>((resolve) => limitedServer.close(() => resolve()));
    }
  });
});
