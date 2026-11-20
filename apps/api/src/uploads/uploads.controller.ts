import {
  Controller,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminRole } from '@prisma/client';
import { AdminGuard, RequireRole, type AdminRequest } from '../admin/admin.guard';
import { AuditService } from '../admin/audit.service';
import { MAX_UPLOAD_BYTES, UploadsService } from './uploads.service';

@Controller('admin/uploads')
@UseGuards(AdminGuard)
export class UploadsController {
  constructor(
    private readonly uploads: UploadsService,
    private readonly audit: AuditService,
  ) {}

  @Post()
  @RequireRole(AdminRole.OPERATOR)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async upload(
    @UploadedFile() file: { buffer: Buffer; size: number; originalname?: string } | undefined,
    @Req() req: AdminRequest,
  ) {
    const stored = await this.uploads.store(file);

    await this.audit.record({
      adminId: req.admin.id,
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
      action: 'content.image.uploaded',
      entityType: 'Upload',
      before: null,
      after: { url: stored.url, bytes: file?.size, name: file?.originalname },
    });

    return stored;
  }
}
