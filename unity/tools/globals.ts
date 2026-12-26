// The little of a browser that the client's modules ask for while they load. Imported first.
import { readFile } from 'node:fs/promises';
const g = globalThis as unknown as Record<string, unknown>;
const set = (k: string, value: unknown) => Object.defineProperty(g, k, { value, configurable: true, writable: true });
// A tablet with little memory: the client then picks its light models.
set('matchMedia', () => ({ matches: true })); set('navigator', { deviceMemory: 4, hardwareConcurrency: 8, language: 'uk' }); set('localStorage', { getItem: () => null, setItem: () => {} });
const canvas = () => { const c: Record<string, unknown> = { width: 1, height: 1 }; c.getContext = () => new Proxy({}, { get: (_, k) => (k === 'canvas' ? c : () => ({ addColorStop() {} })), set: () => true }); return c; };
set('document', { createElement: canvas, createElementNS: canvas, addEventListener() {}, getElementById: () => null }); set('addEventListener', () => {}); set('innerWidth', 1280); set('innerHeight', 800);
const web = g.fetch as typeof fetch;
set('fetch', async (url: string) => (String(url).startsWith('/') ? new Response(new Uint8Array(await readFile(url))) : web(url)));
