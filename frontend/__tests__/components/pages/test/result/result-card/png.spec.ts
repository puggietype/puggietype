import { describe, expect, it } from "vitest";

import { stripPngMetadata } from "../../../../../../src/ts/components/pages/test/result/result-card/png";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** a chunk with a dummy CRC (the stripper doesn't check it) */
function chunk(type: string, data: number[]): number[] {
  const len = data.length;
  return [
    (len >>> 24) & 0xff,
    (len >>> 16) & 0xff,
    (len >>> 8) & 0xff,
    len & 0xff,
    ...[...type].map((c) => c.charCodeAt(0)),
    ...data,
    0,
    0,
    0,
    0,
  ];
}

const text = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));

function png(...chunks: number[][]): Uint8Array {
  return new Uint8Array([...SIGNATURE, ...chunks.flat()]);
}

function chunkTypes(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const types: string[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset);
    types.push(String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)));
    offset += 12 + len;
  }
  return types;
}

describe("stripPngMetadata", () => {
  const ihdr = chunk("IHDR", new Array(13).fill(1));
  const idat = chunk("IDAT", [1, 2, 3, 4]);
  const iend = chunk("IEND", []);

  it("removes tEXt, iTXt and zTXt chunks and keeps the image", () => {
    const input = png(
      ihdr,
      chunk("tEXt", text("Author\0Jane Real")),
      chunk("iTXt", text("Comment\0\0\0\0\0typed words")),
      idat,
      chunk("zTXt", text("Software\0\0x")),
      iend,
    );
    const out = stripPngMetadata(input);
    expect(chunkTypes(out)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect([...out.subarray(0, 8)]).toEqual(SIGNATURE);
    expect(new TextDecoder("latin1").decode(out)).not.toContain("Jane Real");
    expect(out).toEqual(png(ihdr, idat, iend));
  });

  it("keeps only IHDR, PLTE, tRNS, IDAT and IEND", () => {
    const plte = chunk("PLTE", [0, 0, 0, 255, 255, 255]);
    const trns = chunk("tRNS", [0]);
    const input = png(
      ihdr,
      chunk("gAMA", [0, 0, 0xb1, 0x8f]),
      chunk("pHYs", new Array(9).fill(2)),
      plte,
      trns,
      chunk("eXIf", text("MM\0*")),
      chunk("tIME", new Array(7).fill(3)),
      idat,
      chunk("zzZz", text("Jane Real")),
      iend,
    );
    const out = stripPngMetadata(input);
    expect(chunkTypes(out)).toEqual(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);
    expect(out).toEqual(png(ihdr, plte, trns, idat, iend));
    expect(new TextDecoder("latin1").decode(out)).not.toContain("Jane Real");
  });

  it("leaves a PNG without text chunks as it is", () => {
    const input = png(ihdr, idat, iend);
    expect(stripPngMetadata(input)).toEqual(input);
  });

  it("returns anything that isn't a PNG unchanged", () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(stripPngMetadata(junk)).toBe(junk);
  });

  it("returns a truncated PNG unchanged", () => {
    const input = png(ihdr, chunk("pHYs", [1, 2, 3])).subarray(0, 46);
    expect(stripPngMetadata(input)).toBe(input);
  });

  it("returns a PNG without IEND unchanged", () => {
    const plain = png(ihdr, idat);
    expect(stripPngMetadata(plain)).toBe(plain);
    const input = png(ihdr, chunk("tEXt", text("Author\0Jane Real")), idat);
    const out = stripPngMetadata(input);
    expect(out).toBe(input);
    expect(out).toHaveLength(input.length);
  });

  it("returns a PNG with fewer than 12 bytes after the last chunk unchanged", () => {
    const input = png(
      ihdr,
      chunk("tEXt", text("Author\0Jane Real")),
      idat,
      [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44],
    );
    const out = stripPngMetadata(input);
    expect(out).toBe(input);
    expect(out).toHaveLength(input.length);
  });
});
