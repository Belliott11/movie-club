const toB64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s) }
const run = async (bytes: Uint8Array, t: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(t)).arrayBuffer())
/** A long plan packs to about a quarter of its size before it's locked, so saving and unlocking stay quick. Older saves are plain JSON. */
export async function pack(json: string) {
  if (typeof CompressionStream === "undefined") return json
  return `z1:${toB64(await run(new TextEncoder().encode(json), new CompressionStream("gzip")))}`
}
export async function unpack(text: string) {
  if (!text.startsWith("z1:")) return text
  return new TextDecoder().decode(await run(Uint8Array.from(atob(text.slice(3)), c => c.charCodeAt(0)), new DecompressionStream("gzip")))
}
