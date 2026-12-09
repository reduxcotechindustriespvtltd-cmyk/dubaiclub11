'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import type { HookAPI as ModalApi } from 'antd/es/modal/useModal';
import {
  LogoutOutlined,
  KeyOutlined,
  MobileOutlined,
  StopOutlined,
  UndoOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { adminApi } from '@/lib/api';

type Role = 'VIEWER' | 'SUPPORT' | 'OPERATOR' | 'OWNER' | 'CASHIER';

interface TeamMember {
  id: string;
  email: string;
  name: string;
  role: Role;
  totpConfirmedAt: string | null;
  disabledAt: string | null;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  createdAt: string;
}

const ROLES: Array<{ value: Role; label: string; blurb: string }> = [
  { value: 'VIEWER', label: 'Viewer', blurb: 'Can read everything and change nothing.' },
  { value: 'SUPPORT', label: 'Support', blurb: 'Reads, and answers players.' },
  {
    value: 'OPERATOR',
    label: 'Operator',
    blurb: 'Runs the platform: games, economy, content, coin adjustments.',
  },
  { value: 'OWNER', label: 'Owner', blurb: 'Everything an operator can do, plus this page.' },
  {
    value: 'CASHIER',
    label: 'Deposit desk',
    // Not a rung on the ladder above: this one is narrower than Support in most
    // respects and wider in exactly one, which is why it is described by its job.
    blurb:
      'Deposits, players and alerts only. Can approve payments and block an account, ' +
      'and cannot reach the games, the economy, the content or this page. Cannot add ' +
      'Rupees to an account by hand.',
  },
];

const ROLE_COLOUR: Record<Role, string> = {
  VIEWER: 'default',
  SUPPORT: 'blue',
  OPERATOR: 'gold',
  OWNER: 'purple',
  CASHIER: 'cyan',
};

/**
 * Asks for the reason every team action is required to carry.
 *
 * Takes the modal and message instances rather than reaching for antd's static ones:
 * the static API is called outside React and never sees the dark theme, so it opens a
 * white dialog on a dark page.
 */
function askReason(
  modal: ModalApi,
  notify: MessageInstance,
  title: string,
  action: string,
  onConfirm: (reason: string) => Promise<void>,
) {
  let reason = '';
  modal.confirm({
    title,
    okText: action,
    okButtonProps: { danger: true },
    content: (
      <div style={{ marginTop: 12 }}>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          This goes in the audit log beside your name. Say why, for whoever reads it later.
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          placeholder="Left the company, laptop stolen, handing over…"
          onChange={(event) => {
            reason = event.target.value;
          }}
        />
      </div>
    ),
    async onOk() {
      if (reason.trim().length < 5) {
        notify.error('A reason of at least five characters is required');
        throw new Error('reason required');
      }
      await onConfirm(reason.trim());
    },
  });
}

export default function TeamPage() {
  const { message, modal } = App.useApp();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setMembers(await adminApi<TeamMember[]>('/admin/team'));
      setDenied(false);
    } catch (cause) {
      // The route is owner-only; anybody else gets told plainly rather than
      // shown an empty table that looks like nobody works here.
      setDenied(true);
      setMembers([]);
      void cause;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(work: Promise<unknown>, done: string) {
    try {
      await work;
      message.success(done);
      await load();
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'That did not work');
    }
  }

  async function invite(values: { email: string; name: string; role: Role }) {
    try {
      const result = await adminApi<{ temporaryPassword: string; admin: TeamMember }>(
        '/admin/team',
        { method: 'POST', body: JSON.stringify(values) },
      );
      setInviting(false);
      form.resetFields();
      await load();

      modal.success({
        title: `${result.admin.name} can now sign in`,
        width: 520,
        content: (
          <div style={{ marginTop: 12 }}>
            <Typography.Paragraph>
              Give them this password in person or over something private. It is shown once and is
              not stored anywhere readable — if it is lost, invite them again.
            </Typography.Paragraph>
            <Typography.Paragraph
              copyable={{ text: result.temporaryPassword }}
              code
              style={{ fontSize: 16 }}
            >
              {result.temporaryPassword}
            </Typography.Paragraph>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              They will set up an authenticator app the first time they sign in, and cannot reach
              anything until they have.
            </Typography.Paragraph>
          </div>
        ),
      });
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : 'Could not invite them');
    }
  }

  if (denied) {
    return (
      <div>
        <Typography.Title level={3}>Team</Typography.Title>
        <Alert
          type="warning"
          showIcon
          message="Owners only"
          description="These controls decide who else can sign in and what they can do, so they are limited to the owner role. Ask an owner if you need an account changed."
        />
      </div>
    );
  }

  const columns = [
    {
      title: 'Admin',
      dataIndex: 'name',
      render: (_: unknown, row: TeamMember) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.name}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {row.email}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Role',
      dataIndex: 'role',
      width: 190,
      render: (role: Role, row: TeamMember) => (
        <Select<Role>
          value={role}
          style={{ width: 160 }}
          options={ROLES.map((entry) => ({ value: entry.value, label: entry.label }))}
          onChange={(next) =>
            askReason(
              modal,
              message,
              `Make ${row.name} a ${next.toLowerCase()}?`,
              'Change role',
              async (reason) => {
                await run(
                  adminApi(`/admin/team/${row.id}/role`, {
                    method: 'PATCH',
                    body: JSON.stringify({ role: next, reason }),
                  }),
                  'Role changed — their sessions have ended',
                );
              },
            )
          }
        />
      ),
    },
    {
      title: 'State',
      width: 220,
      render: (_: unknown, row: TeamMember) => {
        const locked = row.lockedUntil && new Date(row.lockedUntil) > new Date();
        return (
          <Space size={4} wrap>
            {row.disabledAt ? <Tag color="red">Disabled</Tag> : <Tag color="green">Active</Tag>}
            {row.totpConfirmedAt ? (
              <Tag color={ROLE_COLOUR[row.role]}>2FA on</Tag>
            ) : (
              <Tooltip title="They have not finished setting up an authenticator, so they cannot reach anything yet.">
                <Tag color="orange">Enrolling</Tag>
              </Tooltip>
            )}
            {locked ? (
              <Tooltip
                title={`Too many failed sign-ins. Opens again ${new Date(row.lockedUntil as string).toLocaleTimeString()}.`}
              >
                <Tag color="volcano">Locked</Tag>
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: 'Last signed in',
      dataIndex: 'lastLoginAt',
      width: 150,
      render: (value: string | null) =>
        value ? (
          <Tooltip title={new Date(value).toLocaleString()}>
            <span>
              {new Date(value).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
              })}
              {', '}
              {new Date(value).toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </Tooltip>
        ) : (
          <Typography.Text type="secondary">Never</Typography.Text>
        ),
    },
    {
      title: '',
      width: 330,
      render: (_: unknown, row: TeamMember) => (
        <Space size={6} wrap={false}>
          <Button
            size="small"
            icon={<LogoutOutlined />}
            onClick={() =>
              askReason(
                modal,
                message,
                `Sign ${row.name} out everywhere?`,
                'Sign out',
                async (reason) => {
                  await run(
                    adminApi(`/admin/team/${row.id}/revoke-sessions`, {
                      method: 'POST',
                      body: JSON.stringify({ reason }),
                    }),
                    'Every session for that account has ended',
                  );
                },
              )
            }
          >
            Sign out
          </Button>

          {/* The way back for an account whose holder cannot change their own password
              — a deposit desk, issued to whoever is on shift. Without it a leaked
              password could only be dealt with by disabling the account outright. */}
          <Button
            size="small"
            icon={<KeyOutlined />}
            onClick={() =>
              askReason(
                modal,
                message,
                `Issue a new password for ${row.name}?`,
                'Reset password',
                async (reason) => {
                  try {
                    const result = await adminApi<{ temporaryPassword: string }>(
                      `/admin/team/${row.id}/reset-password`,
                      { method: 'POST', body: JSON.stringify({ reason }) },
                    );
                    await load();
                    modal.success({
                      title: `New password for ${row.name}`,
                      width: 520,
                      content: (
                        <div style={{ marginTop: 12 }}>
                          <Typography.Paragraph>
                            Give it to them in person or over something private. It is shown once
                            and is not stored anywhere readable — if it is lost, issue another.
                          </Typography.Paragraph>
                          <Typography.Paragraph
                            copyable={{ text: result.temporaryPassword }}
                            code
                            style={{ fontSize: 16 }}
                          >
                            {result.temporaryPassword}
                          </Typography.Paragraph>
                          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                            Every session they had open has ended.
                          </Typography.Paragraph>
                        </div>
                      ),
                    });
                  } catch (cause) {
                    message.error(
                      cause instanceof Error ? cause.message : 'Could not reset that password',
                    );
                  }
                },
              )
            }
          >
            Reset password
          </Button>

          <Button
            size="small"
            icon={<MobileOutlined />}
            onClick={() =>
              askReason(
                modal,
                message,
                `Reset two-factor for ${row.name}?`,
                'Reset 2FA',
                async (reason) => {
                  await run(
                    adminApi(`/admin/team/${row.id}/reset-totp`, {
                      method: 'POST',
                      body: JSON.stringify({ reason }),
                    }),
                    'They will set up an authenticator again on next sign-in',
                  );
                },
              )
            }
          >
            Reset 2FA
          </Button>

          {row.disabledAt ? (
            <Button
              size="small"
              icon={<UndoOutlined />}
              onClick={() =>
                askReason(modal, message, `Let ${row.name} back in?`, 'Enable', async (reason) => {
                  await run(
                    adminApi(`/admin/team/${row.id}/disabled`, {
                      method: 'PATCH',
                      body: JSON.stringify({ disabled: false, reason }),
                    }),
                    'That account is active again',
                  );
                })
              }
            >
              Enable
            </Button>
          ) : (
            <Button
              size="small"
              danger
              icon={<StopOutlined />}
              onClick={() =>
                askReason(modal, message, `Disable ${row.name}?`, 'Disable', async (reason) => {
                  await run(
                    adminApi(`/admin/team/${row.id}/disabled`, {
                      method: 'PATCH',
                      body: JSON.stringify({ disabled: true, reason }),
                    }),
                    'That account can no longer sign in',
                  );
                })
              }
            >
              Disable
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
        }}
      >
        <Typography.Title level={3} style={{ margin: 0 }}>
          Team
        </Typography.Title>
        <Button type="primary" icon={<UserAddOutlined />} onClick={() => setInviting(true)}>
          Invite an admin
        </Button>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Every change here is logged, and takes effect immediately"
        description="Changing a role, disabling an account or resetting two-factor ends that person's open sessions straight away rather than waiting for their token to expire. The last active owner cannot be disabled or demoted, so this page cannot lock everybody out."
      />

      <Card styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={members}
          columns={columns}
          pagination={false}
          // Without this the table sets the width of the page on a phone instead of
          // scrolling inside its own card, which is what every other table here does.
          scroll={{ x: 'max-content' }}
        />
      </Card>

      <Modal
        open={inviting}
        title="Invite an admin"
        okText="Create the account"
        onCancel={() => setInviting(false)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={invite} initialValues={{ role: 'VIEWER' }}>
          <Form.Item
            name="name"
            label="Name"
            rules={[{ required: true, min: 2, message: 'Who is this?' }]}
          >
            <Input placeholder="Priya Sharma" />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            rules={[{ required: true, type: 'email', message: 'A valid email, please' }]}
          >
            <Input placeholder="priya@example.com" />
          </Form.Item>
          <Form.Item name="role" label="Role">
            <Select
              options={ROLES.map((entry) => ({
                value: entry.value,
                label: (
                  <div>
                    <div>{entry.label}</div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {entry.blurb}
                    </Typography.Text>
                  </div>
                ),
              }))}
            />
          </Form.Item>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            A one-time password is generated and shown to you once. They set up their own
            authenticator the first time they sign in.
          </Typography.Text>
        </Form>
      </Modal>
    </div>
  );
}
