import type { Metadata } from "next";
import GalleryGrid from "./components/GalleryGrid";
import { fetchGalleryData } from "@/app/lib/data";

export const metadata: Metadata = {
  title: "Galería | Edward Barradas Studio",
  description: "Explora el archivo fotográfico completo y el portafolio editorial.",
  alternates: {
    canonical: "/gallery",
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    siteName: "Edward Barradas Studio",
    title: "Galería | Edward Barradas Studio",
    description:
      "Explora el archivo fotográfico completo y el portafolio editorial.",
    url: "/gallery",
    images: [
      {
        url: "/images/gallery1.jpg",
        alt: "Galería — Edward Barradas Studio",
      },
    ],
  },
};

export default async function GalleryPage() {
  const collections = await fetchGalleryData();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <GalleryGrid collections={collections} />
    </main>
  );
}
