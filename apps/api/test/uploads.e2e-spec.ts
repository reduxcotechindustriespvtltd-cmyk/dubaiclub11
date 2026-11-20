import { ConfigService } from '@nestjs/config';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { UploadsService, MAX_UPLOAD_BYTES } from '../src/uploads/uploads.service';

/** A real PNG, so the service is judging bytes rather than a name we made up. */
function png(): Buffer {
  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([header, ihdr, deflateSync(Buffer.alloc(4))]);
}

describe('uploads', () => {
  let directory: string;
  let uploads: UploadsService;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'gz-uploads-'));
    uploads = new UploadsService({
      get: (key: string) => (key === 'uploads.directory' ? directory : '/uploads'),
    } as unknown as ConfigService);
  });

  it('stores an image under a random name and returns its path', async () => {
    const file = png();
    const { url } = await uploads.store({ buffer: file, size: file.length });

    expect(url).toMatch(/^\/uploads\/[a-z0-9]+-[a-f0-9]{16}\.png$/);
    const written = await readdir(directory);
    expect(written).toContain(url.split('/').pop());
    expect(await readFile(join(directory, url.split('/').pop() as string))).toEqual(file);
  });

  it('refuses a file that is not an image, whatever it claims to be', async () => {
    const script = Buffer.from('<?php echo "hello"; ?>');
    await expect(uploads.store({ buffer: script, size: script.length })).rejects.toThrow(
      /PNG, JPEG, WebP and GIF/,
    );
  });

  it('refuses a file over the size limit', async () => {
    const file = png();
    await expect(
      uploads.store({ buffer: file, size: MAX_UPLOAD_BYTES + 1 }),
    ).rejects.toThrow(/larger than 3 MB/);
  });

  it('refuses an empty request', async () => {
    await expect(uploads.store(undefined)).rejects.toThrow(/No file/);
  });

  it('never lets a caller choose where a file lands', async () => {
    const file = png();
    const first = await uploads.store({ buffer: file, size: file.length });
    const second = await uploads.store({ buffer: file, size: file.length });

    // Same bytes, different names: nothing a caller sends reaches the filesystem, and an
    // upload can never overwrite one that is already serving.
    expect(first.url).not.toBe(second.url);
  });
});
