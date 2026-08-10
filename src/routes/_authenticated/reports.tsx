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
  head: () => ({ meta: [{ title: "Reports — Rent & Loan Manager" }] }),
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
      const [rentRes, loanPayRes, loansRes, tenantsRes] = await Promise.all([
        supabase
          .from("rent_payments")
          .select("amount, status, due_date, paid_date")
          .gte("due_date", from)
          .lte("due_date", to),
        supabase
          .from("loan_payments")
          .select("amount, status, due_date, paid_date")
          .gte("due_date", from)
          .lte("due_date", to),
        supabase.from("loans").select("id, principal, status"),
        supabase.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "tenant"),
      ]);

      const rentBilled = (rentRes.data ?? []).reduce((s, r) => s + Number(r.amount), 0);
      const rentCollected = (rentRes.data ?? []).filter((r) => r.status === "paid").reduce((s, r) => s + Number(r.amount), 0);
      const emiBilled = (loanPayRes.data ?? []).reduce((s, r) => s + Number(r.amount), 0);
      const emiCollected = (loanPayRes.data ?? []).filter((r) => r.status === "paid").reduce((s, r) => s + Number(r.amount), 0);
      const activeLoans = (loansRes.data ?? []).filter((l) => l.status === "active").length;
      const disbursed = (loansRes.data ?? []).reduce((s, l) => s + Number(l.principal), 0);

      return {
        rentBilled,
        rentCollected,
        rentPending: rentBilled - rentCollected,
        emiBilled,
        emiCollected,
        emiPending: emiBilled - emiCollected,
        activeLoans,
        disbursed,
        tenants: tenantsRes.count ?? 0,
      };
    },
  });

  const rentPct = useMemo(() => {
    if (!summary || summary.rentBilled === 0) return 0;
    return Math.round((summary.rentCollected / summary.rentBilled) * 100);
  }, [summary]);

  const emiPct = useMemo(() => {
    if (!summary || summary.emiBilled === 0) return 0;
    return Math.round((summary.emiCollected / summary.emiBilled) * 100);
  }, [summary]);

  async function exportRent() {
    const { data, error } = await supabase
      .from("rent_payments")
      .select("id, due_date, paid_date, amount, status, method, reference, notes, tenant_id, lease_id, profiles:tenant_id(full_name, email), leases(rooms(room_number))")
      .gte("due_date", from)
      .lte("due_date", to)
      .order("due_date", { ascending: true });
    if (error) return toast.error(error.message);
    const rows = (data ?? []).map((r) => ({
      due_date: r.due_date,
      paid_date: r.paid_date ?? "",
      tenant: (r.profiles as { full_name: string | null } | null)?.full_name ?? "",
      email: (r.profiles as { email: string | null } | null)?.email ?? "",
      room: (r.leases as { rooms: { room_number: string } | null } | null)?.rooms?.room_number ?? "",
      amount: r.amount,
      status: r.status,
      method: r.method ?? "",
      reference: r.reference ?? "",
      notes: r.notes ?? "",
    }));
    downloadCsv(`rent_${from}_to_${to}.csv`, rows);
    toast.success(`Exported ${rows.length} rent rows`);
  }

  async function exportLoans() {
    const { data, error } = await supabase
      .from("loans")
      .select("id, principal, interest_rate, tenure_months, emi_amount, start_date, status, purpose, tenant_id, profiles:tenant_id(full_name, email)")
      .order("start_date", { ascending: true });
    if (error) return toast.error(error.message);
    const rows = (data ?? []).map((l) => ({
      start_date: l.start_date,
      tenant: (l.profiles as { full_name: string | null } | null)?.full_name ?? "",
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
      tenant: (p.profiles as { full_name: string | null } | null)?.full_name ?? "",
      amount: p.amount,
      status: p.status,
      method: p.method ?? "",
      reference: p.reference ?? "",
      loan_id: p.loan_id,
    }));
    downloadCsv(`loan_emis_${from}_to_${to}.csv`, rows);
    toast.success(`Exported ${rows.length} EMI rows`);
  }

  async function exportTenants() {
    const { data: roles } = await supabase.from("user_roles").select("user_id").eq("role", "tenant");
    const ids = (roles ?? []).map((r) => r.user_id);
    if (ids.length === 0) return toast.error("No tenants");
    const [{ data: profiles }, { data: leases }] = await Promise.all([
      supabase.from("profiles").select("*").in("id", ids),
      supabase
        .from("leases")
        .select("tenant_id, monthly_rent, security_deposit, start_date, status, rooms(room_number)")
        .in("tenant_id", ids)
        .eq("status", "active"),
    ]);
    const leaseByTenant = new Map<string, { room: string; rent: number; deposit: number; start: string }>();
    (leases ?? []).forEach((l) =>
      leaseByTenant.set(l.tenant_id, {
        room: (l.rooms as { room_number: string } | null)?.room_number ?? "",
        rent: Number(l.monthly_rent),
        deposit: Number(l.security_deposit),
        start: l.start_date,
      }),
    );
    const rows = (profiles ?? []).map((p) => {
      const l = leaseByTenant.get(p.id);
      return {
        name: p.full_name ?? "",
        email: p.email ?? "",
        phone: p.phone ?? "",
        occupation: p.occupation ?? "",
        address: p.address ?? "",
        current_room: l?.room ?? "",
        monthly_rent: l?.rent ?? "",
        security_deposit: l?.deposit ?? "",
        lease_start: l?.start ?? "",
      };
    });
    downloadCsv(`tenants_${defaultTo}.csv`, rows);
    toast.success(`Exported ${rows.length} tenants`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Reports & Exports</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Summarised metrics for a date range and one-click CSV exports.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Date range</CardTitle>
          <CardDescription>Applies to rent, EMI and summary views below.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-2">
              <Label>From</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label>To</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => { setFrom(defaultFrom); setTo(defaultTo); }}>
                Reset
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
                This month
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
                <IndianRupee className="h-5 w-5 text-primary" />
                <CardTitle>Rent</CardTitle>
              </div>
              <CardDescription>Collection performance in the selected range.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Row label="Billed" value={inr(summary.rentBilled)} />
              <Row label="Collected" value={inr(summary.rentCollected)} tone="ok" />
              <Row label="Pending" value={inr(summary.rentPending)} tone="warn" />
              <Progress pct={rentPct} label={`${rentPct}% collected`} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-primary" />
                <CardTitle>Loans</CardTitle>
              </div>
              <CardDescription>EMI collection and portfolio overview.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Row label="EMI billed" value={inr(summary.emiBilled)} />
              <Row label="EMI collected" value={inr(summary.emiCollected)} tone="ok" />
              <Row label="EMI pending" value={inr(summary.emiPending)} tone="warn" />
              <Row label="Active loans" value={String(summary.activeLoans)} />
              <Row label="Total disbursed (all)" value={inr(summary.disbursed)} />
              <Progress pct={emiPct} label={`${emiPct}% collected`} />
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <CardTitle>Downloads</CardTitle>
          </div>
          <CardDescription>
            Exports are CSV files, ready for Excel or Google Sheets.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <ExportButton
            icon={<IndianRupee className="h-4 w-4" />}
            title="Rent payments"
            subtitle="Filtered by selected date range"
            onClick={exportRent}
          />
          <ExportButton
            icon={<Landmark className="h-4 w-4" />}
            title="Loan EMIs"
            subtitle="Filtered by selected date range"
            onClick={exportLoanEmis}
          />
          <ExportButton
            icon={<Landmark className="h-4 w-4" />}
            title="Loans (all)"
            subtitle="Full loan portfolio"
            onClick={exportLoans}
          />
          <ExportButton
            icon={<Users className="h-4 w-4" />}
            title="Tenants directory"
            subtitle="Profiles with active lease info"
            onClick={exportTenants}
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
