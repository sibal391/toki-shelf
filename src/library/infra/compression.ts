function uint8ToBase64(bytes: Uint8Array): string {
  if ('toBase64' in bytes && typeof bytes.toBase64 === 'function') return bytes.toBase64();
  const CHUNK_SIZE = 0x2000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    chunks.push(String.fromCharCode(...Array.from(slice)));
  }
  return btoa(chunks.join(''));
}

function base64ToUint8(base64: string): Uint8Array<ArrayBuffer> {
  const clean = base64.replace(/\s+/g, '');
  let binary: string;
  try {
    if ('fromBase64' in Uint8Array && typeof Uint8Array.fromBase64 === 'function') {
      return Uint8Array.fromBase64(clean);
    }
    binary = atob(clean);
  } catch {
    throw new Error('손상되었거나 올바르지 않은 압축 코드입니다.');
  }
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// pipeThrough reads and writes concurrently, even for streams with no read buffer.
async function transformBytesWithStream(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream
): Promise<Uint8Array<ArrayBuffer>> {
  const output = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

export async function compressToSyncCode(jsonString: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(jsonString);

  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await transformBytesWithStream(rawBytes, new CompressionStream('deflate-raw'));
      return `TM1:${uint8ToBase64(compressed)}`;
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
    try {
      const decompressed = await transformBytesWithStream(compressedBytes, new DecompressionStream('deflate-raw'));
      return new TextDecoder().decode(decompressed);
    } catch {
      throw new Error('압축 해제에 실패했습니다. 코드가 손상되었거나 일부가 누락되었습니다.');
    }
  }

  if (compact.startsWith('TM0:')) {
    const bytes = base64ToUint8(compact.slice(4));
    return new TextDecoder().decode(bytes);
  }

  throw new Error('인식할 수 없는 코드 형식입니다. (TM1:, TM0: 또는 JSON 형식이어야 합니다)');
}
