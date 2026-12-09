'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Form, Input, Space, Typography } from 'antd';
import { QRCodeSVG } from 'qrcode.react';
import { adminApi, setToken } from '@/lib/api';

type Stage = 'CREDENTIALS' | 'TOTP' | 'ENROL';

interface LoginResponse {
  status: 'OK' | 'TOTP_REQUIRED' | 'ENROLMENT_REQUIRED';
  accessToken?: string;
  enrolmentToken?: string;
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('CREDENTIALS');
  const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [enrolment, setEnrolment] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(values: { email?: string; password?: string; totpCode?: string }) {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        email: values.email ?? credentials.email,
        password: values.password ?? credentials.password,
        totpCode: values.totpCode,
      };
      const result = await adminApi<LoginResponse>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setCredentials({ email: payload.email, password: payload.password });

      if (result.status === 'OK' && result.accessToken) {
        setToken(result.accessToken);
        router.replace('/');
        return;
      }

      if (result.status === 'TOTP_REQUIRED') {
        // Anything that went wrong before this point was about the step just completed.
        setError(null);
        setStage('TOTP');
        return;
      }

      // The account exists but has never set up a second factor; it cannot do anything
      // else until it has.
      setToken(result.enrolmentToken ?? null);
      setEnrolment(await adminApi('/admin/auth/totp/begin', { method: 'POST', body: '{}' }));
      setStage('ENROL');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  async function confirmEnrolment(values: { code: string }) {
    setBusy(true);
    setError(null);
    try {
      const result = await adminApi<{ accessToken: string }>('/admin/auth/totp/confirm', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setToken(result.accessToken);
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That code was not accepted');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', padding: 16 }}>
      <Card style={{ width: 420 }} title="Dubai Club 11 Admin">
        {error ? <Alert type="error" message={error} style={{ marginBottom: 16 }} /> : null}

        {stage === 'CREDENTIALS' ? (
          <Form layout="vertical" onFinish={submit} disabled={busy}>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}>
              <Input autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="Password" rules={[{ required: true }]}>
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={busy}>
              Continue
            </Button>
          </Form>
        ) : null}

        {stage === 'TOTP' ? (
          <Form layout="vertical" onFinish={submit} disabled={busy}>
            <Typography.Paragraph type="secondary">
              Enter your six-digit code — from your authenticator app, or the fixed code you were
              given.
            </Typography.Paragraph>
            <Form.Item
              name="totpCode"
              label="Authentication code"
              rules={[{ required: true, pattern: /^\d{6}$/, message: 'Six digits' }]}
            >
              <Input inputMode="numeric" maxLength={6} autoFocus />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={busy}>
              Sign in
            </Button>
          </Form>
        ) : null}

        {stage === 'ENROL' && enrolment ? (
          <Form layout="vertical" onFinish={confirmEnrolment} disabled={busy}>
            <Typography.Paragraph>
              Two-factor authentication is required. Scan this with your authenticator app, then
              enter the code it shows.
            </Typography.Paragraph>

            <Space
              direction="vertical"
              align="center"
              style={{ width: '100%', marginBottom: 16 }}
              size={12}
            >
              {/* On white whatever the panel's theme: a QR inverted by a dark background
                  is one most scanners refuse, and this is the one moment where a failed
                  scan locks somebody out of the panel entirely. */}
              <div style={{ background: '#fff', padding: 12, borderRadius: 8 }}>
                <QRCodeSVG value={enrolment.otpauthUrl} size={176} level="M" marginSize={0} />
              </div>

              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Can&apos;t scan? Add this key by hand:
              </Typography.Text>
              <Typography.Text copyable code style={{ fontSize: 16 }}>
                {enrolment.secret}
              </Typography.Text>
            </Space>
            <Form.Item
              name="code"
              label="Authentication code"
              rules={[{ required: true, pattern: /^\d{6}$/, message: 'Six digits' }]}
            >
              <Input inputMode="numeric" maxLength={6} autoFocus />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={busy}>
              Confirm and sign in
            </Button>
          </Form>
        ) : null}
      </Card>
    </div>
  );
}
