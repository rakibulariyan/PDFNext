/**
 * Isomorphic zlib / deflate stream utilities
 * Supports browser (CompressionStream / DecompressionStream) and Node.js (zlib)
 */

export async function inflateStreamBytes(bytes: Uint8Array): Promise<Uint8Array> {
  // Try modern browser standard DecompressionStream
  if (typeof DecompressionStream !== "undefined") {
    try {
      const ds = new DecompressionStream("deflate");
      const writer = ds.writable.getWriter();
      writer.write(bytes as any);
      writer.close();
      const response = new Response(ds.readable);
      return new Uint8Array(await response.arrayBuffer());
    } catch {
      // Fallback
    }
  }

  // Node.js fallback
  try {
    const zlib = await import("zlib");
    try {
      return new Uint8Array(zlib.inflateSync(Buffer.from(bytes)));
    } catch {
      return new Uint8Array(zlib.inflateRawSync(Buffer.from(bytes)));
    }
  } catch {
    return bytes;
  }
}

export async function deflateStreamBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("deflate");
      const writer = cs.writable.getWriter();
      writer.write(bytes as any);
      writer.close();
      const response = new Response(cs.readable);
      return new Uint8Array(await response.arrayBuffer());
    } catch {
      // Fallback
    }
  }

  // Node.js fallback
  try {
    const zlib = await import("zlib");
    return new Uint8Array(zlib.deflateSync(Buffer.from(bytes)));
  } catch {
    return bytes;
  }
}
