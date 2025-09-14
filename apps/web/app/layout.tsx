import '../styles/globals.css';
import React from 'react';

export const metadata = {
  title: 'Agent Operator Console',
  description: 'Runs, steps, and artifacts',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
