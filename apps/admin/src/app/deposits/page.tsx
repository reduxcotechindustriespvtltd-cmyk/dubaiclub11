'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  App,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { CheckOutlined, CloseOutlined, ReloadOutlined } from '@ant-design/icons';
import { adminApi } from '@/lib/api';

/**
 * The deposit queue.
 *
 * Every row is somebody saying they have sent money. Approving one credits their wallet;
 * nothing else on this platform does that from outside a game, which is why the two
 * actions are deliberately unequal here: approving asks for a confirmation, declining
 * asks for a reason the player will be shown, and neither can be done by accident from a
 * stray click on a row.
 */

type Status = 'PENDING' | 'APPROVED' | 'DECLINED';

interface Claim {
  id: string;
  userId: string;
  username: string;
  displayName: string | null;
  balance: string;
  amount: string;
  cashback: string;
  utr: string;
  orderId: string | null;
  status: Status;
  reason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

const rupees = (value: string) => `₹${Number(value).toLocaleString('en-IN')}`;

/** Date and time apart: an operator matching a bank statement reads the clock, not a sentence. */
function when(iso: string) {
  const at = new Date(iso);
  return (
    <span>
      {at.toLocaleDateString('en-IN')}
      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
        {at.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
      </Typography.Text>
    </span>
  );
}

export default function DepositsPage() {
  const { message } = App.useApp();
  const [status, setStatus] = useState<Status>('PENDING');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Claim[]>([]);
  const [counts, setCounts] = useState<Record<Status, number>>({
    PENDING: 0,
    APPROVED: 0,
    DECLINED: 0,
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState<Claim[] | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [claims, totals] = await Promise.all([
        adminApi<Claim[]>(
          `/admin/deposits?status=${status}&q=${encodeURIComponent(query)}&take=200`,
        ),
        adminApi<{ counts: Record<Status, number> }>('/admin/deposits/counts'),
      ]);
      setRows(claims);
      setCounts(totals.counts);
      // A selection that survived a reload could act on rows no longer on screen.
      setSelected([]);
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not load deposits');
    } finally {
      setLoading(false);
    }
  }, [status, query, message]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  const chosen = useMemo(() => rows.filter((row) => selected.includes(row.id)), [rows, selected]);
  const chosenTotal = chosen.reduce(
    (sum, row) => sum + Number(row.amount) + Number(row.cashback),
    0,
  );

  async function approve(ids: string[]) {
    setBusy(true);
    try {
      const result = await adminApi<{ approved: number; failed: Array<{ error: string }> }>(
        '/admin/deposits/review',
        { method: 'POST', body: JSON.stringify({ ids, action: 'approve' }) },
      );
      if (result.approved > 0) {
        message.success(
          `${result.approved} deposit${result.approved === 1 ? '' : 's'} approved and credited`,
        );
      }
      // Reported rather than swallowed: a batch where some failed is not a batch that
      // succeeded, and the operator has to know which ones still need doing.
      for (const failure of result.failed.slice(0, 3)) message.error(failure.error);
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not approve');
    } finally {
      setBusy(false);
    }
  }

  async function decline(ids: string[], why: string) {
    setBusy(true);
    try {
      const result = await adminApi<{ declined: number; failed: Array<{ error: string }> }>(
        '/admin/deposits/review',
        { method: 'POST', body: JSON.stringify({ ids, action: 'decline', reason: why }) },
      );
      if (result.declined > 0) {
        message.success(`${result.declined} deposit${result.declined === 1 ? '' : 's'} declined`);
      }
      for (const failure of result.failed.slice(0, 3)) message.error(failure.error);
      setDeclining(null);
      setReason('');
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not decline');
    } finally {
      setBusy(false);
    }
  }

  const pending = status === 'PENDING';

  return (
    <div>
      <Typography.Title level={3}>Deposits</Typography.Title>

      <Card
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            Refresh
          </Button>
        }
      >
        <Tabs
          activeKey={status}
          onChange={(key) => setStatus(key as Status)}
          items={(['PENDING', 'APPROVED', 'DECLINED'] as Status[]).map((key) => ({
            key,
            label: (
              <span>
                {key === 'PENDING' ? 'Pending' : key === 'APPROVED' ? 'Approved' : 'Declined'}{' '}
                <Badge
                  count={counts[key]}
                  showZero
                  color={key === 'PENDING' ? '#d4380d' : key === 'APPROVED' ? '#389e0d' : '#8c8c8c'}
                />
              </span>
            ),
          }))}
        />

        <Space wrap style={{ marginBottom: 16, width: '100%' }}>
          <Input.Search
            placeholder="Search by UTR, order id or username"
            allowClear
            style={{ width: 340 }}
            onChange={(event) => setQuery(event.target.value)}
          />

          {/* Always on screen in the pending tab, disabled until something is ticked.
              Hiding them until a selection exists made them undiscoverable: an operator
              with an empty queue never learns the feature is there at all. */}
          {pending ? (
            <>
              <Popconfirm
                title={`Approve ${selected.length} deposit${selected.length === 1 ? '' : 's'}?`}
                description={`${rupees(String(chosenTotal))} will be credited across ${selected.length} wallet${selected.length === 1 ? '' : 's'}, including cashback. This cannot be undone.`}
                okText="Approve and credit"
                okButtonProps={{ loading: busy }}
                disabled={selected.length === 0}
                onConfirm={() => void approve(selected)}
              >
                <Button type="primary" icon={<CheckOutlined />} disabled={selected.length === 0}>
                  Approve selected{selected.length > 0 ? ` (${selected.length})` : ''}
                </Button>
              </Popconfirm>

              <Button
                danger
                icon={<CloseOutlined />}
                disabled={selected.length === 0}
                onClick={() => setDeclining(chosen)}
              >
                Decline selected{selected.length > 0 ? ` (${selected.length})` : ''}
              </Button>

              <Button
                onClick={() => setSelected(rows.map((row) => row.id))}
                disabled={rows.length === 0 || selected.length === rows.length}
              >
                Select all {rows.length > 0 ? `(${rows.length})` : ''}
              </Button>

              {selected.length > 0 ? (
                <Button type="link" onClick={() => setSelected([])}>
                  Clear
                </Button>
              ) : null}

              <Typography.Text type="secondary">
                {selected.length > 0
                  ? `${rupees(String(chosenTotal))} will be credited`
                  : 'Tick rows to approve or decline several at once'}
              </Typography.Text>
            </>
          ) : null}
        </Space>

        <Table<Claim>
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={rows}
          pagination={{ pageSize: 25 }}
          scroll={{ x: 1100 }}
          // Selection only where there is something to decide. A reviewed row has no
          // action left, so offering a checkbox beside it would be offering nothing.
          rowSelection={
            pending
              ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as string[]) }
              : undefined
          }
          columns={[
            {
              title: 'Player',
              dataIndex: 'username',
              fixed: 'left',
              width: 160,
              render: (value: string, row) => (
                <Link href={`/users/${row.userId}`}>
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
              title: 'Amount',
              dataIndex: 'amount',
              align: 'right',
              width: 140,
              sorter: (a, b) => Number(a.amount) - Number(b.amount),
              render: (value: string, row) => (
                <span>
                  <b>{rupees(value)}</b>
                  {Number(row.cashback) > 0 ? (
                    <Typography.Text type="success" style={{ display: 'block', fontSize: 11 }}>
                      + {rupees(row.cashback)} cashback
                    </Typography.Text>
                  ) : null}
                </span>
              ),
            },
            {
              title: 'UTR',
              dataIndex: 'utr',
              width: 160,
              render: (value: string, row) => (
                <span>
                  <Typography.Text copyable code>
                    {value}
                  </Typography.Text>
                  {row.orderId ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      {row.orderId}
                    </Typography.Text>
                  ) : null}
                </span>
              ),
            },
            { title: 'Submitted', dataIndex: 'createdAt', width: 120, render: when },
            {
              title: 'Wallet now',
              dataIndex: 'balance',
              align: 'right',
              width: 110,
              render: (value: string) => rupees(value),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 190,
              render: (value: Status, row) => (
                <span>
                  <Tag
                    color={value === 'APPROVED' ? 'green' : value === 'DECLINED' ? 'red' : 'gold'}
                  >
                    {value}
                  </Tag>
                  {row.reason ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      {row.reason}
                    </Typography.Text>
                  ) : null}
                  {row.reviewedAt ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      {new Date(row.reviewedAt).toLocaleString('en-IN')}
                    </Typography.Text>
                  ) : null}
                </span>
              ),
            },
            {
              title: 'Action',
              fixed: 'right',
              width: 110,
              render: (_, row) =>
                row.status === 'PENDING' ? (
                  <Space>
                    <Popconfirm
                      title="Approve this deposit?"
                      description={`${rupees(row.amount)}${Number(row.cashback) > 0 ? ` plus ${rupees(row.cashback)} cashback` : ''} will be credited to ${row.username}.`}
                      okText="Approve and credit"
                      okButtonProps={{ loading: busy }}
                      onConfirm={() => void approve([row.id])}
                    >
                      <Button
                        size="small"
                        type="primary"
                        icon={<CheckOutlined />}
                        aria-label="Approve"
                      />
                    </Popconfirm>
                    <Button
                      size="small"
                      danger
                      icon={<CloseOutlined />}
                      aria-label="Decline"
                      onClick={() => setDeclining([row])}
                    />
                  </Space>
                ) : (
                  <Typography.Text type="secondary">—</Typography.Text>
                ),
            },
          ]}
        />
      </Card>

      <Modal
        open={declining !== null}
        title={
          declining && declining.length > 1
            ? `Decline ${declining.length} deposits`
            : 'Decline deposit'
        }
        okText="Decline"
        okButtonProps={{ danger: true, loading: busy, disabled: reason.trim().length < 5 }}
        onOk={() =>
          declining &&
          void decline(
            declining.map((row) => row.id),
            reason,
          )
        }
        onCancel={() => {
          setDeclining(null);
          setReason('');
        }}
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
          The player is shown this reason, so write something they can act on — &ldquo;no payment
          found against this UTR&rdquo; rather than &ldquo;rejected&rdquo;.
          {declining && declining.length > 1
            ? ` The same reason goes to all ${declining.length}.`
            : null}
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          value={reason}
          maxLength={300}
          showCount
          placeholder="No payment received against this reference"
          onChange={(event) => setReason(event.target.value)}
        />
      </Modal>
    </div>
  );
}
