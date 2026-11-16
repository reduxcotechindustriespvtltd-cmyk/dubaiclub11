'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, InputNumber, Space, Switch, Table, Typography, message } from 'antd';
import { adminApi } from '@/lib/api';

interface GameRow {
  slug: string;
  name: string;
  category: string;
  enabled: boolean;
  displayOrder: number;
  minBet: string;
  maxBet: string;
}

export default function GamesPage() {
  const [rows, setRows] = useState<GameRow[]>([]);

  const load = useCallback(() => {
    void adminApi<GameRow[]>('/admin/games').then(setRows);
  }, []);

  useEffect(load, [load]);

  async function patch(slug: string, body: Record<string, unknown>) {
    try {
      await adminApi(`/admin/games/${slug}`, { method: 'PATCH', body: JSON.stringify(body) });
      message.success('Saved');
      load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
    }
  }

  return (
    <div>
      <Typography.Title level={3}>Games</Typography.Title>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="These are global settings"
        description="Limits and availability apply to every player equally, and take effect for rounds that open afterwards. There is no per-player or per-round control anywhere in this panel."
      />
      <Card>
        <Table
          size="small"
          rowKey="slug"
          dataSource={rows}
          pagination={false}
          columns={[
            { title: 'Game', dataIndex: 'name' },
            { title: 'Category', dataIndex: 'category' },
            {
              title: 'Enabled',
              dataIndex: 'enabled',
              render: (value: boolean, row) => (
                <Switch
                  checked={value}
                  onChange={(next) => patch(row.slug, { enabled: next })}
                />
              ),
            },
            {
              title: 'Min bet',
              dataIndex: 'minBet',
              render: (value: string, row) => (
                <InputNumber
                  defaultValue={Number(value)}
                  min={1}
                  precision={0}
                  onBlur={(event) => {
                    const next = event.target.value;
                    if (next && next !== value) patch(row.slug, { minBet: next });
                  }}
                />
              ),
            },
            {
              title: 'Max bet',
              dataIndex: 'maxBet',
              render: (value: string, row) => (
                <InputNumber
                  defaultValue={Number(value)}
                  min={1}
                  precision={0}
                  onBlur={(event) => {
                    const next = event.target.value;
                    if (next && next !== value) patch(row.slug, { maxBet: next });
                  }}
                />
              ),
            },
            {
              title: 'Order',
              dataIndex: 'displayOrder',
              render: (value: number, row) => (
                <Space>
                  <Button
                    size="small"
                    onClick={() => patch(row.slug, { displayOrder: value - 1 })}
                  >
                    ↑
                  </Button>
                  <Button
                    size="small"
                    onClick={() => patch(row.slug, { displayOrder: value + 1 })}
                  >
                    ↓
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
