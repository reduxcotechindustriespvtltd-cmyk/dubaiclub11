'use client';

import { useState } from 'react';
import { App, Alert, Button, Card, Form, Input, Switch, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface SendResult {
  id: string;
  pushConfigured: boolean;
  delivered: number;
  recipients?: number;
}

export default function NotificationsPage() {
  const { message } = App.useApp();
  const [result, setResult] = useState<SendResult | null>(null);

  async function send(values: { title: string; body: string; linkUrl?: string; push?: boolean }) {
    try {
      setResult(
        await adminApi<SendResult>('/admin/notifications', {
          method: 'POST',
          body: JSON.stringify(values),
        }),
      );
      message.success('Sent');
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not send');
    }
  }

  return (
    <div>
      <Typography.Title level={3}>Notifications</Typography.Title>

      {result ? (
        <Alert
          style={{ marginBottom: 16 }}
          type={result.pushConfigured || result.delivered > 0 ? 'success' : 'warning'}
          showIcon
          message={
            result.pushConfigured
              ? `Delivered to ${result.delivered} of ${result.recipients ?? 0} device(s)`
              : 'Saved as an in-app notification. Push is not configured on this environment, so nothing was sent to devices.'
          }
        />
      ) : null}

      <Card>
        <Form layout="vertical" onFinish={send}>
          <Form.Item name="title" label="Title" rules={[{ required: true, max: 80 }]}>
            <Input />
          </Form.Item>
          <Form.Item name="body" label="Message" rules={[{ required: true, max: 300 }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="linkUrl" label="Opens">
            <Input placeholder="/games/colour/1m" />
          </Form.Item>
          <Form.Item name="userId" label="Send to one player (blank for everyone)">
            <Input placeholder="player id" />
          </Form.Item>
          <Form.Item name="push" label="Also send as a push notification" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Button type="primary" htmlType="submit">
            Send
          </Button>
        </Form>
      </Card>
    </div>
  );
}
