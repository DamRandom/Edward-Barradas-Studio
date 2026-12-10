"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface LoginFormProps {
  disabled?: boolean;
}

export default function LoginForm({ disabled = false }: LoginFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled || isSubmitting) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data: { error?: string } = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error ?? "Credenciales inválidas.");
        setIsSubmitting(false);
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("No fue posible conectar con el servidor.");
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && (
        <div
          role="alert"
          className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="admin-username"
          className="block text-[10px] uppercase tracking-[0.28em] text-foreground/60 mb-2"
        >
          Usuario
        </label>
        <input
          id="admin-username"
          name="username"
          type="text"
          autoComplete="username"
          required
          disabled={disabled || isSubmitting}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold transition-colors disabled:opacity-50"
        />
      </div>

      <div>
        <label
          htmlFor="admin-password"
          className="block text-[10px] uppercase tracking-[0.28em] text-foreground/60 mb-2"
        >
          Contraseña
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={disabled || isSubmitting}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full bg-background border border-black/15 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent-gold transition-colors disabled:opacity-50"
        />
      </div>

      <button
        type="submit"
        disabled={disabled || isSubmitting || !username.trim() || !password}
        className="w-full bg-foreground text-background py-3 px-5 text-[10px] uppercase tracking-[0.32em] hover:bg-foreground/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSubmitting ? "Verificando..." : "Ingresar"}
      </button>

      <div className="pt-4 border-t border-black/10 text-center">
        <Link
          href="/"
          className="text-[10px] uppercase tracking-[0.25em] text-foreground/45 hover:text-foreground transition-colors"
        >
          ← Volver al sitio público
        </Link>
      </div>
    </form>
  );
}
