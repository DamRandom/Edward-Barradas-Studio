import { listAdminCollections } from "@/app/lib/admin/collections";
import { isBlobStagingConfigured } from "@/app/lib/admin/uploads";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";
import BulkPhotosClient from "./BulkPhotosClient";

export const dynamic = "force-dynamic";

export default async function AdminPhotosPage() {
  const sanityReady = isSanityWriteConfigured();
  const blobReady = isBlobStagingConfigured();
  const collections = sanityReady ? await listAdminCollections() : [];

  return (
    <BulkPhotosClient
      collections={collections}
      sanityReady={sanityReady}
      blobReady={blobReady}
    />
  );
}
