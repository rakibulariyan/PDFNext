/**
 * Isomorphic zlib / deflate stream utilities
 * Supports browser (CompressionStream / DecompressionStream) and Node.js (zlib)
 */

export async function inflateStreamBytes(bytes: Uint8Array): Promise<Uint8Array> {
  // 1. Node.js environment
  if (typeof process !== "undefined" && process.versions && process.versions.node) {
    try {
      const zlib = await import("zlib");
      try {
        return new Uint8Array(zlib.inflateSync(Buffer.from(bytes)));
      } catch {
        return new Uint8Array(zlib.inflateRawSync(Buffer.from(bytes)));
      }
    } catch {
      // Fall through to browser Web Streams
    }
  }

  // 2. Browser standard DecompressionStream
  if (typeof DecompressionStream !== "undefined") {
    try {
      const ds = new DecompressionStream("deflate");
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(bytes as any).then(() => writer.close());
      const response = new Response(ds.readable);
      const [buffer] = await Promise.all([response.arrayBuffer(), writePromise]);
      return new Uint8Array(buffer);
    } catch {
      try {
        const dsRaw = new DecompressionStream("deflate-raw");
        const writer = dsRaw.writable.getWriter();
        const writePromise = writer.write(bytes as any).then(() => writer.close());
        const response = new Response(dsRaw.readable);
        const [buffer] = await Promise.all([response.arrayBuffer(), writePromise]);
        return new Uint8Array(buffer);
      } catch {
        return bytes;
      }
    }
  }

  return bytes;
}

export async function deflateStreamBytes(bytes: Uint8Array): Promise<Uint8Array> {
  // 1. Node.js environment
  if (typeof process !== "undefined" && process.versions && process.versions.node) {
    try {
      const zlib = await import("zlib");
      return new Uint8Array(zlib.deflateSync(Buffer.from(bytes)));
    } catch {
      // Fall through
    }
  }

  // 2. Browser standard CompressionStream
  if (typeof CompressionStream !== "undefined") {
    try {
      const cs = new CompressionStream("deflate");
      const writer = cs.writable.getWriter();
      const writePromise = writer.write(bytes as any).then(() => writer.close());
      const response = new Response(cs.readable);
      const [buffer] = await Promise.all([response.arrayBuffer(), writePromise]);
      return new Uint8Array(buffer);
    } catch {
      return bytes;
    }
  }

  return bytes;
}
