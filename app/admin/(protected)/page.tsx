import Link from "next/link";
import SanityImage from "@/app/components/ui/SanityImage";
import { listAdminCollections } from "@/app/lib/admin/collections";
import { getAdminSiteSettings } from "@/app/lib/admin/site-settings";
import { isSanityWriteConfigured } from "@/sanity/lib/writeClient";

export const dynamic = "force-dynamic";

function formatFullDate(iso?: string): string {
  if (!iso) return "Sin fecha";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default async function AdminDashboardPage() {
  const sanityReady = isSanityWriteConfigured();

  const [collections, siteSettings] = sanityReady
    ? await Promise.all([listAdminCollections(), getAdminSiteSettings()])
    : [[], null];

  const totalPhotos = collections.reduce((sum, col) => sum + col.photoCount, 0);
  const myChoiceCollection = collections.find((col) => col.isMyChoice);
  const customSiteImagesCount = [
    siteSettings?.heroImage?.url,
    siteSettings?.aboutPortrait?.url,
    siteSettings?.aboutBackground?.url,
  ].filter(Boolean).length;

  const recentCollections = collections.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Primary Actions */}
      <div className="grid grid-cols-2 gap-3 sm:inline-grid sm:w-auto sm:min-w-[400px]">
        <Link
          href="/admin/photos"
          className="flex items-center justify-center text-center bg-foreground text-background border border-foreground px-2.5 sm:px-4 py-3 text-[9px] min-[390px]:text-[10px] uppercase tracking-[0.12em] min-[390px]:tracking-[0.18em] sm:tracking-[0.24em] leading-tight whitespace-nowrap hover:bg-foreground/90 transition-colors"
        >
          Subir fotografías
        </Link>
        <Link
          href="/admin/collections"
          className="flex items-center justify-center text-center border border-black/20 bg-[#faf7f2] px-2.5 sm:px-4 py-3 text-[9px] min-[390px]:text-[10px] uppercase tracking-[0.12em] min-[390px]:tracking-[0.18em] sm:tracking-[0.24em] leading-tight whitespace-nowrap text-foreground hover:bg-foreground hover:text-background transition-colors"
        >
          Ver colecciones
        </Link>
      </div>

      {!sanityReady && (
        <div className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine">
          Falta configurar <code>SANITY_API_WRITE_TOKEN</code> en el servidor.
        </div>
      )}

      {/* Compact Summary Cards */}
      <section aria-label="Resumen de contenido">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Link
            href="/admin/collections"
            className="group border border-black/10 bg-[#faf7f2] p-4 hover:border-accent-gold transition-colors"
          >
            <p className="font-serif text-xl font-light text-foreground group-hover:text-accent-gold transition-colors leading-snug">
              {collections.length}{" "}
              {collections.length === 1 ? "colección" : "colecciones"}
            </p>
            <p className="mt-1 text-xs text-foreground/60 leading-relaxed">
              {myChoiceCollection
                ? `Fijada en inicio: "${myChoiceCollection.name}".`
                : "Inicio usa las 3 más recientes."}
            </p>
          </Link>

          <Link
            href="/admin/photos"
            className="group border border-black/10 bg-[#faf7f2] p-4 hover:border-accent-gold transition-colors"
          >
            <p className="font-serif text-xl font-light text-foreground group-hover:text-accent-gold transition-colors leading-snug">
              {totalPhotos}{" "}
              {totalPhotos === 1 ? "fotografía" : "fotografías"}
            </p>
            <p className="mt-1 text-xs text-foreground/60 leading-relaxed">
              Referencias publicadas en colecciones.
            </p>
          </Link>

          <Link
            href="/admin/instagram"
            className="group border border-black/10 bg-[#faf7f2] p-4 hover:border-accent-gold transition-colors"
          >
            <p className="font-serif text-xl font-light text-foreground group-hover:text-accent-gold transition-colors leading-snug">
              Diario de Instagram
            </p>
            <p className="mt-1 text-xs text-foreground/60 leading-relaxed">
              Espacio editorial para las fotografías seleccionadas del perfil.
            </p>
          </Link>

          <Link
            href="/admin/settings"
            className="group border border-black/10 bg-[#faf7f2] p-4 hover:border-accent-gold transition-colors"
          >
            <p className="font-serif text-xl font-light text-foreground group-hover:text-accent-gold transition-colors leading-snug">
              Sitio Web
            </p>
            <p className="mt-1 text-xs text-foreground/60 leading-relaxed">
              Portada y Sobre mí ({customSiteImagesCount} de 3 en Sanity).
            </p>
          </Link>
        </div>
      </section>

      {/* Recent Collections */}
      <section className="border border-black/10 bg-[#faf7f2] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-black/10 pb-3">
          <h2 className="font-serif text-xl font-light text-foreground">
            Colecciones Recientes
          </h2>
          <Link
            href="/admin/collections"
            className="text-[10px] uppercase tracking-[0.22em] text-accent-gold hover:underline whitespace-nowrap"
          >
            Ver todas →
          </Link>
        </div>

        {recentCollections.length === 0 ? (
          <p className="py-6 text-xs text-foreground/50">
            Aún no hay colecciones publicadas.
          </p>
        ) : (
          <ul className="divide-y divide-black/10">
            {recentCollections.map((col) => (
              <li
                key={col._id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="relative w-16 h-16 sm:w-14 sm:h-14 shrink-0 bg-black/5 border border-black/10 overflow-hidden">
                    {col.coverImage?.url ? (
                      <SanityImage
                        image={col.coverImage}
                        alt={col.name}
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="font-serif text-lg sm:text-base text-foreground leading-snug break-words">
                      {col.name}
                    </p>
                    <p className="text-xs text-foreground/65">
                      {col.photoCount}{" "}
                      {col.photoCount === 1 ? "foto" : "fotos"}
                    </p>
                    <p className="text-xs text-foreground/50 whitespace-nowrap">
                      {formatFullDate(col.publishedAt ?? col._createdAt)}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/admin/collections/${col._id}`}
                  className="w-full sm:w-auto text-center shrink-0 border border-black/15 bg-background px-4 py-2 text-[10px] uppercase tracking-[0.24em] text-foreground/80 hover:bg-foreground hover:text-background transition-colors"
                >
                  Gestionar
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
