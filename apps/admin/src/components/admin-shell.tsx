'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Layout, Menu, Spin, Tag, Typography } from 'antd';
import {
  AppstoreOutlined,
  PictureOutlined,
  AuditOutlined,
  BellOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DollarOutlined,
  FileTextOutlined,
  PlayCircleOutlined,
  SettingOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { adminApi, getToken, setToken } from '@/lib/api';

const ITEMS = [
  { key: '/', icon: <DashboardOutlined />, label: 'Dashboard' },
  { key: '/users', icon: <TeamOutlined />, label: 'Players' },
  { key: '/games', icon: <PlayCircleOutlined />, label: 'Games' },
  { key: '/catalogue', icon: <AppstoreOutlined />, label: 'Catalogue' },
  { key: '/banners', icon: <PictureOutlined />, label: 'Banners' },
  { key: '/rounds', icon: <DatabaseOutlined />, label: 'Rounds' },
  { key: '/economy', icon: <DollarOutlined />, label: 'Economy' },
  { key: '/content', icon: <FileTextOutlined />, label: 'Content' },
  { key: '/notifications', icon: <BellOutlined />, label: 'Notifications' },
  { key: '/reports', icon: <SettingOutlined />, label: 'Reports' },
  { key: '/audit', icon: <AuditOutlined />, label: 'Audit log' },
];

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
          selectedKeys={[ITEMS.find((i) => i.key !== '/' && pathname.startsWith(i.key))?.key ?? '/']}
          items={ITEMS.map((item) => ({
            key: item.key,
            icon: item.icon,
            label: <Link href={item.key}>{item.label}</Link>,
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
          {me ? (
            <>
              <Typography.Text type="secondary">{me.email}</Typography.Text>
              <Tag color="purple">{me.role}</Tag>
            </>
          ) : null}
          <a
            onClick={() => {
              setToken(null);
              router.replace('/login');
            }}
            style={{ cursor: 'pointer' }}
          >
            Sign out
          </a>
        </Layout.Header>
        <Layout.Content style={{ padding: 24 }}>{children}</Layout.Content>
      </Layout>
    </Layout>
  );
}
