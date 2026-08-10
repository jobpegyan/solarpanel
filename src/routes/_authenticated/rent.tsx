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
import {
  IndianRupee,
  Loader2,
  Search,
  CheckCircle2,
  AlertCircle,
  CalendarPlus,
  Printer,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/rent")({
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
  head: () => ({ meta: [{ title: "Rent Management — Rent & Loan Manager" }] }),
  component: RentPage,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

const currentYm = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

interface RentRow {
  id: string;
  lease_id: string;
  tenant_id: string;
  amount: number;
  due_date: string;
  paid_date: string | null;
  status: string;
  method: string | null;
  reference: string | null;
  notes: string | null;
  tenant_name: string;
  room_number: string;
}

function RentPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState<string>(currentYm());
  const [status, setStatus] = useState<"all" | "pending" | "paid" | "overdue">("all");
  const [search, setSearch] = useState("");
  const [genOpen, setGenOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<RentRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["rent", month],
    queryFn: async () => {
      const [y, m] = month.split("-").map(Number);
      const start = `${y}-${String(m).padStart(2, "0")}-01`;
      const endDate = new Date(y, m, 1);
      const end = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-01`;

      const { data: rents, error } = await supabase
        .from("rent_payments")
        .select(
          "id, lease_id, tenant_id, amount, due_date, paid_date, status, method, reference, notes, leases(rooms(room_number)), profiles:tenant_id(full_name)",
        )
        .gte("due_date", start)
        .lt("due_date", end)
        .order("due_date", { ascending: true });
      if (error) throw error;

      return (rents ?? []).map((r) => {
        const room =
          ((r.leases as { rooms: { room_number: string } | null } | null)?.rooms
            ?.room_number) ?? "—";
        const name =
          ((r.profiles as { full_name: string | null } | null)?.full_name) ?? "—";
        return {
          id: r.id,
          lease_id: r.lease_id,
          tenant_id: r.tenant_id,
          amount: Number(r.amount),
          due_date: r.due_date,
          paid_date: r.paid_date,
          status: r.status,
          method: r.method,
          reference: r.reference,
          notes: r.notes,
          tenant_name: name,
          room_number: room,
        } as RentRow;
      });
    },
  });

  const today = new Date().toISOString().slice(0, 10);
  const withEffectiveStatus = useMemo(() => {
    return (data ?? []).map((r) => ({
      ...r,
      effective:
        r.status === "paid"
          ? "paid"
          : r.due_date < today
            ? "overdue"
            : "pending",
    }));
  }, [data, today]);

  const filtered = useMemo(() => {
    return withEffectiveStatus.filter((r) => {
      if (status !== "all" && r.effective !== status) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !`${r.tenant_name} ${r.room_number}`.toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [withEffectiveStatus, status, search]);

  const totals = useMemo(() => {
    const t = { billed: 0, collected: 0, pending: 0, overdue: 0 };
    withEffectiveStatus.forEach((r) => {
      t.billed += r.amount;
      if (r.effective === "paid") t.collected += r.amount;
      else if (r.effective === "overdue") t.overdue += r.amount;
      else t.pending += r.amount;
    });
    return t;
  }, [withEffectiveStatus]);

  const generate = useMutation({
    mutationFn: async ({ ym, dueDay }: { ym: string; dueDay: number }) => {
      const [y, m] = ym.split("-").map(Number);
      const start = `${y}-${String(m).padStart(2, "0")}-01`;
      const endDate = new Date(y, m, 1);
      const end = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-01`;
      const due = `${y}-${String(m).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;

      const { data: leases, error } = await supabase
        .from("leases")
        .select("id, tenant_id, monthly_rent, start_date, end_date, status")
        .eq("status", "active");
      if (error) throw error;

      const eligible = (leases ?? []).filter((l) => {
        if (l.start_date >= end) return false;
        if (l.end_date && l.end_date < start) return false;
        return true;
      });
      if (eligible.length === 0) return { created: 0, skipped: 0 };

      const { data: existing } = await supabase
        .from("rent_payments")
        .select("lease_id")
        .in("lease_id", eligible.map((l) => l.id))
        .gte("due_date", start)
        .lt("due_date", end);
      const existingSet = new Set((existing ?? []).map((e) => e.lease_id));

      const rows = eligible
        .filter((l) => !existingSet.has(l.id))
        .map((l) => ({
          lease_id: l.id,
          tenant_id: l.tenant_id,
          amount: l.monthly_rent,
          due_date: due,
          status: "pending",
        }));
      if (rows.length === 0) return { created: 0, skipped: eligible.length };

      const { error: insErr } = await supabase.from("rent_payments").insert(rows);
      if (insErr) throw insErr;
      return { created: rows.length, skipped: eligible.length - rows.length };
    },
    onSuccess: (res) => {
      toast.success(
        `Generated ${res.created} rent invoice${res.created === 1 ? "" : "s"}${res.skipped ? ` (${res.skipped} skipped)` : ""}`,
      );
      qc.invalidateQueries({ queryKey: ["rent"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      setGenOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markPaid = useMutation({
    mutationFn: async (payload: {
      id: string;
      paid_date: string;
      method: string;
      reference: string | null;
      notes: string | null;
    }) => {
      const { error } = await supabase
        .from("rent_payments")
        .update({
          status: "paid",
          paid_date: payload.paid_date,
          method: payload.method,
          reference: payload.reference,
          notes: payload.notes,
        })
        .eq("id", payload.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Payment recorded");
      qc.invalidateQueries({ queryKey: ["rent"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      setPayTarget(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Rent Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate monthly invoices, track collection and record payments.
          </p>
        </div>
        <Button onClick={() => setGenOpen(true)}>
          <CalendarPlus className="mr-2 h-4 w-4" />
          Generate rent
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label={`Billed — ${monthLabel(month)}`} value={inr(totals.billed)} />
        <Mini label="Collected" value={inr(totals.collected)} tone="ok" />
        <Mini label="Pending" value={inr(totals.pending)} tone="warn" />
        <Mini label="Overdue" value={inr(totals.overdue)} tone="bad" />
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-wrap gap-3">
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value || currentYm())}
              className="w-[180px]"
            />
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search tenant or room…"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-1 rounded-md border border-border p-1">
              {(["all", "pending", "overdue", "paid"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setStatus(f)}
                  className={`rounded px-3 py-1 text-sm capitalize transition ${
                    status === f
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Paid on</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-16 text-center">
                      <IndianRupee className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">
                        {withEffectiveStatus.length === 0
                          ? `No rent invoices for ${monthLabel(month)}. Click "Generate rent" to create them.`
                          : "No records match your filters."}
                      </p>
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.tenant_name}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className="border-0 bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400"
                      >
                        Room {r.room_number}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(r.due_date).toLocaleDateString("en-IN")}
                    </TableCell>
                    <TableCell>{inr(r.amount)}</TableCell>
                    <TableCell>
                      <StatusBadge status={r.effective} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.paid_date
                        ? new Date(r.paid_date).toLocaleDateString("en-IN")
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.status === "paid" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => printReceipt(r)}
                        >
                          <Printer className="mr-1 h-4 w-4" />
                          Receipt
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => setPayTarget(r)}>
                          Mark paid
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <GenerateDialog
        open={genOpen}
        onOpenChange={setGenOpen}
        defaultMonth={month}
        onSubmit={(ym, day) => generate.mutate({ ym, dueDay: day })}
        submitting={generate.isPending}
      />
      <PayDialog
        target={payTarget}
        onClose={() => setPayTarget(null)}
        onSubmit={(p) => markPaid.mutate(p)}
        submitting={markPaid.isPending}
      />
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

function Mini({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "bad";
}) {
  const cls =
    tone === "ok"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warn"
        ? "text-amber-600 dark:text-amber-400"
        : tone === "bad"
          ? "text-red-600 dark:text-red-400"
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

function GenerateDialog({
  open,
  onOpenChange,
  defaultMonth,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultMonth: string;
  onSubmit: (ym: string, dueDay: number) => void;
  submitting: boolean;
}) {
  const [ym, setYm] = useState(defaultMonth);
  const [day, setDay] = useState(5);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate monthly rent</DialogTitle>
          <DialogDescription>
            Creates pending rent invoices for every active lease. Existing invoices
            for the same month are skipped.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>Month</Label>
            <Input
              type="month"
              value={ym}
              onChange={(e) => setYm(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Due day of month</Label>
            <Input
              type="number"
              min={1}
              max={28}
              value={day}
              onChange={(e) => setDay(Math.max(1, Math.min(28, Number(e.target.value) || 1)))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={submitting} onClick={() => onSubmit(ym, day)}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Generate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({
  target,
  onClose,
  onSubmit,
  submitting,
}: {
  target: RentRow | null;
  onClose: () => void;
  onSubmit: (p: {
    id: string;
    paid_date: string;
    method: string;
    reference: string | null;
    notes: string | null;
  }) => void;
  submitting: boolean;
}) {
  const [paidDate, setPaidDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const open = !!target;
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record rent payment</DialogTitle>
          <DialogDescription>
            {target && (
              <>
                {target.tenant_name} · Room {target.room_number} ·{" "}
                {inr(target.amount)}
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>Paid on</Label>
            <Input
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
            />
          </div>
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
                <SelectItem value="card">Card</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Reference (optional)</Label>
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Txn ID, cheque no…"
            />
          </div>
          <div className="grid gap-2">
            <Label>Notes (optional)</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={submitting || !target}
            onClick={() =>
              target &&
              onSubmit({
                id: target.id,
                paid_date: paidDate,
                method,
                reference: reference.trim() || null,
                notes: notes.trim() || null,
              })
            }
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function printReceipt(r: RentRow) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Rent Receipt — ${r.tenant_name}</title>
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
<div class="total"><span>Amount</span><span>${inr(r.amount)}</span></div>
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

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
