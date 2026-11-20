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
    items: [{ key: '/users', icon: <TeamOutlined />, label: 'Players' }],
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

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider breakpoint="lg" collapsedWidth={0} width={220}>
        <div style={{ padding: 16 }}>
          <Typography.Text strong style={{ fontSize: 16 }}>
            GameZone
          </Typography.Text>
          <br />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Admin
          </Typography.Text>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[
            ALL_KEYS.filter((key) => key !== '/' && pathname.startsWith(key)).sort(
              (a, b) => b.length - a.length,
            )[0] ?? '/',
          ]}
          items={GROUPS.map((group) => ({
            key: group.label,
            type: 'group' as const,
            label: group.label,
            children: group.items
              .filter((item) => !item.owner || me?.role === 'OWNER')
              .map((item) => ({
                key: item.key,
                icon: item.icon,
                label: <Link href={item.key}>{item.label}</Link>,
              })),
          }))}
        />
      </Layout.Sider>

      <Layout>
        <Layout.Header
          style={{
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
        <Layout.Content style={{ padding: 24 }}>{children}</Layout.Content>
      </Layout>
    </Layout>
  );
}
