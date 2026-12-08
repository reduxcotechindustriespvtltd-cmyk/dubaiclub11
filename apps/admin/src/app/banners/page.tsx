'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  App,
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Typography,
} from 'antd';
import { adminApi, assetUrl } from '@/lib/api';
import { ImageUpload } from '@/components/image-upload';

interface Banner {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  enabled: boolean;
  displayOrder: number;
}

export default function BannersPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<Banner[]>([]);
  const [editing, setEditing] = useState<Partial<Banner> | null>(null);
  const [form] = Form.useForm();

  const load = useCallback(() => {
    void adminApi<Banner[]>('/admin/content/banners').then(setRows);
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    if (editing) form.setFieldsValue({ enabled: true, displayOrder: 0, ...editing });
  }, [editing, form]);

  async function save(values: Record<string, unknown>) {
    const id = editing?.id;
    try {
      await adminApi(id ? `/admin/content/banners/${id}` : '/admin/content/banners', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(values),
      });
      message.success('Saved');
      setEditing(null);
      load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
    }
  }

  async function patch(row: Banner, changes: Partial<Banner>) {
    try {
      await adminApi(`/admin/content/banners/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: row.title,
          imageUrl: row.imageUrl,
          linkUrl: row.linkUrl ?? undefined,
          enabled: row.enabled,
          displayOrder: row.displayOrder,
          ...changes,
        }),
      });
      load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
    }
  }

  return (
    <div>
      <Typography.Title level={3}>Banners</Typography.Title>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="These are the slides in the carousel at the top of the lobby"
        description="The carousel is full width and takes its shape from the first banner below, so cut them all to the same aspect ratio — one that differs is cropped to match. They show in the order below and advance on their own. Whatever a banner says has to be true: check an offer against the wallet screens before promoting it."
      />

      <Card
        extra={
          <Button type="primary" onClick={() => setEditing({})}>
            Add banner
          </Button>
        }
      >
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey="id"
          dataSource={rows}
          pagination={false}
          columns={[
            {
              title: 'Artwork',
              width: 140,
              render: (_, row: Banner) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={assetUrl(row.imageUrl)}
                  alt=""
                  style={{ width: 120, height: 72, objectFit: 'contain', borderRadius: 6 }}
                />
              ),
            },
            { title: 'Title', dataIndex: 'title' },
            {
              title: 'Links to',
              render: (_, row) =>
                row.linkUrl ?? <Typography.Text type="secondary">—</Typography.Text>,
            },
            {
              title: 'Live',
              render: (_, row) => (
                <Switch
                  size="small"
                  checked={row.enabled}
                  onChange={(enabled) => void patch(row, { enabled })}
                />
              ),
            },
            {
              title: 'Order',
              render: (_, row) => (
                <InputNumber
                  size="small"
                  style={{ width: 72 }}
                  defaultValue={row.displayOrder}
                  onBlur={(event) => void patch(row, { displayOrder: Number(event.target.value) })}
                />
              ),
            },
            {
              title: '',
              render: (_, row) => (
                <Space>
                  <Button size="small" onClick={() => setEditing(row)}>
                    Edit
                  </Button>
                  <Popconfirm
                    title="Remove this banner?"
                    onConfirm={async () => {
                      await adminApi(`/admin/content/banners/${row.id}`, { method: 'DELETE' });
                      load();
                    }}
                  >
                    <Button size="small" danger>
                      Delete
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? 'Edit banner' : 'Add banner'}
        onCancel={() => setEditing(null)}
        onOk={() => form.submit()}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={save} preserve={false}>
          <Form.Item name="title" label="Title" rules={[{ required: true }]}>
            <Input placeholder="Shown to screen readers, and in this list" />
          </Form.Item>
          <Form.Item name="imageUrl" label="Artwork" rules={[{ required: true }]}>
            {/* Shown whole, so the shape being uploaded is the shape you can see. */}
            <ImageUpload height={200} />
          </Form.Item>
          <Form.Item
            name="linkUrl"
            label="Links to"
            extra="A path on the player site, like /games/crash or /promotion. Leave empty for a slide that does not open anything."
          >
            <Input placeholder="/promotion" />
          </Form.Item>
          <Space>
            <Form.Item name="displayOrder" label="Order">
              <InputNumber min={0} />
            </Form.Item>
            <Form.Item name="enabled" label="Live" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  );
}
