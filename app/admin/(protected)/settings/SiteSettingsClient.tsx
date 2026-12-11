"use client";

import { useEffect, useState } from "react";
import SanityImage from "@/app/components/ui/SanityImage";
import type {
  AssetCleanupResult,
  ExistingSanityAsset,
} from "@/app/lib/admin/assets";
import type { AdminSiteSettings } from "@/app/lib/admin/site-settings";
import AssetPickerModal from "../collections/AssetPickerModal";

interface SiteSettingsClientProps {
  initialSettings: AdminSiteSettings;
}

type SettingSlotKey = "heroAssetId" | "aboutPortraitAssetId" | "aboutBackgroundAssetId";

interface SettingSlotConfig {
  key: SettingSlotKey;
  imageProp: "heroImage" | "aboutPortrait" | "aboutBackground";
  title: string;
  description: string;
  fallbackSrc: string;
  aspectClass: string;
}

const SLOTS: SettingSlotConfig[] = [
  {
    key: "heroAssetId",
    imageProp: "heroImage",
    title: "Imagen Principal (Hero)",
    description:
      "Fondo editorial de pantalla completa en la portada del sitio web.",
    fallbackSrc: "/images/gallery1.jpg",
    aspectClass: "aspect-[16/10]",
  },
  {
    key: "aboutPortraitAssetId",
    imageProp: "aboutPortrait",
    title: "Retrato — Sobre mí",
    description:
      "Retrato principal del fotógrafo mostrado en la sección Sobre mí.",
    fallbackSrc: "/images/about.jpg",
    aspectClass: "aspect-[3/4]",
  },
  {
    key: "aboutBackgroundAssetId",
    imageProp: "aboutBackground",
    title: "Fondo Paralaje — Sobre mí",
    description:
      "Imagen atmosférica de fondo con efecto paralaje en la sección Sobre mí.",
    fallbackSrc: "/images/gallery1.jpg",
    aspectClass: "aspect-[16/10]",
  },
];

function formatCleanupNotice(cleanup?: AssetCleanupResult): string | null {
  if (!cleanup || cleanup.checked.length === 0) return null;
  const parts: string[] = [];
  if (cleanup.deleted.length > 0) {
    parts.push(`${cleanup.deleted.length} asset(s) sin uso eliminado(s)`);
  }
  if (cleanup.preserved.length > 0) {
    parts.push(`${cleanup.preserved.length} asset(s) compartido(s) preservado(s)`);
  }
  if (cleanup.failed.length > 0) {
    parts.push(`${cleanup.failed.length} limpieza(s) de asset fallaron`);
  }
  return parts.join(" · ");
}

export default function SiteSettingsClient({
  initialSettings,
}: SiteSettingsClientProps) {
  const [settings, setSettings] = useState<AdminSiteSettings>(initialSettings);
  const [activeSlot, setActiveSlot] = useState<SettingSlotConfig | null>(null);
  const [clearConfirmSlot, setClearConfirmSlot] =
    useState<SettingSlotConfig | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!clearConfirmSlot) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) setClearConfirmSlot(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [clearConfirmSlot, isBusy]);

  async function reloadSettings() {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/admin/site-settings", { cache: "no-store" });
      const data: { settings?: AdminSiteSettings; error?: string } = await res
        .json()
        .catch(() => ({}));
      if (!res.ok || !data.settings) {
        setErrorMessage(data.error ?? "No fue posible recargar la configuración.");
        return;
      }
      setSettings(data.settings);
      setHasConflict(false);
      setStatusMessage("Configuración recargada desde Sanity.");
    } finally {
      setIsBusy(false);
    }
  }

  async function patchSlot(slotKey: SettingSlotKey, assetId: string | null) {
    setIsBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/admin/site-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          _rev: settings._rev,
          [slotKey]: assetId,
        }),
      });

      const data: {
        settings?: AdminSiteSettings;
        assetCleanup?: AssetCleanupResult;
        error?: string;
      } = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setHasConflict(true);
        setErrorMessage(data.error ?? "Conflicto de revisión detectado.");
        return;
      }

      if (!res.ok || !data.settings) {
        setErrorMessage(
          data.error ?? "No fue posible guardar la configuración del sitio."
        );
        return;
      }

      setSettings(data.settings);
      setHasConflict(false);
      const cleanupNote = formatCleanupNotice(data.assetCleanup);
      setStatusMessage(
        cleanupNote
          ? `Configuración guardada y página principal revalidada. ${cleanupNote}.`
          : "Configuración guardada y página principal revalidada."
      );
    } catch {
      setErrorMessage("Error de conexión al guardar la configuración.");
    } finally {
      setIsBusy(false);
    }
  }

  function handleSelectAsset(asset: ExistingSanityAsset) {
    if (!activeSlot) return;
    const slotKey = activeSlot.key;
    setActiveSlot(null);
    void patchSlot(slotKey, asset._id);
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-black/10 pb-6">
        <p className="text-[10px] uppercase tracking-[0.35em] text-foreground/45">
          Configuración Global
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-foreground">
          Sitio Web
        </h1>
        <p className="mt-2 text-xs text-foreground/60 max-w-2xl leading-relaxed">
          Administra las tres imágenes globales configuradas en Sanity (
          <code>siteSettings</code>) para la portada y la sección Sobre mí. Si una
          ranura queda vacía, el sitio utiliza automáticamente su imagen local
          predeterminada.
        </p>
      </header>

      {settings.hasDraft && (
        <div className="border border-amber-700/35 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Aviso:</strong> Existe un borrador pendiente en Sanity Studio para{" "}
          <code>siteSettings</code>. Los cambios aquí actualizan la versión publicada.
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="border border-accent-olive/35 bg-accent-olive/10 px-4 py-3 text-xs text-accent-olive"
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="border border-accent-wine/30 bg-accent-wine/5 px-4 py-3 text-xs text-accent-wine flex flex-wrap items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          {hasConflict && (
            <button
              type="button"
              onClick={reloadSettings}
              className="border border-accent-wine/40 px-3 py-1 text-[10px] uppercase tracking-[0.22em] hover:bg-accent-wine hover:text-white transition-colors"
            >
              Recargar datos
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {SLOTS.map((slot) => {
          const currentImage = settings[slot.imageProp];
          const hasCustom = Boolean(currentImage?.url);

          return (
            <article
              key={slot.key}
              className="border border-black/10 bg-[#faf7f2] flex flex-col overflow-hidden"
            >
              <div
                className={`relative ${slot.aspectClass} w-full bg-black/5 overflow-hidden border-b border-black/10`}
              >
                <SanityImage
                  image={currentImage}
                  fallbackSrc={slot.fallbackSrc}
                  alt={slot.title}
                  fill
                  quality={80}
                  sizes="(min-width: 1024px) 320px, 100vw"
                  className="object-cover"
                />
                <span
                  className={`absolute top-2.5 left-2.5 px-2.5 py-1 text-[9px] uppercase tracking-[0.22em] ${
                    hasCustom
                      ? "bg-foreground text-accent-gold"
                      : "bg-background/90 text-foreground/70 border border-black/15"
                  }`}
                >
                  {hasCustom ? "Personalizada (Sanity)" : "Predeterminada local"}
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="font-serif text-xl font-light text-foreground">
                    {slot.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-foreground/65 leading-relaxed">
                    {slot.description}
                  </p>
                  {currentImage?.width && currentImage?.height && (
                    <p className="mt-2 text-[10px] uppercase tracking-[0.2em] text-foreground/45">
                      {currentImage.width}×{currentImage.height} px
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-black/10">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setActiveSlot(slot)}
                    className="w-full bg-foreground text-background py-2.5 px-4 text-[10px] uppercase tracking-[0.26em] hover:bg-foreground/90 transition-colors disabled:opacity-50"
                  >
                    {hasCustom ? "Cambiar o subir imagen" : "Elegir o subir imagen"}
                  </button>

                  {hasCustom && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setClearConfirmSlot(slot)}
                      className="w-full border border-black/20 py-2 px-4 text-[10px] uppercase tracking-[0.24em] text-foreground/70 hover:text-accent-wine hover:border-accent-wine/40 transition-colors disabled:opacity-50"
                    >
                      Restaurar predeterminada
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Clear Confirmation Modal */}
      {clearConfirmSlot && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Restaurar imagen predeterminada"
          onClick={() => !isBusy && setClearConfirmSlot(null)}
        >
          <div
            className="w-full max-w-md bg-[#faf7f2] border border-black/15 p-6 shadow-lg space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-serif text-2xl font-light text-foreground">
              Restaurar imagen predeterminada
            </h2>
            <p className="text-sm text-foreground/75 leading-relaxed">
              Se quitará la imagen personalizada de{" "}
              <strong className="text-foreground">{clearConfirmSlot.title}</strong> y
              el sitio mostrará la imagen predeterminada local. Si el asset anterior no
              está referenciado en otros documentos, se eliminará de Sanity.
            </p>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-black/10">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setClearConfirmSlot(null)}
                className="border border-black/15 px-4 py-2 text-[10px] uppercase tracking-[0.25em] text-foreground/70"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  const key = clearConfirmSlot.key;
                  setClearConfirmSlot(null);
                  void patchSlot(key, null);
                }}
                className="bg-accent-wine text-white px-5 py-2 text-[10px] uppercase tracking-[0.26em] hover:opacity-90 disabled:opacity-50"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      <AssetPickerModal
        isOpen={activeSlot !== null}
        title={activeSlot ? `Seleccionar: ${activeSlot.title}` : undefined}
        selectedAssetId={
          activeSlot ? settings[activeSlot.imageProp]?.asset?._ref : undefined
        }
        onSelect={handleSelectAsset}
        onClose={() => setActiveSlot(null)}
      />
    </div>
  );
}
