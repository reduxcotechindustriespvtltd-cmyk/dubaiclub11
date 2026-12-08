'use client';

import { useEffect, useState } from 'react';
import { Alert, Card, Select, Table, Tabs, Tag, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface ColourRound {
  period: string;
  mode: string;
  status: string;
  seedHash: string;
  seed: string | null;
  result: number | null;
  betCount: number;
  totalStaked: string;
  totalPaid: string;
  startsAt: string;
}

interface CrashRound {
  period: string;
  status: string;
  crashPoint: number | null;
  roundHash: string | null;
  betCount: number;
  totalStaked: string;
  totalPaid: string;
  betsOpenAt: string;
}

const Rupees = (value: string) => Number(value).toLocaleString('en-US');
const short = (value: string | null) => (value ? `${value.slice(0, 12)}…` : '—');

export default function RoundsPage() {
  const [mode, setMode] = useState<string>('');
  const [colour, setColour] = useState<ColourRound[]>([]);
  const [crash, setCrash] = useState<CrashRound[]>([]);

  useEffect(() => {
    void adminApi<ColourRound[]>(`/admin/rounds/colour?mode=${mode}`).then(setColour);
    void adminApi<CrashRound[]>('/admin/rounds/crash?take=100').then(setCrash);
  }, [mode]);

  return (
    <div>
      <Typography.Title level={3}>Rounds</Typography.Title>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Read-only"
        description="A round's seed is published to every player at the moment it settles, and is withheld here until then — an admin sees exactly what a player sees, never earlier. No route in this panel can set or change a result."
      />

      <Tabs
        items={[
          {
            key: 'colour',
            label: 'Colour prediction',
            children: (
              <Card>
                <Select
                  value={mode}
                  style={{ width: 160, marginBottom: 16 }}
                  onChange={setMode}
                  options={[
                    { value: '', label: 'All modes' },
                    { value: 'M30S', label: '30 seconds' },
                    { value: 'M1', label: '1 minute' },
                    { value: 'M3', label: '3 minutes' },
                    { value: 'M5', label: '5 minutes' },
                  ]}
                />
                <Table
                  size="small"
                  scroll={{ x: 'max-content' }}
                  rowKey="period"
                  dataSource={colour}
                  pagination={{ pageSize: 25 }}
                  columns={[
                    { title: 'Period', dataIndex: 'period' },
                    { title: 'Mode', dataIndex: 'mode' },
                    {
                      title: 'Status',
                      dataIndex: 'status',
                      render: (value: string) => (
                        <Tag color={value === 'SETTLED' ? 'green' : 'blue'}>{value}</Tag>
                      ),
                    },
                    { title: 'Result', dataIndex: 'result', render: (value) => value ?? '—' },
                    { title: 'Seed hash', dataIndex: 'seedHash', render: short },
                    { title: 'Seed', dataIndex: 'seed', render: short },
                    { title: 'Bets', dataIndex: 'betCount' },
                    { title: 'Staked', dataIndex: 'totalStaked', render: Rupees },
                    { title: 'Paid', dataIndex: 'totalPaid', render: Rupees },
                  ]}
                />
              </Card>
            ),
          },
          {
            key: 'crash',
            label: 'Crash',
            children: (
              <Card>
                <Table
                  size="small"
                  rowKey="period"
                  dataSource={crash}
                  pagination={{ pageSize: 25 }}
                  columns={[
                    { title: 'Period', dataIndex: 'period' },
                    {
                      title: 'Status',
                      dataIndex: 'status',
                      render: (value: string) => (
                        <Tag color={value === 'SETTLED' ? 'green' : 'blue'}>{value}</Tag>
                      ),
                    },
                    {
                      title: 'Crash point',
                      dataIndex: 'crashPoint',
                      render: (value: number | null) => (value ? `${value}x` : '—'),
                    },
                    { title: 'Round hash', dataIndex: 'roundHash', render: short },
                    { title: 'Bets', dataIndex: 'betCount' },
                    { title: 'Staked', dataIndex: 'totalStaked', render: Rupees },
                    { title: 'Paid', dataIndex: 'totalPaid', render: Rupees },
                  ]}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
