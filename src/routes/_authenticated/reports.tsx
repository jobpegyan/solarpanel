import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Download, FileSpreadsheet, IndianRupee, Landmark, Users } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/reports")({
  ssr: false,
  beforeLoad: async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);
    if (!roles?.some((r) => r.role === "admin")) {
      throw redirect({ to: "/dashboard" });
    }
  },
  head: () => ({ meta: [{ title: "Reports — Property Sales & Loan Manager" }] }),
  component: ReportsPage,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

function csvEscape(v: unknown) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) {
    toast.error("No data to export");
    return;
  }
  const headers = Object.keys(rows[0]);
  const body = rows
    .map((r) => headers.map((h) => csvEscape(r[h])).join(","))
    .join("\n");
  const csv = headers.join(",") + "\n" + body;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ReportsPage() {
  const today = new Date();
  const defaultFrom = `${today.getFullYear()}-01-01`;
  const defaultTo = today.toISOString().slice(0, 10);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);

  const { data: summary, isLoading } = useQuery({
    queryKey: ["reports-summary", from, to],
    queryFn: async () => {
      const [propsRes, loanPayRes, loansRes, galasRes] = await Promise.all([
        supabase.from("properties").select("id, name, total_price, status"),
        supabase
          .from("loan_payments")
          .select("amount, status, due_date, paid_date")
          .gte("due_date", from)
          .lte("due_date", to),
        supabase.from("loans").select("id, principal, status"),
        supabase.from("galas").select("id, name, status"),
      ]);

      const emiBilled = (loanPayRes.data ?? []).reduce((s, r) => s + Number(r.amount), 0);
      const emiCollected = (loanPayRes.data ?? []).filter((r) => r.status === "paid").reduce((s, r) => s + Number(r.amount), 0);
      const activeLoans = (loansRes.data ?? []).filter((l) => l.status === "active").length;
      const disbursed = (loansRes.data ?? []).reduce((s, l) => s + Number(l.principal), 0);
      const totalProperties = propsRes.data?.length ?? 0;
      const totalGalas = galasRes.data?.length ?? 0;

      return {
        totalProperties,
        totalGalas,
        emiBilled,
        emiCollected,
        emiPending: emiBilled - emiCollected,
        activeLoans,
        disbursed,
      };
    },
  });

  const emiPct = useMemo(() => {
    if (!summary || summary.emiBilled === 0) return 0;
    return Math.round((summary.emiCollected / summary.emiBilled) * 100);
  }, [summary]);

  async function exportProperties() {
    const { data, error } = await supabase
      .from("properties")
      .select("id, code, name, area_sqft, price_per_sqft, total_price, status, created_at")
      .order("created_at", { ascending: false });
    if (error) return toast.error(error.message);
    const rows = (data ?? []).map((p) => ({
      code: p.code,
      name: p.name,
      area_sqft: p.area_sqft ?? 0,
      price_per_sqft: p.price_per_sqft ?? 0,
      total_price: p.total_price ?? 0,
      status: p.status,
      created_at: p.created_at,
    }));
    downloadCsv(`properties_${defaultTo}.csv`, rows);
    toast.success(`Exported ${rows.length} properties`);
  }

  async function exportGalas() {
    const { data, error } = await supabase
      .from("galas")
      .select("id, gala_number, area_sqft, sale_price, status, created_at")
      .order("created_at", { ascending: false });
    if (error) return toast.error(error.message);
    const rows = (data ?? []).map((g) => ({
      gala_number: g.gala_number,
      area_sqft: g.area_sqft ?? 0,
      sale_price: g.sale_price ?? 0,
      status: g.status,
      created_at: g.created_at,
    }));
    downloadCsv(`galas_${defaultTo}.csv`, rows);
    toast.success(`Exported ${rows.length} galas`);
  }

  async function exportLoans() {
    const { data, error } = await supabase
      .from("loans")
      .select("id, principal, interest_rate, tenure_months, emi_amount, start_date, status, purpose, tenant_id, profiles:tenant_id(full_name, email)")
      .order("start_date", { ascending: true });
    if (error) return toast.error(error.message);
    const rows = (data ?? []).map((l) => ({
      start_date: l.start_date,
      borrower: (l.profiles as { full_name: string | null } | null)?.full_name ?? "",
      email: (l.profiles as { email: string | null } | null)?.email ?? "",
      principal: l.principal,
      interest_rate: l.interest_rate,
      tenure_months: l.tenure_months,
      emi_amount: l.emi_amount,
      status: l.status,
      purpose: l.purpose ?? "",
    }));
    downloadCsv(`loans_${defaultTo}.csv`, rows);
    toast.success(`Exported ${rows.length} loans`);
  }

  async function exportLoanEmis() {
    const { data, error } = await supabase
      .from("loan_payments")
      .select("id, loan_id, due_date, paid_date, amount, status, method, reference, tenant_id, profiles:tenant_id(full_name)")
      .gte("due_date", from)
      .lte("due_date", to)
      .order("due_date", { ascending: true });
    if (error) return toast.error(error.message);
    const rows = (data ?? []).map((p) => ({
      due_date: p.due_date,
      paid_date: p.paid_date ?? "",
      borrower: (p.profiles as { full_name: string | null } | null)?.full_name ?? "",
      amount: p.amount,
      status: p.status,
      method: p.method ?? "",
      reference: p.reference ?? "",
      loan_id: p.loan_id,
    }));
    downloadCsv(`loan_emis_${from}_to_${to}.csv`, rows);
    toast.success(`Exported ${rows.length} EMI rows`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">रिपोर्ट्स &amp; एक्सपोर्ट (CSV)</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          प्रॉपर्टी बिक्री और होम लोन पोर्टफोलियो का संपूर्ण सारांश एवं 1-क्लिक CSV एक्सपोर्ट।
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>दिनांक सीमा (Date Range)</CardTitle>
          <CardDescription>नीचे दी गई EMI और लोन रिपोर्ट पर लागू होता है।</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-2">
              <Label>प्रारंभ तिथि (From)</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label>अंतिम तिथि (To)</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => { setFrom(defaultFrom); setTo(defaultTo); }}>
                रीसेट करें
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const d = new Date();
                  d.setDate(1);
                  setFrom(d.toISOString().slice(0, 10));
                  setTo(new Date().toISOString().slice(0, 10));
                }}
              >
                इस महीने
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading || !summary ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                <CardTitle>प्रॉपर्टी डायरेक्टरी (Inventory)</CardTitle>
              </div>
              <CardDescription>पंजीकृत बिक्री प्रॉपर्टीज और कमर्शियल गाला की कुल संख्या।</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Row label="कुल बिक्री प्रॉपर्टीज़ (Plots/Homes)" value={String(summary.totalProperties)} />
              <Row label="कुल कमर्शियल गाला" value={String(summary.totalGalas)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-primary" />
                <CardTitle>लोन एवं EMI रिपोर्ट</CardTitle>
              </div>
              <CardDescription>मासिक EMI वसूली और लोन खाते का विवरण।</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Row label="कुल देय EMI (Billed)" value={inr(summary.emiBilled)} />
              <Row label="प्राप्त EMI (Collected)" value={inr(summary.emiCollected)} tone="ok" />
              <Row label="बकाया EMI (Pending)" value={inr(summary.emiPending)} tone="warn" />
              <Row label="सक्रिय लोन खाते" value={String(summary.activeLoans)} />
              <Row label="कुल वितरित राशि (Disbursed)" value={inr(summary.disbursed)} />
              <Progress pct={emiPct} label={`${emiPct}% किश्तें जमा हुई`} />
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <CardTitle>डेटा डाउनलोड (CSV Exports)</CardTitle>
          </div>
          <CardDescription>
            Excel या Google Sheets में खोलने योग्य CSV फाइलें।
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <ExportButton
            icon={<FileSpreadsheet className="h-4 w-4" />}
            title="प्रॉपर्टीज़ कैटलॉग (CSV)"
            subtitle="सभी घर और प्लॉट की सूची"
            onClick={exportProperties}
          />
          <ExportButton
            icon={<FileSpreadsheet className="h-4 w-4" />}
            title="कमर्शियल गाला डायरेक्टरी (CSV)"
            subtitle="गाला विवरण और दरें"
            onClick={exportGalas}
          />
          <ExportButton
            icon={<Landmark className="h-4 w-4" />}
            title="EMI किश्त रिकॉर्ड (CSV)"
            subtitle="चुनी गई तारीख सीमा के अनुसार"
            onClick={exportLoanEmis}
          />
          <ExportButton
            icon={<Landmark className="h-4 w-4" />}
            title="सभी होम लोन खाते (CSV)"
            subtitle="संपूर्ण लोन पोर्टफोलियो सूची"
            onClick={exportLoans}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  const cls =
    tone === "ok"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : "";
  return (
    <div className="flex items-center justify-between border-b border-border pb-2 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`font-semibold ${cls}`}>{value}</span>
    </div>
  );
}

function Progress({ pct, label }: { pct: number; label: string }) {
  return (
    <div className="pt-2">
      <div className="h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function ExportButton({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => Promise<unknown> | unknown;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        try {
          await onClick();
        } finally {
          setBusy(false);
        }
      }}
      disabled={busy}
      className="flex items-center justify-between rounded-lg border border-border p-4 text-left transition hover:border-primary/60 hover:bg-secondary/40 disabled:opacity-50"
    >
      <div className="flex items-center gap-3">
        <span className="rounded-md bg-secondary p-2 text-secondary-foreground">
          {icon}
        </span>
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : (
        <Download className="h-4 w-4 text-muted-foreground" />
      )}
    </button>
  );
}
