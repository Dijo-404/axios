import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentRun } from './types';

// Every test re-imports log.ts so the lazy client and the warn-once flag start fresh.
// fetch is stubbed: no test reaches a real Supabase project.
type Seen = { method: string; url: URL; headers: Headers; body: Buffer };
let seen: Seen[] = [];
let reply: (req: Seen) => Response;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const SUPABASE_URL = 'https://proj.supabase.test';
const KEY = 'service-role-test-key';
const HASH = createHash('sha256').update('{}').digest('hex');

const run: AgentRun = {
  product: 'x',
  url: '/mock/rival',
  kind: 'competitor',
  extracted: null,
  decision: { action: 'skip', reasons: ['test'] },
  action: 'skip',
  evidence_hash: null,
  tx_sig: null,
};
const stored = { ...run, id: '6f1c0e1e-1d2b-4b8a-9a43-3f8f6c1d2e3a', created_at: '2026-11-28T10:00:00.123456+00:00' };

async function load(env: { url?: string; key?: string } = { url: SUPABASE_URL, key: KEY }) {
  vi.stubEnv('SUPABASE_URL', env.url ?? '');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', env.key ?? '');
  vi.resetModules();
  return import('./log');
}

beforeEach(() => {
  seen = [];
  reply = () => json(500, { message: 'unexpected request' });
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const s = { method: req.method, url: new URL(req.url), headers: req.headers, body: Buffer.from(await req.arrayBuffer()) };
    seen.push(s);
    return reply(s);
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('without Supabase env', () => {
  it('is a no-op that warns once and never fetches', async () => {
    const log = await load({});
    expect(await log.logRun(run)).toBeNull();
    expect(await log.putEvidence(HASH, '{}')).toBeNull();
    expect(log.evidenceBaseUrl()).toBeNull();
    expect(await log.listRuns()).toEqual([]);
    expect(await log.listProposals()).toEqual([]);
    expect(seen).toHaveLength(0);
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      '[agent/log] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing: run log disabled',
    );
  });

  it('treats a missing key alone as missing env', async () => {
    const log = await load({ url: SUPABASE_URL });
    expect(log.evidenceBaseUrl()).toBeNull();
    expect(await log.logRun(run)).toBeNull();
    expect(seen).toHaveLength(0);
  });
});

describe('logRun', () => {
  it('inserts the validated row and returns it with id and created_at', async () => {
    const log = await load();
    reply = () => json(201, stored);
    const out = await log.logRun({ ...run, extra: 'dropped' } as AgentRun);
    expect(out).toEqual(stored);
    expect(seen).toHaveLength(1);
    const [req] = seen;
    expect(req.method).toBe('POST');
    expect(req.url.origin + req.url.pathname).toBe(`${SUPABASE_URL}/rest/v1/agent_runs`);
    expect(req.headers.get('apikey')).toBe(KEY);
    expect(req.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(req.headers.get('prefer')).toContain('return=representation');
    expect(JSON.parse(req.body.toString())).toEqual(run); // unknown keys stripped by AgentRun.parse
  });

  it('returns null without fetching when the row is invalid', async () => {
    const log = await load();
    expect(await log.logRun({ ...run, evidence_hash: 'NOT-HEX' })).toBeNull();
    expect(seen).toHaveLength(0);
    expect(console.error).toHaveBeenCalled();
  });

  it('returns null, never throws, on a Supabase error', async () => {
    const log = await load();
    reply = () => json(400, { code: '23514', message: 'violates check constraint', details: null, hint: null });
    await expect(log.logRun(run)).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it('returns null, never throws, when the network fails', async () => {
    const log = await load();
    reply = () => {
      throw new TypeError('fetch failed');
    };
    await expect(log.logRun(run)).resolves.toBeNull();
  });
});

describe('putEvidence / evidenceBaseUrl', () => {
  it('builds the public bucket URL and strips a trailing slash from SUPABASE_URL', async () => {
    const log = await load({ url: `${SUPABASE_URL}/`, key: KEY });
    expect(log.evidenceBaseUrl()).toBe(`${SUPABASE_URL}/storage/v1/object/public/evidence`);
  });

  it('uploads the exact bytes to evidence/<sha>.json with upsert and returns the public URL', async () => {
    const log = await load();
    reply = () => json(200, { Key: `evidence/${HASH}.json` });
    const snapshot = '{ "b": 1,  "a": "é" }'; // odd spacing and non-ASCII must survive byte for byte
    const sha = createHash('sha256').update(snapshot, 'utf8').digest('hex');
    const out = await log.putEvidence(sha, snapshot);
    expect(out).toBe(`${SUPABASE_URL}/storage/v1/object/public/evidence/${sha}.json`);
    expect(seen).toHaveLength(1);
    const [req] = seen;
    expect(req.method).toBe('POST');
    expect(req.url.pathname).toBe(`/storage/v1/object/evidence/${sha}.json`);
    expect(req.headers.get('x-upsert')).toBe('true');
    expect(req.headers.get('content-type')).toBe('application/json');
    expect(createHash('sha256').update(req.body).digest('hex')).toBe(sha);
  });

  it('matches the acceptance hash for "{}"', async () => {
    const log = await load();
    reply = () => json(200, { Key: `evidence/${HASH}.json` });
    expect(HASH).toBe('44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
    expect(await log.putEvidence(HASH, '{}')).toBe(`${SUPABASE_URL}/storage/v1/object/public/evidence/${HASH}.json`);
    expect(seen[0].body.toString('utf8')).toBe('{}');
  });

  it('rejects a non-sha256 name without uploading', async () => {
    const log = await load();
    for (const bad of [HASH.toUpperCase(), HASH.slice(1), '../x', `${HASH}.json`]) {
      expect(await log.putEvidence(bad, '{}')).toBeNull();
    }
    expect(seen).toHaveLength(0);
  });

  it('returns null, never throws, on a storage error', async () => {
    const log = await load();
    reply = () => json(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
    await expect(log.putEvidence(HASH, '{}')).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });
});

describe('listRuns / listProposals', () => {
  it('orders newest first, applies the limit and drops invalid rows with a warning', async () => {
    const log = await load();
    const bad = { ...stored, id: 'bad', kind: 'nope' };
    reply = () => json(200, [stored, bad]);
    expect(await log.listRuns()).toEqual([stored]);
    const q = seen[0].url.searchParams;
    expect(seen[0].method).toBe('GET');
    expect(seen[0].url.pathname).toBe('/rest/v1/agent_runs');
    expect(q.get('order')).toBe('created_at.desc');
    expect(q.get('limit')).toBe('50');
    expect(q.get('action')).toBeNull();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('listProposals filters action = propose with limit 20', async () => {
    const log = await load();
    const proposal = {
      ...stored,
      action: 'propose',
      decision: {
        action: 'propose',
        reasons: ['rival lower'],
        proposal: { new_price: 15_000_000, exposure: 5_000_000, receipts_affected: 1, rationale: 'match rival' },
      },
    };
    reply = () => json(200, [proposal]);
    expect(await log.listProposals()).toEqual([proposal]);
    const q = seen[0].url.searchParams;
    expect(q.get('action')).toBe('eq.propose');
    expect(q.get('order')).toBe('created_at.desc');
    expect(q.get('limit')).toBe('20');
  });

  it('passes a custom limit', async () => {
    const log = await load();
    reply = () => json(200, []);
    await log.listRuns(1);
    expect(seen[0].url.searchParams.get('limit')).toBe('1');
  });

  it('returns [] on a query error', async () => {
    const log = await load();
    reply = () => json(404, { code: '42P01', message: 'relation "public.agent_runs" does not exist' });
    expect(await log.listRuns()).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });
});
