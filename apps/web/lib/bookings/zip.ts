/**
 * One small file out of a ZIP archive: a Wallet pass is one. The browser's own
 * inflater does the work, and stops at a limit however much a file claims.
 */
const MAX_BYTES = 2 * 1024 * 1024;

export async function fileInZip(
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
): Promise<Uint8Array | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = (offset: number, size: 2 | 4) => {
    if (offset < 0 || offset + size > view.byteLength) return -1;
    return size === 2 ? view.getUint16(offset, true) : view.getUint32(offset, true);
  };
  // The list of files stands at the end, behind a comment of up to 64 kB.
  let end = view.byteLength - 22;
  const stop = Math.max(0, end - 0xffff);
  while (end >= stop && at(end, 4) !== 0x06054b50) end--;
  if (end < stop) return null;

  let entry = at(end + 16, 4);
  for (let i = at(end + 10, 2); i > 0 && at(entry, 4) === 0x02014b50; i--) {
    const nameLength = at(entry + 28, 2);
    const found = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + nameLength));
    if (found === name) {
      const method = at(entry + 10, 2);
      const packed = at(entry + 20, 4);
      const local = at(entry + 42, 4);
      if (at(local, 4) !== 0x04034b50) return null;
      const start = local + 30 + at(local + 26, 2) + at(local + 28, 2);
      const data = bytes.subarray(start, start + packed);
      if (method === 0) return data.length > MAX_BYTES ? null : data;
      return method === 8 ? inflate(data) : null;
    }
    entry += 46 + nameLength + at(entry + 30, 2) + at(entry + 32, 2);
  }
  return null;
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array | null> {
  try {
    const reader = new Response(data)
      .body!.pipeThrough(new DecompressionStream('deflate-raw'))
      .getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const whole = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      whole.set(chunk, offset);
      offset += chunk.length;
    }
    return whole;
  } catch {
    return null;
  }
}
