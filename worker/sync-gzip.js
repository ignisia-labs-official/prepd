// Decodes the optional gzip envelope used by /sync requests on large clients.
// Pure Web APIs only, so it runs in Workers and in Node tests.
export const MAX_COMPRESSED_CHARS = 600000;
export const MAX_DECOMPRESSED_BYTES = 1.5e6;
const B64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const fail = (message, s) => Object.assign(new Error(message), { s });

export async function gunzipBase64Json(b64, maxBytes = MAX_DECOMPRESSED_BYTES) {
  if (typeof b64 !== 'string' || !b64 || b64.length > MAX_COMPRESSED_CHARS || b64.length % 4 !== 0 || !B64.test(b64)) {
    throw fail('Invalid compressed request.', 400);
  }
  let bin;
  try { bin = atob(b64); } catch { throw fail('Invalid compressed request.', 400); }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw fail('Invalid compressed request.', 400);
  const limit = Math.max(1, Math.min(MAX_DECOMPRESSED_BYTES, Math.floor(Number(maxBytes) || MAX_DECOMPRESSED_BYTES)));
  let text = '', total = 0;
  const reader = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')).getReader();
  const dec = new TextDecoder('utf-8', { fatal: true });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        try { await reader.cancel(); } catch { }
        throw fail('Too large', 413);
      }
      text += dec.decode(value, { stream: true });
    }
    text += dec.decode();
  } catch (e) {
    if (e && e.s) throw e;
    throw fail('Invalid compressed request.', 400);
  }
  let body;
  try { body = JSON.parse(text); } catch { throw fail('Invalid compressed request.', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Invalid compressed request.', 400);
  return body;
}
