import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  PiggyBank,
  Loader2,
  Search,
  ChevronRight,
  Plus,
  Minus,
  Undo2,
  CheckCircle2,
  Clock,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/deposits")({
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
  head: () => ({ meta: [{ title: "Security Deposits — Rent & Loan Manager" }] }),
  component: DepositsPage,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

type TxType = "deposit" | "deduction" | "refund";

interface LeaseRow {
  id: string;
  tenant_id: string;
  tenant_name: string;
  room_no: string;
  status: string;
  security_deposit: number;
  deposits: number;
  deductions: number;
  refunds: number;
  remaining: number;
  pending_refund: number;
}

function DepositsPage() {
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<LeaseRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["deposits-overview"],
    queryFn: async () => {
      const { data: leases, error } = await supabase
        .from("leases")
        .select(
          "id, tenant_id, security_deposit, status, profiles:tenant_id(full_name), rooms:room_id(room_number)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;

      const leaseIds = (leases ?? []).map((l) => l.id);
      const txByLease = new Map<
        string,
        { deposits: number; deductions: number; refunds: number; pending_refund: number }
      >();
      if (leaseIds.length > 0) {
        const { data: txs } = await supabase
          .from("deposit_transactions")
          .select("lease_id, transaction_type, amount, refund_status")
          .in("lease_id", leaseIds);
        (txs ?? []).forEach((t) => {
          const cur =
            txByLease.get(t.lease_id) ?? {
              deposits: 0,
              deductions: 0,
              refunds: 0,
              pending_refund: 0,
            };
          const amt = Number(t.amount);
          if (t.transaction_type === "deposit") cur.deposits += amt;
          else if (t.transaction_type === "deduction") cur.deductions += amt;
          else if (t.transaction_type === "refund") {
            if (t.refund_status === "processed") cur.refunds += amt;
            else cur.pending_refund += amt;
          }
          txByLease.set(t.lease_id, cur);
        });
      }

      return (leases ?? []).map((l) => {
        const t = txByLease.get(l.id) ?? {
          deposits: 0,
          deductions: 0,
          refunds: 0,
          pending_refund: 0,
        };
        const remaining = t.deposits - t.deductions - t.refunds - t.pending_refund;
        const name =
          ((l.profiles as { full_name: string | null } | null)?.full_name) ?? "—";
        const room =
          ((l.rooms as { room_number: string | null } | null)?.room_number) ?? "—";
        return {
          id: l.id,
          tenant_id: l.tenant_id,
          tenant_name: name,
          room_no: room,
          status: l.status,
          security_deposit: Number(l.security_deposit),
          deposits: t.deposits,
          deductions: t.deductions,
          refunds: t.refunds,
          pending_refund: t.pending_refund,
          remaining,
        } as LeaseRow;
      });
    },
  });

  const filtered = useMemo(() => {
    return (data ?? []).filter((l) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return `${l.tenant_name} ${l.room_no}`.toLowerCase().includes(q);
    });
  }, [data, search]);

  const totals = useMemo(() => {
    const t = { held: 0, deducted: 0, refunded: 0, pending: 0 };
    (data ?? []).forEach((l) => {
      t.held += l.remaining;
      t.deducted += l.deductions;
      t.refunded += l.refunds;
      t.pending += l.pending_refund;
    });
    return t;
  }, [data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Security deposits</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track deposits held, deductions, and refunds per lease.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label="Total held" value={inr(totals.held)} />
        <Mini label="Total deducted" value={inr(totals.deducted)} tone="warn" />
        <Mini label="Refunded" value={inr(totals.refunded)} tone="ok" />
        <Mini label="Refund pending" value={inr(totals.pending)} tone="warn" />
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search tenant or room…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="mt-6 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Lease</TableHead>
                  <TableHead>Deposits</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead>Refunded</TableHead>
                  <TableHead>Remaining</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-16 text-center">
                      <PiggyBank className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">
                        No leases match your search.
                      </p>
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-medium">{l.tenant_name}</TableCell>
                    <TableCell className="text-muted-foreground">{l.room_no}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          l.status === "active"
                            ? "border-blue-200 text-blue-700 dark:border-blue-500/30 dark:text-blue-400"
                            : "text-muted-foreground"
                        }
                      >
                        {l.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{inr(l.deposits)}</TableCell>
                    <TableCell className="text-amber-700 dark:text-amber-400">
                      {inr(l.deductions)}
                    </TableCell>
                    <TableCell className="text-emerald-700 dark:text-emerald-400">
                      {inr(l.refunds)}
                      {l.pending_refund > 0 && (
                        <span className="ml-2 text-xs text-amber-600">
                          (+{inr(l.pending_refund)} pending)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-semibold">{inr(l.remaining)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setDetail(l)}>
                        Ledger <ChevronRight className="ml-1 h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <LedgerDialog lease={detail} onClose={() => setDetail(null)} />
    </div>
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
        <p className={`mt-2 text-2xl font-semibold tracking-tight ${cls}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function LedgerDialog({
  lease,
  onClose,
}: {
  lease: LeaseRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const open = !!lease;
  const [addOpen, setAddOpen] = useState(false);
  const [txType, setTxType] = useState<TxType>("deduction");
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [refundStatus, setRefundStatus] = useState<"pending" | "processed">("pending");

  const { data: rows, isLoading } = useQuery({
    queryKey: ["deposit-ledger", lease?.id],
    queryFn: async () => {
      if (!lease) return [];
      const { data, error } = await supabase
        .from("deposit_transactions")
        .select("*")
        .eq("lease_id", lease.id)
        .order("transaction_date", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!lease,
  });

  const addTx = useMutation({
    mutationFn: async () => {
      if (!lease) return;
      if (amount <= 0) throw new Error("Amount must be greater than 0");
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase.from("deposit_transactions").insert({
        lease_id: lease.id,
        tenant_id: lease.tenant_id,
        transaction_type: txType,
        amount,
        reason: reason.trim() || null,
        transaction_date: txDate,
        method: txType === "deposit" || txType === "refund" ? method : null,
        reference: reference.trim() || null,
        refund_status: txType === "refund" ? refundStatus : null,
        created_by: userData.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Ledger entry recorded");
      qc.invalidateQueries({ queryKey: ["deposit-ledger", lease?.id] });
      qc.invalidateQueries({ queryKey: ["deposits-overview"] });
      setAddOpen(false);
      setAmount(0);
      setReason("");
      setReference("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markProcessed = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("deposit_transactions")
        .update({ refund_status: "processed" })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Refund marked processed");
      qc.invalidateQueries({ queryKey: ["deposit-ledger", lease?.id] });
      qc.invalidateQueries({ queryKey: ["deposits-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeTx = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("deposit_transactions")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Entry removed");
      qc.invalidateQueries({ queryKey: ["deposit-ledger", lease?.id] });
      qc.invalidateQueries({ queryKey: ["deposits-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  let running = 0;
  const withRunning = (rows ?? []).map((r) => {
    const amt = Number(r.amount);
    if (r.transaction_type === "deposit") running += amt;
    else if (r.transaction_type === "deduction") running -= amt;
    else if (r.transaction_type === "refund" && r.refund_status === "processed")
      running -= amt;
    return { ...r, running };
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{lease?.tenant_name} — Deposit ledger</DialogTitle>
          <DialogDescription>
            {lease && (
              <>
                Lease deposit {inr(lease.security_deposit)} · Held{" "}
                <strong>{inr(lease.remaining)}</strong> · Deducted{" "}
                {inr(lease.deductions)} · Refunded {inr(lease.refunds)}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              setTxType("deposit");
              setAmount(0);
              setReason("");
              setAddOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Add deposit
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTxType("deduction");
              setAmount(0);
              setReason("");
              setAddOpen(true);
            }}
          >
            <Minus className="mr-1 h-4 w-4" /> Add deduction
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTxType("refund");
              setAmount(Math.max(0, lease?.remaining ?? 0));
              setReason("");
              setRefundStatus("pending");
              setAddOpen(true);
            }}
          >
            <Undo2 className="mr-1 h-4 w-4" /> Refund
          </Button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Reason / Ref</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center">
                    <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" />
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && withRunning.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                    No entries yet.
                  </TableCell>
                </TableRow>
              )}
              {withRunning.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">
                    {new Date(r.transaction_date).toLocaleDateString("en-IN")}
                  </TableCell>
                  <TableCell>
                    <TypeBadge type={r.transaction_type as TxType} />
                  </TableCell>
                  <TableCell
                    className={
                      r.transaction_type === "deposit"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-700 dark:text-red-400"
                    }
                  >
                    {r.transaction_type === "deposit" ? "+" : "−"}
                    {inr(Number(r.amount))}
                  </TableCell>
                  <TableCell>{inr(r.running)}</TableCell>
                  <TableCell className="max-w-[220px] text-sm text-muted-foreground">
                    {r.reason || "—"}
                    {r.reference && (
                      <span className="ml-1 text-xs">· ref {r.reference}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {r.transaction_type === "refund" ? (
                      r.refund_status === "processed" ? (
                        <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Processed
                        </Badge>
                      ) : (
                        <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                          <Clock className="mr-1 h-3 w-3" /> Pending
                        </Badge>
                      )
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {r.transaction_type === "refund" &&
                        r.refund_status === "pending" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => markProcessed.mutate(r.id)}
                            disabled={markProcessed.isPending}
                          >
                            Mark processed
                          </Button>
                        )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm("Delete this entry?")) removeTx.mutate(r.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>

        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>
                {txType === "deposit"
                  ? "Add deposit"
                  : txType === "deduction"
                    ? "Add deduction"
                    : "Refund deposit"}
              </DialogTitle>
              <DialogDescription>
                {txType === "deduction"
                  ? "Reduces the remaining deposit balance (e.g. damage, unpaid rent)."
                  : txType === "refund"
                    ? "Return deposit to tenant. Mark processed once paid out."
                    : "Record an additional deposit collection."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-2">
                <Label>Amount (₹)</Label>
                <Input
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value) || 0)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>
                  {txType === "deduction" ? "Reason" : "Note"} (optional)
                </Label>
                <Textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              {txType !== "deduction" && (
                <>
                  <div className="grid gap-2">
                    <Label>Method</Label>
                    <Select value={method} onValueChange={setMethod}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="upi">UPI</SelectItem>
                        <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                        <SelectItem value="cheque">Cheque</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Reference (optional)</Label>
                    <Input
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </div>
                </>
              )}
              {txType === "refund" && (
                <div className="grid gap-2">
                  <Label>Refund status</Label>
                  <Select
                    value={refundStatus}
                    onValueChange={(v) =>
                      setRefundStatus(v as "pending" | "processed")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="processed">Processed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => addTx.mutate()}
                disabled={addTx.isPending || amount <= 0}
              >
                {addTx.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

function TypeBadge({ type }: { type: TxType }) {
  if (type === "deposit")
    return (
      <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
        Deposit
      </Badge>
    );
  if (type === "deduction")
    return (
      <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
        Deduction
      </Badge>
    );
  return (
    <Badge className="border-0 bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
      Refund
    </Badge>
  );
}
