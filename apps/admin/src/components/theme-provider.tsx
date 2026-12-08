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
        token: {
          colorPrimary: '#9333ea',
          colorWarning: '#e6aa28',
          borderRadius: 8,
          // antd's dark layout background is pure black, which on a phone in daylight
          // turns every card into a floating rectangle and every piece of secondary
          // text into something you squint at. A lifted ground and brighter text are
          // the difference between a screen somebody can work from and one they
          // complain about.
          colorBgLayout: '#101117',
          colorText: 'rgba(255, 255, 255, 0.94)',
          colorTextSecondary: 'rgba(255, 255, 255, 0.78)',
          colorTextDescription: 'rgba(255, 255, 255, 0.70)',
          colorTextTertiary: 'rgba(255, 255, 255, 0.62)',
        },
      }}
    >
      <App component={false}>{children}</App>
    </ConfigProvider>
  );
}
