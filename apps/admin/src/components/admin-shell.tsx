'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Avatar, Dropdown, Layout, Menu, Spin, Tag, Typography } from 'antd';
import {
  AppstoreOutlined,
  PictureOutlined,
  AuditOutlined,
  BellOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DollarOutlined,
  FileTextOutlined,
  LogoutOutlined,
  PercentageOutlined,
  PlayCircleOutlined,
  SafetyOutlined,
  SettingOutlined,
  SolutionOutlined,
  TeamOutlined,
  WalletOutlined,
  WarningOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { adminApi, getToken, setToken } from '@/lib/api';

/**
 * Grouped rather than one list of thirteen. The groups follow the job somebody came
 * here to do — watching the platform, running the games, publishing, keeping the
 * place locked — which is how an operator looks for a page.
 *
 * `owner` marks an entry the API refuses to anybody else; it is hidden rather than
 * shown and then rejected. The hiding is a courtesy, not the control — the route
 * checks the role regardless.
 */
const GROUPS: Array<{
  label: string;
  items: Array<{ key: string; icon: React.ReactNode; label: string; owner?: boolean }>;
}> = [
  {
    label: 'Overview',
    items: [
      { key: '/', icon: <DashboardOutlined />, label: 'Dashboard' },
      { key: '/reports', icon: <SettingOutlined />, label: 'Reports' },
      { key: '/audit', icon: <AuditOutlined />, label: 'Audit log' },
    ],
  },
  {
    label: 'Players',
    items: [
      { key: '/users', icon: <TeamOutlined />, label: 'Players' },
      // The one screen that credits a wallet from outside a game, so it sits with the
      // people it affects rather than among the game settings.
      { key: '/deposits', icon: <WalletOutlined />, label: 'Deposits' },
      { key: '/alerts', icon: <WarningOutlined />, label: 'Alerts' },
    ],
  },
  {
    label: 'Games',
    items: [
      { key: '/games', icon: <PlayCircleOutlined />, label: 'Games' },
      { key: '/catalogue', icon: <AppstoreOutlined />, label: 'Catalogue' },
      { key: '/payouts', icon: <PercentageOutlined />, label: 'Payouts' },
      { key: '/rounds', icon: <DatabaseOutlined />, label: 'Rounds' },
      { key: '/economy', icon: <DollarOutlined />, label: 'Economy' },
    ],
  },
  {
    label: 'Content',
    items: [
      { key: '/banners', icon: <PictureOutlined />, label: 'Banners' },
      { key: '/content', icon: <FileTextOutlined />, label: 'Pages' },
      { key: '/notifications', icon: <BellOutlined />, label: 'Notifications' },
    ],
  },
  {
    label: 'Access',
    items: [
      { key: '/team', icon: <SolutionOutlined />, label: 'Team', owner: true },
      { key: '/security', icon: <SafetyOutlined />, label: 'Your account' },
    ],
  },
];

const ALL_KEYS = GROUPS.flatMap((group) => group.items.map((item) => item.key));

const SIDER_WIDTH = 220;
/** Wide enough for the icon and its hit target; the labels become tooltips. */
const RAIL_WIDTH = 72;
const HEADER_HEIGHT = 64;
/** antd's own collapse trigger, pinned to the bottom of the sider. */
const TRIGGER_HEIGHT = 48;
const COLLAPSED_KEY = 'gz-admin-sidebar-collapsed';

interface Me {
  id: string;
  email: string;
  role: string;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(true);
  const [collapsed, setCollapsed] = useState(false);

  // Read once on mount rather than in the initial state, so the server and the first
  // client render agree and React does not complain about the mismatch.
  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === 'true');
  }, []);

  /**
   * antd calls this for two different reasons and they must not be treated alike.
   *
   * A `responsive` call is the window crossing the breakpoint, and it fires on mount
   * as well — including with `false` on a wide screen, which would overwrite a stored
   * preference every single page load. So a narrow window may collapse the rail, but
   * a wide one is not allowed to undo a collapse somebody asked for, and neither is
   * written down. Only the trigger is a decision worth remembering.
   */
  function toggle(next: boolean, type?: 'clickTrigger' | 'responsive'): void {
    if (type === 'responsive') {
      if (next) setCollapsed(true);
      return;
    }
    setCollapsed(next);
    window.localStorage.setItem(COLLAPSED_KEY, String(next));
  }

  const isLogin = pathname === '/login';

  useEffect(() => {
    if (isLogin) {
      setChecking(false);
      return;
    }
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    adminApi<Me>('/admin/auth/me')
      .then(setMe)
      .catch(() => router.replace('/login'))
      .finally(() => setChecking(false));
  }, [isLogin, router, pathname]);

  if (isLogin) return <>{children}</>;

  if (checking) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  const selected =
    ALL_KEYS.filter((key) => key !== '/' && pathname.startsWith(key)).sort(
      (a, b) => b.length - a.length,
    )[0] ?? '/';

  const visible = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.owner || me?.role === 'OWNER'),
  })).filter((group) => group.items.length > 0);

  const entry = (item: (typeof GROUPS)[number]['items'][number]) => ({
    key: item.key,
    icon: item.icon,
    // The plain string is what the collapsed rail shows as a tooltip; the link is
    // what gets rendered when there is room for a label.
    title: item.label,
    label: <Link href={item.key}>{item.label}</Link>,
  });

  // Collapsed, a group heading is a word squeezed into seventy pixels. The groups
  // survive as separators instead, so the shape of the menu is still readable.
  const items = collapsed
    ? visible.flatMap((group, index) =>
        index === 0
          ? group.items.map(entry)
          : [
              { type: 'divider' as const, key: `divider-${group.label}` },
              ...group.items.map(entry),
            ],
      )
    : visible.map((group) => ({
        key: group.label,
        type: 'group' as const,
        label: group.label,
        children: group.items.map(entry),
      }));

  const railOffset = collapsed ? RAIL_WIDTH : SIDER_WIDTH;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider
        collapsible
        collapsed={collapsed}
        onCollapse={toggle}
        breakpoint="lg"
        width={SIDER_WIDTH}
        collapsedWidth={RAIL_WIDTH}
        style={{
          // Fixed rather than in the flow: the menu stays put while a long table
          // scrolls beside it, and scrolls on its own if it ever outgrows the window.
          position: 'fixed',
          insetInlineStart: 0,
          top: 0,
          bottom: 0,
          overflow: 'auto',
          zIndex: 20,
        }}
      >
        <div
          style={{
            padding: collapsed ? '16px 8px' : 16,
            textAlign: collapsed ? 'center' : 'start',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
          }}
        >
          <Typography.Text strong style={{ fontSize: 16 }}>
            {collapsed ? 'DC11' : 'Dubai Club 11'}
          </Typography.Text>
          {collapsed ? null : (
            <>
              <br />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Admin
              </Typography.Text>
            </>
          )}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selected]}
          items={items}
          // The collapse trigger is pinned to the bottom of the sider. Without this the
          // last entry scrolls underneath it on a short window and cannot be clicked.
          style={{ paddingBottom: TRIGGER_HEIGHT, borderInlineEnd: 0 }}
        />
      </Layout.Sider>

      <Layout
        style={{
          marginInlineStart: railOffset,
          transition: 'margin-inline-start 0.2s',
        }}
      >
        <Layout.Header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            height: HEADER_HEIGHT,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 12,
            paddingInline: 24,
          }}
        >
          {me ? <Tag color="purple">{me.role}</Tag> : null}
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'account',
                  icon: <SafetyOutlined />,
                  label: <Link href="/security">Your account</Link>,
                },
                { type: 'divider' as const, key: 'divider' },
                {
                  key: 'out',
                  icon: <LogoutOutlined />,
                  danger: true,
                  label: 'Sign out',
                  onClick: () => {
                    setToken(null);
                    router.replace('/login');
                  },
                },
              ],
            }}
          >
            <span style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Avatar size="small" icon={<UserOutlined />} />
              <Typography.Text type="secondary">{me?.email ?? 'Account'}</Typography.Text>
            </span>
          </Dropdown>
        </Layout.Header>
        {/* `minWidth: 0` is what actually lets the tables inside scroll. A flex child
            defaults to min-content width, so without it a wide table stretches this
            column instead of scrolling within it, and the whole page gains a sidebar-
            detaching horizontal scrollbar on a narrow screen. The padding eases off on
            small screens, where 24px each side is a meaningful share of the width. */}
        <Layout.Content
          style={{ padding: 'clamp(12px, 3vw, 24px)', minWidth: 0, overflowX: 'hidden' }}
        >
          {children}
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
