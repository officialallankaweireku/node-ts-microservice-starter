import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { MemoryCacheStore, type CacheStore } from './cache.js';
import { log } from './logger.js';
import { SlidingWindowRateLimiter } from './rate-limit.js';

export interface Item {
  id: string;
  name: string;
  createdAt: string;
}

export interface AppOptions {
  cache?: CacheStore;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown, headers?: Record<string, string>): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body).toString(),
    ...headers,
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export function createApp(options: AppOptions = {}): Server {
  const cache = options.cache ?? new MemoryCacheStore();
  const limiter = new SlidingWindowRateLimiter(
    options.rateLimitMax ?? 60,
    options.rateLimitWindowMs ?? 60_000,
  );
  const items = new Map<string, Item>();

  return createServer(async (req, res) => {
    const requestId = randomUUID();
    const start = Date.now();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const clientIp = req.socket.remoteAddress ?? 'unknown';

    res.setHeader('x-request-id', requestId);

    const rate = limiter.allow(clientIp);
    res.setHeader('x-ratelimit-remaining', String(rate.remaining));
    if (!rate.allowed) {
      sendJson(res, 429, { error: 'Too many requests', requestId });
      return;
    }

    try {
      if (req.method === 'GET' && url.pathname === '/healthz') {
        sendJson(res, 200, { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/readyz') {
        sendJson(res, 200, { ready: true, itemsCount: items.size });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/v1/items') {
        const body = (await readJsonBody(req)) as { name?: unknown };
        if (typeof body.name !== 'string' || body.name.trim().length === 0) {
          sendJson(res, 400, { error: 'Field "name" must be a non-empty string', requestId });
          return;
        }
        const item: Item = {
          id: randomUUID(),
          name: body.name.trim(),
          createdAt: new Date().toISOString(),
        };
        items.set(item.id, item);
        await cache.set(`item:${item.id}`, item, 60);
        sendJson(res, 201, { data: item, requestId });
        return;
      }

      if (req.method === 'GET' && url.pathname.startsWith('/v1/items/')) {
        const id = url.pathname.slice('/v1/items/'.length);
        const cached = await cache.get<Item>(`item:${id}`);
        if (cached) {
          sendJson(res, 200, { data: cached, cached: true, requestId });
          return;
        }
        const found = items.get(id);
        if (!found) {
          sendJson(res, 404, { error: 'Item not found', requestId });
          return;
        }
        await cache.set(`item:${id}`, found, 60);
        sendJson(res, 200, { data: found, cached: false, requestId });
        return;
      }

      sendJson(res, 404, { error: 'Route not found', requestId });
    } catch (error) {
      log('error', 'unhandled_request_error', {
        requestId,
        method: req.method,
        path: url.pathname,
        error: error instanceof Error ? error.message : String(error),
      });
      sendJson(res, 400, { error: 'Invalid request payload', requestId });
    } finally {
      log('info', 'http_request', {
        requestId,
        method: req.method,
        path: url.pathname,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      });
    }
  });
}
