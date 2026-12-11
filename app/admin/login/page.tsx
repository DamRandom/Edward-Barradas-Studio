import { redirect } from "next/navigation";
import {
  getCurrentAdminSession,
  isAdminAuthConfigured,
} from "@/app/lib/admin/session";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ passwordChanged?: string }>;
}

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  const session = await getCurrentAdminSession();
  if (session) {
    redirect("/admin");
  }

  const params = await searchParams;
  const passwordChanged = params.passwordChanged === "1";
  const authReady = isAdminAuthConfigured();

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-12 bg-background">
      <div className="w-full max-w-md border border-black/10 bg-[#faf7f2] p-8 sm:p-10 shadow-xs">
        <div className="mb-8">
          <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45 font-medium">
            Edward Barradas Studio
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light text-foreground tracking-tight">
            Panel Privado
          </h1>
          <div className="mt-4 w-10 h-px bg-accent-gold" />
        </div>

        {passwordChanged && (
          <div
            role="status"
            className="mb-6 border border-accent-olive/35 bg-accent-olive/10 px-4 py-3 text-xs text-accent-olive"
          >
            Contraseña actualizada correctamente. Inicia sesión con tu nueva
            contraseña.
          </div>
        )}

        {!authReady && (
          <div className="mb-6 border border-accent-gold/50 bg-accent-gold/10 px-4 py-3 text-xs text-foreground/80">
            El servicio de autenticación aún no está configurado en el servidor.
          </div>
        )}

        <LoginForm disabled={!authReady} />
      </div>
    </main>
  );
}
