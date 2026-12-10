"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface AccountFormProps {
  username: string;
  issuedAt: string;
  expiresAt: string;
}

export default function AccountForm({
  username,
  issuedAt,
  expiresAt,
}: AccountFormProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const formattedIssued = new Date(issuedAt).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const formattedExpiry = new Date(expiresAt).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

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

  return (
    <div className="max-w-xl">
      <section className="border border-black/10 bg-[#faf7f2] p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-serif text-xl font-light text-foreground">
            Sesión Activa
          </h2>
          <p className="mt-2 text-xs text-foreground/60 leading-relaxed">
            Cuenta única de administración. Las credenciales de acceso se gestionan
            exclusivamente a través de la configuración segura del servidor.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 border-t border-b border-black/10 py-5 text-sm">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-foreground/45">
              Usuario
            </p>
            <p className="mt-1 font-medium text-foreground">{username}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-foreground/45">
              Inicio de sesión
            </p>
            <p className="mt-1 text-foreground/80">{formattedIssued}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-foreground/45">
              Expira
            </p>
            <p className="mt-1 text-foreground/80">{formattedExpiry}</p>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="bg-foreground text-background px-6 py-3 text-[10px] uppercase tracking-[0.32em] hover:bg-foreground/90 transition-colors disabled:opacity-50"
          >
            {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
          </button>
        </div>
      </section>
    </div>
  );
}
