import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** What a browser may upload, decided by the bytes rather than by what it claims. */
const SIGNATURES: Array<{ ext: string; mime: string; test: (bytes: Buffer) => boolean }> = [
  {
    ext: 'png',
    mime: 'image/png',
    test: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  {
    ext: 'jpg',
    mime: 'image/jpeg',
    test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: 'webp',
    mime: 'image/webp',
    test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
  },
  {
    ext: 'gif',
    mime: 'image/gif',
    test: (b) => b.subarray(0, 3).toString() === 'GIF',
  },
];

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

/**
 * Stores the artwork an operator uploads.
 *
 * The file type is decided by reading the first bytes, not by trusting the name or the
 * content-type the browser sent: both are attacker-controlled, and a .png that is really
 * something else is the oldest trick there is. The stored name is random, so nothing a
 * caller provides ever reaches the filesystem.
 */
@Injectable()
export class UploadsService {
  private readonly log = new Logger(UploadsService.name);
  private readonly directory: string;
  private readonly publicPath: string;

  constructor(config: ConfigService) {
    this.directory = config.get<string>('uploads.directory') ?? join(process.cwd(), 'uploads');
    this.publicPath = config.get<string>('uploads.publicPath') ?? '/uploads';
  }

  get storageDirectory(): string {
    return this.directory;
  }

  async store(file: { buffer: Buffer; size: number } | undefined): Promise<{ url: string }> {
    if (!file) throw new BadRequestException('No file was uploaded');
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('That image is larger than 3 MB');
    }

    const kind = SIGNATURES.find((signature) => signature.test(file.buffer));
    if (!kind) {
      throw new BadRequestException('Only PNG, JPEG, WebP and GIF images can be uploaded');
    }

    const name = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.${kind.ext}`;
    await mkdir(this.directory, { recursive: true });
    await writeFile(join(this.directory, name), file.buffer);
    this.log.log(`Stored ${name} (${file.size} bytes)`);

    return { url: `${this.publicPath}/${name}` };
  }
}
