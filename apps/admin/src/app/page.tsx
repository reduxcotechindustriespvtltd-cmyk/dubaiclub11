'use client';

import { useEffect, useState } from 'react';
import { Alert, Card, Col, DatePicker, Row, Statistic, Table, Typography } from 'antd';
import { adminApi } from '@/lib/api';

interface Dashboard {
  window: { from: string; to: string };
  users: { total: number; new: number; playedInWindow: number };
  coins: { issuedAsBonuses: string; wagered: string; won: string; houseResult: string };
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

const coins = (value: string) => Number(value).toLocaleString('en-US');

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [games, setGames] = useState<GameRow[]>([]);
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams();
    if (range.from) query.set('from', range.from);
    if (range.to) query.set('to', range.to);

    Promise.all([
      adminApi<Dashboard>(`/admin/dashboard?${query}`),
      adminApi<GameRow[]>(`/admin/dashboard/games?${query}`),
    ])
      .then(([dashboard, gameRows]) => {
        setData(dashboard);
        setGames(gameRows);
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load'));
  }, [range]);

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Dashboard
        </Typography.Title>
        <DatePicker.RangePicker
          onChange={(values) =>
            setRange({
              from: values?.[0]?.toISOString(),
              to: values?.[1]?.toISOString(),
            })
          }
        />
      </Row>

      {error ? <Alert type="error" message={error} style={{ marginBottom: 16 }} /> : null}

      {data && !data.ledgerCheck.healthy ? (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message={`${data.ledgerCheck.unresolvedMismatches} account(s) have a cached balance that disagrees with their ledger`}
          description="The nightly check reports mismatches rather than correcting them, so the cause stays visible. Investigate before adjusting anything."
        />
      ) : null}

      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title="Players" value={data?.users.total ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title="New in window" value={data?.users.new ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title="Played in window" value={data?.users.playedInWindow ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic
              title="Open colour rounds"
              value={data?.rounds.openColourRounds ?? 0}
            />
          </Card>
        </Col>

        <Col xs={12} md={6}>
          <Card>
            <Statistic
              title="Coins issued as bonuses"
              value={data ? coins(data.coins.issuedAsBonuses) : 0}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title="Coins wagered" value={data ? coins(data.coins.wagered) : 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic title="Coins won" value={data ? coins(data.coins.won) : 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic
              title="House result"
              value={data ? coins(data.coins.houseResult) : 0}
              valueStyle={{
                color: data && Number(data.coins.houseResult) < 0 ? '#ea3943' : '#16c784',
              }}
            />
          </Card>
        </Col>
      </Row>

      <Card title="Per game" style={{ marginTop: 16 }}>
        <Table
          size="small"
          rowKey="game"
          dataSource={games}
          pagination={false}
          columns={[
            { title: 'Game', dataIndex: 'game' },
            { title: 'Bets', dataIndex: 'bets' },
            { title: 'Staked', dataIndex: 'staked', render: coins },
            { title: 'Paid out', dataIndex: 'paid', render: coins },
            {
              title: 'House result',
              dataIndex: 'houseResult',
              render: (value: string) => (
                <span style={{ color: Number(value) < 0 ? '#ea3943' : '#16c784' }}>
                  {coins(value)}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
