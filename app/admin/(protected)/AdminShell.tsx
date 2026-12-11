"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

interface AdminShellProps {
  username: string;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/admin", label: "Panel", exact: true },
  { href: "/admin/collections", label: "Colecciones", exact: false },
  { href: "/admin/photos", label: "Fotografías", exact: false },
  { href: "/admin/settings", label: "Sitio Web", exact: false },
  { href: "/admin/instagram", label: "Instagram", exact: false },
  { href: "/admin/account", label: "Cuenta", exact: false },
] as const;

export default function AdminShell({ username, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  }

  function isActive(href: string, exact: boolean): boolean {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="px-6 py-7 border-b border-black/10">
          <p className="text-[9px] uppercase tracking-[0.35em] text-foreground/45">
            Administración
          </p>
          <p className="mt-1.5 font-serif text-xl font-light text-foreground">
            Edward Barradas
          </p>
          <div className="mt-3 w-8 h-px bg-accent-gold" />
        </div>

        <nav className="px-4 py-6 space-y-1" aria-label="Navegación de administración">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-3.5 py-2.5 text-[11px] uppercase tracking-[0.22em] transition-colors border-l-2 ${
                  active
                    ? "border-accent-gold bg-black/[0.04] text-foreground font-medium"
                    : "border-transparent text-foreground/60 hover:text-foreground hover:bg-black/[0.02]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="px-6 py-5 border-t border-black/10 space-y-3">
        <div className="text-[10px] uppercase tracking-[0.22em] text-foreground/50 truncate">
          Sesión: <span className="text-foreground font-medium">{username}</span>
        </div>

        <div className="flex flex-col gap-2">
          <Link
            href="/studio"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] uppercase tracking-[0.24em] text-foreground/60 hover:text-foreground transition-colors"
          >
            Sanity Studio ↗
          </Link>

          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] uppercase tracking-[0.24em] text-foreground/60 hover:text-foreground transition-colors"
          >
            Ver sitio público ↗
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full mt-1 border border-black/15 py-2 px-3 text-[10px] uppercase tracking-[0.28em] text-foreground/80 hover:bg-foreground hover:text-background transition-colors disabled:opacity-50 text-left"
          >
            {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-black/10 bg-[#faf7f2] lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between px-5 py-4 border-b border-black/10 bg-[#faf7f2]">
        <div>
          <p className="text-[9px] uppercase tracking-[0.32em] text-foreground/45">
            Administración
          </p>
          <p className="font-serif text-lg font-light text-foreground">
            Edward Barradas
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="border border-black/15 px-3 py-1.5 text-[10px] uppercase tracking-[0.28em] text-foreground/80"
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
        >
          {mobileMenuOpen ? "Cerrar" : "Menú"}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-black/10 bg-[#faf7f2]">
          {sidebarContent}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        <div className="max-w-5xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
