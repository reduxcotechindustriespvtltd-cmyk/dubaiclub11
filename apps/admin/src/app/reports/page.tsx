'use client';

import { useEffect, useState } from 'react';
import { Button, Card, DatePicker, List, Space, Typography, message } from 'antd';
import { adminApi, downloadReport } from '@/lib/api';

interface LedgerCheck {
  id: string;
  username: string;
  cachedBalance: string;
  ledgerSum: string;
  difference: string;
  createdAt: string;
}

export default function ReportsPage() {
  const [reports, setReports] = useState<string[]>([]);
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [checks, setChecks] = useState<LedgerCheck[]>([]);

  useEffect(() => {
    void adminApi<{ reports: string[] }>('/admin/reports').then((data) => setReports(data.reports));
    void adminApi<LedgerCheck[]>('/admin/ledger/checks').then(setChecks);
  }, []);

  async function reconcile() {
    const result = await adminApi<{ mismatches: number; healthy: boolean }>(
      '/admin/ledger/reconcile',
      { method: 'POST' },
    );
    message[result.healthy ? 'success' : 'error'](
      result.healthy
        ? 'Every balance matches its ledger'
        : `${result.mismatches} mismatch(es) found`,
    );
    setChecks(await adminApi<LedgerCheck[]>('/admin/ledger/checks'));
  }

  return (
    <div>
      <Typography.Title level={3}>Reports</Typography.Title>

      <Card title="Export CSV" style={{ marginBottom: 16 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <DatePicker.RangePicker
            onChange={(values) =>
              setRange({ from: values?.[0]?.toISOString(), to: values?.[1]?.toISOString() })
            }
          />
          <Space wrap>
            {reports.map((report) => (
              <Button key={report} onClick={() => downloadReport(report, range.from, range.to)}>
                {report}.csv
              </Button>
            ))}
          </Space>
        </Space>
      </Card>

      <Card
        title="Ledger health"
        extra={<Button onClick={reconcile}>Run reconciliation now</Button>}
      >
        <Typography.Paragraph type="secondary">
          Every night each player&apos;s cached balance is compared against the sum of their ledger
          entries. Mismatches are reported, never silently corrected — overwriting one would destroy
          the trail back to whatever wrote a balance outside the ledger.
        </Typography.Paragraph>
        {checks.length === 0 ? (
          <Typography.Text type="success">No unresolved mismatches.</Typography.Text>
        ) : (
          <List
            dataSource={checks}
            renderItem={(check) => (
              <List.Item>
                <List.Item.Meta
                  title={check.username}
                  description={`Cached ${check.cachedBalance} against a ledger sum of ${check.ledgerSum} (difference ${check.difference})`}
                />
                {new Date(check.createdAt).toLocaleString()}
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
}
