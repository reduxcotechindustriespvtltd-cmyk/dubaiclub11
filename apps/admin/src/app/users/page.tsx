'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, Input, Table, Tag, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface UserRow {
  id: string;
  username: string;
  email: string | null;
  status: string;
  balance: string;
  createdAt: string;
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
          columns={[
            {
              title: 'Username',
              dataIndex: 'username',
              render: (value: string, row) => <Link href={`/users/${row.id}`}>{value}</Link>,
            },
            { title: 'Email', dataIndex: 'email', render: (value) => value ?? '—' },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value: string) => (
                <Tag color={value === 'ACTIVE' ? 'green' : 'red'}>{value}</Tag>
              ),
            },
            {
              title: 'Rupees',
              dataIndex: 'balance',
              align: 'right',
              render: (value: string) => Number(value).toLocaleString('en-US'),
            },
            {
              title: 'Joined',
              dataIndex: 'createdAt',
              render: (value: string) => new Date(value).toLocaleDateString(),
            },
          ]}
        />
      </Card>
    </div>
  );
}
