// Server-only run log and evidence store (spec § Market Watch step 5, hard rule 14).
// Reads SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS: never import this from a 'use client' file.
// No `server-only` package: this file also runs under tsx (`pnpm agent`), where that import throws.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AgentRun } from './types';

if (typeof window !== 'undefined') {
  throw new Error('web/agent/log.ts is server-only: it holds the Supabase service role key');
}

const TABLE = 'agent_runs';
const BUCKET = 'evidence';
const SHA256_HEX = /^[0-9a-f]{64}$/;

let warned = false;
let client: SupabaseClient | null | undefined;

/** SUPABASE_URL (no trailing slash) and key, or null after one warning when either is missing. */
function env(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return { url, key };
  if (!warned) {
    warned = true;
    console.warn('[agent/log] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing: run log disabled');
  }
  return null;
}

function db(): SupabaseClient | null {
  if (client === undefined) {
    const e = env();
    client = e ? createClient(e.url, e.key, { auth: { persistSession: false } }) : null;
  }
  return client;
}

/** Insert one run; returns the stored row (with id and created_at), or null. Never throws: the attest may already be on-chain. */
export async function logRun(run: AgentRun): Promise<AgentRun | null> {
  try {
    const sb = db();
    if (!sb) return null;
    const row = AgentRun.parse(run);
    const { data, error } = await sb.from(TABLE).insert(row).select().single();
    if (error) throw error;
    return AgentRun.parse(data);
  } catch (err) {
    console.error('[agent/log] logRun failed:', err);
    return null;
  }
}

/** `${SUPABASE_URL}/storage/v1/object/public/evidence`, or null without Supabase env. */
export function evidenceBaseUrl(): string | null {
  const e = env();
  return e ? `${e.url}/storage/v1/object/public/${BUCKET}` : null;
}

/** Upload the exact snapshot string to `evidence/<sha>.json`; returns its public URL, or null. Never throws. */
export async function putEvidence(sha: string, json: string): Promise<string | null> {
  try {
    const sb = db();
    if (!sb) return null;
    if (!SHA256_HEX.test(sha)) throw new Error(`evidence sha must be 64 lowercase hex chars, got ${JSON.stringify(sha)}`);
    // Content-addressed path: same hash means same bytes, so upsert keeps retries idempotent.
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(`${sha}.json`, Buffer.from(json, 'utf8'), { contentType: 'application/json', upsert: true });
    if (error) throw error;
    return `${evidenceBaseUrl()}/${sha}.json`;
  } catch (err) {
    console.error('[agent/log] putEvidence failed:', err);
    return null;
  }
}

/** Newest runs first. Rows that fail AgentRun are dropped with a warning; a query error is logged and yields []. */
export async function listRuns(limit = 50): Promise<AgentRun[]> {
  return list(limit, false);
}

/** Newest proposals (action = 'propose', D10) first. */
export async function listProposals(limit = 20): Promise<AgentRun[]> {
  return list(limit, true);
}

async function list(limit: number, proposalsOnly: boolean): Promise<AgentRun[]> {
  try {
    const sb = db();
    if (!sb) return [];
    let q = sb.from(TABLE).select('*');
    if (proposalsOnly) q = q.eq('action', 'propose');
    const { data, error } = await q.order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    const runs: AgentRun[] = [];
    for (const raw of data ?? []) {
      const parsed = AgentRun.safeParse(raw);
      if (parsed.success) runs.push(parsed.data);
      else console.warn(`[agent/log] dropping invalid ${TABLE} row ${raw?.id ?? '?'}:`, parsed.error.issues);
    }
    return runs;
  } catch (err) {
    console.error(`[agent/log] list ${TABLE} failed:`, err);
    return [];
  }
}
