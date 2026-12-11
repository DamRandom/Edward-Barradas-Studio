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
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  async function handlePasswordChange(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;

    setError(null);
    setSuccess(null);

    if (newPassword.length < 12) {
      setError("La nueva contraseña debe tener al menos 12 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("La confirmación no coincide con la nueva contraseña.");
      return;
    }

    if (newPassword === currentPassword) {
      setError("La nueva contraseña debe ser diferente a la actual.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const data: { error?: string; message?: string } = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        setError(data.error ?? "No fue posible actualizar la contraseña.");
        setIsSubmitting(false);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(
        data.message ??
          "Contraseña actualizada. Redirigiendo al inicio de sesión..."
      );

      router.replace("/admin/login?passwordChanged=1");
      router.refresh();
    } catch {
      setError("No fue posible conectar con el servidor.");
      setIsSubmitting(false);
    }
  }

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
    <div className="max-w-xl space-y-8">
      {/* Active Session Card */}
      <section className="border border-black/10 bg-[#faf7f2] p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-serif text-xl font-light text-foreground">
            Sesión Activa
          </h2>
          <p className="mt-2 text-xs text-foreground/60 leading-relaxed">
            Cuenta única de administración con cookie firmada HttpOnly (duración de 7
            días).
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
            className="border border-black/20 px-6 py-2.5 text-[10px] uppercase tracking-[0.3em] text-foreground hover:bg-foreground hover:text-background transition-colors disabled:opacity-50"
          >
            {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
          </button>
        </div>
      </section>

      {/* Change Password Card */}
      <section className="border border-black/10 bg-[#faf7f2] p-6 sm:p-8">
        <h2 className="font-serif text-xl font-light text-foreground">
          Cambiar Contraseña
        </h2>
        <p className="mt-2 text-xs text-foreground/65 leading-relaxed border-l-2 border-accent-gold pl-3">
          Al cambiar la contraseña se cerrarán automáticamente{" "}
          <strong>todas las sesiones activas, incluida esta</strong>, y deberás
          iniciar sesión nuevamente con tu nueva contraseña.
        </p>

        <form onSubmit={handlePasswordChange} className="mt-6 space-y-5" noValidate>
          {error && (
            <div
              role="alert"
              className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="border border-accent-olive/35 bg-accent-olive/10 px-4 py-3 text-xs text-accent-olive"
            >
              {success}
            </div>
          )}

          <div>
            <label
              htmlFor="current-password"
              className="block text-[10px] uppercase tracking-[0.28em] text-foreground/60 mb-2"
            >
              Contraseña actual
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              required
              disabled={isSubmitting}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold transition-colors disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="new-password"
              className="block text-[10px] uppercase tracking-[0.28em] text-foreground/60 mb-2"
            >
              Nueva contraseña (mínimo 12 caracteres)
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              disabled={isSubmitting}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold transition-colors disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-[10px] uppercase tracking-[0.28em] text-foreground/60 mb-2"
            >
              Confirmar nueva contraseña
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              disabled={isSubmitting}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold transition-colors disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={
              isSubmitting || !currentPassword || !newPassword || !confirmPassword
            }
            className="bg-foreground text-background py-3 px-6 text-[10px] uppercase tracking-[0.32em] hover:bg-foreground/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Actualizando..." : "Guardar nueva contraseña"}
          </button>
        </form>
      </section>
    </div>
  );
}
