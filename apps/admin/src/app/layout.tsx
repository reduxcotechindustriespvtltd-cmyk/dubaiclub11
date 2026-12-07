import type { Metadata } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ThemeProvider } from '@/components/theme-provider';
import { AdminShell } from '@/components/admin-shell';

export const metadata: Metadata = {
  title: 'Dubai Club 11 Admin',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <AntdRegistry>
          <ThemeProvider>
            <AdminShell>{children}</AdminShell>
          </ThemeProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
