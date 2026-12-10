import Link from "next/link";
import { getCurrentAdminSession } from "@/app/lib/admin/session";

const SECTIONS = [
  {
    href: "/admin/collections",
    eyebrow: "Activo",
    title: "Colecciones",
    description:
      "Crea, edita, ordena y administra las colecciones fotográficas, portadas y referencias.",
  },
  {
    href: "/admin/photos",
    eyebrow: "Activo",
    title: "Fotografías y Carga Masiva",
    description:
      "Sube múltiples fotografías en alta resolución (hasta 40 MB) directamente a Sanity Assets.",
  },
  {
    href: "/admin/settings",
    eyebrow: "Próximamente · Fase 2B.3",
    title: "Sitio Web",
    description:
      "Actualiza la imagen principal del Hero y las imágenes de la sección Sobre mí.",
  },
  {
    href: "/admin/instagram",
    eyebrow: "Próximamente · Fase 2B.3",
    title: "Instagram",
    description:
      "Administra las publicaciones curadas que aparecen en el Diario de Instagram.",
  },
  {
    href: "/admin/account",
    eyebrow: "Activo",
    title: "Cuenta y Seguridad",
    description:
      "Consulta la información de tu sesión activa y cierra sesión de forma segura.",
  },
] as const;

export default async function AdminDashboardPage() {
  const session = await getCurrentAdminSession();

  return (
    <div className="space-y-8">
      <header className="border-b border-black/10 pb-6">
        <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
          Panel de Control
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
          Bienvenido, {session?.username ?? "Administrador"}
        </h1>
        <p className="mt-3 text-sm text-foreground/65 max-w-2xl">
          Base administrativa privada activa. Desde aquí se centralizará toda la gestión
          del portafolio de Edward Barradas Studio.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {SECTIONS.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="group border border-black/10 bg-[#faf7f2] p-6 hover:border-accent-gold transition-colors"
          >
            <p className="text-[9px] uppercase tracking-[0.3em] text-accent-gold font-medium">
              {section.eyebrow}
            </p>
            <h2 className="mt-2 font-serif text-xl font-light text-foreground group-hover:text-accent-gold transition-colors">
              {section.title}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-foreground/65">
              {section.description}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
