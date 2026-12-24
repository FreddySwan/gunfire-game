// Fetches recordings and turns them into samples.

/** Where every take of a sound starts and how long it is, in seconds. */
export type Table = Record<string, number[][]>;
/** A file with many short sounds. `late` is how much silence the decoder has put in front. */
export interface Bank { b: AudioBuffer; late: number }

/** Loads and decodes a file. A low `rate` saves memory: a minute of music takes 23 MB at full rate. `mono` halves that again. */
export async function recording(url: string, rate: number, mono = false): Promise<AudioBuffer> {
  // The offline page carries its files inside itself, and pages that embed it may not allow fetching those
  const inside = url.startsWith('data:'), r = inside ? null : await fetch(url); if (r && !r.ok) throw new Error(`${url}: ${r.status}`);
  const raw = r ? await r.arrayBuffer() : Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
  const c = new OfflineAudioContext(2, 1, rate), b = await c.decodeAudioData(raw); if (!mono || b.numberOfChannels < 2) return b;
  const one = c.createBuffer(1, b.length, rate), to = one.getChannelData(0), l = b.getChannelData(0), r2 = b.getChannelData(1); for (let i = 0; i < to.length; i++) to[i] = (l[i] + r2[i]) / 2; return one;
}
/** Every bank opens with a click after 0.05 seconds. Decoders disagree about the silence in front of it. */
export async function bank(url: string, rate: number, mono = false): Promise<Bank> {
  const b = await recording(url, rate, mono), d = b.getChannelData(0), end = Math.min(d.length, rate * 0.2); let i = 0; while (i < end && Math.abs(d[i]) < 0.35) i++;
  return { b, late: i < end ? i / rate - 0.05 : 0 };
}
