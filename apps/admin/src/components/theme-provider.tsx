'use client';

import { ConfigProvider, theme } from 'antd';

/**
 * antd's ConfigProvider is client-only, so it cannot be used directly from the root
 * layout (a server component). This thin wrapper is the boundary.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: { colorPrimary: '#8b5cf6', borderRadius: 8 },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
