import { describe, expect, it, vi } from 'vitest';
import { ChapterDownloader } from '@/reader/services/downloader';
import {
  buildStoreZip,
  computeCrc32,
  guessMediaExtension,
  sanitizeArchiveFilename
} from '@/reader/infra/zip-builder';

describe('PKZIP Store Builder & CRC-32 Invariants', () => {
  it('never offers a partial ZIP if a known page still fails after retries', async () => {
    const fetchPage = vi.spyOn(globalThis,'fetch').mockImplementation(async path =>
      String(path).endsWith('2') ? new Response(null,{status:404}) :
        new Response(new Uint8Array([0xff,0xd8,0xff,0xe0]), {headers:{'Content-Type':'image/jpeg'}}));
    const download = vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
    const progress = vi.fn();
    try {
      const saved = await new ChapterDownloader().downloadAndSave(['https://cdn.test/1','https://cdn.test/2'],progress);
      expect(fetchPage).toHaveBeenCalledTimes(4);
      expect(download).not.toHaveBeenCalled();
      expect(saved).toBe(false);
      expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({status:'error',rejected:1}));
    } finally { vi.restoreAllMocks(); }
  });
  it('computes standard IEEE 802.3 CRC-32 checksum accurately', () => {
    const ascii = new TextEncoder().encode('123456789');
    expect(computeCrc32(ascii)).toBe(0xcbf43926);
  });

  it('builds valid PKZIP archive with UTF-8 flag and intact payload offsets', () => {
    const file1Data = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02]);
    const file2Data = new TextEncoder().encode('hello world');

    const archive = buildStoreZip([
      { name: '01_표지.jpg', data: file1Data },
      { name: '02_메모.txt', data: file2Data }
    ]);

    const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);

    // Local File Header #1 signature = 0x04034B50
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // UTF-8 EFS bit 11 (0x0800)
    expect(view.getUint16(6, true)).toBe(0x0800);
    // Compression method = 0 (STORE)
    expect(view.getUint16(8, true)).toBe(0);

    const name1Len = view.getUint16(26, true);
    const payload1Offset = 30 + name1Len;
    expect(archive.slice(payload1Offset, payload1Offset + file1Data.length)).toEqual(file1Data);

    // End of Central Directory Record (last 22 bytes)
    const eocdOffset = archive.byteLength - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(2); // 2 entries
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);

    const cdStart = view.getUint32(eocdOffset + 16, true);
    expect(view.getUint32(cdStart, true)).toBe(0x02014b50);
  });

  it('detects media extensions via magic bytes without false RIFF matches', () => {
    expect(guessMediaExtension(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('.jpg');
    expect(guessMediaExtension(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('.png');
    // RIFF....WEBP
    expect(
      guessMediaExtension(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))
    ).toBe('.webp');
    // RIFF....WAVE should fallback to URL extension, not .webp
    expect(
      guessMediaExtension(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]),
        'https://cdn.example.com/img.png?v=1'
      )
    ).toBe('.png');
  });

  it('sanitizes Windows/POSIX forbidden filename characters', () => {
    expect(sanitizeArchiveFilename('카메라: 시작해도 될까요? <11화> | 뉴토끼')).toBe(
      '카메라 시작해도 될까요 11화  뉴토끼'
    );
  });
});
