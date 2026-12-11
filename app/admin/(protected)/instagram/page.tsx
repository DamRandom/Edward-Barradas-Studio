import { getAdminInstagramSlotsState } from "@/app/lib/admin/instagram";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";
import InstagramClient from "./InstagramClient";

export const dynamic = "force-dynamic";

export default async function AdminInstagramPage() {
  if (!isSanityWriteConfigured()) {
    return (
      <div className="border border-accent-wine/30 bg-accent-wine/5 p-6 text-sm text-accent-wine">
        Falta configurar <code>SANITY_API_WRITE_TOKEN</code> en el servidor.
      </div>
    );
  }

  const { posts, integrity } = await getAdminInstagramSlotsState();
  return <InstagramClient initialPosts={posts} initialIntegrity={integrity} />;
}
