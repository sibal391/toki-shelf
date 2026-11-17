function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    chunks.push(String.fromCharCode(...Array.from(slice)));
  }
  return btoa(chunks.join(''));
}

function base64ToUint8(base64: string): Uint8Array<ArrayBuffer> {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function compressToSyncCode(jsonString: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(jsonString);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      await writer.write(rawBytes);
      await writer.close();
      const compressedBuf = await new Response(cs.readable).arrayBuffer();
      return `TM1:${uint8ToBase64(new Uint8Array(compressedBuf))}`;
    } catch (err) {
      console.warn('[Compression] CompressionStream failed, falling back to TM0:', err);
    }
  }
  return `TM0:${uint8ToBase64(rawBytes)}`;
}

export async function decompressFromSyncCode(rawInput: string): Promise<string> {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('입력된 동기화 코드가 비어 있습니다.');
  }

  if (trimmed.startsWith('{')) {
    return trimmed;
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (compact.startsWith('TM1:')) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('현재 브라우저에서 DecompressionStream을 지원하지 않습니다.');
    }
    const compressedBytes = base64ToUint8(compact.slice(4));
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(compressedBytes);
    await writer.close();
    const decompressedBuf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(decompressedBuf);
  }

  if (compact.startsWith('TM0:')) {
    const bytes = base64ToUint8(compact.slice(4));
    return new TextDecoder().decode(bytes);
  }

  throw new Error('인식할 수 없는 코드 형식입니다. (TM1:, TM0: 또는 JSON 형식이어야 합니다)');
}
