import type { ReactNode } from 'react';
import './globals.css';

// Read APP_NAME when the app runs, not when it is built.
export const dynamic = 'force-dynamic';
export const generateMetadata = () => ({ title: process.env.APP_NAME });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>{process.env.APP_NAME}</header>
        <main>{children}</main>
      </body>
    </html>
  );
}
