import Link from "next/link";
import SanityImage from "@/app/components/ui/SanityImage";
import { listAdminCollections } from "@/app/lib/admin/collections";
import {
  listAdminInstagramPosts,
  PUBLIC_INSTAGRAM_DISPLAY_LIMIT,
} from "@/app/lib/admin/instagram";
import { getCurrentAdminSession } from "@/app/lib/admin/session";
import { getAdminSiteSettings } from "@/app/lib/admin/site-settings";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

export const dynamic = "force-dynamic";

function formatDate(iso?: string): string {
  if (!iso) return "Sin fecha";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-PE", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default async function AdminDashboardPage() {
  const session = await getCurrentAdminSession();
  const sanityReady = isSanityWriteConfigured();

  const [collections, instagramPosts, siteSettings] = sanityReady
    ? await Promise.all([
        listAdminCollections(),
        listAdminInstagramPosts(),
        getAdminSiteSettings(),
      ])
    : [[], [], null];

  const totalPhotos = collections.reduce((sum, col) => sum + col.photoCount, 0);
  const myChoiceCollection = collections.find((col) => col.isMyChoice);
  const activeInstagramCount = instagramPosts.filter((p) => p.isActive).length;
  const visibleInstagramCount = Math.min(
    activeInstagramCount,
    PUBLIC_INSTAGRAM_DISPLAY_LIMIT
  );
  const customSiteImagesCount = [
    siteSettings?.heroImage?.url,
    siteSettings?.aboutPortrait?.url,
    siteSettings?.aboutBackground?.url,
  ].filter(Boolean).length;

  const recentCollections = collections.slice(0, 5);

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
            Panel de Control
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
            Bienvenido, {session?.username ?? "Administrador"}
          </h1>
          <p className="mt-2 text-xs text-foreground/60">
            Resumen en tiempo real del contenido publicado en Edward Barradas Studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/photos"
            className="bg-foreground text-background px-4 py-2.5 text-[10px] uppercase tracking-[0.28em] hover:bg-foreground/90 transition-colors"
          >
            + Subir fotografías
          </Link>
          <Link
            href="/admin/collections"
            className="border border-black/20 px-4 py-2.5 text-[10px] uppercase tracking-[0.26em] text-foreground hover:bg-foreground hover:text-background transition-colors"
          >
            Ver colecciones
          </Link>
        </div>
      </header>

      {!sanityReady && (
        <div className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine">
          Falta configurar <code>SANITY_API_WRITE_TOKEN</code> en el servidor.
        </div>
      )}

      {/* Live Metrics */}
      <section aria-label="Estadísticas de contenido">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/admin/collections"
            className="group border border-black/10 bg-[#faf7f2] p-5 hover:border-accent-gold transition-colors"
          >
            <p className="text-[9px] uppercase tracking-[0.3em] text-foreground/45">
              Colecciones
            </p>
            <p className="mt-2 font-serif text-3xl font-light text-foreground group-hover:text-accent-gold transition-colors">
              {collections.length}
            </p>
            <p className="mt-1.5 text-[11px] text-foreground/60">
              {myChoiceCollection
                ? `Fijada en inicio: "${myChoiceCollection.name}"`
                : "Inicio usa las 3 más recientes"}
            </p>
          </Link>

          <Link
            href="/admin/photos"
            className="group border border-black/10 bg-[#faf7f2] p-5 hover:border-accent-gold transition-colors"
          >
            <p className="text-[9px] uppercase tracking-[0.3em] text-foreground/45">
              Fotografías
            </p>
            <p className="mt-2 font-serif text-3xl font-light text-foreground group-hover:text-accent-gold transition-colors">
              {totalPhotos}
            </p>
            <p className="mt-1.5 text-[11px] text-foreground/60">
              Referencias publicadas en colecciones
            </p>
          </Link>

          <Link
            href="/admin/instagram"
            className="group border border-black/10 bg-[#faf7f2] p-5 hover:border-accent-gold transition-colors"
          >
            <p className="text-[9px] uppercase tracking-[0.3em] text-foreground/45">
              Diario de Instagram
            </p>
            <p className="mt-2 font-serif text-3xl font-light text-foreground group-hover:text-accent-gold transition-colors">
              {visibleInstagramCount} / {PUBLIC_INSTAGRAM_DISPLAY_LIMIT}
            </p>
            <p className="mt-1.5 text-[11px] text-foreground/60">
              {activeInstagramCount} activas · {instagramPosts.length} totales
            </p>
          </Link>

          <Link
            href="/admin/settings"
            className="group border border-black/10 bg-[#faf7f2] p-5 hover:border-accent-gold transition-colors"
          >
            <p className="text-[9px] uppercase tracking-[0.3em] text-foreground/45">
              Sitio Web
            </p>
            <p className="mt-2 font-serif text-3xl font-light text-foreground group-hover:text-accent-gold transition-colors">
              {customSiteImagesCount} / 3
            </p>
            <p className="mt-1.5 text-[11px] text-foreground/60">
              Imágenes globales personalizadas en Sanity
            </p>
          </Link>
        </div>
      </section>

      {/* Recent Collections + Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 border border-black/10 bg-[#faf7f2] p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-black/10 pb-3">
            <h2 className="font-serif text-xl font-light text-foreground">
              Colecciones Recientes
            </h2>
            <Link
              href="/admin/collections"
              className="text-[10px] uppercase tracking-[0.25em] text-accent-gold hover:underline"
            >
              Ver todas →
            </Link>
          </div>

          {recentCollections.length === 0 ? (
            <p className="py-6 text-xs text-foreground/50">
              Aún no hay colecciones publicadas en Sanity.
            </p>
          ) : (
            <ul className="divide-y divide-black/10">
              {recentCollections.map((col) => (
                <li
                  key={col._id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-12 h-12 shrink-0 bg-black/5 border border-black/10 overflow-hidden">
                      {col.coverImage?.url ? (
                        <SanityImage
                          image={col.coverImage}
                          alt={col.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-base text-foreground truncate">
                        {col.name}
                      </p>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-foreground/50">
                        {col.photoCount}{" "}
                        {col.photoCount === 1 ? "foto" : "fotos"} ·{" "}
                        {formatDate(col.publishedAt ?? col._createdAt)}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/admin/collections/${col._id}`}
                    className="shrink-0 border border-black/15 px-3 py-1.5 text-[9px] uppercase tracking-[0.24em] text-foreground/80 hover:bg-foreground hover:text-background transition-colors"
                  >
                    Gestionar
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-4 border border-black/10 bg-[#faf7f2] p-6 space-y-4">
          <h2 className="font-serif text-xl font-light text-foreground border-b border-black/10 pb-3">
            Accesos Directos
          </h2>

          <div className="space-y-2.5 text-[11px] uppercase tracking-[0.22em]">
            <Link
              href="/admin/photos"
              className="block border border-black/10 bg-background px-4 py-3 text-foreground hover:border-accent-gold transition-colors"
            >
              Carga masiva de fotos →
            </Link>
            <Link
              href="/admin/settings"
              className="block border border-black/10 bg-background px-4 py-3 text-foreground hover:border-accent-gold transition-colors"
            >
              Imágenes de portada y Sobre mí →
            </Link>
            <Link
              href="/admin/instagram"
              className="block border border-black/10 bg-background px-4 py-3 text-foreground hover:border-accent-gold transition-colors"
            >
              Administrar Instagram →
            </Link>
            <Link
              href="/admin/account"
              className="block border border-black/10 bg-background px-4 py-3 text-foreground hover:border-accent-gold transition-colors"
            >
              Cuenta y sesión →
            </Link>
            <Link
              href="/studio"
              target="_blank"
              rel="noopener noreferrer"
              className="block border border-dashed border-black/15 px-4 py-3 text-foreground/60 hover:text-foreground transition-colors"
            >
              Sanity Studio (respaldo) ↗
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
