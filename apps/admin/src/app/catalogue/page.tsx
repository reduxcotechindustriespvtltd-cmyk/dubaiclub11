'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  App,
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { adminApi } from '@/lib/api';
import { ImageUpload } from '@/components/image-upload';

const SECTIONS = [
  'lottery',
  'crash',
  'originals',
  'slot',
  'video',
  'table',
  'chess',
  'fish',
  'sport',
];

/** Games the server runs; their return comes from their maths and cannot be typed in. */
const OWN_GAMES = new Set([
  'colour-30s',
  'colour-1m',
  'colour-3m',
  'colour-5m',
  'skyward',
  'dice',
  'mines',
  'limbo',
  'plinko',
  'keno',
  'tower',
  'fortune',
  'roulette',
  'andar-bahar',
  'dragon-tiger',
  'lucky7',
  'desert-gold',
]);

interface Vendor {
  id: string;
  code: string;
  name: string;
  section: string;
  logoUrl: string | null;
  enabled: boolean;
  maintenance: boolean;
  displayOrder: number;
  _count?: { games: number };
}

interface CatalogueGame {
  id: string;
  slug: string;
  name: string;
  category: string;
  section: string | null;
  gameCode: string | null;
  thumbnailUrl: string | null;
  thumbnailUrl2: string | null;
  enabled: boolean;
  maintenance: boolean;
  popular: boolean;
  displayOrder: number;
  minBet: string;
  maxBet: string;
  publishedRtp: string | null;
  vendor: { code: string; name: string } | null;
}

export default function CataloguePage() {
  const { message } = App.useApp();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [games, setGames] = useState<CatalogueGame[]>([]);
  const [editingVendor, setEditingVendor] = useState<Partial<Vendor> | null>(null);
  const [editingGame, setEditingGame] = useState<Partial<CatalogueGame> | null>(null);

  const load = useCallback(() => {
    void adminApi<Vendor[]>('/admin/catalogue/vendors').then(setVendors);
    void adminApi<CatalogueGame[]>('/admin/catalogue/games').then(setGames);
  }, []);

  useEffect(load, [load]);

  async function save(path: string, body: unknown) {
    try {
      await adminApi(path, { method: 'POST', body: JSON.stringify(body) });
      message.success('Saved');
      load();
      return true;
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not save');
      return false;
    }
  }

  async function remove(path: string) {
    try {
      await adminApi(path, { method: 'DELETE' });
      message.success('Removed');
      load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not remove');
    }
  }

  return (
    <div>
      <Typography.Title level={3}>Catalogue</Typography.Title>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="This controls what the lobby lists, not how a game behaves"
        description="Names, artwork, order, sections and availability are presentation. The return of a game we run comes from its own maths and is reported by the API — the published-return field here is only for a game supplied by somebody else. Every change on this page is written to the audit log."
      />

      <Tabs
        items={[
          {
            key: 'games',
            label: `Games (${games.length})`,
            children: (
              <Card
                extra={
                  <Button type="primary" onClick={() => setEditingGame({})}>
                    Add game
                  </Button>
                }
              >
                <Table
                  size="small"
                  scroll={{ x: 'max-content' }}
                  rowKey="slug"
                  dataSource={games}
                  pagination={false}
                  columns={[
                    {
                      title: 'Game',
                      render: (_, row: CatalogueGame) => (
                        <Space direction="vertical" size={0}>
                          <strong>{row.name}</strong>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {row.slug}
                            {OWN_GAMES.has(row.slug) ? ' · run here' : ''}
                          </Typography.Text>
                        </Space>
                      ),
                    },
                    { title: 'Vendor', render: (_, row) => row.vendor?.code ?? '—' },
                    {
                      title: 'Section',
                      render: (_, row) => <Tag>{row.section ?? row.category}</Tag>,
                    },
                    {
                      title: 'Popular',
                      render: (_, row) => (
                        <Switch
                          size="small"
                          checked={row.popular}
                          onChange={(popular) =>
                            void save('/admin/catalogue/games', { ...toInput(row), popular })
                          }
                        />
                      ),
                    },
                    {
                      title: 'Listed',
                      render: (_, row) => (
                        <Switch
                          size="small"
                          checked={row.enabled}
                          onChange={(enabled) =>
                            void save('/admin/catalogue/games', { ...toInput(row), enabled })
                          }
                        />
                      ),
                    },
                    {
                      title: 'Maintenance',
                      render: (_, row) => (
                        <Switch
                          size="small"
                          checked={row.maintenance}
                          onChange={(maintenance) =>
                            void save('/admin/catalogue/games', { ...toInput(row), maintenance })
                          }
                        />
                      ),
                    },
                    {
                      title: 'Order',
                      render: (_, row) => (
                        <InputNumber
                          size="small"
                          style={{ width: 72 }}
                          value={row.displayOrder}
                          onBlur={(event) =>
                            void save('/admin/catalogue/games', {
                              ...toInput(row),
                              displayOrder: Number(event.target.value),
                            })
                          }
                        />
                      ),
                    },
                    {
                      title: '',
                      render: (_, row) => (
                        <Space>
                          <Button size="small" onClick={() => setEditingGame(row)}>
                            Edit
                          </Button>
                          {OWN_GAMES.has(row.slug) ? null : (
                            <Popconfirm
                              title="Remove this game from the catalogue?"
                              onConfirm={() => void remove(`/admin/catalogue/games/${row.slug}`)}
                            >
                              <Button size="small" danger>
                                Delete
                              </Button>
                            </Popconfirm>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
          {
            key: 'vendors',
            label: `Vendors (${vendors.length})`,
            children: (
              <Card
                extra={
                  <Button type="primary" onClick={() => setEditingVendor({})}>
                    Add vendor
                  </Button>
                }
              >
                <Table
                  size="small"
                  rowKey="code"
                  dataSource={vendors}
                  pagination={false}
                  columns={[
                    { title: 'Code', dataIndex: 'code' },
                    { title: 'Name', dataIndex: 'name' },
                    { title: 'Section', render: (_, row: Vendor) => <Tag>{row.section}</Tag> },
                    { title: 'Games', render: (_, row) => row._count?.games ?? 0 },
                    {
                      title: 'Enabled',
                      render: (_, row) => (
                        <Switch
                          size="small"
                          checked={row.enabled}
                          onChange={(enabled) =>
                            void save('/admin/catalogue/vendors', { ...row, enabled })
                          }
                        />
                      ),
                    },
                    {
                      title: 'Maintenance',
                      render: (_, row) => (
                        <Switch
                          size="small"
                          checked={row.maintenance}
                          onChange={(maintenance) =>
                            void save('/admin/catalogue/vendors', { ...row, maintenance })
                          }
                        />
                      ),
                    },
                    {
                      title: '',
                      render: (_, row) => (
                        <Space>
                          <Button size="small" onClick={() => setEditingVendor(row)}>
                            Edit
                          </Button>
                          <Popconfirm
                            title="Remove this vendor? Its games stay listed, without a vendor."
                            onConfirm={() => void remove(`/admin/catalogue/vendors/${row.code}`)}
                          >
                            <Button size="small" danger>
                              Delete
                            </Button>
                          </Popconfirm>
                        </Space>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
        ]}
      />

      <VendorModal
        vendor={editingVendor}
        onClose={() => setEditingVendor(null)}
        onSave={async (values) => {
          if (await save('/admin/catalogue/vendors', values)) setEditingVendor(null);
        }}
      />

      <GameModal
        game={editingGame}
        vendors={vendors}
        onClose={() => setEditingGame(null)}
        onSave={async (values) => {
          if (await save('/admin/catalogue/games', values)) setEditingGame(null);
        }}
      />
    </div>
  );
}

/** The fields a row needs to round-trip through an upsert without losing anything. */
function toInput(row: CatalogueGame) {
  return {
    slug: row.slug,
    name: row.name,
    category: row.category,
    section: row.section ?? undefined,
    vendorCode: row.vendor?.code,
    gameCode: row.gameCode ?? undefined,
    thumbnailUrl: row.thumbnailUrl ?? undefined,
    thumbnailUrl2: row.thumbnailUrl2 ?? undefined,
    minBet: row.minBet,
    maxBet: row.maxBet,
    enabled: row.enabled,
    maintenance: row.maintenance,
    popular: row.popular,
    displayOrder: row.displayOrder,
    publishedRtp: row.publishedRtp === null ? undefined : Number(row.publishedRtp),
  };
}

function VendorModal({
  vendor,
  onClose,
  onSave,
}: {
  vendor: Partial<Vendor> | null;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [form] = Form.useForm();

  useEffect(() => {
    if (vendor) form.setFieldsValue({ section: 'slot', displayOrder: 0, ...vendor });
  }, [vendor, form]);

  return (
    <Modal
      open={Boolean(vendor)}
      title={vendor?.id ? `Edit ${vendor.code}` : 'Add vendor'}
      onCancel={onClose}
      onOk={() => form.submit()}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={onSave} preserve={false}>
        <Form.Item name="code" label="Code" rules={[{ required: true }]}>
          <Input disabled={Boolean(vendor?.id)} placeholder="GAMEZONE" />
        </Form.Item>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="section" label="Section" rules={[{ required: true }]}>
          <Select options={SECTIONS.map((value) => ({ value, label: value }))} />
        </Form.Item>
        <Form.Item name="logoUrl" label="Logo URL">
          <Input placeholder="https://…" />
        </Form.Item>
        <Form.Item name="displayOrder" label="Order">
          <InputNumber min={0} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function GameModal({
  game,
  vendors,
  onClose,
  onSave,
}: {
  game: Partial<CatalogueGame> | null;
  vendors: Vendor[];
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [form] = Form.useForm();
  const slug = Form.useWatch('slug', form) as string | undefined;
  const ours = Boolean(slug && OWN_GAMES.has(slug));

  useEffect(() => {
    if (!game) return;
    form.setFieldsValue({
      category: 'originals',
      section: 'originals',
      minBet: '10',
      maxBet: '10000',
      displayOrder: 0,
      enabled: true,
      ...game,
      vendorCode: game.vendor?.code,
      publishedRtp: game.publishedRtp === null ? undefined : Number(game.publishedRtp),
    });
  }, [game, form]);

  return (
    <Modal
      open={Boolean(game)}
      title={game?.id ? `Edit ${game.slug}` : 'Add game'}
      onCancel={onClose}
      onOk={() => form.submit()}
      width={620}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={onSave} preserve={false}>
        <Form.Item name="slug" label="Slug" rules={[{ required: true }]}>
          <Input disabled={Boolean(game?.id)} placeholder="dragon-gems" />
        </Form.Item>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Space style={{ display: 'flex' }} align="start">
          <Form.Item name="category" label="Category" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="section" label="Section">
            <Select
              style={{ width: 160 }}
              options={SECTIONS.map((value) => ({ value, label: value }))}
            />
          </Form.Item>
          <Form.Item name="vendorCode" label="Vendor">
            <Select
              allowClear
              style={{ width: 180 }}
              options={vendors.map((vendor) => ({ value: vendor.code, label: vendor.code }))}
            />
          </Form.Item>
        </Space>
        <Form.Item name="gameCode" label="Vendor's game code">
          <Input placeholder="Optional" />
        </Form.Item>
        <Form.Item name="thumbnailUrl" label="Tile artwork">
          <ImageUpload />
        </Form.Item>
        <Form.Item name="thumbnailUrl2" label="Second artwork (optional)">
          <ImageUpload />
        </Form.Item>
        <Space>
          <Form.Item name="minBet" label="Min bet">
            <Input />
          </Form.Item>
          <Form.Item name="maxBet" label="Max bet">
            <Input />
          </Form.Item>
          <Form.Item name="displayOrder" label="Order">
            <InputNumber min={0} />
          </Form.Item>
        </Space>
        <Form.Item
          name="publishedRtp"
          label="Published return (%)"
          extra={
            ours
              ? 'This game runs here, so the API reports the return its maths pays. This field is ignored.'
              : "The vendor's published figure, shown as theirs."
          }
        >
          <InputNumber min={1} max={100} step={0.01} disabled={ours} style={{ width: 160 }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
