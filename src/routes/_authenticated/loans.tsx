import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Landmark,
  Loader2,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ShieldCheck,
  XCircle,
  Zap,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_LOAN_CONFIG,
  type LoanConfig,
  type InterestMethod,
  computeEmi as calcEmi,
  generateSchedule,
  computePayoff,
  checkEligibility,
  computePenalty,
} from "@/lib/loan-utils";

async function loadLoanConfig(): Promise<LoanConfig> {
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "loan_config")
    .maybeSingle();
  const v = (data?.value as Partial<LoanConfig> | null) ?? {};
  return { ...DEFAULT_LOAN_CONFIG, ...v };
}

export const Route = createFileRoute("/_authenticated/loans")({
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
  head: () => ({ meta: [{ title: "Loans — Rent & Loan Manager" }] }),
  component: LoansPage,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

interface LoanRow {
  id: string;
  tenant_id: string;
  principal: number;
  interest_rate: number;
  tenure_months: number;
  emi_amount: number;
  start_date: string;
  status: string;
  purpose: string | null;
  tenant_name: string;
  paid_total: number;
  pending_total: number;
  overdue_count: number;
  last_paid_date: string | null;
  last_paid_method: string | null;
  last_paid_ref: string | null;
}

// computeEmi comes from loan-utils now.

function LoansPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "closed" | "defaulted" | "foreclosed" | "renewed">("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailLoan, setDetailLoan] = useState<LoanRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LoanRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["loans"],
    queryFn: async () => {
      const { data: loans, error } = await supabase
        .from("loans")
        .select(
          "id, tenant_id, principal, interest_rate, tenure_months, emi_amount, start_date, status, purpose, profiles:tenant_id(full_name)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;

      const ids = (loans ?? []).map((l) => l.id);
      const paymentsByLoan = new Map<
        string,
        {
          paid: number;
          pending: number;
          overdue: number;
          last_paid_date: string | null;
          last_paid_method: string | null;
          last_paid_ref: string | null;
        }
      >();
      if (ids.length > 0) {
        const { data: pays } = await supabase
          .from("loan_payments")
          .select("loan_id, amount, status, due_date, paid_date, method, reference")
          .in("loan_id", ids);
        const today = new Date().toISOString().slice(0, 10);
        (pays ?? []).forEach((p) => {
          const cur =
            paymentsByLoan.get(p.loan_id) ?? {
              paid: 0,
              pending: 0,
              overdue: 0,
              last_paid_date: null,
              last_paid_method: null,
              last_paid_ref: null,
            };
          const amt = Number(p.amount);
          if (p.status === "paid") {
            cur.paid += amt;
            if (p.paid_date && (!cur.last_paid_date || p.paid_date > cur.last_paid_date)) {
              cur.last_paid_date = p.paid_date;
              cur.last_paid_method = p.method ?? null;
              cur.last_paid_ref = p.reference ?? null;
            }
          } else {
            cur.pending += amt;
            if (p.due_date < today) cur.overdue += 1;
          }
          paymentsByLoan.set(p.loan_id, cur);
        });
      }

      return (loans ?? []).map((l) => {
        const stats = paymentsByLoan.get(l.id) ?? {
          paid: 0,
          pending: 0,
          overdue: 0,
          last_paid_date: null,
          last_paid_method: null,
          last_paid_ref: null,
        };
        const name =
          ((l.profiles as { full_name: string | null } | null)?.full_name) ?? "—";
        return {
          id: l.id,
          tenant_id: l.tenant_id,
          principal: Number(l.principal),
          interest_rate: Number(l.interest_rate),
          tenure_months: l.tenure_months,
          emi_amount: Number(l.emi_amount),
          start_date: l.start_date,
          status: l.status,
          purpose: l.purpose,
          tenant_name: name,
          paid_total: stats.paid,
          pending_total: stats.pending,
          overdue_count: stats.overdue,
          last_paid_date: stats.last_paid_date,
          last_paid_method: stats.last_paid_method,
          last_paid_ref: stats.last_paid_ref,
        } as LoanRow;
      });
    },
  });

  const filtered = useMemo(() => {
    return (data ?? []).filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!`${l.tenant_name} ${l.purpose ?? ""}`.toLowerCase().includes(q))
          return false;
      }
      return true;
    });
  }, [data, statusFilter, search]);

  const totals = useMemo(() => {
    const t = { active: 0, disbursed: 0, collected: 0, outstanding: 0 };
    (data ?? []).forEach((l) => {
      if (l.status === "active") {
        t.active++;
        t.disbursed += l.principal;
        t.collected += l.paid_total;
        t.outstanding += l.pending_total;
      }
    });
    return t;
  }, [data]);

  const createLoan = useMutation({
    mutationFn: async (payload: {
      tenant_id: string;
      principal: number;
      interest_rate: number;
      tenure_months: number;
      emi_amount: number;
      start_date: string;
      purpose: string | null;
      notes: string | null;
      interest_method: InterestMethod;
    }) => {
      const { data: loan, error } = await supabase
        .from("loans")
        .insert({
          tenant_id: payload.tenant_id,
          principal: payload.principal,
          interest_rate: payload.interest_rate,
          tenure_months: payload.tenure_months,
          emi_amount: payload.emi_amount,
          start_date: payload.start_date,
          status: "active",
          purpose: payload.purpose,
          notes: payload.notes,
          interest_method: payload.interest_method,
          outstanding_principal: payload.principal,
        })
        .select("id")
        .single();
      if (error) throw error;

      const sched = generateSchedule({
        principal: payload.principal,
        annualRatePct: payload.interest_rate,
        months: payload.tenure_months,
        startDate: payload.start_date,
        method: payload.interest_method,
      });
      const rows = sched.map((s) => ({
        loan_id: loan.id,
        tenant_id: payload.tenant_id,
        amount: s.amount,
        principal_component: s.principal_component,
        interest_component: s.interest_component,
        installment_no: s.installment_no,
        due_date: s.due_date,
        status: "pending",
        payment_type: "emi",
      }));
      const { error: pErr } = await supabase.from("loan_payments").insert(rows);
      if (pErr) throw pErr;
    },
    onSuccess: () => {
      toast.success("Loan created and EMI schedule generated");
      qc.invalidateQueries({ queryKey: ["loans"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      setCreateOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const applyPenalties = useMutation({
    mutationFn: async () => {
      const config = await loadLoanConfig();
      const today = new Date().toISOString().slice(0, 10);
      const { data: overdues, error } = await supabase
        .from("loan_payments")
        .select("id, amount, due_date, penalty_amount")
        .eq("status", "pending")
        .lt("due_date", today);
      if (error) throw error;
      let count = 0;
      for (const p of overdues ?? []) {
        const pen = computePenalty({
          amount: Number(p.amount),
          dueDate: p.due_date,
          todayIso: today,
          config,
        });
        if (pen > Number(p.penalty_amount ?? 0)) {
          await supabase
            .from("loan_payments")
            .update({ penalty_amount: pen })
            .eq("id", p.id);
          count++;
        }
      }
      return count;
    },
    onSuccess: (n) => {
      toast.success(`Penalties refreshed on ${n} overdue installment(s)`);
      qc.invalidateQueries({ queryKey: ["loans"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteLoan = useMutation({
    mutationFn: async (loanId: string) => {
      const { error: pErr } = await supabase
        .from("loan_payments")
        .delete()
        .eq("loan_id", loanId);
      if (pErr) throw pErr;

      const { error: lErr } = await supabase
        .from("loans")
        .delete()
        .eq("id", loanId);
      if (lErr) throw lErr;
    },
    onSuccess: () => {
      toast.success("Loan account deleted successfully!");
      qc.invalidateQueries({ queryKey: ["loans"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">होम लोन &amp; किश्त प्रबंधन</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            ग्राहकों को लोन जारी करें, EMI किश्तों पर नज़र रखें और भुगतान दर्ज करें।
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => applyPenalties.mutate()}
            disabled={applyPenalties.isPending}
          >
            {applyPenalties.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Zap className="mr-2 h-4 w-4" />
            )}
            पेनाल्टी अपडेट करें
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            + नया लोन जारी करें
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label="सक्रिय लोन खाते" value={String(totals.active)} />
        <Mini label="कुल वितरित राशि (सक्रिय)" value={inr(totals.disbursed)} />
        <Mini label="कुल प्राप्त राशि (Collected)" value={inr(totals.collected)} tone="ok" />
        <Mini label="कुल बकाया लोन राशि" value={inr(totals.outstanding)} tone="warn" />
      </div>

      <LoanApplicationsAdmin />

      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="ऋणदाता का नाम या उद्देश्य खोजें…"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-1 rounded-md border border-border p-1">
              {[
                { id: "all", label: "सभी" },
                { id: "active", label: "सक्रिय (Active)" },
                { id: "closed", label: "बंद (Closed)" },
                { id: "foreclosed", label: "फॉरक्लोज्ड" },
                { id: "renewed", label: "नवीनीकृत" },
                { id: "defaulted", label: "डिफ़ॉल्टेड" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id as any)}
                  className={`rounded px-3 py-1 text-sm capitalize transition ${
                    statusFilter === tab.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ऋणदाता (Borrower)</TableHead>
                  <TableHead>मूल राशि (Principal)</TableHead>
                  <TableHead>ब्याज दर</TableHead>
                  <TableHead>अवधि (Tenure)</TableHead>
                  <TableHead>मासिक EMI</TableHead>
                  <TableHead>अंतिम EMI भुगतान तिथि</TableHead>
                  <TableHead>प्रगति (Progress)</TableHead>
                  <TableHead>स्थिति (Status)</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={9} className="py-10 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="py-16 text-center">
                      <Landmark className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">
                        {(data ?? []).length === 0
                          ? 'No loans yet. Click "New loan" to issue one.'
                          : "No loans match your filters."}
                      </p>
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((l) => {
                  const total = l.paid_total + l.pending_total;
                  const pct = total > 0 ? Math.round((l.paid_total / total) * 100) : 0;
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">
                        {l.tenant_name}
                        {l.purpose && (
                          <div className="text-xs text-muted-foreground">{l.purpose}</div>
                        )}
                      </TableCell>
                      <TableCell>{inr(l.principal)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {l.interest_rate}%
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {l.tenure_months} mo
                      </TableCell>
                      <TableCell>{inr(l.emi_amount)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {l.last_paid_date ? (
                          <div>
                            <span className="font-medium text-foreground">
                              {new Date(l.last_paid_date).toLocaleDateString("en-IN")}
                            </span>
                            {l.last_paid_method && (
                              <div className="text-[11px] text-muted-foreground">
                                via {l.last_paid_method.toUpperCase()}{" "}
                                {l.last_paid_ref ? `(${l.last_paid_ref})` : ""}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="italic text-muted-foreground">No payments yet</span>
                        )}
                      </TableCell>
                      <TableCell className="min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">{pct}%</span>
                        </div>
                        {l.overdue_count > 0 && (
                          <div className="mt-1 flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
                            <AlertCircle className="h-3 w-3" />
                            {l.overdue_count} overdue
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <LoanStatusBadge status={l.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetailLoan(l)}
                          >
                            Details <ChevronRight className="ml-1 h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                            title="Delete loan account"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(l);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <CreateLoanDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={(p) => createLoan.mutate(p)}
        submitting={createLoan.isPending}
      />
      <LoanDetailDialog
        loan={detailLoan}
        onClose={() => setDetailLoan(null)}
        onDeleteRequest={(l) => {
          setDetailLoan(null);
          setDeleteTarget(l);
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="h-5 w-5" />
              Delete Loan Account
            </DialogTitle>
            <DialogDescription className="pt-2 text-sm text-foreground">
              Are you sure you want to permanently delete the loan account for{" "}
              <strong>{deleteTarget?.tenant_name}</strong> ({inr(deleteTarget?.principal ?? 0)})?
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-red-200 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            <strong>Warning:</strong> All EMI payment schedules ({deleteTarget?.tenure_months} months) and payment records associated with this loan will be permanently deleted from the database.
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && deleteLoan.mutate(deleteTarget.id)}
              disabled={deleteLoan.isPending}
              className="gap-2"
            >
              {deleteLoan.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LoanStatusBadge({ status }: { status: string }) {
  if (status === "closed")
    return (
      <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
        <CheckCircle2 className="mr-1 h-3 w-3" /> Closed
      </Badge>
    );
  if (status === "foreclosed")
    return (
      <Badge className="border-0 bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400">
        <CheckCircle2 className="mr-1 h-3 w-3" /> Foreclosed
      </Badge>
    );
  if (status === "renewed")
    return (
      <Badge className="border-0 bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400">
        Renewed
      </Badge>
    );
  if (status === "defaulted")
    return (
      <Badge className="border-0 bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
        <AlertCircle className="mr-1 h-3 w-3" /> Defaulted
      </Badge>
    );
  return (
    <Badge className="border-0 bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
      Active
    </Badge>
  );
}

function Mini({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn";
}) {
  const cls =
    tone === "ok"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : "";
  return (
    <Card style={{ boxShadow: "var(--shadow-card)" }}>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`mt-2 text-2xl font-semibold tracking-tight ${cls}`}>
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

function CreateLoanDialog({
  open,
  onOpenChange,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSubmit: (p: {
    tenant_id: string;
    principal: number;
    interest_rate: number;
    tenure_months: number;
    emi_amount: number;
    start_date: string;
    purpose: string | null;
    notes: string | null;
    interest_method: InterestMethod;
  }) => void;
  submitting: boolean;
}) {
  const [tenantId, setTenantId] = useState<string>("");
  const [principal, setPrincipal] = useState(50000);
  const [rate, setRate] = useState(12);
  const [months, setMonths] = useState(12);
  const [method, setMethod] = useState<InterestMethod>("reducing");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");

  const { data: tenants } = useQuery({
    queryKey: ["tenants-picker"],
    queryFn: async () => {
      const { data: roles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "tenant");
      const ids = (roles ?? []).map((r) => r.user_id);
      if (ids.length === 0) return [];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids);
      return profiles ?? [];
    },
    enabled: open,
  });

  const { data: config } = useQuery({
    queryKey: ["loan-config"],
    queryFn: loadLoanConfig,
    enabled: open,
  });

  useEffect(() => {
    if (!open || !config) return;
    setRate(config.default_interest_rate);
    setMethod(config.default_interest_method);
  }, [open, config]);


  const { data: tenantContext } = useQuery({
    queryKey: ["loan-eligibility-context", tenantId],
    queryFn: async () => {
      if (!tenantId) return null;
      const [{ data: prof }, { data: activeLoans }] = await Promise.all([
        supabase.from("profiles").select("kyc_status").eq("id", tenantId).maybeSingle(),
        supabase.from("loans").select("id").eq("tenant_id", tenantId).eq("status", "active"),
      ]);
      const loanIds = (activeLoans ?? []).map((l) => l.id);
      let overdue = 0;
      if (loanIds.length > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const { count } = await supabase
          .from("loan_payments")
          .select("id", { count: "exact", head: true })
          .in("loan_id", loanIds)
          .eq("status", "pending")
          .lt("due_date", today);
        overdue = count ?? 0;
      }
      return {
        kycStatus: (prof?.kyc_status as string | null) ?? "pending",
        activeLoansCount: loanIds.length,
        overdueEmiCount: overdue,
      };
    },
    enabled: open && !!tenantId,
  });

  const emi = calcEmi(principal, rate, months, method);
  const eligibility =
    config && tenantContext
      ? checkEligibility({
          requestedAmount: principal,
          requestedTenure: months,
          kycStatus: tenantContext.kycStatus,
          activeLoansCount: tenantContext.activeLoansCount,
          overdueEmiCount: tenantContext.overdueEmiCount,
          config,
        })
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Issue new loan</DialogTitle>
          <DialogDescription>
            Creates the loan and generates a monthly EMI schedule.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>Tenant</Label>
            <Select value={tenantId} onValueChange={setTenantId}>
              <SelectTrigger>
                <SelectValue placeholder="Select tenant" />
              </SelectTrigger>
              <SelectContent>
                {(tenants ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.full_name || t.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>Principal (₹)</Label>
              <Input
                type="number"
                min={1}
                value={principal}
                onChange={(e) => setPrincipal(Number(e.target.value) || 0)}
              />
            </div>
            <div className="grid gap-2">
              <Label>Interest rate (% p.a.)</Label>
              <Input
                type="number"
                min={0}
                step="0.1"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value) || 0)}
              />
            </div>
            <div className="grid gap-2">
              <Label>Tenure (months)</Label>
              <Input
                type="number"
                min={1}
                max={360}
                value={months}
                onChange={(e) => setMonths(Number(e.target.value) || 1)}
              />
            </div>
            <div className="grid gap-2">
              <Label>Start date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
          </div>
          <div className="rounded-md border border-border bg-secondary/40 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Monthly EMI</span>
              <strong>{inr(emi)}</strong>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Total payable</span>
              <strong>{inr(emi * months)}</strong>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Total interest</span>
              <strong>{inr(Math.max(0, emi * months - principal))}</strong>
            </div>
          </div>
          <div className="grid gap-2">
            <Label>Interest method</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as InterestMethod)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="reducing">Reducing balance (EMI)</SelectItem>
                <SelectItem value="flat">Flat rate</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Purpose (optional)</Label>
            <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Notes (optional)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>
          {eligibility && (
            <div className="rounded-md border border-border p-3 text-xs">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                {eligibility.eligible ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700 dark:text-emerald-400">Eligible</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-red-600" />
                    <span className="text-red-700 dark:text-red-400">Not eligible</span>
                  </>
                )}
              </div>
              <ul className="space-y-1">
                {eligibility.checks.map((c) => (
                  <li key={c.rule} className="flex items-start gap-2">
                    <span className={c.ok ? "text-emerald-600" : "text-red-600"}>
                      {c.ok ? "✓" : "✕"}
                    </span>
                    <span>
                      <strong>{c.rule}</strong>
                      <span className="text-muted-foreground"> — {c.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={submitting || !tenantId || principal <= 0 || months <= 0 || emi <= 0}
            onClick={() =>
              onSubmit({
                tenant_id: tenantId,
                principal,
                interest_rate: rate,
                tenure_months: months,
                emi_amount: emi,
                start_date: startDate,
                purpose: purpose.trim() || null,
                notes: notes.trim() || null,
                interest_method: method,
              })
            }
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create loan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LoanDetailDialog({
  loan,
  onClose,
  onDeleteRequest,
}: {
  loan: LoanRow | null;
  onClose: () => void;
  onDeleteRequest?: (loan: LoanRow) => void;
}) {
  const qc = useQueryClient();
  const open = !!loan;
  const [payingId, setPayingId] = useState<string | null>(null);
  const [paidDate, setPaidDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [prepayOpen, setPrepayOpen] = useState(false);
  const [prepayAmt, setPrepayAmt] = useState(0);
  const [foreOpen, setForeOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewAmt, setRenewAmt] = useState(0);
  const [renewMonths, setRenewMonths] = useState(12);
  const [renewMethod, setRenewMethod] = useState<InterestMethod>("reducing");

  const { data: loanFull } = useQuery({
    queryKey: ["loan-full", loan?.id],
    queryFn: async () => {
      if (!loan) return null;
      const { data } = await supabase
        .from("loans")
        .select("*")
        .eq("id", loan.id)
        .maybeSingle();
      return data;
    },
    enabled: !!loan,
  });

  const { data: schedule, isLoading } = useQuery({
    queryKey: ["loan-schedule", loan?.id],
    queryFn: async () => {
      if (!loan) return [];
      const { data, error } = await supabase
        .from("loan_payments")
        .select("*")
        .eq("loan_id", loan.id)
        .order("due_date", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!loan,
  });

  const outstanding = Number(loanFull?.outstanding_principal ?? loan?.principal ?? 0);
  const pendingRows = (schedule ?? []).filter(
    (p) => p.status === "pending" && (p.payment_type ?? "emi") === "emi",
  );

  const markPaid = useMutation({
    mutationFn: async (row: { id: string; principal_component: number | null }) => {
      const paidAmt = Number(
        (schedule ?? []).find((s) => s.id === row.id)?.amount ?? 0,
      );
      const { error } = await supabase
        .from("loan_payments")
        .update({
          status: "paid",
          paid_date: paidDate,
          method,
          reference: reference.trim() || null,
          paid_amount: paidAmt,
        })
        .eq("id", row.id);
      if (error) throw error;
      // reduce outstanding_principal
      const dec = Number(row.principal_component ?? 0);
      if (dec > 0 && loan) {
        await supabase
          .from("loans")
          .update({ outstanding_principal: Math.max(0, outstanding - dec) })
          .eq("id", loan.id);
      }
    },
    onSuccess: () => {
      toast.success("EMI payment recorded");
      qc.invalidateQueries({ queryKey: ["loan-schedule", loan?.id] });
      qc.invalidateQueries({ queryKey: ["loan-full", loan?.id] });
      qc.invalidateQueries({ queryKey: ["loans"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      setPayingId(null);
      setReference("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const closeLoan = useMutation({
    mutationFn: async () => {
      if (!loan) return;
      const { error } = await supabase
        .from("loans")
        .update({
          status: "closed",
          closed_at: new Date().toISOString(),
          closed_reason: "paid",
        })
        .eq("id", loan.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Loan closed");
      qc.invalidateQueries({ queryKey: ["loans"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const prepay = useMutation({
    mutationFn: async () => {
      if (!loan || !loanFull) return;
      if (prepayAmt <= 0 || prepayAmt > outstanding)
        throw new Error("Enter an amount up to the outstanding balance");
      const newOutstanding = Math.max(0, outstanding - prepayAmt);
      // Record prepayment row
      const today = new Date().toISOString().slice(0, 10);
      await supabase.from("loan_payments").insert({
        loan_id: loan.id,
        tenant_id: loan.tenant_id,
        amount: prepayAmt,
        principal_component: prepayAmt,
        interest_component: 0,
        due_date: today,
        paid_date: today,
        status: "paid",
        method: "cash",
        payment_type: "prepayment",
        paid_amount: prepayAmt,
      });
      // Cancel remaining pending EMI rows
      if (pendingRows.length > 0) {
        await supabase
          .from("loan_payments")
          .delete()
          .in(
            "id",
            pendingRows.map((r) => r.id),
          );
      }
      if (newOutstanding <= 0) {
        await supabase
          .from("loans")
          .update({
            outstanding_principal: 0,
            status: "closed",
            closed_at: new Date().toISOString(),
            closed_reason: "paid",
          })
          .eq("id", loan.id);
      } else {
        // Regenerate schedule for remaining months at same EMI count
        const remainingMonths = Math.max(1, pendingRows.length);
        const nextStart =
          pendingRows[0]?.due_date ??
          new Date(new Date().setMonth(new Date().getMonth() + 1))
            .toISOString()
            .slice(0, 10);
        // Use the day before nextStart as generation anchor (generateSchedule adds +1 month)
        const anchor = new Date(nextStart);
        anchor.setMonth(anchor.getMonth() - 1);
        const anchorStr = anchor.toISOString().slice(0, 10);
        const nextInstallmentNo =
          Math.max(
            0,
            ...((schedule ?? [])
              .map((s) => Number(s.installment_no ?? 0))
              .filter((n) => !Number.isNaN(n))),
          ) + 1;
        const rows = generateSchedule({
          principal: newOutstanding,
          annualRatePct: Number(loanFull.interest_rate),
          months: remainingMonths,
          startDate: anchorStr,
          method: (loanFull.interest_method as InterestMethod) ?? "reducing",
          startInstallmentNo: nextInstallmentNo,
        }).map((s) => ({
          loan_id: loan.id,
          tenant_id: loan.tenant_id,
          amount: s.amount,
          principal_component: s.principal_component,
          interest_component: s.interest_component,
          installment_no: s.installment_no,
          due_date: s.due_date,
          status: "pending",
          payment_type: "emi",
        }));
        await supabase.from("loan_payments").insert(rows);
        await supabase
          .from("loans")
          .update({ outstanding_principal: newOutstanding })
          .eq("id", loan.id);
      }
    },
    onSuccess: () => {
      toast.success("Prepayment recorded and schedule updated");
      qc.invalidateQueries({ queryKey: ["loan-schedule", loan?.id] });
      qc.invalidateQueries({ queryKey: ["loan-full", loan?.id] });
      qc.invalidateQueries({ queryKey: ["loans"] });
      setPrepayOpen(false);
      setPrepayAmt(0);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const foreclose = useMutation({
    mutationFn: async () => {
      if (!loan || !loanFull) return;
      const payoff = computePayoff({
        outstandingPrincipal: outstanding,
        annualRatePct: Number(loanFull.interest_rate),
        method: (loanFull.interest_method as InterestMethod) ?? "reducing",
        remainingMonths: Math.max(1, pendingRows.length),
      });
      const today = new Date().toISOString().slice(0, 10);
      await supabase.from("loan_payments").insert({
        loan_id: loan.id,
        tenant_id: loan.tenant_id,
        amount: payoff.payoff,
        principal_component: outstanding,
        interest_component: payoff.interestPortion,
        due_date: today,
        paid_date: today,
        status: "paid",
        method: "cash",
        payment_type: "foreclosure",
        paid_amount: payoff.payoff,
      });
      if (pendingRows.length > 0) {
        await supabase
          .from("loan_payments")
          .delete()
          .in(
            "id",
            pendingRows.map((r) => r.id),
          );
      }
      await supabase
        .from("loans")
        .update({
          outstanding_principal: 0,
          status: "foreclosed",
          closed_at: new Date().toISOString(),
          closed_reason: "foreclosed",
        })
        .eq("id", loan.id);
    },
    onSuccess: () => {
      toast.success("Loan foreclosed");
      qc.invalidateQueries({ queryKey: ["loans"] });
      qc.invalidateQueries({ queryKey: ["loan-schedule", loan?.id] });
      setForeOpen(false);
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const renew = useMutation({
    mutationFn: async () => {
      if (!loan || !loanFull) return;
      if (renewAmt <= 0 || renewMonths <= 0)
        throw new Error("Enter valid amount and tenure");
      // Close current loan
      await supabase
        .from("loans")
        .update({
          status: "renewed",
          outstanding_principal: 0,
          closed_at: new Date().toISOString(),
          closed_reason: "renewed",
        })
        .eq("id", loan.id);
      if (pendingRows.length > 0) {
        await supabase
          .from("loan_payments")
          .delete()
          .in(
            "id",
            pendingRows.map((r) => r.id),
          );
      }
      const rate = Number(loanFull.interest_rate);
      const emi = calcEmi(renewAmt, rate, renewMonths, renewMethod);
      const startDate = new Date().toISOString().slice(0, 10);
      const { data: newLoan, error } = await supabase
        .from("loans")
        .insert({
          tenant_id: loan.tenant_id,
          principal: renewAmt,
          outstanding_principal: renewAmt,
          interest_rate: rate,
          tenure_months: renewMonths,
          emi_amount: emi,
          start_date: startDate,
          status: "active",
          interest_method: renewMethod,
          purpose: `Renewed from ${loan.id.slice(0, 8)}`,
          renewed_from_loan_id: loan.id,
        })
        .select("id")
        .single();
      if (error) throw error;
      const rows = generateSchedule({
        principal: renewAmt,
        annualRatePct: rate,
        months: renewMonths,
        startDate,
        method: renewMethod,
      }).map((s) => ({
        loan_id: newLoan.id,
        tenant_id: loan.tenant_id,
        amount: s.amount,
        principal_component: s.principal_component,
        interest_component: s.interest_component,
        installment_no: s.installment_no,
        due_date: s.due_date,
        status: "pending",
        payment_type: "emi",
      }));
      await supabase.from("loan_payments").insert(rows);
    },
    onSuccess: () => {
      toast.success("Loan renewed");
      qc.invalidateQueries({ queryKey: ["loans"] });
      setRenewOpen(false);
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const today = new Date().toISOString().slice(0, 10);
  const isActive = loanFull?.status === "active";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{loan?.tenant_name} — Loan Details &amp; EMI Ledger</DialogTitle>
          <DialogDescription>
            {loan && (
              <div className="mt-1 space-y-1">
                <div>
                  {inr(loan.principal)} at {loan.interest_rate}% for{" "}
                  {loan.tenure_months} months · EMI {inr(loan.emi_amount)}
                  {loanFull?.interest_method && ` · ${loanFull.interest_method}`}
                  {" · Outstanding "}
                  <strong>{inr(outstanding)}</strong>
                </div>
                {loan.last_paid_date ? (
                  <div className="inline-flex items-center gap-1.5 rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    <span>Last EMI Paid Date:</span>
                    <strong>{new Date(loan.last_paid_date).toLocaleDateString("en-IN")}</strong>
                    {loan.last_paid_method && <span>via {loan.last_paid_method.toUpperCase()}</span>}
                    {loan.last_paid_ref && <span>(Ref: {loan.last_paid_ref})</span>}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1 rounded-md bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">
                    No EMI paid yet
                  </div>
                )}
              </div>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>EMI</TableHead>
                <TableHead>Principal</TableHead>
                <TableHead>Interest</TableHead>
                <TableHead>Penalty</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Paid Date</TableHead>
                <TableHead>Method &amp; Ref</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={11} className="py-8 text-center">
                    <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" />
                  </TableCell>
                </TableRow>
              )}
              {(schedule ?? []).map((p, i) => {
                const eff =
                  p.status === "paid"
                    ? "paid"
                    : p.due_date < today
                      ? "overdue"
                      : "pending";
                const isRow = payingId === p.id;
                const type = (p.payment_type as string) ?? "emi";
                return (
                  <TableRow key={p.id}>
                    <TableCell>{p.installment_no ?? i + 1}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {new Date(p.due_date).toLocaleDateString("en-IN")}
                    </TableCell>
                    <TableCell className="text-xs capitalize text-muted-foreground">
                      {type}
                    </TableCell>
                    <TableCell className="font-semibold">{inr(Number(p.amount))}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {inr(Number(p.principal_component ?? 0))}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {inr(Number(p.interest_component ?? 0))}
                    </TableCell>
                    <TableCell
                      className={
                        Number(p.penalty_amount ?? 0) > 0
                          ? "text-red-600 dark:text-red-400 font-medium"
                          : "text-muted-foreground"
                      }
                    >
                      {inr(Number(p.penalty_amount ?? 0))}
                    </TableCell>
                    <TableCell>
                      {eff === "paid" ? (
                        <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                          Paid
                        </Badge>
                      ) : eff === "overdue" ? (
                        <Badge className="border-0 bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">
                          Overdue
                        </Badge>
                      ) : (
                        <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                          Pending
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {p.paid_date ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {new Date(p.paid_date).toLocaleDateString("en-IN")}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {p.method ? (
                        <span>
                          <span className="uppercase font-medium text-foreground">{p.method}</span>
                          {p.reference ? ` (${p.reference})` : ""}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {p.status !== "paid" && type === "emi" && (
                        <>
                          {isRow ? (
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <div className="flex flex-col items-start text-left">
                                <span className="text-[10px] text-muted-foreground">Paid Date</span>
                                <Input
                                  type="date"
                                  className="h-8 w-[130px]"
                                  value={paidDate}
                                  onChange={(e) => setPaidDate(e.target.value)}
                                />
                              </div>
                              <div className="flex flex-col items-start text-left">
                                <span className="text-[10px] text-muted-foreground">Method</span>
                                <Select value={method} onValueChange={setMethod}>
                                  <SelectTrigger className="h-8 w-[100px]">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="cash">Cash</SelectItem>
                                    <SelectItem value="upi">UPI</SelectItem>
                                    <SelectItem value="bank_transfer">Bank</SelectItem>
                                    <SelectItem value="cheque">Cheque</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex flex-col items-start text-left">
                                <span className="text-[10px] text-muted-foreground">Ref / UTR</span>
                                <Input
                                  className="h-8 w-[100px]"
                                  placeholder="Ref #"
                                  value={reference}
                                  onChange={(e) => setReference(e.target.value)}
                                />
                              </div>
                              <Button
                                size="sm"
                                onClick={() =>
                                  markPaid.mutate({
                                    id: p.id,
                                    principal_component: p.principal_component as number | null,
                                  })
                                }
                                disabled={markPaid.isPending}
                              >
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setPayingId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setPayingId(p.id);
                                setPaidDate(new Date().toISOString().slice(0, 10));
                              }}
                            >
                              Record Payment
                            </Button>
                          )}
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {isActive && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPrepayAmt(0);
                    setPrepayOpen(true);
                  }}
                >
                  Prepay
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setForeOpen(true)}
                >
                  Foreclose
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRenewAmt(Math.round(outstanding));
                    setRenewMonths(12);
                    setRenewMethod(
                      (loanFull?.interest_method as InterestMethod) ?? "reducing",
                    );
                    setRenewOpen(true);
                  }}
                >
                  Renew
                </Button>
              </>
            )}
            {isActive && outstanding <= 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => closeLoan.mutate()}
                disabled={closeLoan.isPending}
              >
                Close loan
              </Button>
            )}
            {loan && onDeleteRequest && (
              <Button
                variant="destructive"
                size="sm"
                className="gap-1.5"
                onClick={() => onDeleteRequest(loan)}
              >
                <Trash2 className="h-4 w-4" /> Delete Loan Account
              </Button>
            )}
          </div>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>

        {/* Prepay dialog */}
        <Dialog open={prepayOpen} onOpenChange={setPrepayOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Prepay</DialogTitle>
              <DialogDescription>
                Outstanding {inr(outstanding)}. Extra payment reduces principal and
                regenerates the remaining schedule.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min={1}
                max={outstanding}
                value={prepayAmt}
                onChange={(e) => setPrepayAmt(Number(e.target.value) || 0)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPrepayOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => prepay.mutate()}
                disabled={prepay.isPending || prepayAmt <= 0}
              >
                {prepay.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Record prepayment
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Foreclose dialog */}
        <Dialog open={foreOpen} onOpenChange={setForeOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Foreclose loan</DialogTitle>
              <DialogDescription>
                Payoff ={" "}
                <strong>
                  {inr(
                    computePayoff({
                      outstandingPrincipal: outstanding,
                      annualRatePct: Number(loanFull?.interest_rate ?? 0),
                      method:
                        (loanFull?.interest_method as InterestMethod) ?? "reducing",
                      remainingMonths: Math.max(1, pendingRows.length),
                    }).payoff,
                  )}
                </strong>
                . This closes the loan and cancels remaining EMIs.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setForeOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => foreclose.mutate()}
                disabled={foreclose.isPending}
              >
                {foreclose.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Confirm foreclose
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Renew dialog */}
        <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Renew loan</DialogTitle>
              <DialogDescription>
                Closes this loan and creates a fresh loan for the tenant.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-2">
                <Label>New principal (₹)</Label>
                <Input
                  type="number"
                  min={1}
                  value={renewAmt}
                  onChange={(e) => setRenewAmt(Number(e.target.value) || 0)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Tenure (months)</Label>
                <Input
                  type="number"
                  min={1}
                  max={360}
                  value={renewMonths}
                  onChange={(e) => setRenewMonths(Number(e.target.value) || 1)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Interest method</Label>
                <Select
                  value={renewMethod}
                  onValueChange={(v) => setRenewMethod(v as InterestMethod)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="reducing">Reducing balance</SelectItem>
                    <SelectItem value="flat">Flat rate</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRenewOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => renew.mutate()} disabled={renew.isPending}>
                {renew.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Renew
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

type AdminApp = {
  id: string;
  tenant_id: string;
  amount: number | string;
  tenure_months: number;
  purpose: string;
  notes: string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  profiles: { full_name: string | null; email: string | null } | null;
};

function LoanApplicationsAdmin() {
  const qc = useQueryClient();
  const [noteFor, setNoteFor] = useState<AdminApp | null>(null);
  const [decision, setDecision] = useState<"approved" | "rejected">("approved");
  const [note, setNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["loan-applications", "admin"],
    queryFn: async () => {
      const { data: apps, error } = await supabase
        .from("loan_applications")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const ids = Array.from(new Set((apps ?? []).map((a) => a.tenant_id)));
      const profMap = new Map<string, { full_name: string | null; email: string | null }>();
      if (ids.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", ids);
        (profs ?? []).forEach((p) =>
          profMap.set(p.id, { full_name: p.full_name, email: p.email }),
        );
      }
      return (apps ?? []).map((a) => ({
        ...a,
        profiles: profMap.get(a.tenant_id) ?? null,
      })) as unknown as AdminApp[];
    },
  });

  const pending = (data ?? []).filter((a) => a.status === "pending");
  const others = (data ?? []).filter((a) => a.status !== "pending").slice(0, 5);

  async function decide() {
    if (!noteFor) return;
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("loan_applications")
      .update({
        status: decision,
        admin_note: note.trim() || null,
        reviewed_by: userData.user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", noteFor.id);
    if (error) return toast.error(error.message);
    toast.success(`Application ${decision}`);

    // On approval, issue the loan automatically so the tenant sees the EMI plan.
    if (decision === "approved") {
      try {
        const tag = `application:${noteFor.id}`;
        const { data: existing } = await supabase
          .from("loans")
          .select("id")
          .eq("tenant_id", noteFor.tenant_id)
          .ilike("notes", `%${tag}%`)
          .maybeSingle();
        if (!existing) {
          const config = await loadLoanConfig();
          const principal = Number(noteFor.amount);
          const months = Number(noteFor.tenure_months);
          const rate = config.default_interest_rate;
          const method = config.default_interest_method;
          const emi = calcEmi(principal, rate, months, method);
          // schedule starts the day after approval
          const start = new Date();
          start.setDate(start.getDate() + 1);
          const startDate = start.toISOString().slice(0, 10);

          const { data: loan, error: lErr } = await supabase
            .from("loans")
            .insert({
              tenant_id: noteFor.tenant_id,
              principal,
              interest_rate: rate,
              tenure_months: months,
              emi_amount: emi,
              start_date: startDate,
              status: "active",
              purpose: noteFor.purpose,
              notes: `${tag}${note.trim() ? ` · ${note.trim()}` : ""}`,
              interest_method: method,
              outstanding_principal: principal,
            })
            .select("id")
            .single();
          if (lErr) throw lErr;

          const sched = generateSchedule({
            principal,
            annualRatePct: rate,
            months,
            startDate,
            method,
          });
          const { error: pErr } = await supabase.from("loan_payments").insert(
            sched.map((s) => ({
              loan_id: loan.id,
              tenant_id: noteFor.tenant_id,
              amount: s.amount,
              principal_component: s.principal_component,
              interest_component: s.interest_component,
              installment_no: s.installment_no,
              due_date: s.due_date,
              status: "pending",
              payment_type: "emi",
            })),
          );
          if (pErr) throw pErr;
          toast.success("Loan issued and EMI schedule generated");
          qc.invalidateQueries({ queryKey: ["loans"] });
        }
      } catch (e) {
        toast.error(
          `Loan could not be created: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }



    // Send SMS notification to tenant
    try {
      const { sendLoanSms } = await import("@/lib/sms.functions");
      const amt = Number(noteFor.amount).toLocaleString("en-IN");
      const name = noteFor.profiles?.full_name || "Customer";
      const msg =
        decision === "approved"
          ? `Hi ${name}, your loan application of Rs.${amt} has been APPROVED. ${note.trim() ? "Note: " + note.trim() + ". " : ""}Team PG.`
          : `Hi ${name}, your loan application of Rs.${amt} has been REJECTED. ${note.trim() ? "Reason: " + note.trim() + ". " : ""}Team PG.`;
      const res = await sendLoanSms({
        data: { tenantId: noteFor.tenant_id, message: msg },
      });
      if (res.ok) toast.success("SMS sent to tenant");
      else toast.warning(`SMS not sent: ${res.error}`);
    } catch (e) {
      toast.warning(`SMS error: ${e instanceof Error ? e.message : String(e)}`);
    }

    setNoteFor(null);
    setNote("");
    qc.invalidateQueries({ queryKey: ["loan-applications", "admin"] });
  }

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Loan applications</h2>
            <p className="text-sm text-muted-foreground">
              {pending.length} pending review
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : pending.length === 0 && others.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No applications yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Tenure</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Applied</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...pending, ...others].map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <p className="font-medium">{a.profiles?.full_name ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.profiles?.email ?? ""}
                      </p>
                    </TableCell>
                    <TableCell>{inr(Number(a.amount))}</TableCell>
                    <TableCell>{a.tenure_months} mo</TableCell>
                    <TableCell className="max-w-[220px] truncate" title={a.purpose}>
                      {a.purpose}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(a.created_at).toLocaleDateString("en-IN")}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`border-0 ${
                          a.status === "approved"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                            : a.status === "rejected"
                              ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400"
                              : a.status === "cancelled"
                                ? "bg-secondary text-secondary-foreground"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                        }`}
                      >
                        {a.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {a.status === "pending" ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDecision("approved");
                              setNote("");
                              setNoteFor(a);
                            }}
                          >
                            <CheckCircle2 className="mr-1 h-4 w-4" />
                            Approve
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDecision("rejected");
                              setNote("");
                              setNoteFor(a);
                            }}
                          >
                            <AlertCircle className="mr-1 h-4 w-4" />
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={!!noteFor} onOpenChange={(v) => !v && setNoteFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {decision === "approved" ? "Approve application" : "Reject application"}
            </DialogTitle>
            <DialogDescription>
              {noteFor
                ? `${noteFor.profiles?.full_name ?? "Tenant"} · ${inr(Number(noteFor.amount))} · ${noteFor.tenure_months} months`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="admin-note">Note to tenant (optional)</Label>
            <Textarea
              id="admin-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                decision === "approved"
                  ? "e.g. Approved. Please collect the amount by Friday."
                  : "e.g. Not eligible at this time."
              }
            />
            {decision === "approved" && (
              <p className="text-xs text-muted-foreground">
                Tip: after approving, click <strong>New loan</strong> above to create the
                actual loan and EMI schedule.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteFor(null)}>
              Cancel
            </Button>
            <Button onClick={decide}>Confirm {decision}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
