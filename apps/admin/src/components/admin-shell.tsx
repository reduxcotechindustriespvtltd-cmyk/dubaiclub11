'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Avatar, Button, Drawer, Dropdown, Layout, Menu, Spin, Tag, Typography } from 'antd';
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
  MenuOutlined,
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

const ALL_ITEMS = GROUPS.flatMap((group) => group.items);
const ALL_KEYS = ALL_ITEMS.map((item) => item.key);

/** The menu entry a path belongs to: the longest key it starts with, else the dashboard. */
function selectedKey(path: string): string {
  return (
    ALL_KEYS.filter((key) => key !== '/' && path.startsWith(key)).sort(
      (a, b) => b.length - a.length,
    )[0] ?? '/'
  );
}

/**
 * The pages a scoped role can open, mirroring the route list the API enforces.
 *
 * This is navigation, not security. The API refuses every route a role has no
 * business on whether or not this list agrees; what it does is stop somebody being
 * shown a menu full of pages that answer "that is not part of what this account can
 * do". A role missing from here sees the whole panel, as before.
 */
const ROLE_PAGES: Record<string, readonly string[]> = {
  CASHIER: ['/deposits', '/users', '/alerts', '/security'],
};

/** Whether a path belongs to a page the role may open. */
function allowedPage(role: string | undefined, path: string): boolean {
  const pages = role ? ROLE_PAGES[role] : undefined;
  if (!pages) return true;
  return pages.some((page) => path === page || path.startsWith(`${page}/`));
}

const SIDER_WIDTH = 220;
/** Wide enough for the icon and its hit target; the labels become tooltips. */
const RAIL_WIDTH = 72;
const HEADER_HEIGHT = 64;
/** antd's own collapse trigger, pinned to the bottom of the sider. */
const TRIGGER_HEIGHT = 48;
const COLLAPSED_KEY = 'gz-admin-sidebar-collapsed';
/** The menu's ground, matched by the drawer so the menu looks like itself either way. */
const MENU_BG = '#ffffff';

/**
 * Which layout applies is decided in CSS rather than in JavaScript.
 *
 * Measuring the window in React means the server renders one layout and the browser
 * corrects it a moment later — a visible jump on every page load, and a hydration
 * mismatch to go with it. A media query has no such opinion: the right layout is the
 * one that paints, first time.
 *
 * The breakpoint is 992px, antd's `lg`, so this agrees with the rest of the panel.
 */
const RESPONSIVE_CSS = `
@media (max-width: 991px) {
  .gz-sider { display: none !important; }
  .gz-main { margin-inline-start: 0 !important; }
  .gz-menu-trigger { display: inline-flex !important; }
  .gz-header { padding-inline: 12px !important; }
}
@media (min-width: 992px) {
  .gz-menu-trigger { display: none !important; }
}
`;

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
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Read once on mount rather than in the initial state, so the server and the first
  // client render agree and React does not complain about the mismatch.
  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === 'true');
  }, []);

  // A menu that stays open over the page somebody just asked for is a menu in the way.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  /**
   * Name the tab after the page you are on.
   *
   * Every page here is a client component and so cannot export Next's `metadata`,
   * which left all thirteen sharing one title: somebody with the panel open in four
   * tabs had four tabs reading "Dubai Club 11 Admin". The menu already knows what
   * each page is called, so the title comes from there and cannot drift from the
   * label beside it.
   */
  useEffect(() => {
    const name = ALL_ITEMS.find((item) => item.key === selectedKey(pathname))?.label;
    document.title = name ? `${name} · Dubai Club 11 Admin` : 'Dubai Club 11 Admin';
  }, [pathname]);

  // Signing in lands everybody on the dashboard, which a scoped role cannot read. Put
  // them on the first page of their own job instead of a screen full of refusals.
  useEffect(() => {
    if (!me || allowedPage(me.role, pathname)) return;
    const home = ROLE_PAGES[me.role]?.[0];
    if (home) router.replace(home);
  }, [me, pathname, router]);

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

  const selected = selectedKey(pathname);

  const visible = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => (!item.owner || me?.role === 'OWNER') && allowedPage(me?.role, item.key),
    ),
  })).filter((group) => group.items.length > 0);

  const entry = (item: (typeof GROUPS)[number]['items'][number]) => ({
    key: item.key,
    icon: item.icon,
    // The plain string is what the collapsed rail shows as a tooltip; the link is
    // what gets rendered when there is room for a label.
    title: item.label,
    label: <Link href={item.key}>{item.label}</Link>,
  });

  /** The menu with its group headings, which is what the drawer and the wide rail show. */
  const grouped = visible.map((group) => ({
    key: group.label,
    type: 'group' as const,
    label: group.label,
    children: group.items.map(entry),
  }));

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
    : grouped;

  const railOffset = collapsed ? RAIL_WIDTH : SIDER_WIDTH;

  const wordmark = (short: boolean) => (
    <div
      style={{
        padding: short ? '16px 8px' : 16,
        textAlign: short ? 'center' : 'start',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }}
    >
      <Typography.Text strong style={{ fontSize: 16 }}>
        {short ? 'DC11' : 'Dubai Club 11'}
      </Typography.Text>
      {short ? null : (
        <>
          <br />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Admin
          </Typography.Text>
        </>
      )}
    </div>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <style>{RESPONSIVE_CSS}</style>

      <Layout.Sider
        className="gz-sider"
        // antd's Sider and Header both carry their own dark ground regardless of the
        // algorithm, so a light panel with the defaults left alone ends up white
        // everywhere except the two bars framing it.
        theme="light"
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
          borderInlineEnd: '1px solid rgba(0, 0, 0, 0.06)',
        }}
      >
        {wordmark(collapsed)}
        <Menu
          theme="light"
          mode="inline"
          selectedKeys={[selected]}
          items={items}
          // The collapse trigger is pinned to the bottom of the sider. Without this the
          // last entry scrolls underneath it on a short window and cannot be clicked.
          style={{ paddingBottom: TRIGGER_HEIGHT, borderInlineEnd: 0 }}
        />
      </Layout.Sider>

      {/* On a phone the same menu lives behind the header's button. It is the one
          menu rendered twice rather than two menus to keep in step: both are built
          from GROUPS above, so an entry added there appears in both. */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        placement="left"
        width={Math.min(SIDER_WIDTH + 40, 300)}
        closable={false}
        styles={{ body: { padding: 0, background: MENU_BG } }}
      >
        {wordmark(false)}
        <Menu
          theme="light"
          mode="inline"
          selectedKeys={[selected]}
          items={grouped}
          style={{ borderInlineEnd: 0, background: MENU_BG }}
        />
      </Drawer>

      <Layout
        className="gz-main"
        style={{
          marginInlineStart: railOffset,
          transition: 'margin-inline-start 0.2s',
        }}
      >
        {/* Deliberately not sticky. A fixed bar costs a phone sixty-four pixels of a
            screen that has few to spare, and the pages underneath are tables somebody
            scrolls through — the header has nothing they need on the way down. */}
        <Layout.Header
          className="gz-header"
          style={{
            height: HEADER_HEIGHT,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            paddingInline: 24,
            background: MENU_BG,
            // The one line that keeps the bar from dissolving into the page now that
            // both are white.
            borderBottom: '1px solid rgba(0, 0, 0, 0.06)',
          }}
        >
          <Button
            className="gz-menu-trigger"
            type="text"
            aria-label="Open the menu"
            icon={<MenuOutlined style={{ fontSize: 18 }} />}
            onClick={() => setDrawerOpen(true)}
            style={{ display: 'none' }}
          />

          <span style={{ flex: 1 }} />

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
              {/* The address is the first thing to go when the bar is tight: the
                  avatar still opens the same menu, and who you are signed in as is
                  one tap away on the account page. */}
              <Typography.Text
                type="secondary"
                ellipsis
                style={{ maxWidth: '38vw', display: 'inline-block' }}
              >
                {me?.email ?? 'Account'}
              </Typography.Text>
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
