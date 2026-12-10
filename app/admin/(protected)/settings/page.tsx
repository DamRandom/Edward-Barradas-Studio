export default function AdminSettingsPlaceholderPage() {
  return (
    <div className="space-y-6">
      <header className="border-b border-black/10 pb-5">
        <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
          Configuración Visual
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light text-foreground">
          Sitio Web
        </h1>
      </header>

      <div className="border border-dashed border-black/15 bg-[#faf7f2] p-8 sm:p-10">
        <p className="text-[10px] uppercase tracking-[0.3em] text-accent-gold font-medium">
          Módulo planificado · Fase 2B.3
        </p>
        <p className="mt-3 text-sm text-foreground/70 max-w-xl leading-relaxed">
          Aquí podrás actualizar la imagen principal del Hero, el retrato de la sección
          Sobre mí y su fondo paralaje respetando los puntos focales.
        </p>
      </div>
    </div>
  );
}
