'use client';

import { useCallback, useEffect, useState } from 'react';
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
  balance: string;
  ledgerSum: string;
  balanceMatchesLedger: boolean;
  referralCode: string;
  referralCount: number;
  lastSeenIp: string | null;
  deviceFingerprint: string | null;
  createdAt: string;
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
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not adjust');
    }
  }

  async function setBlocked(blocked: boolean, reason: string) {
    try {
      await adminApi(`/admin/users/${id}/block`, {
        method: 'PATCH',
        body: JSON.stringify({ blocked, reason }),
      });
      message.success(blocked ? 'Player blocked' : 'Player unblocked');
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
                {user.blockedReason ? ` ${user.blockedReason}` : ''}
              </Descriptions.Item>
              <Descriptions.Item label="Rupees">{Rupees(user.balance)}</Descriptions.Item>
              <Descriptions.Item label="Ledger sum">{Rupees(user.ledgerSum)}</Descriptions.Item>
              <Descriptions.Item label="Referral code">{user.referralCode}</Descriptions.Item>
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
            <Form layout="vertical" onFinish={adjust}>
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
              layout="vertical"
              onFinish={(values: { reason: string }) =>
                setBlocked(user.status === 'ACTIVE', values.reason)
              }
            >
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
