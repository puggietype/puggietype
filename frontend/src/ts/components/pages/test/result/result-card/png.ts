const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** text and other metadata chunks a browser or tool may add */
const DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);

/**
 * The PNG without text/metadata chunks (tEXt, iTXt, zTXt, eXIf, tIME).
 * Anything that isn't a well-formed PNG comes back unchanged.
 */
export function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < SIGNATURE.length) return bytes;
  if (SIGNATURE.some((b, i) => bytes[i] !== b)) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const keep: Uint8Array[] = [bytes.subarray(0, SIGNATURE.length)];
  let offset = SIGNATURE.length;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) return bytes;
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (!DROP.has(type)) keep.push(bytes.subarray(offset, end));
    offset = end;
    if (type === "IEND") break;
  }
  const out = new Uint8Array(keep.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of keep) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
