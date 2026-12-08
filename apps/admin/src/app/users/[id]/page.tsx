'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  App,
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { adminApi } from '@/lib/api';

interface UserDetail {
  id: string;
  username: string;
  email: string | null;
  status: string;
  blockedReason: string | null;
  blockedUntil?: string | null;
  balance: string;
  ledgerSum: string;
  balanceMatchesLedger: boolean;
  referralCode: string;
  referralCount: number;
  lastSeenIp: string | null;
  deviceFingerprint: string | null;
  createdAt: string;
  displayName?: string | null;
  emailVerified?: boolean;
  settledBets?: number;
  gameMode?: 'NORMAL' | 'HARD';
  referredBy?: { id: string; username: string } | null;
}

interface LedgerRow {
  id: string;
  type: string;
  amount: string;
  balanceAfter: string;
  ref: string | null;
  reason: string | null;
  createdAt: string;
}

const Rupees = (value: string) => Number(value).toLocaleString('en-US');

export default function UserDetailPage() {
  const { message } = App.useApp();
  const { id } = useParams<{ id: string }>();
  // Each form needs its own instance to be cleared after it succeeds. Without this the
  // amount and reason stay in the fields, and the next click repeats the adjustment that
  // was just applied — which on a money form is the expensive kind of mistake.
  const [adjustForm] = Form.useForm();
  const [blockForm] = Form.useForm();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [detail, entries] = await Promise.all([
        adminApi<UserDetail>(`/admin/users/${id}`),
        adminApi<LedgerRow[]>(`/admin/users/${id}/ledger`),
      ]);
      setUser(detail);
      setLedger(entries);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load that player');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function adjust(values: { amount: number; reason: string }) {
    try {
      await adminApi(`/admin/users/${id}/Rupees`, {
        method: 'POST',
        body: JSON.stringify({ amount: String(values.amount), reason: values.reason }),
      });
      message.success('Adjustment recorded');
      // Cleared only on success: a failed submit keeps what was typed, so nobody has to
      // retype a long reason because the server was briefly unreachable.
      adjustForm.resetFields();
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not adjust');
    }
  }

  async function setBlocked(blocked: boolean, reason: string, hours?: number) {
    try {
      await adminApi(`/admin/users/${id}/block`, {
        method: 'PATCH',
        // Omitted entirely for a permanent block: the API reads its absence as forever,
        // so sending a zero would mean something different from meaning one.
        body: JSON.stringify({ blocked, reason, ...(blocked && hours ? { hours } : {}) }),
      });
      message.success(blocked ? 'Player blocked' : 'Player unblocked');
      blockForm.resetFields();
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not update');
    }
  }

  if (error) return <Alert type="error" message={error} />;
  if (!user) return null;

  return (
    <div>
      <Typography.Title level={3}>{user.username}</Typography.Title>

      {!user.balanceMatchesLedger ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message="This player's cached balance does not match their ledger"
          description={`Cached ${Rupees(user.balance)} against a ledger sum of ${Rupees(user.ledgerSum)}. Something wrote a balance outside the ledger service — investigate before adjusting.`}
        />
      ) : null}

      <Row gutter={16}>
        <Col xs={24} lg={14}>
          <Card title="Account">
            <Descriptions column={1} size="small">
              <Descriptions.Item label="Player id">{user.id}</Descriptions.Item>
              <Descriptions.Item label="Email">{user.email ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={user.status === 'ACTIVE' ? 'green' : 'red'}>{user.status}</Tag>
                {user.blockedUntil
                  ? ` until ${new Date(user.blockedUntil).toLocaleString()}`
                  : user.status === 'BLOCKED'
                    ? ' permanently'
                    : ''}
                {user.blockedReason ? ` — ${user.blockedReason}` : ''}
              </Descriptions.Item>
              <Descriptions.Item label="Rupees">{Rupees(user.balance)}</Descriptions.Item>
              <Descriptions.Item label="Ledger sum">{Rupees(user.ledgerSum)}</Descriptions.Item>
              <Descriptions.Item label="Referral code">{user.referralCode}</Descriptions.Item>
              <Descriptions.Item label="Display name">{user.displayName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Email verified">
                {user.emailVerified === undefined ? '—' : user.emailVerified ? 'Yes' : 'No'}
              </Descriptions.Item>
              <Descriptions.Item label="Invited by">
                {user.referredBy ? (
                  <Link href={`/users/${user.referredBy.id}`}>{user.referredBy.username}</Link>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Difficulty">
                <Tag color={user.gameMode === 'HARD' ? 'volcano' : 'blue'}>
                  {user.gameMode ?? 'NORMAL'}
                </Tag>
                {user.settledBets ?? 0} settled bets counted
              </Descriptions.Item>
              <Descriptions.Item label="Players referred">{user.referralCount}</Descriptions.Item>
              <Descriptions.Item label="Last IP">{user.lastSeenIp ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Joined">
                {new Date(user.createdAt).toLocaleString()}
              </Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card title="Adjust Rupees" style={{ marginBottom: 16 }}>
            <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
              Creates an ADMIN_ADJUST ledger entry and an audit record. Rupees have no cash value;
              this is for support goodwill and error correction only.
            </Typography.Paragraph>
            <Form form={adjustForm} layout="vertical" onFinish={adjust}>
              <Form.Item
                name="amount"
                label="Amount (negative takes Rupees back)"
                rules={[{ required: true }]}
              >
                <InputNumber style={{ width: '100%' }} precision={0} />
              </Form.Item>
              <Form.Item
                name="reason"
                label="Reason"
                rules={[{ required: true, min: 10, message: 'At least 10 characters' }]}
              >
                <Input.TextArea rows={2} />
              </Form.Item>
              <Button type="primary" htmlType="submit" block>
                Apply adjustment
              </Button>
            </Form>
          </Card>

          <Card title={user.status === 'ACTIVE' ? 'Block player' : 'Unblock player'}>
            <Form
              form={blockForm}
              layout="vertical"
              initialValues={{ hours: 24 }}
              onFinish={(values: { reason: string; hours?: number }) =>
                setBlocked(user.status === 'ACTIVE', values.reason, values.hours)
              }
            >
              {user.status === 'ACTIVE' ? (
                <Form.Item
                  name="hours"
                  label="How long"
                  extra="A timed block lifts by itself — nothing has to be run to undo it."
                >
                  <Select
                    options={[
                      { value: 24, label: '1 day' },
                      { value: 48, label: '2 days' },
                      { value: 168, label: '7 days' },
                      { value: 0, label: 'Permanent' },
                    ]}
                  />
                </Form.Item>
              ) : null}
              <Form.Item name="reason" label="Reason" rules={[{ required: true, min: 5 }]}>
                <Input.TextArea rows={2} />
              </Form.Item>
              <Button danger={user.status === 'ACTIVE'} htmlType="submit" block>
                {user.status === 'ACTIVE' ? 'Block' : 'Unblock'}
              </Button>
            </Form>
          </Card>
        </Col>
      </Row>

      <Card title="Coin history" style={{ marginTop: 16 }}>
        <Table
          size="small"
          rowKey="id"
          dataSource={ledger}
          pagination={{ pageSize: 25 }}
          scroll={{ x: 720 }}
          columns={[
            { title: 'Type', dataIndex: 'type' },
            {
              title: 'Amount',
              dataIndex: 'amount',
              align: 'right',
              render: (value: string) => (
                <span style={{ color: value.startsWith('-') ? '#ea3943' : '#16c784' }}>
                  {Rupees(value)}
                </span>
              ),
            },
            { title: 'Balance after', dataIndex: 'balanceAfter', align: 'right', render: Rupees },
            { title: 'Reference', dataIndex: 'ref', render: (value) => value ?? '—' },
            { title: 'Reason', dataIndex: 'reason', render: (value) => value ?? '—' },
            {
              title: 'When',
              dataIndex: 'createdAt',
              render: (value: string) => new Date(value).toLocaleString(),
            },
          ]}
        />
      </Card>
    </div>
  );
}
