'use client';

import { App, ConfigProvider, theme } from 'antd';

/**
 * antd's ConfigProvider is client-only, so it cannot be used directly from the root
 * layout (a server component). This thin wrapper is the boundary.
 *
 * `App` wraps it because antd's static `Modal.confirm`, `message.success` and friends
 * are called outside React and so never see this provider — they render in the default
 * light theme on top of a dark page. Components take `modal` and `message` from
 * `App.useApp()` instead, which do see it.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
        token: {
          colorPrimary: '#9333ea',
          colorWarning: '#e6aa28',
          borderRadius: 8,
          // A warm off-white rather than antd's default grey, so a white card still
          // reads as a card against the page behind it. Pure white on both would
          // leave the tables floating with no edge to them.
          colorBgLayout: '#f6f6f9',
          // Darker than antd's defaults across the board. The secondary text here is
          // figures and timestamps somebody works from rather than decoration, and
          // the stock 45%-black reads as switched off.
          colorText: 'rgba(0, 0, 0, 0.88)',
          colorTextSecondary: 'rgba(0, 0, 0, 0.70)',
          colorTextDescription: 'rgba(0, 0, 0, 0.62)',
          colorTextTertiary: 'rgba(0, 0, 0, 0.55)',
        },
      }}
    >
      <App component={false}>{children}</App>
    </ConfigProvider>
  );
}
