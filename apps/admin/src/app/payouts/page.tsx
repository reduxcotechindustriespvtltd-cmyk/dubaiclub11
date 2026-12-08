'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Input,
  InputNumber,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import { DeleteOutlined, PlusOutlined, UndoOutlined } from '@ant-design/icons';
import {
  DEFAULT_COLOUR_PAYOUTS,
  DEFAULT_WHEEL,
  colourRtp,
  type ColourPayouts,
  type ColourPick,
  type WheelSegment,
} from '@gamezone/game-math';
import { adminApi } from '@/lib/api';

/**
 * A segment plus a key that belongs to the row rather than its contents: Rupees and
 * weight both change while somebody types, and two segments are allowed to be
 * identical, so neither can identify a row. The key never leaves this file.
 */
type Keyed = WheelSegment & { rowKey: string };

let nextKey = 0;
function withKeys(segments: readonly WheelSegment[]): Keyed[] {
  return segments.map((segment) => ({ ...segment, rowKey: `segment-${(nextKey += 1)}` }));
}

/** What the server stores: the key is stripped on the way out. */
function withoutKeys(segments: Keyed[]): WheelSegment[] {
  return segments.map(({ rowKey: _rowKey, ...segment }) => segment);
}

interface ConfigRow {
  id: string;
  value: unknown;
  note: string | null;
  changedBy: { email: string; name: string } | null;
  effectiveFrom: string;
}

/** Every pick a player can make, so the effect of a multiplier is visible on all of them. */
const PICKS: Array<{ pick: ColourPick; label: string }> = [
  { pick: 'GREEN', label: 'Green' },
  { pick: 'RED', label: 'Red' },
  { pick: 'VIOLET', label: 'Violet' },
  { pick: 'BIG', label: 'Big' },
  { pick: 'SMALL', label: 'Small' },
  // Every digit carries the same return, so one of them stands for all ten.
  { pick: '0', label: 'An exact number' },
];

const MULTIPLIERS: Array<{ key: keyof ColourPayouts; label: string; help: string }> = [
  { key: 'colour', label: 'Green or red', help: 'Paid when the digit is plainly that colour.' },
  {
    key: 'colourOnVioletDigit',
    label: 'Green or red on 0 or 5',
    help: 'The reduced rate when the digit is also violet.',
  },
  { key: 'violet', label: 'Violet', help: 'Paid on 0 and 5.' },
  { key: 'number', label: 'Exact number', help: 'One digit in ten.' },
  { key: 'size', label: 'Big or small', help: 'Five digits in ten.' },
];

export default function PayoutsPage() {
  const { message } = App.useApp();

  const [colour, setColour] = useState<ColourPayouts>(DEFAULT_COLOUR_PAYOUTS);
  const [wheel, setWheel] = useState<Keyed[]>(() => withKeys(DEFAULT_WHEEL));
  const [colourNote, setColourNote] = useState('');
  const [wheelNote, setWheelNote] = useState('');
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [colourRows, wheelRows] = await Promise.all([
      adminApi<ConfigRow[]>('/admin/config/colour/payouts').catch(() => []),
      adminApi<ConfigRow[]>('/admin/config/wheel/segments').catch(() => []),
    ]);
    // No row means nothing has ever been changed, and the game is running on the
    // defaults compiled into game-math — which is what these screens should show.
    if (colourRows[0]) setColour(colourRows[0].value as ColourPayouts);
    if (wheelRows[0]) setWheel(withKeys(wheelRows[0].value as WheelSegment[]));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(game: string, key: string, value: unknown, note: string) {
    setSaving(game);
    try {
      await adminApi('/admin/config', {
        method: 'POST',
        body: JSON.stringify({ game, key, value, note: note || undefined }),
      });
      message.success('Saved — this applies to rounds that open from now on');
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
    } finally {
      setSaving(null);
    }
  }

  // Computed with the same function the engine and the tests use, so what is shown
  // here is what a player will actually get rather than a second implementation of it.
  const rtps = PICKS.map(({ pick, label }) => ({
    label,
    rtp: colourRtp(pick, colour) * 100,
  }));
  const worst = Math.max(...rtps.map((entry) => entry.rtp));

  const totalWeight = wheel.reduce((sum, segment) => sum + segment.weight, 0);
  const expectedRupees =
    totalWeight > 0
      ? wheel.reduce((sum, segment) => sum + segment.Rupees * segment.weight, 0) / totalWeight
      : 0;
  const wheelValid =
    wheel.length >= 2 &&
    totalWeight > 0 &&
    wheel.every(
      (segment) => Number.isInteger(segment.Rupees) && segment.Rupees >= 0 && segment.weight > 0,
    );

  return (
    <div>
      <Typography.Title level={3}>Payouts</Typography.Title>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Global, and only ever forward"
        description="These multipliers apply to every player identically — there is no per-player or per-round setting anywhere, by design. A change takes effect for rounds that open after it; a round already open keeps the payouts copied onto it when it opened, so nobody's bet can be repriced after they placed it."
      />

      {/* --- Colour prediction ------------------------------------------- */}
      <Card
        title="Colour prediction"
        style={{ marginBottom: 16 }}
        extra={
          <Button
            size="small"
            icon={<UndoOutlined />}
            onClick={() => setColour(DEFAULT_COLOUR_PAYOUTS)}
          >
            Reset to defaults
          </Button>
        }
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={11}>
            {MULTIPLIERS.map((entry) => (
              <div key={entry.key} style={{ marginBottom: 12 }}>
                <Typography.Text strong>{entry.label}</Typography.Text>
                <br />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {entry.help}
                </Typography.Text>
                <br />
                <InputNumber
                  value={colour[entry.key]}
                  min={1}
                  max={100}
                  step={0.01}
                  style={{ width: 140, marginTop: 4 }}
                  suffix="×"
                  onChange={(next) =>
                    setColour((current) => ({ ...current, [entry.key]: next ?? 0 }))
                  }
                />
              </div>
            ))}
          </Col>

          <Col xs={24} lg={13}>
            <Typography.Text strong>What that returns to a player</Typography.Text>
            <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
              The theoretical return on each pick, worked out from the multipliers on the left over
              all ten digits. Below 100% the house keeps the difference; at or above it the game
              loses money on every bet of that kind.
            </Typography.Paragraph>
            <Table
              size="small"
              scroll={{ x: 'max-content' }}
              pagination={false}
              rowKey="label"
              dataSource={rtps}
              columns={[
                { title: 'Pick', dataIndex: 'label' },
                {
                  title: 'Return to player',
                  dataIndex: 'rtp',
                  align: 'right' as const,
                  render: (value: number) => (
                    <Tag color={value >= 100 ? 'red' : value >= 99 ? 'gold' : 'green'}>
                      {value.toFixed(2)}%
                    </Tag>
                  ),
                },
                {
                  title: 'House edge',
                  dataIndex: 'rtp',
                  align: 'right' as const,
                  render: (value: number) => `${(100 - value).toFixed(2)}%`,
                },
              ]}
            />
            {worst >= 100 ? (
              <Alert
                type="error"
                showIcon
                style={{ marginTop: 12 }}
                message="One of these pays out more than it takes in"
                description="A pick returning 100% or more loses money on average every time it is played. Lower the multiplier before saving."
              />
            ) : null}
          </Col>
        </Row>

        <Divider />
        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="Why are you changing this? Recorded in the audit log."
            value={colourNote}
            onChange={(event) => setColourNote(event.target.value)}
          />
          <Button
            type="primary"
            loading={saving === 'colour'}
            disabled={worst >= 100}
            onClick={() => void save('colour', 'payouts', colour, colourNote)}
          >
            Save multipliers
          </Button>
        </Space.Compact>
      </Card>

      {/* --- Invite wheel -------------------------------------------------- */}
      <Card
        title="Invite wheel"
        extra={
          <Button
            size="small"
            icon={<UndoOutlined />}
            onClick={() => setWheel(withKeys(DEFAULT_WHEEL))}
          >
            Reset to defaults
          </Button>
        }
      >
        <Typography.Paragraph type="secondary">
          Spins are earned by inviting somebody, never bought, so there is no stake and no return to
          balance — only how often each segment comes up. Weights are relative: a segment with twice
          the weight comes up twice as often.
        </Typography.Paragraph>

        <Row gutter={16} style={{ marginBottom: 12 }}>
          <Col>
            <Statistic
              title="Average Rupees per spin"
              value={expectedRupees}
              precision={0}
              valueStyle={{ fontSize: 20 }}
            />
          </Col>
          <Col>
            <Statistic title="Segments" value={wheel.length} valueStyle={{ fontSize: 20 }} />
          </Col>
        </Row>

        <Table
          size="small"
          pagination={false}
          rowKey="rowKey"
          dataSource={wheel}
          columns={[
            {
              title: 'Rupees',
              dataIndex: 'Rupees',
              width: 160,
              render: (value: number, _row, index: number) => (
                <InputNumber
                  value={value}
                  min={0}
                  precision={0}
                  style={{ width: 130 }}
                  onChange={(next) =>
                    setWheel((current) =>
                      current.map((segment, i) =>
                        i === index ? { ...segment, Rupees: next ?? 0 } : segment,
                      ),
                    )
                  }
                />
              ),
            },
            {
              title: 'Weight',
              dataIndex: 'weight',
              width: 140,
              render: (value: number, _row, index: number) => (
                <InputNumber
                  value={value}
                  min={0.1}
                  step={0.1}
                  style={{ width: 110 }}
                  onChange={(next) =>
                    setWheel((current) =>
                      current.map((segment, i) =>
                        i === index ? { ...segment, weight: next ?? 0 } : segment,
                      ),
                    )
                  }
                />
              ),
            },
            {
              title: 'Chance',
              width: 110,
              align: 'right' as const,
              render: (_: unknown, row: WheelSegment) =>
                totalWeight > 0 ? `${((row.weight / totalWeight) * 100).toFixed(2)}%` : '—',
            },
            {
              title: 'Label on the wheel',
              dataIndex: 'label',
              render: (value: string | undefined, _row, index: number) => (
                <Input
                  value={value ?? ''}
                  placeholder="Shown to the player"
                  onChange={(event) =>
                    setWheel((current) =>
                      current.map((segment, i) =>
                        i === index ? { ...segment, label: event.target.value } : segment,
                      ),
                    )
                  }
                />
              ),
            },
            {
              title: '',
              width: 60,
              render: (_: unknown, _row, index: number) => (
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  disabled={wheel.length <= 2}
                  onClick={() => setWheel((current) => current.filter((_, i) => i !== index))}
                />
              ),
            },
          ]}
        />

        <Button
          icon={<PlusOutlined />}
          style={{ marginTop: 12 }}
          onClick={() =>
            setWheel((current) => [
              ...current,
              ...withKeys([{ Rupees: 100, weight: 1, label: '100' }]),
            ])
          }
        >
          Add a segment
        </Button>

        {!wheelValid ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 12 }}
            message="This wheel will not be accepted"
            description="A wheel needs at least two segments, whole numbers of Rupees, and a weight above zero on every segment. The server refuses anything else, and falls back to the default wheel rather than running a broken one."
          />
        ) : null}

        <Divider />
        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="Why are you changing this? Recorded in the audit log."
            value={wheelNote}
            onChange={(event) => setWheelNote(event.target.value)}
          />
          <Button
            type="primary"
            loading={saving === 'wheel'}
            disabled={!wheelValid}
            onClick={() => void save('wheel', 'segments', withoutKeys(wheel), wheelNote)}
          >
            Save the wheel
          </Button>
        </Space.Compact>
      </Card>
    </div>
  );
}
