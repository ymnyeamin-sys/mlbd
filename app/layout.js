import './globals.css';

export const metadata = {
  title: 'MovieLinkBD — Search & Stream',
  description: 'Search MovieLinkBD titles, view details, stream videos and access available downloads.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
