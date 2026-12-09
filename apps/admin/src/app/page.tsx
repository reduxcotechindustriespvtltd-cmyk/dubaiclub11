'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Progress,
  Row,
  Segmented,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CheckCircleFilled,
  WarningFilled,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { adminApi } from '@/lib/api';
import { Sparkline } from '@/components/charts/sparkline';
import { TimeSeries } from '@/components/charts/time-series';
import { CHART_INK, SERIES, Rupees } from '@/components/charts/tokens';

interface Dashboard {
  window: { from: string; to: string };
  users: { total: number; new: number; playedInWindow: number };
  Rupees: { issuedAsBonuses: string; wagered: string; won: string; houseResult: string };
  deposits: { total: string; count: number; pendingTotal: string; pendingCount: number };
  rounds: { openColourRounds: number };
  ledgerCheck: { unresolvedMismatches: number; healthy: boolean };
}

interface GameRow {
  game: string;
  bets: number;
  staked: string;
  paid: string;
  houseResult: string;
}

interface DayRow {
  date: string;
  staked: string;
  won: string;
  bonuses: string;
  bets: number;
  newPlayers: number;
  activePlayers: number;
  houseResult: string;
}

const RANGES = { '24 hours': 1, '7 days': 7, '30 days': 30, '90 days': 90 } as const;
type RangeKey = keyof typeof RANGES;

export default function DashboardPage() {
  const [preset, setPreset] = useState<RangeKey>('7 days');
  const [custom, setCustom] = useState<[Dayjs, Dayjs] | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [games, setGames] = useState<GameRow[]>([]);
  const [series, setSeries] = useState<DayRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const window = useMemo(() => {
    if (custom) return { from: custom[0].startOf('day'), to: custom[1].endOf('day') };
    return { from: dayjs().subtract(RANGES[preset], 'day').startOf('day'), to: dayjs() };
  }, [preset, custom]);

  const load = useCallback(async () => {
    const query = new URLSearchParams({
      from: window.from.toISOString(),
      to: window.to.toISOString(),
    });
    try {
      const [dashboard, gameRows, days] = await Promise.all([
        adminApi<Dashboard>(`/admin/dashboard?${query}`),
        adminApi<GameRow[]>(`/admin/dashboard/games?${query}`),
        adminApi<DayRow[]>(`/admin/dashboard/series?${query}`),
      ]);
      setData(dashboard);
      setGames(gameRows);
      setSeries(days);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load');
    }
  }, [window]);

  useEffect(() => {
    void load();
  }, [load]);

  const labels = series.map((day) => dayjs(day.date).format('D MMM'));
  const staked = series.map((day) => Number(day.staked));
  const won = series.map((day) => Number(day.won));
  const newPlayers = series.map((day) => day.newPlayers);
  const active = series.map((day) => day.activePlayers);

  // What the house kept each day: staked less won, already worked out per day by the
  // API so the dashboard and the ledger cannot disagree about it.
  const house = series.map((day) => Number(day.houseResult));

  const totalStaked = staked.reduce((sum, value) => sum + value, 0);
  const houseResult = Number(data?.Rupees.houseResult ?? '0');
  const biggestGame = [...games].sort((a, b) => Number(b.staked) - Number(a.staked))[0];

  return (
    <div>
      <Row justify="space-between" align="middle" gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Dashboard
          </Typography.Title>
          <Typography.Text type="secondary">
            {window.from.format('D MMM')} — {window.to.format('D MMM YYYY')}
          </Typography.Text>
        </Col>
        <Col>
          <Space>
            <Segmented
              value={custom ? '' : preset}
              options={Object.keys(RANGES)}
              onChange={(value) => {
                setCustom(null);
                setPreset(value as RangeKey);
              }}
            />
            <DatePicker.RangePicker
              value={custom}
              onChange={(values) =>
                setCustom(values?.[0] && values[1] ? [values[0], values[1]] : null)
              }
            />
          </Space>
        </Col>
      </Row>

      {error ? <Alert type="error" message={error} style={{ marginBottom: 16 }} /> : null}

      <LedgerHealth check={data?.ledgerCheck} />

      {/* Money, kept apart from the Rupee tiles below it.
          "Rupees staked" is bet volume — the same hundred rupees staked ten times
          counts ten times — and the bonus figure is Rupees the house gave away.
          Neither answers "how much have players actually paid us", so that question
          gets its own row rather than a tile people would read as more of the same. */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} xl={12}>
          <Card>
            <Typography.Text type="secondary">Total amount received</Typography.Text>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
              <Typography.Title level={2} style={{ margin: 0 }}>
                ₹{Number(data?.deposits.total ?? '0').toLocaleString('en-IN')}
              </Typography.Title>
              <Typography.Text type="secondary">
                {data?.deposits.count ?? 0} deposit{data?.deposits.count === 1 ? '' : 's'}
              </Typography.Text>
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Deposits approved in this window. The amount paid only — cashback and bonuses are not
              counted here.
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card>
            <Typography.Text type="secondary">Waiting for review</Typography.Text>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
              <Typography.Title
                level={2}
                style={{
                  margin: 0,
                  color: (data?.deposits.pendingCount ?? 0) > 0 ? '#d4380d' : undefined,
                }}
              >
                ₹{Number(data?.deposits.pendingTotal ?? '0').toLocaleString('en-IN')}
              </Typography.Title>
              <Typography.Text type="secondary">
                {data?.deposits.pendingCount ?? 0} claim
                {data?.deposits.pendingCount === 1 ? '' : 's'}
              </Typography.Text>
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Money players say they have sent, not yet credited.{' '}
              <Link href="/deposits">Open the queue</Link>
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={8}>
          <Tile
            label="Rupees staked"
            value={Rupees(data?.Rupees.wagered ?? '0')}
            series={staked}
            colour={SERIES.staked}
            trend={trend(staked)}
          />
        </Col>
        <Col xs={24} sm={12} xl={8}>
          <Tile
            label="Rupees won by players"
            value={Rupees(data?.Rupees.won ?? '0')}
            series={won}
            colour={SERIES.won}
            trend={trend(won)}
          />
        </Col>
        <Col xs={24} sm={12} xl={8}>
          <Tile
            label="New players"
            value={String(data?.users.new ?? 0)}
            series={newPlayers}
            colour={SERIES.players}
            trend={trend(newPlayers)}
            footer="Accounts created in this window"
          />
        </Col>
        <Col xs={24} sm={12} xl={8}>
          <Tile
            label="Players who played"
            value={String(data?.users.playedInWindow ?? 0)}
            series={active}
            colour={SERIES.players}
            trend={trend(active)}
            footer={`${Rupees(data?.Rupees.issuedAsBonuses ?? '0')} given away`}
          />
        </Col>

        {/* What the house actually kept, as a headline rather than something to work
            out from the two figures above it. Red when it is negative, because a
            house paying out more than it took is the one number here worth noticing
            immediately. */}
        <Col xs={24} sm={12} xl={8}>
          <Tile
            label="House result"
            value={Rupees(houseResult)}
            series={house}
            colour={houseResult < 0 ? SERIES.won : SERIES.players}
            trend={trend(house)}
            footer={
              totalStaked > 0
                ? `${((houseResult / totalStaked) * 100).toFixed(1)}% of everything staked`
                : 'Nothing staked in this window'
            }
          />
        </Col>

        {/* Every account on the platform, not just the ones active in this window.
            It was a footnote under "New players", which is the one figure on this
            screen that changes with the date range — so the total appeared to move
            when only the window had. */}
        <Col xs={24} sm={12} xl={8}>
          <Tile
            label="Players in total"
            value={String(data?.users.total ?? 0)}
            series={newPlayers}
            colour={SERIES.players}
            trend={null}
            footer={`${data?.users.new ?? 0} joined in this window`}
          />
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={16}>
          <Card
            title="Rupees in and out, by day"
            extra={
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                The gap between the lines is the house result
              </Typography.Text>
            }
          >
            <TimeSeries
              labels={labels}
              series={[
                { key: 'staked', label: 'Staked', colour: SERIES.staked, values: staked },
                { key: 'won', label: 'Won by players', colour: SERIES.won, values: won },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card title="House result" style={{ height: '100%' }}>
            <HouseResult
              houseResult={data?.Rupees.houseResult ?? '0'}
              staked={data?.Rupees.wagered ?? '0'}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={14}>
          <Card
            title="By game"
            extra={
              biggestGame ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Busiest: {biggestGame.game}
                </Typography.Text>
              ) : null
            }
          >
            <Table
              size="small"
              scroll={{ x: 'max-content' }}
              rowKey="game"
              dataSource={games}
              pagination={false}
              locale={{ emptyText: 'No bets in this window' }}
              columns={[
                {
                  title: 'Game',
                  render: (_, row: GameRow) => (
                    <Space direction="vertical" size={2} style={{ width: '100%' }}>
                      <span style={{ textTransform: 'capitalize' }}>{row.game}</span>
                      <Progress
                        percent={totalStaked > 0 ? (Number(row.staked) / totalStaked) * 100 : 0}
                        showInfo={false}
                        size="small"
                        strokeColor={SERIES.staked}
                        trailColor="rgba(0,0,0,0.07)"
                      />
                    </Space>
                  ),
                },
                { title: 'Bets', dataIndex: 'bets', align: 'right', width: 90 },
                {
                  title: 'Staked',
                  align: 'right',
                  width: 120,
                  render: (_, row) => Rupees(row.staked),
                },
                {
                  title: 'Paid out',
                  align: 'right',
                  width: 120,
                  render: (_, row) => Rupees(row.paid),
                },
                {
                  title: 'House',
                  align: 'right',
                  width: 120,
                  render: (_, row) => (
                    <span
                      style={{ color: Number(row.houseResult) >= 0 ? SERIES.players : SERIES.won }}
                    >
                      {Rupees(row.houseResult)}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card title="Right now" style={{ height: '100%' }}>
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Live
                label="Colour rounds open"
                value={String(data?.rounds.openColourRounds ?? 0)}
                hint="One per mode, opened by the scheduler"
              />
              <Live
                label="Rupees given away in window"
                value={Rupees(data?.Rupees.issuedAsBonuses ?? '0')}
                hint="Signup, daily, faucet, missions and referrals"
              />
              <Live
                label="Bets placed in window"
                value={String(series.reduce((sum, day) => sum + day.bets, 0))}
                hint="Across every game"
              />
              <Space wrap>
                <Link href="/rounds">
                  <Button>Rounds</Button>
                </Link>
                <Link href="/users">
                  <Button>Players</Button>
                </Link>
                <Link href="/audit">
                  <Button>Audit log</Button>
                </Link>
              </Space>
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function Tile({
  label,
  value,
  series,
  colour,
  trend: change,
  footer,
}: {
  label: string;
  value: string;
  series: number[];
  colour: string;
  trend: number | null;
  footer?: string;
}) {
  return (
    <Card styles={{ body: { padding: 16 } }}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {label}
      </Typography.Text>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          {value}
        </Typography.Title>
        {change === null ? null : (
          <Tooltip title="Against the first half of this window">
            <span style={{ fontSize: 12, color: change >= 0 ? SERIES.players : SERIES.won }}>
              {change >= 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
              {Math.abs(change).toFixed(0)}%
            </span>
          </Tooltip>
        )}
      </div>
      <div style={{ marginTop: 8 }}>
        <Sparkline values={series} colour={colour} />
      </div>
      {footer ? (
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {footer}
        </Typography.Text>
      ) : null}
    </Card>
  );
}

function HouseResult({ houseResult, staked }: { houseResult: string; staked: string }) {
  const result = Number(houseResult);
  const total = Number(staked);
  // What the house kept, as a share of what was staked — the measured edge over the window.
  const share = total > 0 ? (result / total) * 100 : 0;

  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      <Typography.Title
        level={2}
        style={{ margin: 0, color: result >= 0 ? undefined : SERIES.won }}
      >
        {Rupees(houseResult)}
      </Typography.Title>
      <Typography.Text type="secondary">kept, over {Rupees(staked)} staked</Typography.Text>

      <div style={{ marginTop: 12 }}>
        <Typography.Text style={{ fontSize: 24, fontWeight: 700 }}>
          {share.toFixed(2)}%
        </Typography.Text>
        <Typography.Text type="secondary" style={{ marginLeft: 8 }}>
          measured edge
        </Typography.Text>
      </div>

      <Typography.Paragraph
        type="secondary"
        style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}
      >
        Over a short window this swings a long way from the configured return — a single large win
        moves it more than a week of ordinary play. Judge the edge against the RTP simulation, not
        against a day.
      </Typography.Paragraph>
    </Space>
  );
}

function Live({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography.Text type="secondary">{label}</Typography.Text>
        <Typography.Text style={{ fontSize: 20, fontWeight: 700 }}>{value}</Typography.Text>
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
        {hint}
      </Typography.Text>
    </div>
  );
}

function LedgerHealth({ check }: { check?: Dashboard['ledgerCheck'] }) {
  if (!check) return null;

  if (check.healthy) {
    return (
      <Card styles={{ body: { padding: '12px 16px' } }} style={{ marginBottom: 16 }}>
        <Space>
          <CheckCircleFilled style={{ color: SERIES.players }} />
          <Typography.Text>Every cached balance agrees with its ledger.</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Checked nightly; mismatches are reported, never silently corrected.
          </Typography.Text>
        </Space>
      </Card>
    );
  }

  return (
    <Alert
      type="error"
      showIcon
      icon={<WarningFilled />}
      style={{ marginBottom: 16 }}
      message={`${check.unresolvedMismatches} account(s) have a cached balance that disagrees with their ledger`}
      description="The nightly check reports mismatches rather than correcting them, so the cause stays visible. Investigate before adjusting anything."
      action={
        <Link href="/reports">
          <Button size="small" danger>
            Open reports
          </Button>
        </Link>
      }
    />
  );
}

/**
 * Second half of the window against the first, as a percentage.
 *
 * Deliberately not "vs the previous period": that would need a second query, and this
 * answers the same question — is it rising or falling — from data already on screen.
 * Null when there is not enough of a window to say.
 */
function trend(values: number[]): number | null {
  if (values.length < 4) return null;
  const middle = Math.floor(values.length / 2);
  const before = values.slice(0, middle).reduce((sum, value) => sum + value, 0);
  const after = values.slice(middle).reduce((sum, value) => sum + value, 0);
  if (before === 0) return after === 0 ? 0 : null;
  return ((after - before) / before) * 100;
}
