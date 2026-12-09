'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, Input, Table, Tag, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface UserRow {
  id: string;
  username: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
  status: string;
  blockedReason: string | null;
  balance: string;
  createdAt: string;
  lastSeenIp: string | null;
  referralCode: string;
  referredById: string | null;
  referralCount: number;
  betCount: number;
  settledBets: number;
  gameMode: 'NORMAL' | 'HARD';
}

export default function UsersPage() {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      adminApi<UserRow[]>(`/admin/users?take=100&q=${encodeURIComponent(query)}`)
        .then(setRows)
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div>
      <Typography.Title level={3}>Players</Typography.Title>
      <Card>
        <Input.Search
          placeholder="Username, email, player id or referral code"
          allowClear
          onChange={(event) => setQuery(event.target.value)}
          style={{ marginBottom: 16, maxWidth: 480 }}
        />
        <Table
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={rows}
          pagination={{ pageSize: 25 }}
          // The table is wider than a laptop once every column is shown, so it scrolls
          // sideways inside its card instead of stretching the page. The first column is
          // pinned, so a row stays identifiable while reading the right-hand end of it.
          //
          // `max-content` rather than a number somebody has to keep in step with the
          // columns. It had drifted: the declared widths came to 1190 against a stated
          // 1180, and since a fixed scroll width makes the table lay out fixed, the one
          // column with no width of its own was left with less than nothing — the
          // balance, rendered one digit per line.
          scroll={{ x: 'max-content' }}
          columns={[
            {
              title: 'Username',
              dataIndex: 'username',
              fixed: 'left',
              width: 150,
              render: (value: string, row) => (
                <Link href={`/users/${row.id}`}>
                  {value}
                  {row.displayName && row.displayName !== value ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      {row.displayName}
                    </Typography.Text>
                  ) : null}
                </Link>
              ),
            },
            {
              title: 'Email',
              dataIndex: 'email',
              width: 210,
              render: (value: string | null, row) =>
                value ? (
                  <span>
                    {value} {row.emailVerified ? null : <Tag color="orange">unverified</Tag>}
                  </span>
                ) : (
                  '—'
                ),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 150,
              render: (value: string, row) => (
                <span>
                  <Tag color={value === 'ACTIVE' ? 'green' : 'red'}>{value}</Tag>
                  {row.blockedReason ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      {row.blockedReason}
                    </Typography.Text>
                  ) : null}
                </span>
              ),
            },
            {
              title: 'Rupees',
              dataIndex: 'balance',
              align: 'right',
              // Wide enough for a balance in the lakhs without wrapping, and declared
              // like every other column so none of them can starve another.
              width: 120,
              sorter: (a: UserRow, b: UserRow) => Number(a.balance) - Number(b.balance),
              render: (value: string) => (
                <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                  ₹{Number(value).toLocaleString('en-IN')}
                </span>
              ),
            },
            {
              title: 'Bets',
              dataIndex: 'betCount',
              align: 'right',
              width: 80,
              sorter: (a: UserRow, b: UserRow) => a.betCount - b.betCount,
            },
            {
              // Difficulty, and how far through the counter they are. Shown together
              // because the number only means anything beside the mode it feeds.
              title: 'Mode',
              dataIndex: 'gameMode',
              width: 130,
              render: (value: string, row) => (
                <span>
                  <Tag color={value === 'HARD' ? 'volcano' : 'blue'}>{value}</Tag>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {row.settledBets} settled
                  </Typography.Text>
                </span>
              ),
            },
            {
              title: 'Referrals',
              dataIndex: 'referralCount',
              align: 'right',
              width: 90,
              render: (value: number, row) => (
                <span>
                  {value}
                  {row.referredById ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      invited
                    </Typography.Text>
                  ) : null}
                </span>
              ),
            },
            {
              title: 'Referral code',
              dataIndex: 'referralCode',
              width: 130,
              render: (value: string) => <Typography.Text code>{value}</Typography.Text>,
            },
            {
              title: 'Last IP',
              dataIndex: 'lastSeenIp',
              width: 140,
              render: (value: string | null) => value ?? '—',
            },
            {
              title: 'Joined',
              dataIndex: 'createdAt',
              width: 110,
              sorter: (a: UserRow, b: UserRow) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
              render: (value: string) => new Date(value).toLocaleDateString(),
            },
          ]}
        />
      </Card>
    </div>
  );
}
