import { redirect } from "next/navigation";
import { getCurrentAdminSession } from "@/app/lib/admin/session";
import AccountForm from "./AccountForm";

export default async function AdminAccountPage() {
  const session = await getCurrentAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-black/10 pb-5">
        <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
          Seguridad
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light text-foreground">
          Cuenta de Administrador
        </h1>
      </header>

      <AccountForm
        username={session.username}
        issuedAt={session.issuedAt}
        expiresAt={session.expiresAt}
      />
    </div>
  );
}
