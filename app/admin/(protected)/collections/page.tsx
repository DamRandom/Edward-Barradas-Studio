import { listAdminCollections } from "@/app/lib/admin/collections";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";
import CollectionsClient from "./CollectionsClient";

export const dynamic = "force-dynamic";

export default async function AdminCollectionsPage() {
  if (!isSanityWriteConfigured()) {
    return (
      <div className="border border-accent-wine/30 bg-accent-wine/5 p-6 text-sm text-accent-wine">
        Falta configurar <code>SANITY_API_WRITE_TOKEN</code> en el servidor.
      </div>
    );
  }

  const collections = await listAdminCollections();
  return <CollectionsClient initialCollections={collections} />;
}
