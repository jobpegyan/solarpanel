import { Building2 } from "lucide-react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div
        className="flex h-9 w-9 items-center justify-center rounded-lg text-primary-foreground"
        style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-glow)" }}
      >
        <Building2 className="h-5 w-5" />
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-sm font-semibold tracking-tight text-foreground">
          Rent &amp; Loan
        </span>
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
          Manager
        </span>
      </div>
    </div>
  );
}
