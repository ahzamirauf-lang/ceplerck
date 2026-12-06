import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Google Forms-like page background. */
export function FormPage({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-[#F0EBF8] text-[#202124]">{children}</div>;
}

/** Centered, single-column content area. */
export function FormContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[720px] px-4", className)}>{children}</div>;
}

/** White card with the thin purple bar on top, like a Google Form. */
export function FormCard({
  children,
  className,
  accent = true,
}: {
  children: ReactNode;
  className?: string;
  accent?: boolean;
}) {
  return (
    <div className={cn("overflow-hidden rounded-lg border border-[#DADCE0] bg-white", className)}>
      {accent ? <div className="h-2.5 bg-brand" /> : null}
      {children}
    </div>
  );
}

/** Shared input styling so forms stay visually consistent. */
export const formInputClass =
  "h-10 rounded border-[#DADCE0] bg-white px-3 text-sm text-[#202124] shadow-none placeholder:text-[#9AA0A6] focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15";

export const formTextareaClass =
  "min-h-[90px] rounded border-[#DADCE0] bg-white px-3 py-2.5 text-sm text-[#202124] shadow-none placeholder:text-[#9AA0A6] focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15";

export const formButtonClass = "rounded shadow-none";
