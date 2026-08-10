import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Search,
  Users,
  Loader2,
  ChevronRight,
  UserPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createTenant, updateTenant, deleteTenant } from "@/lib/tenants.functions";

export const Route = createFileRoute("/_authenticated/tenants/")({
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
  head: () => ({ meta: [{ title: "Tenants — Rent & Loan Manager" }] }),
  component: TenantsPage,
});

interface TenantRow {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  activeLease?: {
    id: string;
    room_number: string;
    monthly_rent: number;
    start_date: string;
  } | null;
}

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

function TenantsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [addOpen, setAddOpen] = useState(false);
  const [editTenant, setEditTenant] = useState<TenantRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<TenantRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["tenants-list"],
    queryFn: async () => {
      const { data: roles, error: rErr } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "tenant");
      if (rErr) throw rErr;
      const ids = (roles ?? []).map((r) => r.user_id);
      if (ids.length === 0) return [] as TenantRow[];

      const [{ data: profiles }, { data: leases }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, phone").in("id", ids),
        supabase
          .from("leases")
          .select("id, tenant_id, monthly_rent, start_date, status, rooms(room_number)")
          .in("tenant_id", ids)
          .eq("status", "active"),
      ]);

      const leaseByTenant = new Map<string, TenantRow["activeLease"]>();
      (leases ?? []).forEach((l) => {
        const room = (l.rooms as { room_number: string } | null)?.room_number ?? "";
        leaseByTenant.set(l.tenant_id, {
          id: l.id,
          room_number: room,
          monthly_rent: Number(l.monthly_rent),
          start_date: l.start_date,
        });
      });

      return (profiles ?? []).map((p) => ({
        ...p,
        activeLease: leaseByTenant.get(p.id) ?? null,
      })) as TenantRow[];
    },
  });

  const removeMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await deleteTenant({ data: { id } });
      if (!res.ok) throw new Error(res.error);
      return res;
    },
    onSuccess: () => {
      toast.success("Tenant removed");
      setDeleteFor(null);
      qc.invalidateQueries({ queryKey: ["tenants-list"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to remove"),
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.filter((t) => {
      if (filter === "assigned" && !t.activeLease) return false;
      if (filter === "unassigned" && t.activeLease) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${t.full_name ?? ""} ${t.email ?? ""} ${t.phone ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filter, search]);

  const counts = useMemo(() => {
    const c = { total: 0, assigned: 0, unassigned: 0 };
    (data ?? []).forEach((t) => {
      c.total++;
      if (t.activeLease) c.assigned++;
      else c.unassigned++;
    });
    return c;
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Tenants</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All registered tenants and their active lease.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <UserPlus className="mr-2 h-4 w-4" /> Add tenant
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Mini label="Total tenants" value={counts.total} />
        <Mini label="With active lease" value={counts.assigned} tone="ok" />
        <Mini label="Unassigned" value={counts.unassigned} tone="warn" />
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search name, email, phone…"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-1 rounded-md border border-border p-1">
              {(["all", "assigned", "unassigned"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded px-3 py-1 text-sm capitalize transition ${
                    filter === f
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
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Rent</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-16 text-center">
                      <Users className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">
                        {data?.length === 0
                          ? "No tenants yet. Add one to get started."
                          : "No tenants match your filters."}
                      </p>
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">
                      {t.full_name || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{t.email}</TableCell>
                    <TableCell className="text-muted-foreground">{t.phone || "—"}</TableCell>
                    <TableCell>
                      {t.activeLease ? (
                        <Badge
                          variant="outline"
                          className="border-0 bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400"
                        >
                          Room {t.activeLease.room_number}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                        >
                          Unassigned
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {t.activeLease ? inr(t.activeLease.monthly_rent) : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setEditTenant(t)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteFor(t)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button asChild variant="ghost" size="sm">
                          <Link to="/tenants/$tenantId" params={{ tenantId: t.id }}>
                            Manage <ChevronRight className="ml-1 h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <AddTenantDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={() => qc.invalidateQueries({ queryKey: ["tenants-list"] })}
      />
      <EditTenantDialog
        tenant={editTenant}
        onOpenChange={(o) => !o && setEditTenant(null)}
        onSaved={() => qc.invalidateQueries({ queryKey: ["tenants-list"] })}
      />
      <AlertDialog open={!!deleteFor} onOpenChange={(o) => !o && setDeleteFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this tenant?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{" "}
              <span className="font-medium">{deleteFor?.full_name || deleteFor?.email}</span> and
              all their linked data (leases, payments, documents). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMut.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (deleteFor) removeMut.mutate(deleteFor.id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={removeMut.isPending}
            >
              {removeMut.isPending ? "Removing…" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: number; tone?: "ok" | "warn" }) {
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

function AddTenantDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: () => void;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  function reset() {
    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("");
  }

  async function submit() {
    if (fullName.trim().length < 2) return toast.error("Enter tenant's full name");
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error("Enter a valid email");
    if (password.length < 6) return toast.error("Password must be at least 6 characters");
    setSaving(true);
    const res = await createTenant({
      data: {
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
      },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Tenant added");
    reset();
    onOpenChange(false);
    onCreated();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add tenant</DialogTitle>
          <DialogDescription>
            Create a new tenant account. They can sign in with the email & password you set.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Phone (optional)</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Temporary password</Label>
            <Input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Add tenant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditTenantDialog({
  tenant,
  onOpenChange,
  onSaved,
}: {
  tenant: TenantRow | null;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  // Sync state when tenant changes
  useEffect(() => {
    if (tenant) {
      setFullName(tenant.full_name ?? "");
      setPhone(tenant.phone ?? "");
    }
  }, [tenant]);

  async function submit() {
    if (!tenant) return;
    if (fullName.trim().length < 2) return toast.error("Enter full name");
    setSaving(true);
    const res = await updateTenant({
      data: { id: tenant.id, full_name: fullName.trim(), phone: phone.trim() },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Tenant updated");
    onOpenChange(false);
    onSaved();
  }

  return (
    <Dialog open={!!tenant} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit tenant</DialogTitle>
          <DialogDescription>
            Update this tenant's profile details. Email cannot be changed here.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={tenant?.email ?? ""} disabled />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
