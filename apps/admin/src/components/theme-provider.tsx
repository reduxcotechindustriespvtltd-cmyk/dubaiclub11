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
        algorithm: theme.darkAlgorithm,
        token: { colorPrimary: '#9333ea', colorWarning: '#e6aa28', borderRadius: 8 },
      }}
    >
      <App component={false}>{children}</App>
    </ConfigProvider>
  );
}
