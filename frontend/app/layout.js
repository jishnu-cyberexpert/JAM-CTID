import './globals.css';

export const metadata = {
  title: 'Cyber Threat Intelligence Portal | Kerala Police Cyberdome',
  description: 'Authorized cyber threat monitoring dashboard for Kerala Police. Real-time threat intelligence, asset exposure monitoring, and AI-powered security analytics.',
  keywords: 'cyber threat intelligence, Kerala Police, Cyberdome, attack surface monitoring, CISA KEV, CVE',
  authors: [{ name: 'Kerala Police Cyberdome' }],
  robots: 'noindex, nofollow',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%230f172a'/><text x='6' y='23' font-size='20'>🛡️</text></svg>" />
      </head>
      <body>{children}</body>
    </html>
  );
}
