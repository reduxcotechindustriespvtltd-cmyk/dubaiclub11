'use client';

import { useEffect, useState } from 'react';
import {
  App,
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  Table,
  Typography,
} from 'antd';
import { adminApi } from '@/lib/api';

const KEYS = [
  { value: 'signupBonus', label: 'Signup bonus', fallback: 1000 },
  { value: 'dailyReward', label: 'Deposit Money', fallback: 200 },
  { value: 'faucetAmount', label: 'Withdraw Money amount', fallback: 50 },
  { value: 'faucetBalanceThreshold', label: 'Withdraw Money threshold', fallback: 100 },
  { value: 'faucetIntervalMinutes', label: 'Withdraw Money interval (minutes)', fallback: 60 },
  { value: 'referralReward', label: 'Referral reward (referrer)', fallback: 500 },
  { value: 'referredSignupBonus', label: 'Referral reward (new player)', fallback: 250 },
  { value: 'withdrawalsOpen', label: 'Withdrawals accepted (1 = yes, 0 = no)', fallback: 1 },
  { value: 'withdrawalEtaMinHours', label: 'Payout window, from (hours)', fallback: 4 },
  { value: 'withdrawalEtaMaxHours', label: 'Payout window, to (hours)', fallback: 6 },
];

interface ConfigRow {
  id: string;
  value: unknown;
  note: string | null;
  changedBy: { email: string; name: string } | null;
  effectiveFrom: string;
}

export default function EconomyPage() {
  const { message } = App.useApp();
  const [key, setKey] = useState(KEYS[0]!.value);
  const [history, setHistory] = useState<ConfigRow[]>([]);

  function load(target: string) {
    void adminApi<ConfigRow[]>(`/admin/config/economy/${target}`).then(setHistory);
  }

  useEffect(() => load(key), [key]);

  async function save(values: { value: number; note?: string }) {
    try {
      await adminApi('/admin/economy', {
        method: 'POST',
        body: JSON.stringify({ key, value: String(values.value), note: values.note }),
      });
      message.success('Saved — applies from now on');
      load(key);
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
    }
  }

  const current = KEYS.find((entry) => entry.value === key);
  const latest = history[0];

  return (
    <div>
      <Typography.Title level={3}>Economy</Typography.Title>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Rupees only"
        description="These settings control how many free Rupees a player receives. Rupees cannot be bought, sold, transferred or exchanged, so there is nothing here with a cash value."
      />

      <Card style={{ marginBottom: 16 }}>
        <Select
          value={key}
          style={{ width: 320, marginBottom: 16 }}
          onChange={setKey}
          options={KEYS.map(({ value, label }) => ({ value, label }))}
        />

        <Typography.Paragraph type="secondary">
          Currently{' '}
          <strong>
            {latest ? String(latest.value) : `${current?.fallback} (built-in default)`}
          </strong>
        </Typography.Paragraph>

        <Form layout="inline" onFinish={save}>
          <Form.Item name="value" label="New value" rules={[{ required: true }]}>
            <InputNumber min={0} precision={0} />
          </Form.Item>
          <Form.Item name="note" label="Note">
            <Input placeholder="Why this changed" style={{ width: 280 }} />
          </Form.Item>
          <Button type="primary" htmlType="submit">
            Save
          </Button>
        </Form>
      </Card>

      <Card title="Change history">
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey="id"
          dataSource={history}
          pagination={false}
          columns={[
            { title: 'Value', dataIndex: 'value', render: (value) => String(value) },
            { title: 'Note', dataIndex: 'note', render: (value) => value ?? '—' },
            {
              title: 'Changed by',
              dataIndex: 'changedBy',
              render: (value: ConfigRow['changedBy']) => value?.email ?? '—',
            },
            {
              title: 'Effective from',
              dataIndex: 'effectiveFrom',
              render: (value: string) => new Date(value).toLocaleString(),
            },
          ]}
        />
      </Card>
    </div>
  );
}
