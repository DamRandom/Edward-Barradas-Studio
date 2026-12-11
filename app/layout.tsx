import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
});

function getMetadataBase(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return new URL(configured);

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) return new URL(`https://${vercelProd}`);

  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: "Edward Barradas Studio | Fotografía & Arte",
  description: "Fotografía, Arte Visual y Estética Editorial por Edward Barradas.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    siteName: "Edward Barradas Studio",
    title: "Edward Barradas Studio | Fotografía & Arte",
    description:
      "Fotografía, Arte Visual y Estética Editorial por Edward Barradas.",
    url: "/",
    images: [
      {
        url: "/images/gallery1.jpg",
        alt: "Edward Barradas Studio — Fotografía y Arte Visual",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Edward Barradas Studio | Fotografía & Arte",
    description:
      "Fotografía, Arte Visual y Estética Editorial por Edward Barradas.",
    images: ["/images/gallery1.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="scroll-smooth">
      <body
        className={`${inter.variable} ${playfair.variable} font-sans antialiased min-h-screen bg-background text-foreground overflow-x-hidden`}
      >
        {children}
      </body>
    </html>
  );
}
