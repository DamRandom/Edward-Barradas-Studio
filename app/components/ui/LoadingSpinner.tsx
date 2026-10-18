"use client";

import { motion } from "framer-motion";

interface LoadingSpinnerProps {
  fullScreen?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  label?: string;
  showBrandText?: boolean;
}

export default function LoadingSpinner({
  fullScreen = false,
  size = "md",
  className,
  label,
  showBrandText = true,
}: LoadingSpinnerProps) {
  const containerClasses =
    className ??
    (fullScreen
      ? "fixed inset-0 z-[200] flex flex-col items-center justify-center bg-background"
      : "flex flex-col items-center justify-center p-4 w-full h-full");

  const spinnerSizes = {
    xs: "h-4 w-4",
    sm: "h-8 w-8",
    md: "h-14 w-14",
    lg: "h-24 w-24",
  };

  const currentSize = spinnerSizes[size];

  return (
    <div className={containerClasses} aria-live="polite" aria-busy="true">
      <div className="relative flex items-center justify-center">
        {/* Outer slow-spinning thin ring */}
        <motion.div
          className={`${currentSize} rounded-full border border-black/[0.06] dark:border-white/[0.08] absolute`}
          style={{ borderTopColor: "var(--accent-gold)" }}
          animate={{ rotate: 360 }}
          transition={{
            repeat: Infinity,
            duration: size === "xs" ? 0.9 : 1.6,
            ease: "linear",
          }}
        />

        {/* Inner reverse-spinning golden ring (only for md and lg) */}
        {(size === "md" || size === "lg") && (
          <motion.div
            className={`${size === "lg" ? "h-14 w-14" : "h-9 w-9"} rounded-full border border-transparent absolute`}
            style={{ borderBottomColor: "var(--accent-gold)", opacity: 0.6 }}
            animate={{ rotate: -360 }}
            transition={{
              repeat: Infinity,
              duration: 2.2,
              ease: "linear",
            }}
          />
        )}
      </div>

      {/* Custom label or Decorative Brand Text Loading Animation */}
      {label ? (
        <motion.p
          className="mt-4 text-[8px] uppercase tracking-[0.35em] text-foreground/50 font-light text-center select-none"
          initial={{ opacity: 0.4 }}
          animate={{ opacity: [0.4, 0.8, 0.4] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        >
          {label}
        </motion.p>
      ) : (
        showBrandText &&
        (size === "md" || size === "lg") && (
          <motion.p
            className="mt-6 text-[8px] uppercase tracking-[0.45em] text-foreground/40 font-light text-center select-none"
            initial={{ opacity: 0.3, letterSpacing: "0.3em" }}
            animate={{
              opacity: [0.3, 0.7, 0.3],
              letterSpacing: ["0.3em", "0.5em", "0.3em"],
            }}
            transition={{
              duration: 2.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            Edward Barradas
          </motion.p>
        )
      )}
    </div>
  );
}
