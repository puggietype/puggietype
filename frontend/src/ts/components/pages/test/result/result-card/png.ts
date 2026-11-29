const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** the only chunks a card needs; text, metadata and anything unknown go */
const KEEP = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);

/**
 * The PNG with only IHDR, PLTE, tRNS, IDAT and IEND chunks. Anything that
 * isn't a well-formed PNG comes back unchanged.
 */
export function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < SIGNATURE.length) return bytes;
  if (SIGNATURE.some((b, i) => bytes[i] !== b)) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const keep: Uint8Array[] = [bytes.subarray(0, SIGNATURE.length)];
  let offset = SIGNATURE.length;
  let ended = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) return bytes;
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (KEEP.has(type)) keep.push(bytes.subarray(offset, end));
    offset = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  if (!ended) return bytes;
  const out = new Uint8Array(keep.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of keep) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
