'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  App,
  Alert as Banner,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { ReloadOutlined, StopOutlined } from '@ant-design/icons';
import { adminApi } from '@/lib/api';

/**
 * Accounts worth a look.
 *
 * Everything here is a lead rather than a finding. A shared address is a household or an
 * office as often as it is one person with five accounts, so the screen states what was
 * actually counted and leaves the judgement to whoever is reading it. Blocking is one
 * click away because it needs to be, and asks for a reason because somebody will have to
 * explain it later.
 */

interface AlertRow {
  id: string;
  kind: string;
  level: 'high' | 'medium' | 'low';
  userId: string;
  username: string;
  balance: string;
  status: 'ACTIVE' | 'BLOCKED';
  blockedUntil: string | null;
  summary: string;
  at: string;
  count: number;
}

const KIND_LABEL: Record<string, string> = {
  'shared-ip': 'Shared address',
  'shared-device': 'Shared device',
  'declined-deposits': 'Declined deposits',
  'rapid-betting': 'Rapid betting',
};

/** The durations an operator picks from. Hours, because that is what the API takes. */
const DURATIONS = [
  { label: 'Block for 1 day', hours: 24 },
  { label: 'Block for 2 days', hours: 48 },
  { label: 'Block for 7 days', hours: 168 },
  { label: 'Block permanently', hours: 0 },
];

export default function AlertsPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<AlertRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocking, setBlocking] = useState<AlertRow | null>(null);
  const [hours, setHours] = useState(24);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await adminApi<AlertRow[]>('/admin/alerts'));
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not load alerts');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    void load();
  }, [load]);

  async function block() {
    if (!blocking) return;
    setBusy(true);
    try {
      await adminApi(`/admin/users/${blocking.userId}/block`, {
        method: 'PATCH',
        body: JSON.stringify({
          blocked: true,
          reason,
          // Omitted entirely for a permanent block; the API reads its absence as forever.
          ...(hours > 0 ? { hours } : {}),
        }),
      });
      message.success(
        hours > 0
          ? `${blocking.username} blocked for ${hours} hours`
          : `${blocking.username} blocked permanently`,
      );
      setBlocking(null);
      setReason('');
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not block');
    } finally {
      setBusy(false);
    }
  }

  async function unblock(row: AlertRow) {
    try {
      await adminApi(`/admin/users/${row.userId}/block`, {
        method: 'PATCH',
        body: JSON.stringify({ blocked: false, reason: 'Unblocked from alerts' }),
      });
      message.success(`${row.username} unblocked`);
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not unblock');
    }
  }

  return (
    <div>
      <Typography.Title level={3}>Alerts</Typography.Title>

      <Banner
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="These are leads, not findings"
        description="Each row says what was actually counted. A shared address can be a family or an office, and a fast run of bets can be somebody enjoying themselves — read the figures before blocking. Withdrawal attempts are not listed here because they are not recorded anywhere yet."
      />

      <Card
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            Refresh
          </Button>
        }
      >
        <Table<AlertRow>
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={rows}
          pagination={{ pageSize: 25 }}
          // Computed rather than a number kept in step by hand; the declared widths
          // had already drifted past it.
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Nothing to look at. Alerts appear here as behaviour shows up.' }}
          columns={[
            {
              title: 'Player',
              dataIndex: 'username',
              fixed: 'left',
              width: 150,
              render: (value: string, row) => <Link href={`/users/${row.userId}`}>{value}</Link>,
            },
            {
              title: 'Signal',
              dataIndex: 'kind',
              width: 160,
              filters: Object.entries(KIND_LABEL).map(([value, text]) => ({ text, value })),
              onFilter: (value, row) => row.kind === value,
              render: (value: string, row) => (
                <Tag
                  color={row.level === 'high' ? 'red' : row.level === 'medium' ? 'orange' : 'blue'}
                >
                  {KIND_LABEL[value] ?? value}
                </Tag>
              ),
            },
            { title: 'What was seen', dataIndex: 'summary', width: 280 },
            {
              title: 'Rupees',
              dataIndex: 'balance',
              align: 'right',
              width: 110,
              sorter: (a, b) => Number(a.balance) - Number(b.balance),
              render: (value: string) => Number(value).toLocaleString('en-IN'),
            },
            {
              title: 'Account',
              dataIndex: 'status',
              width: 170,
              render: (value: string, row) => (
                <span>
                  <Tag color={value === 'ACTIVE' ? 'green' : 'red'}>{value}</Tag>
                  {row.blockedUntil ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      until {new Date(row.blockedUntil).toLocaleString('en-IN')}
                    </Typography.Text>
                  ) : null}
                </span>
              ),
            },
            {
              title: 'Action',
              fixed: 'right',
              width: 120,
              render: (_, row) =>
                row.status === 'BLOCKED' ? (
                  <Button size="small" onClick={() => void unblock(row)}>
                    Unblock
                  </Button>
                ) : (
                  <Button
                    size="small"
                    danger
                    icon={<StopOutlined />}
                    onClick={() => {
                      setBlocking(row);
                      setHours(24);
                      setReason('');
                    }}
                  >
                    Block
                  </Button>
                ),
            },
          ]}
        />
      </Card>

      <Modal
        open={blocking !== null}
        title={blocking ? `Block ${blocking.username}` : 'Block'}
        okText="Block"
        okButtonProps={{ danger: true, loading: busy, disabled: reason.trim().length < 5 }}
        onOk={() => void block()}
        onCancel={() => {
          setBlocking(null);
          setReason('');
        }}
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
          They are signed out immediately and cannot sign in again until the block lifts. A timed
          block lifts by itself; nothing has to be run to undo it.
        </Typography.Paragraph>

        {blocking ? (
          <Typography.Paragraph style={{ fontSize: 13 }}>
            <b>Why this came up:</b> {blocking.summary}
          </Typography.Paragraph>
        ) : null}

        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Select
            value={hours}
            style={{ width: '100%' }}
            onChange={setHours}
            options={DURATIONS.map((d) => ({ value: d.hours, label: d.label }))}
          />
          <Input.TextArea
            rows={3}
            value={reason}
            maxLength={500}
            showCount
            placeholder="Five accounts from one device, all claiming the signup bonus"
            onChange={(event) => setReason(event.target.value)}
          />
        </Space>
      </Modal>
    </div>
  );
}
