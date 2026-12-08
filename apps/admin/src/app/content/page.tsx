'use client';

import { useEffect, useState } from 'react';
import { App, Button, Card, Form, Input, Switch, Table, Tabs, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface Banner {
  id: string;
  title: string;
  imageUrl: string;
  enabled: boolean;
  displayOrder: number;
}

interface Ticket {
  id: string;
  subject: string;
  body: string;
  email: string | null;
  handledAt: string | null;
  createdAt: string;
}

export default function ContentPage() {
  const { message } = App.useApp();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);

  function load() {
    void adminApi<Banner[]>('/admin/content/banners').then(setBanners);
    void adminApi<Ticket[]>('/admin/content/support').then(setTickets);
  }

  useEffect(load, []);

  async function post(path: string, body: unknown, done: string) {
    try {
      await adminApi(path, { method: 'POST', body: JSON.stringify(body) });
      message.success(done);
      load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
    }
  }

  return (
    <div>
      <Typography.Title level={3}>Content</Typography.Title>
      <Tabs
        items={[
          {
            key: 'banners',
            label: 'Banners',
            children: (
              <>
                <Card title="New banner" style={{ marginBottom: 16 }}>
                  <Form
                    layout="vertical"
                    onFinish={(values) => post('/admin/content/banners', values, 'Banner created')}
                  >
                    <Form.Item name="title" label="Title" rules={[{ required: true }]}>
                      <Input />
                    </Form.Item>
                    <Form.Item name="imageUrl" label="Image URL" rules={[{ required: true }]}>
                      <Input placeholder="https://…" />
                    </Form.Item>
                    <Form.Item name="linkUrl" label="Link URL">
                      <Input placeholder="/games/colour/1m" />
                    </Form.Item>
                    <Form.Item name="enabled" label="Enabled" valuePropName="checked" initialValue>
                      <Switch />
                    </Form.Item>
                    <Button type="primary" htmlType="submit">
                      Create
                    </Button>
                  </Form>
                </Card>
                <Card>
                  <Table
                    size="small"
                    scroll={{ x: 'max-content' }}
                    rowKey="id"
                    dataSource={banners}
                    pagination={false}
                    columns={[
                      { title: 'Title', dataIndex: 'title' },
                      { title: 'Image', dataIndex: 'imageUrl', ellipsis: true },
                      {
                        title: 'Enabled',
                        dataIndex: 'enabled',
                        render: (value: boolean) => (value ? 'Yes' : 'No'),
                      },
                      { title: 'Order', dataIndex: 'displayOrder' },
                    ]}
                  />
                </Card>
              </>
            ),
          },
          {
            key: 'announcements',
            label: 'Announcements',
            children: (
              <Card title="New announcement">
                <Form
                  layout="vertical"
                  onFinish={(values) =>
                    post('/admin/content/announcements', values, 'Announcement posted')
                  }
                >
                  <Form.Item name="title" label="Title" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="body" label="Body" rules={[{ required: true }]}>
                    <Input.TextArea rows={4} />
                  </Form.Item>
                  <Form.Item name="pinned" label="Pin to the top" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                  <Button type="primary" htmlType="submit">
                    Post
                  </Button>
                </Form>
              </Card>
            ),
          },
          {
            key: 'pages',
            label: 'Pages',
            children: (
              <Card title="Create or update a page">
                <Typography.Paragraph type="secondary">
                  Terms, Privacy, game rules and the fairness explanation. The Terms must keep the
                  notice about what Rupees are.
                </Typography.Paragraph>
                <Form
                  layout="vertical"
                  onFinish={(values) => post('/admin/content/pages', values, 'Page saved')}
                >
                  <Form.Item name="slug" label="Slug" rules={[{ required: true }]}>
                    <Input placeholder="terms" />
                  </Form.Item>
                  <Form.Item name="title" label="Title" rules={[{ required: true }]}>
                    <Input />
                  </Form.Item>
                  <Form.Item name="body" label="Body" rules={[{ required: true }]}>
                    <Input.TextArea rows={12} />
                  </Form.Item>
                  <Form.Item
                    name="published"
                    label="Published"
                    valuePropName="checked"
                    initialValue
                  >
                    <Switch />
                  </Form.Item>
                  <Button type="primary" htmlType="submit">
                    Save
                  </Button>
                </Form>
              </Card>
            ),
          },
          {
            key: 'support',
            label: `Support (${tickets.filter((t) => !t.handledAt).length})`,
            children: (
              <Card>
                <Table
                  size="small"
                  rowKey="id"
                  dataSource={tickets}
                  expandable={{ expandedRowRender: (row) => <p>{row.body}</p> }}
                  columns={[
                    { title: 'Subject', dataIndex: 'subject' },
                    { title: 'Email', dataIndex: 'email', render: (value) => value ?? '—' },
                    {
                      title: 'Received',
                      dataIndex: 'createdAt',
                      render: (value: string) => new Date(value).toLocaleString(),
                    },
                    {
                      title: 'Handled',
                      dataIndex: 'handledAt',
                      render: (value: string | null) => (value ? 'Yes' : 'No'),
                    },
                  ]}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
