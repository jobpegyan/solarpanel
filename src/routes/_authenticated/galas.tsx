import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Store, Users, FileText, IndianRupee } from "lucide-react";
import { createBuyer, deleteBuyer, listBuyers, updateBuyer } from "@/lib/buyers.functions";
import { computeEmi, generateSchedule, round2 } from "@/lib/loan-utils";

export const Route = createFileRoute("/_authenticated/galas")({
  component: GalasPage,
  head: () => ({
    meta: [
      { title: "Gala Sales & Buyer Finance | Rent & Loan Manager" },
      {
        name: "description",
        content:
          "Manage gala (shop unit) inventory, buyers, booking deposits, sale agreements and owner-financed EMI loans in one place.",
      },
      { property: "og:title", content: "Gala Sales & Buyer Finance" },
      {
        property: "og:description",
        content: "Gala inventory, buyers, deposits and owner-financed EMI loans.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const inr = (n: number) =>
  "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

interface Gala {
  id: string;
  gala_number: string;
  floor: string | null;
  area_sqft: number;
  sale_price: number;
  status: string;
  description: string | null;
}

interface Sale {
  id: string;
  gala_id: string;
  buyer_id: string;
  sale_price: number;
  booking_amount: number;
  sale_date: string;
  status: string;
  notes: string | null;
}

function GalasPage() {
  const { user, role } = useAuth();
  const [email] = useState<string | null>(null);

  if (role && role !== "admin") {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <h1 className="text-2xl font-semibold">Admins only</h1>
          <p className="mt-2 text-muted-foreground">
            You don't have access to the gala management area.
          </p>
        </div>
      </div>
    );
  }

  void email;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Gala sales</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Inventory, buyers, booking deposits, sale agreements and owner-financed EMI loans.
          </p>
        </header>

        <Tabs defaultValue="inventory">
          <TabsList>
            <TabsTrigger value="inventory">
              <Store className="mr-2 h-4 w-4" /> Galas
            </TabsTrigger>
            <TabsTrigger value="buyers">
              <Users className="mr-2 h-4 w-4" /> Buyers
            </TabsTrigger>
            <TabsTrigger value="sales">
              <IndianRupee className="mr-2 h-4 w-4" /> Sales & finance
            </TabsTrigger>
          </TabsList>
          <TabsContent value="inventory" className="mt-6">
            <GalaInventory />
          </TabsContent>
          <TabsContent value="buyers" className="mt-6">
            <BuyersPanel />
          </TabsContent>
          <TabsContent value="sales" className="mt-6">
            <SalesPanel />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

/* ---------------------------- Gala inventory ---------------------------- */

function GalaInventory() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Gala | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");

  const { data: galas = [] } = useQuery({
    queryKey: ["galas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("galas")
        .select("*")
        .order("gala_number", { ascending: true });
      if (error) throw error;
      return data as Gala[];
    },
  });

  const filtered = galas.filter((g) => {
    const okQ =
      !q ||
      g.gala_number.toLowerCase().includes(q.toLowerCase()) ||
      (g.floor ?? "").toLowerCase().includes(q.toLowerCase());
    return okQ && (status === "all" || g.status === status);
  });

  const counts = {
    total: galas.length,
    available: galas.filter((g) => g.status === "available").length,
    booked: galas.filter((g) => g.status === "booked").length,
    sold: galas.filter((g) => g.status === "sold").length,
  };

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("galas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Gala deleted");
      qc.invalidateQueries({ queryKey: ["galas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Total", counts.total],
          ["Available", counts.available],
          ["Booked", counts.booked],
          ["Sold", counts.sold],
        ].map(([label, value]) => (
          <Card key={label as string}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          placeholder="Search gala number or floor…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="sm:max-w-xs"
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="available">Available</SelectItem>
            <SelectItem value="booked">Booked</SelectItem>
            <SelectItem value="sold">Sold</SelectItem>
            <SelectItem value="blocked">Blocked</SelectItem>
          </SelectContent>
        </Select>
        <div className="sm:ml-auto">
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="mr-2 h-4 w-4" /> Add gala
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gala</TableHead>
                  <TableHead>Floor</TableHead>
                  <TableHead>Area (sq ft)</TableHead>
                  <TableHead>Sale price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      No galas yet.
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">{g.gala_number}</TableCell>
                    <TableCell>{g.floor || "—"}</TableCell>
                    <TableCell>{g.area_sqft || "—"}</TableCell>
                    <TableCell>{inr(g.sale_price)}</TableCell>
                    <TableCell>
                      <Badge variant={g.status === "sold" ? "default" : "secondary"}>
                        {g.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditing(g);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => {
                          if (confirm(`Delete gala ${g.gala_number}?`)) del.mutate(g.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <GalaFormDialog open={open} onOpenChange={setOpen} gala={editing} />
    </div>
  );
}

function GalaFormDialog({
  open,
  onOpenChange,
  gala,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  gala: Gala | null;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    gala_number: "",
    floor: "",
    area_sqft: "",
    sale_price: "",
    status: "available",
    description: "",
  });

  // sync when dialog opens
  const key = (gala?.id ?? "new") + String(open);
  const [syncKey, setSyncKey] = useState(key);
  if (syncKey !== key) {
    setSyncKey(key);
    setForm({
      gala_number: gala?.gala_number ?? "",
      floor: gala?.floor ?? "",
      area_sqft: gala ? String(gala.area_sqft) : "",
      sale_price: gala ? String(gala.sale_price) : "",
      status: gala?.status ?? "available",
      description: gala?.description ?? "",
    });
  }

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        gala_number: form.gala_number.trim(),
        floor: form.floor.trim() || null,
        area_sqft: Number(form.area_sqft) || 0,
        sale_price: Number(form.sale_price) || 0,
        status: form.status,
        description: form.description.trim() || null,
      };
      if (!payload.gala_number) throw new Error("Gala number is required");
      if (gala) {
        const { error } = await supabase.from("galas").update(payload).eq("id", gala.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("galas").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(gala ? "Gala updated" : "Gala added");
      qc.invalidateQueries({ queryKey: ["galas"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{gala ? "Edit gala" : "Add gala"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Gala number</Label>
            <Input
              value={form.gala_number}
              onChange={(e) => setForm({ ...form, gala_number: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Floor</Label>
            <Input value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Area (sq ft)</Label>
            <Input
              type="number"
              value={form.area_sqft}
              onChange={(e) => setForm({ ...form, area_sqft: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Sale price (₹)</Label>
            <Input
              type="number"
              value={form.sale_price}
              onChange={(e) => setForm({ ...form, sale_price: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="booked">Booked</SelectItem>
                <SelectItem value="sold">Sold</SelectItem>
                <SelectItem value="blocked">Blocked</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Description</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------- Buyers -------------------------------- */

interface BuyerProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
}

function useBuyers() {
  const fetchBuyers = useServerFn(listBuyers);
  return useQuery({
    queryKey: ["gala-buyers"],
    queryFn: async () => {
      const res = await fetchBuyers();
      if (!res.ok) throw new Error(res.error);
      return res.buyers as BuyerProfile[];
    },
  });
}

function BuyersPanel() {
  const qc = useQueryClient();
  const { data: buyers = [] } = useBuyers();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BuyerProfile | null>(null);
  const create = useServerFn(createBuyer);
  const update = useServerFn(updateBuyer);
  const remove = useServerFn(deleteBuyer);
  const [form, setForm] = useState({ email: "", password: "", full_name: "", phone: "" });

  const save = useMutation({
    mutationFn: async () => {
      if (editing) {
        const res = await update({
          data: { id: editing.id, full_name: form.full_name, phone: form.phone },
        });
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await create({ data: form });
        if (!res.ok) throw new Error(res.error);
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Buyer updated" : "Buyer created");
      qc.invalidateQueries({ queryKey: ["gala-buyers"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const res = await remove({ data: { id } });
      if (!res.ok) throw new Error(res.error);
    },
    onSuccess: () => {
      toast.success("Buyer removed");
      qc.invalidateQueries({ queryKey: ["gala-buyers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function openNew() {
    setEditing(null);
    setForm({ email: "", password: "", full_name: "", phone: "" });
    setOpen(true);
  }

  function openEdit(b: BuyerProfile) {
    setEditing(b);
    setForm({
      email: b.email ?? "",
      password: "",
      full_name: b.full_name ?? "",
      phone: b.phone ?? "",
    });
    setOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{buyers.length} buyer(s)</p>
        <Button onClick={openNew}>
          <Plus className="mr-2 h-4 w-4" /> Add buyer
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {buyers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      No buyers yet.
                    </TableCell>
                  </TableRow>
                )}
                {buyers.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-medium">{b.full_name || "—"}</TableCell>
                    <TableCell>{b.email}</TableCell>
                    <TableCell>{b.phone || "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(b)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => {
                          if (confirm(`Remove buyer ${b.full_name || b.email}?`)) del.mutate(b.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit buyer" : "Add buyer"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Full name</Label>
              <Input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                disabled={!!editing}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            {!editing && (
              <div className="space-y-2">
                <Label>Password</Label>
                <Input
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* --------------------------- Sales & finance --------------------------- */

function SalesPanel() {
  const qc = useQueryClient();
  const { data: buyers = [] } = useBuyers();
  const [openNew, setOpenNew] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const { data: galas = [] } = useQuery({
    queryKey: ["galas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("galas").select("*").order("gala_number");
      if (error) throw error;
      return data as Gala[];
    },
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["gala-sales"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_sales")
        .select("*")
        .order("sale_date", { ascending: false });
      if (error) throw error;
      return data as Sale[];
    },
  });

  const { data: deposits = [] } = useQuery({
    queryKey: ["gala-deposits"],
    queryFn: async () => {
      const { data, error } = await supabase.from("gala_deposit_transactions").select("*");
      if (error) throw error;
      return data as {
        id: string;
        sale_id: string;
        transaction_type: string;
        amount: number;
        refund_status: string | null;
      }[];
    },
  });

  const galaById = useMemo(() => Object.fromEntries(galas.map((g) => [g.id, g])), [galas]);
  const buyerById = useMemo(() => Object.fromEntries(buyers.map((b) => [b.id, b])), [buyers]);

  function paidFor(saleId: string) {
    const rows = deposits.filter((d) => d.sale_id === saleId);
    const dep = rows.filter((r) => r.transaction_type === "deposit").reduce((s, r) => s + Number(r.amount), 0);
    const ded = rows.filter((r) => r.transaction_type === "deduction").reduce((s, r) => s + Number(r.amount), 0);
    const ref = rows.filter((r) => r.transaction_type === "refund").reduce((s, r) => s + Number(r.amount), 0);
    return { dep, ded, ref, remaining: round2(dep - ded - ref) };
  }

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("gala_sales").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Sale deleted");
      qc.invalidateQueries({ queryKey: ["gala-sales"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const totalValue = sales.reduce((s, r) => s + Number(r.sale_price), 0);
  const totalCollected = sales.reduce((s, r) => s + paidFor(r.id).dep, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sales</p>
            <p className="mt-1 text-2xl font-semibold">{sales.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sale value</p>
            <p className="mt-1 text-2xl font-semibold">{inr(totalValue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Deposits collected</p>
            <p className="mt-1 text-2xl font-semibold">{inr(totalCollected)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Balance</p>
            <p className="mt-1 text-2xl font-semibold">{inr(totalValue - totalCollected)}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Dialog open={openNew} onOpenChange={setOpenNew}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" /> New gala sale
            </Button>
          </DialogTrigger>
          <NewSaleDialog
            galas={galas.filter((g) => g.status !== "sold")}
            buyers={buyers}
            onDone={() => setOpenNew(false)}
          />
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gala</TableHead>
                  <TableHead>Buyer</TableHead>
                  <TableHead>Sale price</TableHead>
                  <TableHead>Deposits</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                      No gala sales yet.
                    </TableCell>
                  </TableRow>
                )}
                {sales.map((s) => {
                  const p = paidFor(s.id);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">
                        {galaById[s.gala_id]?.gala_number ?? "—"}
                      </TableCell>
                      <TableCell>
                        {buyerById[s.buyer_id]?.full_name || buyerById[s.buyer_id]?.email || "—"}
                      </TableCell>
                      <TableCell>{inr(Number(s.sale_price))}</TableCell>
                      <TableCell>{inr(p.remaining)}</TableCell>
                      <TableCell>{inr(Number(s.sale_price) - p.remaining)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{s.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => setSelected(s.id)}>
                          Manage
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="ml-1 text-destructive"
                          onClick={() => {
                            if (confirm("Delete this sale and all its records?")) del.mutate(s.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {selected && (
        <SaleDetailDialog
          saleId={selected}
          sale={sales.find((s) => s.id === selected)!}
          gala={galaById[sales.find((s) => s.id === selected)!.gala_id]}
          buyer={buyerById[sales.find((s) => s.id === selected)!.buyer_id]}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function NewSaleDialog({
  galas,
  buyers,
  onDone,
}: {
  galas: Gala[];
  buyers: BuyerProfile[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [galaId, setGalaId] = useState("");
  const [buyerId, setBuyerId] = useState("");
  const [price, setPrice] = useState("");
  const [booking, setBooking] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      if (!galaId || !buyerId) throw new Error("Select a gala and a buyer");
      const salePrice = Number(price) || 0;
      const bookingAmount = Number(booking) || 0;
      const { data: sale, error } = await supabase
        .from("gala_sales")
        .insert({
          gala_id: galaId,
          buyer_id: buyerId,
          sale_price: salePrice,
          booking_amount: bookingAmount,
          sale_date: date,
          status: "booked",
          notes: notes.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;

      if (bookingAmount > 0) {
        const { error: dErr } = await supabase.from("gala_deposit_transactions").insert({
          sale_id: sale.id,
          buyer_id: buyerId,
          transaction_type: "deposit",
          amount: bookingAmount,
          transaction_date: date,
          reason: "Booking amount",
        });
        if (dErr) throw dErr;
      }

      const { error: gErr } = await supabase
        .from("galas")
        .update({ status: "booked" })
        .eq("id", galaId);
      if (gErr) throw gErr;
    },
    onSuccess: () => {
      toast.success("Gala sale created");
      qc.invalidateQueries({ queryKey: ["gala-sales"] });
      qc.invalidateQueries({ queryKey: ["gala-deposits"] });
      qc.invalidateQueries({ queryKey: ["galas"] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>New gala sale</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Gala</Label>
          <Select
            value={galaId}
            onValueChange={(v) => {
              setGalaId(v);
              const g = galas.find((x) => x.id === v);
              if (g && !price) setPrice(String(g.sale_price));
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select gala" />
            </SelectTrigger>
            <SelectContent>
              {galas.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.gala_number} · {inr(g.sale_price)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Buyer</Label>
          <Select value={buyerId} onValueChange={setBuyerId}>
            <SelectTrigger>
              <SelectValue placeholder="Select buyer" />
            </SelectTrigger>
            <SelectContent>
              {buyers.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.full_name || b.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Sale price (₹)</Label>
          <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Booking / deposit amount (₹)</Label>
          <Input type="number" value={booking} onChange={(e) => setBooking(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Sale date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>Notes</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Create sale"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

interface DepositRow {
  id: string;
  sale_id: string;
  transaction_type: string;
  amount: number;
  transaction_date: string;
  reason: string | null;
  refund_status: string | null;
  method: string | null;
  reference: string | null;
}

interface GalaLoan {
  id: string;
  sale_id: string;
  buyer_id: string;
  principal: number;
  interest_rate: number;
  tenure_months: number;
  emi_amount: number;
  interest_method: string;
  start_date: string;
  status: string;
  outstanding_principal: number | null;
}

interface GalaEmi {
  id: string;
  loan_id: string;
  amount: number;
  due_date: string;
  paid_date: string | null;
  status: string;
  installment_no: number | null;
  penalty_amount: number;
  principal_component: number;
  interest_component: number;
}

function SaleDetailDialog({
  saleId,
  sale,
  gala,
  buyer,
  onClose,
}: {
  saleId: string;
  sale: Sale;
  gala?: Gala;
  buyer?: BuyerProfile;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const { data: ledger = [] } = useQuery({
    queryKey: ["gala-ledger", saleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_deposit_transactions")
        .select("*")
        .eq("sale_id", saleId)
        .order("transaction_date", { ascending: true });
      if (error) throw error;
      return data as DepositRow[];
    },
  });

  const { data: loans = [] } = useQuery({
    queryKey: ["gala-loans", saleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_loans")
        .select("*")
        .eq("sale_id", saleId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as GalaLoan[];
    },
  });

  const loan = loans[0];

  const { data: emis = [] } = useQuery({
    queryKey: ["gala-emis", loan?.id],
    enabled: !!loan,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_loan_payments")
        .select("*")
        .eq("loan_id", loan!.id)
        .order("installment_no", { ascending: true });
      if (error) throw error;
      return data as GalaEmi[];
    },
  });

  const { data: docs = [] } = useQuery({
    queryKey: ["gala-docs", sale.buyer_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .eq("tenant_id", sale.buyer_id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as {
        id: string;
        title: string;
        category: string;
        storage_path: string;
        created_at: string;
      }[];
    },
  });

  const dep = ledger.filter((l) => l.transaction_type === "deposit").reduce((s, r) => s + Number(r.amount), 0);
  const ded = ledger.filter((l) => l.transaction_type === "deduction").reduce((s, r) => s + Number(r.amount), 0);
  const ref = ledger.filter((l) => l.transaction_type === "refund").reduce((s, r) => s + Number(r.amount), 0);
  const remaining = round2(dep - ded - ref);
  const balance = round2(Number(sale.sale_price) - dep);

  /* ledger entry form */
  const [txType, setTxType] = useState("deposit");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txReason, setTxReason] = useState("");
  const [txMethod, setTxMethod] = useState("cash");

  const addTx = useMutation({
    mutationFn: async () => {
      const amount = Number(txAmount);
      if (!amount || amount <= 0) throw new Error("Enter a valid amount");
      const { error } = await supabase.from("gala_deposit_transactions").insert({
        sale_id: saleId,
        buyer_id: sale.buyer_id,
        transaction_type: txType,
        amount,
        transaction_date: txDate,
        reason: txReason.trim() || null,
        method: txType === "deduction" ? null : txMethod,
        refund_status: txType === "refund" ? "pending" : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Ledger entry added");
      setTxAmount("");
      setTxReason("");
      qc.invalidateQueries({ queryKey: ["gala-ledger", saleId] });
      qc.invalidateQueries({ queryKey: ["gala-deposits"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markRefundProcessed = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("gala_deposit_transactions")
        .update({ refund_status: "processed" })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Refund marked processed");
      qc.invalidateQueries({ queryKey: ["gala-ledger", saleId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delTx = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("gala_deposit_transactions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gala-ledger", saleId] });
      qc.invalidateQueries({ queryKey: ["gala-deposits"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /* loan form */
  const [lPrincipal, setLPrincipal] = useState(String(balance > 0 ? balance : ""));
  const [lRate, setLRate] = useState("12");
  const [lTenure, setLTenure] = useState("24");
  const [lMethod, setLMethod] = useState<"reducing" | "flat">("reducing");
  const [lStart, setLStart] = useState(new Date().toISOString().slice(0, 10));

  const previewEmi = computeEmi(Number(lPrincipal) || 0, Number(lRate) || 0, Number(lTenure) || 0, lMethod);

  const createLoan = useMutation({
    mutationFn: async () => {
      const principal = Number(lPrincipal);
      const months = Number(lTenure);
      if (!principal || principal <= 0) throw new Error("Enter loan principal");
      if (!months || months <= 0) throw new Error("Enter tenure");
      const emi = computeEmi(principal, Number(lRate) || 0, months, lMethod);
      const { data: created, error } = await supabase
        .from("gala_loans")
        .insert({
          sale_id: saleId,
          buyer_id: sale.buyer_id,
          principal,
          interest_rate: Number(lRate) || 0,
          tenure_months: months,
          emi_amount: emi,
          interest_method: lMethod,
          start_date: lStart,
          status: "active",
          outstanding_principal: principal,
          purpose: `Owner financing for gala ${gala?.gala_number ?? ""}`.trim(),
        })
        .select()
        .single();
      if (error) throw error;

      const schedule = generateSchedule({
        principal,
        annualRatePct: Number(lRate) || 0,
        months,
        startDate: lStart,
        method: lMethod,
      });
      const { error: sErr } = await supabase.from("gala_loan_payments").insert(
        schedule.map((row) => ({
          loan_id: created.id,
          buyer_id: sale.buyer_id,
          amount: row.amount,
          due_date: row.due_date,
          installment_no: row.installment_no,
          principal_component: row.principal_component,
          interest_component: row.interest_component,
          status: "pending",
          payment_type: "emi",
        })),
      );
      if (sErr) throw sErr;
    },
    onSuccess: () => {
      toast.success("Owner loan created with EMI schedule");
      qc.invalidateQueries({ queryKey: ["gala-loans", saleId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markEmiPaid = useMutation({
    mutationFn: async (emi: GalaEmi) => {
      const { error } = await supabase
        .from("gala_loan_payments")
        .update({
          status: "paid",
          paid_date: new Date().toISOString().slice(0, 10),
          paid_amount: Number(emi.amount) + Number(emi.penalty_amount || 0),
        })
        .eq("id", emi.id);
      if (error) throw error;
      const remainingUnpaid = emis.filter((e) => e.id !== emi.id && e.status !== "paid").length;
      if (remainingUnpaid === 0 && loan) {
        await supabase
          .from("gala_loans")
          .update({ status: "closed", closed_at: new Date().toISOString(), outstanding_principal: 0 })
          .eq("id", loan.id);
      } else if (loan) {
        await supabase
          .from("gala_loans")
          .update({
            outstanding_principal: round2(
              Number(loan.outstanding_principal ?? loan.principal) - Number(emi.principal_component),
            ),
          })
          .eq("id", loan.id);
      }
    },
    onSuccess: () => {
      toast.success("EMI marked paid");
      qc.invalidateQueries({ queryKey: ["gala-emis", loan?.id] });
      qc.invalidateQueries({ queryKey: ["gala-loans", saleId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /* documents */
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("sale_agreement");
  const [uploading, setUploading] = useState(false);

  async function uploadDoc(file: File) {
    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const path = `${sale.buyer_id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("tenant-documents").upload(path, file);
      if (upErr) throw upErr;
      const { error } = await supabase.from("documents").insert({
        tenant_id: sale.buyer_id,
        uploaded_by: auth.user?.id ?? null,
        title: docTitle.trim() || file.name,
        category: docCategory,
        storage_path: path,
        mime_type: file.type,
        size_bytes: file.size,
      });
      if (error) throw error;
      toast.success("Document uploaded");
      setDocTitle("");
      qc.invalidateQueries({ queryKey: ["gala-docs", sale.buyer_id] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function openDoc(path: string) {
    const { data, error } = await supabase.storage
      .from("tenant-documents")
      .createSignedUrl(path, 60);
    if (error) return toast.error(error.message);
    window.open(data.signedUrl, "_blank");
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Gala {gala?.gala_number ?? ""} · {buyer?.full_name || buyer?.email || "Buyer"}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Sale price", inr(Number(sale.sale_price))],
            ["Deposits paid", inr(dep)],
            ["Remaining deposit", inr(remaining)],
            ["Balance due", inr(balance)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">{l}</p>
              <p className="mt-1 font-semibold">{v}</p>
            </div>
          ))}
        </div>

        <Tabs defaultValue="ledger" className="mt-4">
          <TabsList>
            <TabsTrigger value="ledger">Deposit ledger</TabsTrigger>
            <TabsTrigger value="loan">Owner loan</TabsTrigger>
            <TabsTrigger value="docs">Documents</TabsTrigger>
          </TabsList>

          <TabsContent value="ledger" className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-5">
              <Select value={txType} onValueChange={setTxType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="deposit">Deposit</SelectItem>
                  <SelectItem value="deduction">Deduction</SelectItem>
                  <SelectItem value="refund">Refund</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="number"
                placeholder="Amount"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
              />
              <Input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
              <Select value={txMethod} onValueChange={setTxMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={() => addTx.mutate()} disabled={addTx.isPending}>
                Add entry
              </Button>
              <Input
                className="sm:col-span-5"
                placeholder="Reason / note (optional)"
                value={txReason}
                onChange={(e) => setTxReason(e.target.value)}
              />
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Refund status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledger.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        No ledger entries.
                      </TableCell>
                    </TableRow>
                  )}
                  {ledger.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.transaction_date}</TableCell>
                      <TableCell>
                        <Badge variant={l.transaction_type === "deposit" ? "default" : "secondary"}>
                          {l.transaction_type}
                        </Badge>
                      </TableCell>
                      <TableCell>{inr(Number(l.amount))}</TableCell>
                      <TableCell>{l.reason || "—"}</TableCell>
                      <TableCell>
                        {l.refund_status ? (
                          <Badge variant={l.refund_status === "processed" ? "default" : "secondary"}>
                            {l.refund_status}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {l.refund_status === "pending" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => markRefundProcessed.mutate(l.id)}
                          >
                            Mark processed
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="ml-1 text-destructive"
                          onClick={() => delTx.mutate(l.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="loan" className="mt-4 space-y-4">
            {!loan && (
              <div className="space-y-4 rounded-lg border border-border p-4">
                <p className="text-sm text-muted-foreground">
                  Create an owner-financed loan for the remaining balance of this gala.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Principal (₹)</Label>
                    <Input
                      type="number"
                      value={lPrincipal}
                      onChange={(e) => setLPrincipal(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Interest rate (% p.a.)</Label>
                    <Input type="number" value={lRate} onChange={(e) => setLRate(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Tenure (months)</Label>
                    <Input
                      type="number"
                      value={lTenure}
                      onChange={(e) => setLTenure(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Interest method</Label>
                    <Select
                      value={lMethod}
                      onValueChange={(v) => setLMethod(v as "reducing" | "flat")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="reducing">Reducing balance</SelectItem>
                        <SelectItem value="flat">Flat</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Start date</Label>
                    <Input type="date" value={lStart} onChange={(e) => setLStart(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Monthly EMI</Label>
                    <div className="flex h-10 items-center rounded-md border border-border px-3 text-sm font-semibold">
                      {inr(previewEmi)}
                    </div>
                  </div>
                </div>
                <Button onClick={() => createLoan.mutate()} disabled={createLoan.isPending}>
                  {createLoan.isPending ? "Creating…" : "Create loan & EMI schedule"}
                </Button>
              </div>
            )}

            {loan && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["Principal", inr(Number(loan.principal))],
                    ["EMI", inr(Number(loan.emi_amount))],
                    ["Rate", `${loan.interest_rate}% (${loan.interest_method})`],
                    ["Outstanding", inr(Number(loan.outstanding_principal ?? loan.principal))],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-lg border border-border p-3">
                      <p className="text-xs text-muted-foreground">{l}</p>
                      <p className="mt-1 font-semibold">{v}</p>
                    </div>
                  ))}
                </div>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Due date</TableHead>
                        <TableHead>EMI</TableHead>
                        <TableHead>Principal</TableHead>
                        <TableHead>Interest</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {emis.map((e) => {
                        const overdue =
                          e.status !== "paid" && new Date(e.due_date) < new Date(new Date().toDateString());
                        return (
                          <TableRow key={e.id}>
                            <TableCell>{e.installment_no}</TableCell>
                            <TableCell>{e.due_date}</TableCell>
                            <TableCell>{inr(Number(e.amount))}</TableCell>
                            <TableCell>{inr(Number(e.principal_component))}</TableCell>
                            <TableCell>{inr(Number(e.interest_component))}</TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  e.status === "paid"
                                    ? "default"
                                    : overdue
                                      ? "destructive"
                                      : "secondary"
                                }
                              >
                                {e.status === "paid" ? "paid" : overdue ? "overdue" : "pending"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              {e.status !== "paid" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => markEmiPaid.mutate(e)}
                                >
                                  Mark paid
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="docs" className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                placeholder="Document title"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
              />
              <Select value={docCategory} onValueChange={setDocCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sale_agreement">Sale agreement</SelectItem>
                  <SelectItem value="allotment_letter">Allotment letter</SelectItem>
                  <SelectItem value="payment_receipt">Payment receipt</SelectItem>
                  <SelectItem value="id_proof">ID proof</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="file"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadDoc(f);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="space-y-2">
              {docs.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">No documents yet.</p>
              )}
              {docs.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">{d.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.category} · {new Date(d.created_at).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openDoc(d.storage_path)}>
                    View
                  </Button>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
