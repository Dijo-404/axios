import { createHash } from 'node:crypto';
import type { Kind, ScrapeResult } from '../types';

/** Sorted keys at every depth, undefined keys dropped, array order kept, no whitespace. Throws on bigint, NaN, Infinity. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`canonicalJson: non-finite number ${value}`);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
  }
  throw new TypeError(`canonicalJson: unsupported ${typeof value}`);
}

export function snapshotOf(a: { sku: string; product: string; kind: Kind; scrape: ScrapeResult }): object {
  const { url, fetchedAt, extracted, markdown, source } = a.scrape;
  return { sku: a.sku, product: a.product, kind: a.kind, url, fetchedAt, extracted, markdown, source };
}

/** `json` is the exact string to upload as evidence/<hex>.json (no pretty-printing, no trailing newline). */
export function evidenceOf(snapshot: unknown): { json: string; hex: string; bytes: number[] } {
  const json = canonicalJson(snapshot);
  const digest = createHash('sha256').update(json, 'utf8').digest();
  return { json, hex: digest.toString('hex'), bytes: Array.from(digest) };
}
