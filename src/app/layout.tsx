import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'מפעל הסרטונים' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='he' dir='rtl'>
      <head>
        <link rel='stylesheet' href='https://fonts.googleapis.com/css2?family=Assistant:wght@400;700&family=Heebo:wght@400;700;900&family=Rubik:wght@400;700&display=swap' />
      </head>
      <body>{children}</body>
    </html>
  );
}
