'use client';

import { useEffect, useState } from 'react';
import { Card, Input, Space, Table, Tag, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface AuditRow {
  id: string;
  admin: { email: string; name: string } | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip: string | null;
  createdAt: string;
}

export default function AuditPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [filters, setFilters] = useState({ action: '', entityId: '' });

  useEffect(() => {
    const timer = setTimeout(() => {
      const query = new URLSearchParams();
      if (filters.action) query.set('action', filters.action);
      if (filters.entityId) query.set('entityId', filters.entityId);
      void adminApi<AuditRow[]>(`/admin/audit?${query}`).then(setRows);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters]);

  return (
    <div>
      <Typography.Title level={3}>Audit log</Typography.Title>
      <Typography.Paragraph type="secondary">
        Every admin write, with what it changed, who did it and from where. Rows are append-only.
      </Typography.Paragraph>

      <Card>
        <Space style={{ marginBottom: 16 }}>
          <Input
            placeholder="Filter by action"
            allowClear
            onChange={(event) => setFilters((f) => ({ ...f, action: event.target.value }))}
          />
          <Input
            placeholder="Filter by entity id"
            allowClear
            onChange={(event) => setFilters((f) => ({ ...f, entityId: event.target.value }))}
          />
        </Space>

        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey="id"
          dataSource={rows}
          pagination={{ pageSize: 25 }}
          expandable={{
            expandedRowRender: (row) => (
              <Space align="start" size="large">
                <div>
                  <Typography.Text strong>Before</Typography.Text>
                  <pre style={{ margin: 0 }}>{JSON.stringify(row.before, null, 2)}</pre>
                </div>
                <div>
                  <Typography.Text strong>After</Typography.Text>
                  <pre style={{ margin: 0 }}>{JSON.stringify(row.after, null, 2)}</pre>
                </div>
              </Space>
            ),
          }}
          columns={[
            {
              title: 'When',
              dataIndex: 'createdAt',
              render: (value: string) => new Date(value).toLocaleString(),
            },
            {
              title: 'Admin',
              dataIndex: 'admin',
              render: (value: AuditRow['admin']) => value?.email ?? '—',
            },
            {
              title: 'Action',
              dataIndex: 'action',
              render: (value: string) => (
                <Tag color={value.includes('failed') ? 'red' : 'blue'}>{value}</Tag>
              ),
            },
            { title: 'Entity', dataIndex: 'entityType' },
            { title: 'Id', dataIndex: 'entityId', ellipsis: true },
            { title: 'Reason', dataIndex: 'reason', render: (value) => value ?? '—' },
            { title: 'IP', dataIndex: 'ip', render: (value) => value ?? '—' },
          ]}
        />
      </Card>
    </div>
  );
}
