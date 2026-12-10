import { notFound } from "next/navigation";
import { getAdminCollection, SANITY_DOC_ID_SCHEMA } from "@/app/lib/admin/collections";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";
import CollectionDetailClient from "./CollectionDetailClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminCollectionDetailPage({ params }: PageProps) {
  if (!isSanityWriteConfigured()) {
    return (
      <div className="border border-accent-wine/30 bg-accent-wine/5 p-6 text-sm text-accent-wine">
        Falta configurar <code>SANITY_API_WRITE_TOKEN</code> en el servidor.
      </div>
    );
  }

  const { id } = await params;
  const parsedId = SANITY_DOC_ID_SCHEMA.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const collection = await getAdminCollection(parsedId.data);
  if (!collection) {
    notFound();
  }

  return <CollectionDetailClient initialCollection={collection} />;
}
