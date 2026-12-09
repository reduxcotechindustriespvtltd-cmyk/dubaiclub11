'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  App,
  Badge,
  Button,
  Card,
  Grid,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { CheckOutlined, CloseOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons';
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
  playerStatus: 'ACTIVE' | 'BLOCKED';
  playerBlockedUntil: string | null;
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

/** How long a block lasts. Hours, because that is what the API takes. */
const DURATIONS = [
  { label: 'Block for 1 day', hours: 24 },
  { label: 'Block for 2 days', hours: 48 },
  { label: 'Block for 7 days', hours: 168 },
  { label: 'Block permanently', hours: 0 },
];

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
  const screens = Grid.useBreakpoint();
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
  const [blocking, setBlocking] = useState<Claim | null>(null);
  const [blockHours, setBlockHours] = useState(24);
  const [blockReason, setBlockReason] = useState('');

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

  /**
   * Blocking from the queue, because this is where the reason to block turns up.
   *
   * Somebody reviewing payments is the first to see the same reference claimed four
   * times, and making them go and find the player on another screen is how a thing
   * that should take one click takes five and ends up not being done. Same endpoint,
   * same audit trail, same reason requirement as everywhere else.
   */
  async function block(): Promise<void> {
    if (!blocking) return;
    setBusy(true);
    try {
      await adminApi(`/admin/users/${blocking.userId}/block`, {
        method: 'PATCH',
        body: JSON.stringify({
          blocked: true,
          reason: blockReason,
          // Left out entirely for a permanent block; the API reads its absence as forever.
          ...(blockHours > 0 ? { hours: blockHours } : {}),
        }),
      });
      message.success(
        blockHours > 0
          ? `${blocking.username} blocked for ${blockHours} hours`
          : `${blocking.username} blocked permanently`,
      );
      setBlocking(null);
      setBlockReason('');
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not block');
    } finally {
      setBusy(false);
    }
  }

  async function unblock(row: Claim): Promise<void> {
    setBusy(true);
    try {
      await adminApi(`/admin/users/${row.userId}/block`, {
        method: 'PATCH',
        body: JSON.stringify({ blocked: false, reason: 'Unblocked from the deposit queue' }),
      });
      message.success(`${row.username} unblocked`);
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not unblock');
    } finally {
      setBusy(false);
    }
  }

  const pending = status === 'PENDING';

  /**
   * Whether this is a phone, and so whether the claim is shown stacked in one cell or
   * spread across columns. Same facts either way — the narrow layout is not a cut-down
   * version of the wide one.
   *
   * `=== false` rather than `!screens.md` on purpose: antd reports nothing at all until
   * it has measured, and treating "not yet known" as "phone" would render the narrow
   * layout for an instant on every desktop load. Unknown means wide, which is the
   * layout a desktop keeps and a phone corrects before anybody sees it.
   */
  const phone = screens.md === false;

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

        <Space wrap style={{ marginBottom: 16, width: '100%', rowGap: 8 }}>
          <Input.Search
            placeholder="Search by UTR, order id or username"
            allowClear
            // Fills a phone and stops at a sensible width on a desktop. A fixed 340
            // was wider than the screen it had to fit on.
            style={{ width: '100%', maxWidth: 340 }}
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
          scroll={{ x: 'max-content' }}

          // Selection only where there is something to decide. A reviewed row has no
          // action left, so offering a checkbox beside it would be offering nothing.
          rowSelection={
            pending
              ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as string[]) }
              : undefined
          }
          columns={[
            {
              // The whole claim in one cell, for a screen with no room for seven
              // columns. Every fact the desktop layout shows is here.
              hidden: !phone,
              title: 'Deposit',
              dataIndex: 'id',
              render: (_: string, row) => (
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                  <Space wrap size={6}>
                    <Link href={`/users/${row.userId}`}>
                      <b>{row.username}</b>
                    </Link>
                    <Tag
                      color={
                        row.status === 'APPROVED'
                          ? 'green'
                          : row.status === 'DECLINED'
                            ? 'red'
                            : 'gold'
                      }
                    >
                      {row.status}
                    </Tag>
                    {row.playerStatus === 'BLOCKED' ? (
                      <Tag
                        color="red"
                        title={
                          row.playerBlockedUntil
                            ? `Until ${new Date(row.playerBlockedUntil).toLocaleString('en-IN')}`
                            : 'Permanent'
                        }
                      >
                        BLOCKED
                      </Tag>
                    ) : null}
                  </Space>

                  <span>
                    <b style={{ fontSize: 16 }}>{rupees(row.amount)}</b>
                    {Number(row.cashback) > 0 ? (
                      <Typography.Text type="success" style={{ fontSize: 12 }}>
                        {' '}
                        + {rupees(row.cashback)} cashback
                      </Typography.Text>
                    ) : null}
                  </span>

                  <Typography.Text copyable code style={{ fontSize: 12 }}>
                    {row.utr}
                  </Typography.Text>
                  {row.orderId ? (
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      {row.orderId}
                    </Typography.Text>
                  ) : null}

                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {new Date(row.createdAt).toLocaleString('en-IN')} · wallet {rupees(row.balance)}
                  </Typography.Text>

                  {row.reason ? (
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      {row.reason}
                    </Typography.Text>
                  ) : null}
                </Space>
              ),
            },
            {
              hidden: phone,
              title: 'Player',
              dataIndex: 'username',
              width: 180,
              // The name is what an operator scans the queue by, so it is set at full
              // strength rather than in the muted link colour it used to wear — which
              // on a dark background made the one thing you look for the hardest thing
              // to see.
              render: (value: string, row) => (
                <span>
                  <Link href={`/users/${row.userId}`} style={{ fontWeight: 600, fontSize: 14 }}>
                    {value}
                  </Link>
                  {row.displayName && row.displayName !== value ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
                      {row.displayName}
                    </Typography.Text>
                  ) : null}
                  {row.playerStatus === 'BLOCKED' ? (
                    <Tag color="red" style={{ marginTop: 2 }}>
                      BLOCKED
                    </Tag>
                  ) : null}
                </span>
              ),
            },
            {
              hidden: phone,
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
              hidden: phone,
              title: 'Reference',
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
            { hidden: phone, title: 'Submitted', dataIndex: 'createdAt', width: 120, render: when },
            {
              hidden: phone,
              title: 'Balance',
              dataIndex: 'balance',
              align: 'right',
              width: 110,
              render: (value: string) => rupees(value),
            },
            {
              hidden: phone,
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
                  {row.playerStatus === 'BLOCKED' ? (
                    <Tag color="red">
                      BLOCKED
                      {row.playerBlockedUntil
                        ? ` until ${new Date(row.playerBlockedUntil).toLocaleDateString('en-IN')}`
                        : ''}
                    </Tag>
                  ) : null}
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
              title: 'Actions',
              fixed: 'right',
              width: 132,
              // Blocking sits here on every row, not only the pending ones. The reason
              // to block a player often becomes clear just after their payment went
              // through, and a button that disappears at that exact moment is a button
              // that sends somebody looking for another screen.
              render: (_, row) => (
                <Space size={4}>
                  {row.status === 'PENDING' ? (
                    <>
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
                    </>
                  ) : null}

                  {row.playerStatus === 'BLOCKED' ? (
                    <Popconfirm
                      title={`Unblock ${row.username}?`}
                      description="They will be able to sign in again straight away."
                      okText="Unblock"
                      okButtonProps={{ loading: busy }}
                      onConfirm={() => void unblock(row)}
                    >
                      <Button size="small" aria-label="Unblock">
                        Unblock
                      </Button>
                    </Popconfirm>
                  ) : (
                    <Button
                      size="small"
                      danger
                      icon={<StopOutlined />}
                      aria-label={`Block ${row.username}`}
                      title={`Block ${row.username}`}
                      onClick={() => {
                        setBlocking(row);
                        setBlockHours(24);
                        setBlockReason('');
                      }}
                    />
                  )}
                </Space>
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

      <Modal
        open={blocking !== null}
        title={blocking ? `Block ${blocking.username}` : 'Block'}
        okText="Block"
        okButtonProps={{ danger: true, loading: busy, disabled: blockReason.trim().length < 5 }}
        onOk={() => void block()}
        onCancel={() => {
          setBlocking(null);
          setBlockReason('');
        }}
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
          They are signed out immediately and cannot sign in again until the block lifts. A timed
          block lifts by itself; nothing has to be run to undo it.
        </Typography.Paragraph>

        {blocking ? (
          <Typography.Paragraph style={{ fontSize: 13 }}>
            Wallet {rupees(blocking.balance)} · this claim {rupees(blocking.amount)} · UTR{' '}
            {blocking.utr}
          </Typography.Paragraph>
        ) : null}

        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Select
            value={blockHours}
            style={{ width: '100%' }}
            onChange={setBlockHours}
            options={DURATIONS.map((entry) => ({ value: entry.hours, label: entry.label }))}
          />
          <Input.TextArea
            rows={3}
            value={blockReason}
            maxLength={500}
            showCount
            // The reason is read later by whoever has to explain the block, so the
            // placeholder shows the shape of a useful one rather than a label.
            placeholder="Same UTR claimed on four deposits"
            onChange={(event) => setBlockReason(event.target.value)}
          />
        </Space>
      </Modal>
    </div>
  );
}
