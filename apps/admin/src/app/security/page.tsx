'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, App, Button, Card, Descriptions, Form, Input, Tag, Typography } from 'antd';
import { LogoutOutlined, SafetyOutlined } from '@ant-design/icons';
import { adminApi, setToken } from '@/lib/api';

interface Me {
  id: string;
  email: string;
  role: string;
}

export default function SecurityPage() {
  const { message, modal } = App.useApp();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    void adminApi<Me>('/admin/auth/me')
      .then(setMe)
      .catch(() => undefined);
  }, []);

  /** Both actions here end this session, so both finish at the sign-in screen. */
  function signOutLocally(note: string) {
    message.success(note);
    setToken(null);
    router.replace('/login');
  }

  async function changePassword(values: { currentPassword: string; newPassword: string }) {
    setSaving(true);
    try {
      await adminApi('/admin/me/password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      signOutLocally('Password changed — sign in again with the new one');
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not change it');
    } finally {
      setSaving(false);
    }
  }

  function signOutEverywhere() {
    modal.confirm({
      title: 'Sign out of every session?',
      okText: 'Sign out everywhere',
      okButtonProps: { danger: true },
      content:
        'Every browser signed in as you stops working immediately, including this one. Use this if you have signed in somewhere you no longer control.',
      async onOk() {
        try {
          await adminApi('/admin/me/revoke-sessions', { method: 'POST' });
          signOutLocally('Every session has ended');
        } catch (cause) {
          message.error(cause instanceof Error ? cause.message : 'Could not sign out');
        }
      },
    });
  }

  // Roles that own their own password. A desk account's is issued and reset by an
  // owner, which is the whole reason it is not theirs to change.
  const ownPassword = me?.role !== 'CASHIER';

  return (
    <div style={{ maxWidth: 720 }}>
      <Typography.Title level={3}>Your account</Typography.Title>

      <Card style={{ marginBottom: 16 }}>
        <Descriptions column={1} size="small">
          <Descriptions.Item label="Signed in as">{me?.email ?? '—'}</Descriptions.Item>
          <Descriptions.Item label="Role">
            {me ? <Tag color="purple">{me.role}</Tag> : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="Two-factor">
            <Tag color="green" icon={<SafetyOutlined />}>
              Required
            </Tag>
          </Descriptions.Item>
        </Descriptions>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Sessions last eight hours. Changing your password, or an owner changing your role, ends
          them sooner.
        </Typography.Text>
      </Card>

      {/* Hidden for a role the API refuses it to, rather than shown and then rejected.
          Hiding is the courtesy; the route list is the control. */}
      {ownPassword ? (
        <Card title="Change your password" style={{ marginBottom: 16 }}>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="You will be signed out"
            description="Changing your password ends every session you have open, including this one, so the change takes effect now rather than whenever this tab happens to expire."
          />
          <Form form={form} layout="vertical" onFinish={changePassword} requiredMark={false}>
            <Form.Item
              name="currentPassword"
              label="Current password"
              rules={[{ required: true, message: 'Your current password, to prove it is you' }]}
            >
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            <Form.Item
              name="newPassword"
              label="New password"
              extra="At least twelve characters. Length beats punctuation — a passphrase is fine."
              rules={[{ required: true, min: 12, message: 'At least twelve characters' }]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Form.Item
              name="confirm"
              label="New password again"
              dependencies={['newPassword']}
              rules={[
                { required: true, message: 'Once more' },
                ({ getFieldValue }) => ({
                  validator: (_, value) =>
                    !value || getFieldValue('newPassword') === value
                      ? Promise.resolve()
                      : Promise.reject(new Error('Those two do not match')),
                }),
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={saving}>
              Change password
            </Button>
          </Form>
        </Card>
      ) : (
        <Card title="Your password" style={{ marginBottom: 16 }}>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            This account&apos;s password is set by an owner. If it needs changing — somebody has
            left, or it has got out — ask an owner to reset it. You can still end every session
            below.
          </Typography.Paragraph>
        </Card>
      )}

      <Card title="Sessions">
        <Typography.Paragraph type="secondary">
          If you have signed in on a device you no longer have, or somewhere you do not trust, end
          every session at once. Nothing else about your account changes.
        </Typography.Paragraph>
        <Button danger icon={<LogoutOutlined />} onClick={signOutEverywhere}>
          Sign out everywhere
        </Button>
      </Card>
    </div>
  );
}
