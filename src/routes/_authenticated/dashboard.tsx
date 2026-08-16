import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Home,
  Wallet,
  FileText,
  IndianRupee,
  Loader2,
  Printer,
  Download,
  AlertCircle,
  CheckCircle2,
  Landmark,
  Plus,
  X,
  Upload,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_LOAN_CONFIG,
  type LoanConfig,
  computeEmi,
} from "@/lib/loan-utils";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";

function useLoanConfig() {
  return useQuery({
    queryKey: ["loan-config"],
    queryFn: async (): Promise<LoanConfig> => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "loan_config")
        .maybeSingle();
      return { ...DEFAULT_LOAN_CONFIG, ...((data?.value as Partial<LoanConfig> | null) ?? {}) };
    },
  });
}


export const Route = createFileRoute("/_authenticated/dashboard")({
  ssr: false,
  beforeLoad: async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);
    if (roles?.some((r) => r.role === "admin")) {
      throw redirect({ to: "/admin" });
    } else {
      throw redirect({ to: "/buyer" });
    }
  },
  head: () => ({ meta: [{ title: "Dashboard — Property & Loan Manager" }] }),
  component: () => null,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

function TenantDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["tenant-portal"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user!.id;

      const [profileRes, leaseRes, rentRes, loansRes, loanPayRes, docsRes, appsRes] =
        await Promise.all([
          supabase.from("profiles").select("full_name, email").eq("id", uid).maybeSingle(),
          supabase
            .from("leases")
            .select("id, start_date, end_date, monthly_rent, security_deposit, status, rooms(room_number, floor, type)")
            .eq("tenant_id", uid)
            .eq("status", "active")
            .order("start_date", { ascending: false })
            .maybeSingle(),
          supabase
            .from("rent_payments")
            .select("*")
            .eq("tenant_id", uid)
            .order("due_date", { ascending: false }),
          supabase
            .from("loans")
            .select("id, principal, interest_rate, tenure_months, emi_amount, start_date, status, purpose")
            .eq("tenant_id", uid)
            .order("created_at", { ascending: false }),
          supabase
            .from("loan_payments")
            .select("*")
            .eq("tenant_id", uid)
            .order("due_date", { ascending: true }),
          supabase
            .from("documents")
            .select("*")
            .eq("tenant_id", uid)
            .order("created_at", { ascending: false }),
          supabase
            .from("loan_applications")
            .select("*")
            .eq("tenant_id", uid)
            .order("created_at", { ascending: false }),
        ]);

      return {
        profile: profileRes.data,
        lease: leaseRes.data,
        rentPayments: rentRes.data ?? [],
        loans: loansRes.data ?? [],
        loanPayments: loanPayRes.data ?? [],
        documents: docsRes.data ?? [],
        applications: appsRes.data ?? [],
      };
    },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const lease = data?.lease;
  const room = (lease?.rooms as { room_number: string; floor: string | null; type: string | null } | null) ?? null;
  const rents = data?.rentPayments ?? [];
  const loans = data?.loans ?? [];
  const loanPays = data?.loanPayments ?? [];
  const docs = data?.documents ?? [];
  const applications = data?.applications ?? [];
  const today = new Date().toISOString().slice(0, 10);

  const nextRent = rents.find((r) => r.status !== "paid");
  const activeLoans = loans.filter((l) => l.status === "active");
  const totalOutstanding = loanPays
    .filter((p) => p.status !== "paid")
    .reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Welcome{data?.profile?.full_name ? `, ${data.profile.full_name.split(" ")[0]}` : ""}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your tenancy, rent history, loans and documents.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<Home className="h-4 w-4" />}
          label="Current Room"
          value={room ? `Room ${room.room_number}` : "—"}
          hint={room ? `${room.type ?? ""}${room.floor ? ` · Floor ${room.floor}` : ""}` : "Not assigned yet"}
        />
        <StatCard
          icon={<IndianRupee className="h-4 w-4" />}
          label="Monthly Rent"
          value={lease ? inr(Number(lease.monthly_rent)) : "—"}
          hint={lease ? `Since ${new Date(lease.start_date).toLocaleDateString("en-IN")}` : "No active lease"}
        />
        <StatCard
          icon={<Wallet className="h-4 w-4" />}
          label="Security Deposit"
          value={lease ? inr(Number(lease.security_deposit)) : "—"}
          hint={lease ? "Held with property" : "—"}
        />
        <StatCard
          icon={<FileText className="h-4 w-4" />}
          label="Active Loans"
          value={String(activeLoans.length)}
          hint={activeLoans.length > 0 ? `${inr(totalOutstanding)} outstanding` : "No loans"}
        />
      </div>

      {nextRent && (
        <Card
          className="border-amber-200 bg-amber-50/60 dark:border-amber-500/20 dark:bg-amber-500/10"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-medium">
                  Next rent due — {inr(Number(nextRent.amount))}
                </p>
                <p className="text-sm text-muted-foreground">
                  {nextRent.due_date < today ? "Overdue since " : "Due on "}
                  {new Date(nextRent.due_date).toLocaleDateString("en-IN")}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Pay offline — your admin will confirm receipt.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Rent history</CardTitle>
          <CardDescription>All rent invoices raised against your lease.</CardDescription>
        </CardHeader>
        <CardContent>
          {rents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No rent invoices yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Due date</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Paid on</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Receipt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rents.map((r) => {
                    const eff =
                      r.status === "paid"
                        ? "paid"
                        : r.due_date < today
                          ? "overdue"
                          : "pending";
                    return (
                      <TableRow key={r.id}>
                        <TableCell>
                          {new Date(r.due_date).toLocaleDateString("en-IN")}
                        </TableCell>
                        <TableCell>{inr(Number(r.amount))}</TableCell>
                        <TableCell>
                          <StatusBadge status={eff} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {r.paid_date ? new Date(r.paid_date).toLocaleDateString("en-IN") : "—"}
                        </TableCell>
                        <TableCell className="capitalize text-muted-foreground">
                          {r.method?.replace("_", " ") || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {r.status === "paid" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                printRentReceipt({
                                  id: r.id,
                                  tenant_name: data?.profile?.full_name ?? "",
                                  room_number: room?.room_number ?? "—",
                                  amount: Number(r.amount),
                                  due_date: r.due_date,
                                  paid_date: r.paid_date,
                                  method: r.method,
                                  reference: r.reference,
                                })
                              }
                            >
                              <Printer className="mr-1 h-4 w-4" />
                              Print
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <LoanApplicationsCard applications={applications} />

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Buy a property</CardTitle>
            <CardDescription className="mt-1">
              Browse available rooms, galas, shops, offices and plots — apply for booking and
              pay in easy installments.
            </CardDescription>
          </div>
          <Button asChild>
            <Link to="/my-property">Apply for property</Link>
          </Button>
        </CardHeader>
      </Card>





      {loans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your loans</CardTitle>
            <CardDescription>Loan agreements and repayment progress.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {loans.map((l) => {
              const pays = loanPays.filter((p) => p.loan_id === l.id);
              const paid = pays.filter((p) => p.status === "paid").reduce((s, p) => s + Number(p.amount), 0);
              const pending = pays.filter((p) => p.status !== "paid").reduce((s, p) => s + Number(p.amount), 0);
              const total = paid + pending;
              const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
              return (
                <div key={l.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-semibold">{inr(Number(l.principal))}</p>
                        <LoanStatusBadge status={l.status} />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {l.interest_rate}% · {l.tenure_months} months · EMI {inr(Number(l.emi_amount))}
                      </p>
                      {l.purpose && (
                        <p className="mt-1 text-xs text-muted-foreground">Purpose: {l.purpose}</p>
                      )}
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-muted-foreground">Outstanding</p>
                      <p className="text-lg font-semibold">{inr(pending)}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground">{pct}% paid</span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-4">
                    <MiniStat label="Monthly EMI" value={inr(Number(l.emi_amount))} />
                    <MiniStat label="Total payable" value={inr(total)} />
                    <MiniStat label="Paid so far" value={inr(paid)} />
                    <MiniStat
                      label="Next due"
                      value={
                        pays.find((p) => p.status !== "paid")
                          ? new Date(
                              pays.find((p) => p.status !== "paid")!.due_date,
                            ).toLocaleDateString("en-IN")
                          : "—"
                      }
                    />
                  </div>

                  {pays.length > 0 && (
                    <div className="mt-4 h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={buildLoanChart(pays, total)}>
                          <defs>
                            <linearGradient id={`g-${l.id}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                              <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                          <YAxis
                            tick={{ fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                            width={60}
                            tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                          />
                          <RTooltip
                            formatter={(v: number, n: string) => [inr(Number(v)), n]}
                            labelFormatter={(l2: string) => `Installment ${l2}`}
                          />
                          <Area
                            type="monotone"
                            dataKey="Remaining"
                            stroke="hsl(var(--primary))"
                            fill={`url(#g-${l.id})`}
                            strokeWidth={2}
                          />
                          <Area
                            type="monotone"
                            dataKey="Paid"
                            stroke="hsl(var(--muted-foreground))"
                            fill="transparent"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  <div className="mt-4 overflow-x-auto">

                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>#</TableHead>
                          <TableHead>Due</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Paid on</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pays.map((p, i) => {
                          const eff =
                            p.status === "paid" ? "paid" : p.due_date < today ? "overdue" : "pending";
                          return (
                            <TableRow key={p.id}>
                              <TableCell>{i + 1}</TableCell>
                              <TableCell>{new Date(p.due_date).toLocaleDateString("en-IN")}</TableCell>
                              <TableCell>{inr(Number(p.amount))}</TableCell>
                              <TableCell>
                                <StatusBadge status={eff} />
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {p.paid_date ? new Date(p.paid_date).toLocaleDateString("en-IN") : "—"}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <VerifyYourselfCard documents={docs} />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "paid")
    return (
      <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
        <CheckCircle2 className="mr-1 h-3 w-3" /> Paid
      </Badge>
    );
  if (status === "overdue")
    return (
      <Badge className="border-0 bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
        <AlertCircle className="mr-1 h-3 w-3" /> Overdue
      </Badge>
    );
  return (
    <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
      Pending
    </Badge>
  );
}

function LoanStatusBadge({ status }: { status: string }) {
  if (status === "closed")
    return (
      <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
        Closed
      </Badge>
    );
  if (status === "defaulted")
    return (
      <Badge className="border-0 bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
        Defaulted
      </Badge>
    );
  return (
    <Badge className="border-0 bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
      Active
    </Badge>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card style={{ boxShadow: "var(--shadow-card)" }}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <span className="rounded-md bg-secondary p-1.5 text-secondary-foreground">
            {icon}
          </span>
        </div>
        <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function printRentReceipt(r: {
  id: string;
  tenant_name: string;
  room_number: string;
  amount: number;
  due_date: string;
  paid_date: string | null;
  method: string | null;
  reference: string | null;
}) {
  const amt = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(r.amount);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Rent Receipt</title>
<style>
  body{font-family:ui-sans-serif,system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 24px;color:#0f172a}
  h1{margin:0 0 4px;font-size:22px}
  .muted{color:#64748b;font-size:13px}
  .row{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #e2e8f0}
  .total{font-size:20px;font-weight:600;margin-top:16px;display:flex;justify-content:space-between}
  .badge{display:inline-block;padding:2px 10px;border-radius:999px;background:#dcfce7;color:#166534;font-size:12px;font-weight:600}
</style></head><body>
<h1>Rent Receipt</h1>
<div class="muted">Rent &amp; Loan Manager</div>
<div style="margin:24px 0"><span class="badge">PAID</span></div>
<div class="row"><span>Tenant</span><strong>${escapeHtml(r.tenant_name)}</strong></div>
<div class="row"><span>Room</span><strong>${escapeHtml(r.room_number)}</strong></div>
<div class="row"><span>Due date</span><strong>${new Date(r.due_date).toLocaleDateString("en-IN")}</strong></div>
<div class="row"><span>Paid on</span><strong>${r.paid_date ? new Date(r.paid_date).toLocaleDateString("en-IN") : "—"}</strong></div>
<div class="row"><span>Method</span><strong>${escapeHtml(r.method || "—")}</strong></div>
<div class="row"><span>Reference</span><strong>${escapeHtml(r.reference || "—")}</strong></div>
<div class="total"><span>Amount</span><span>${amt}</span></div>
<p class="muted" style="margin-top:32px">Receipt ID: ${r.id}</p>
<script>window.onload=()=>window.print()</script>
</body></html>`;
  const w = window.open("", "_blank", "width=720,height=900");
  if (!w) {
    toast.error("Popup blocked — allow popups to print receipts");
    return;
  }
  w.document.write(html);
  w.document.close();
}

type LoanApp = {
  id: string;
  amount: number | string;
  tenure_months: number;
  purpose: string;
  notes: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  admin_note: string | null;
  created_at: string;
};

function LoanApplicationsCard({ applications }: { applications: LoanApp[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    amount: "",
    tenure_months: "12",
    purpose: "",
    notes: "",
  });

  const { data: loanConfig } = useLoanConfig();
  const cfg = loanConfig ?? DEFAULT_LOAN_CONFIG;

  const preview = useMemo(() => {
    const amount = Number(form.amount);
    const months = Number(form.tenure_months);
    if (!amount || amount <= 0 || !months || months <= 0) return null;
    const emi = computeEmi(amount, cfg.default_interest_rate, months, cfg.default_interest_method);
    const totalPayable = emi * months;
    return {
      emi,
      months,
      totalPayable,
      totalInterest: Math.max(0, totalPayable - amount),
    };
  }, [form.amount, form.tenure_months, cfg.default_interest_rate, cfg.default_interest_method]);

  const hasPending = useMemo(
    () => applications.some((a) => a.status === "pending"),
    [applications],
  );



  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(form.amount);
    const tenure = Number(form.tenure_months);
    if (!amount || amount <= 0) return toast.error("Enter a valid amount");
    if (!tenure || tenure <= 0) return toast.error("Enter a valid tenure");
    if (!form.purpose.trim()) return toast.error("Purpose is required");

    setSubmitting(true);
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) {
      setSubmitting(false);
      return toast.error("Not signed in");
    }
    const { error } = await supabase.from("loan_applications").insert({
      tenant_id: uid,
      amount,
      tenure_months: tenure,
      purpose: form.purpose.trim(),
      notes: form.notes.trim() || null,
    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    toast.success("Loan application submitted");
    setForm({ amount: "", tenure_months: "12", purpose: "", notes: "" });
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["tenant-portal"] });
  }

  async function cancel(id: string) {
    const { error } = await supabase
      .from("loan_applications")
      .update({ status: "cancelled" })
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Application cancelled");
    qc.invalidateQueries({ queryKey: ["tenant-portal"] });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-primary" />
            <CardTitle>Loan applications</CardTitle>
          </div>
          <CardDescription className="mt-1">
            Apply for a private loan. Admin will review and get back to you.
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button disabled={hasPending}>
              <Plus className="mr-2 h-4 w-4" />
              Apply for loan
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New loan application</DialogTitle>
              <DialogDescription>
                Fill in the details. Your admin will review this request.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="amt">Amount (₹)</Label>
                  <Input
                    id="amt"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="50000"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tn">Tenure (months)</Label>
                  <Input
                    id="tn"
                    type="number"
                    min="1"
                    max="240"
                    step="1"
                    value={form.tenure_months}
                    onChange={(e) => setForm({ ...form, tenure_months: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="rounded-lg border border-border bg-muted/40 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Estimated EMI</p>
                  <Badge variant="secondary">
                    {cfg.default_interest_rate}% p.a. ·{" "}
                    {cfg.default_interest_method === "flat" ? "Flat" : "Reducing"}
                  </Badge>
                </div>
                {preview ? (
                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-muted-foreground">Monthly EMI</p>
                      <p className="text-base font-semibold">{inr(preview.emi)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Tenure</p>
                      <p className="text-base font-semibold">
                        {preview.months} mo
                        {preview.months >= 12
                          ? ` (${(preview.months / 12).toFixed(preview.months % 12 === 0 ? 0 : 1)} yr)`
                          : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Total interest</p>
                      <p className="text-base font-semibold">{inr(preview.totalInterest)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Total payable</p>
                      <p className="text-base font-semibold">{inr(preview.totalPayable)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Enter an amount and tenure to see your monthly EMI at the current{" "}
                    {cfg.default_interest_rate}% interest rate.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="pp">Purpose</Label>
                <Input
                  id="pp"
                  placeholder="e.g. Medical emergency, education, business"
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nt">Additional notes (optional)</Label>
                <Textarea
                  id="nt"
                  rows={3}
                  placeholder="Anything the admin should know"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Submit application
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {applications.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-10 text-center">
            <Landmark className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No applications yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Need funds? Apply for a private loan in under a minute.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Applied on</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Tenure</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      {new Date(a.created_at).toLocaleDateString("en-IN")}
                    </TableCell>
                    <TableCell>
                      {new Intl.NumberFormat("en-IN", {
                        style: "currency",
                        currency: "INR",
                        maximumFractionDigits: 0,
                      }).format(Number(a.amount))}
                    </TableCell>
                    <TableCell>{a.tenure_months} mo</TableCell>
                    <TableCell className="max-w-[220px] truncate" title={a.purpose}>
                      {a.purpose}
                    </TableCell>
                    <TableCell>
                      <AppStatusBadge status={a.status} />
                      {a.admin_note && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Note: {a.admin_note}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {a.status === "pending" && (
                        <Button variant="ghost" size="sm" onClick={() => cancel(a.id)}>
                          <X className="mr-1 h-4 w-4" />
                          Cancel
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AppStatusBadge({ status }: { status: string }) {
  if (status === "approved")
    return (
      <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
        Approved
      </Badge>
    );
  if (status === "rejected")
    return (
      <Badge className="border-0 bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
        Rejected
      </Badge>
    );
  if (status === "cancelled")
    return (
      <Badge className="border-0 bg-secondary text-secondary-foreground">Cancelled</Badge>
    );
  return (
    <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
      Pending review
    </Badge>
  );
}

type DocRow = {
  id: string;
  title: string;
  category: string;
  storage_path: string;
  uploaded_by: string | null;
  created_at: string;
  size_bytes: number | null;
  mime_type: string | null;
};

const KYC_CATEGORIES = [
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "pan", label: "PAN Card" },
  { value: "address_proof", label: "Address Proof" },
  { value: "id_proof", label: "Other ID Proof" },
  { value: "photo", label: "Photograph" },
  { value: "other", label: "Other" },
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
];

function VerifyYourselfCard({ documents }: { documents: DocRow[] }) {
  const qc = useQueryClient();
  const [category, setCategory] = useState("aadhaar");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const myUploads = documents.filter((d) => d.uploaded_by);
  const requiredDone = new Set(
    documents.map((d) => d.category).filter((c) => ["aadhaar", "pan", "address_proof"].includes(c)),
  );

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return toast.error("Choose a file to upload");
    if (file.size > MAX_UPLOAD_BYTES) return toast.error("File is larger than 10 MB");
    if (file.type && !ALLOWED_MIMES.includes(file.type))
      return toast.error("Only JPG, PNG, WEBP, HEIC or PDF are allowed");
    const displayTitle = title.trim() || file.name;

    setUploading(true);
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) {
      setUploading(false);
      return toast.error("Not signed in");
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${uid}/${Date.now()}-${safeName}`;

    const { error: upErr } = await supabase.storage
      .from("tenant-documents")
      .upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (upErr) {
      setUploading(false);
      return toast.error(upErr.message);
    }

    const { error: dbErr } = await supabase.from("documents").insert({
      tenant_id: uid,
      uploaded_by: uid,
      title: displayTitle,
      category,
      storage_path: path,
      mime_type: file.type || null,
      size_bytes: file.size,
    });
    setUploading(false);
    if (dbErr) {
      // Try to clean the orphan storage object
      await supabase.storage.from("tenant-documents").remove([path]);
      return toast.error(dbErr.message);
    }

    toast.success("Document uploaded");
    setFile(null);
    setTitle("");
    (document.getElementById("kyc-file") as HTMLInputElement | null)?.value &&
      ((document.getElementById("kyc-file") as HTMLInputElement).value = "");
    qc.invalidateQueries({ queryKey: ["tenant-portal"] });
  }

  async function view(path: string) {
    const { data: signed, error } = await supabase.storage
      .from("tenant-documents")
      .createSignedUrl(path, 60);
    if (error || !signed) return toast.error("Could not open document");
    window.open(signed.signedUrl, "_blank");
  }

  async function remove(d: DocRow) {
    if (!confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
    const { error: sErr } = await supabase.storage
      .from("tenant-documents")
      .remove([d.storage_path]);
    if (sErr) return toast.error(sErr.message);
    const { error: dErr } = await supabase.from("documents").delete().eq("id", d.id);
    if (dErr) return toast.error(dErr.message);
    toast.success("Deleted");
    qc.invalidateQueries({ queryKey: ["tenant-portal"] });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <CardTitle>Verify yourself</CardTitle>
        </div>
        <CardDescription>
          Upload your KYC documents securely. Only you and your admin can see these files.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-2 sm:grid-cols-3">
          <VerifyChip label="Aadhaar" done={requiredDone.has("aadhaar")} />
          <VerifyChip label="PAN" done={requiredDone.has("pan")} />
          <VerifyChip label="Address proof" done={requiredDone.has("address_proof")} />
        </div>

        <form
          onSubmit={upload}
          className="grid gap-4 rounded-lg border border-dashed border-border p-4 sm:grid-cols-2"
        >
          <div className="space-y-2">
            <Label htmlFor="kyc-cat">Document type</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="kyc-cat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KYC_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="kyc-title">Title (optional)</Label>
            <Input
              id="kyc-title"
              placeholder="e.g. Aadhaar - front"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="kyc-file">File</Label>
            <Input
              id="kyc-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <p className="text-xs text-muted-foreground">
              JPG, PNG, WEBP, HEIC or PDF. Max 10 MB.
            </p>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" disabled={uploading || !file}>
              {uploading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Upload
            </Button>
          </div>
        </form>

        <div>
          <h3 className="mb-3 text-sm font-medium">My documents</h3>
          {documents.length === 0 ? (
            <p className="rounded-lg border border-border py-8 text-center text-sm text-muted-foreground">
              You haven't uploaded anything yet.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {documents.map((d) => {
                const isMine = myUploads.some((m) => m.id === d.id);
                const cat = KYC_CATEGORIES.find((c) => c.value === d.category)?.label ?? d.category;
                return (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{d.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {cat} · {new Date(d.created_at).toLocaleDateString("en-IN")}
                        {isMine ? " · uploaded by you" : " · shared by admin"}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => view(d.storage_path)}>
                        <Download className="mr-1 h-4 w-4" />
                        View
                      </Button>
                      {isMine && (
                        <Button variant="ghost" size="sm" onClick={() => remove(d)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function VerifyChip({ label, done }: { label: string; done: boolean }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
        done
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "border-border bg-secondary/40 text-muted-foreground"
      }`}
    >
      {done ? (
        <CheckCircle2 className="h-4 w-4" />
      ) : (
        <AlertCircle className="h-4 w-4" />
      )}
      <span>{label}</span>
      <span className="ml-auto text-xs">{done ? "Uploaded" : "Missing"}</span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold">{value}</p>
    </div>
  );
}

function buildLoanChart(
  pays: { amount: number | string; status: string }[],
  total: number,
) {
  let paid = 0;
  return pays.map((p, i) => {
    if (p.status === "paid") paid += Number(p.amount);
    return {
      label: `${i + 1}`,
      Paid: Math.round(paid),
      Remaining: Math.round(Math.max(0, total - paid)),
    };
  });
}
