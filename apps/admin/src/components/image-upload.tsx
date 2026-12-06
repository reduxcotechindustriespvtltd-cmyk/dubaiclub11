'use client';

import { useState } from 'react';
import { App, Button, Input, Space, Typography, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { ADMIN_API, assetUrl, getToken } from '@/lib/api';

/**
 * Picks an image: upload one, or paste a URL if the artwork is hosted elsewhere.
 *
 * The upload goes straight to our own endpoint rather than through Ant's default
 * handler, so the admin token travels with it and the response URL is what gets stored.
 */
export function ImageUpload({
  value,
  onChange,
  height = 96,
  width,
}: {
  value?: string;
  onChange?: (url: string) => void;
  height?: number;
  /** Fixed preview width, for artwork that is not meant to run the full column. */
  width?: number;
}) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);

      const response = await fetch(`${ADMIN_API}/admin/uploads`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken() ?? ''}` },
        body,
      });
      const payload = (await response.json()) as { url?: string; message?: string };
      if (!response.ok || !payload.url) throw new Error(payload.message ?? 'Upload failed');

      // Stored exactly as the API returned it: a path, so the row stays valid on every
      // origin the API is ever served from. `assetUrl` resolves it for the preview below.
      onChange?.(payload.url);
      message.success('Uploaded');
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not upload that');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={assetUrl(value)}
          alt=""
          style={{
            height,
            width: width ?? '100%',
            objectFit: 'contain',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        />
      ) : null}

      <Space.Compact style={{ width: '100%' }}>
        <Input
          value={value}
          placeholder="https://… or upload"
          onChange={(event) => onChange?.(event.target.value)}
        />
        <Upload
          accept="image/png,image/jpeg,image/webp,image/gif"
          showUploadList={false}
          beforeUpload={(file) => {
            void upload(file);
            return false;
          }}
        >
          <Button icon={<UploadOutlined />} loading={busy}>
            Upload
          </Button>
        </Upload>
      </Space.Compact>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        PNG, JPEG, WebP or GIF, up to 3 MB. The lobby carousel takes its shape from the first
        banner, so cut every banner to the same aspect ratio — any shape works, but one that differs
        is cropped to match the first.
      </Typography.Text>
    </Space>
  );
}
