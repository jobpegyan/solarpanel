import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Building2,
  Plus,
  Search,
  Trash2,
  Pencil,
  Archive,
  Share2,
  Copy,
  ReceiptText,
  AlertTriangle,
  FileCheck2,
  Settings2,
  RefreshCw,
  Bell,
} from "lucide-react";
import {
  DEFAULT_PROPERTY_SETTINGS,
  DOCUMENT_CATEGORIES,
  FREQUENCY_LABELS,
  PENALTY_LABELS,
  computeTotalPrice,
  formatMoney,
  generatePropertySchedule,
  round2,
  scheduleTotals,
  slugify,
  type InstallmentFrequency,
  type PenaltyType,
  type PropertyInterestMethod,
  type PropertySettings,
} from "@/lib/property-utils";
import { setAppSetting } from "@/lib/app-settings.functions";
import {
  applyPropertyPenalties,
  createPropertySale,
  recordPropertyPayment,
  reviewPropertyBooking,
  reviewPropertyDocument,
  sendDueReminders,
} from "@/lib/properties.functions";

export const Route = createFileRoute("/_authenticated/properties")({
  ssr: false,
  beforeLoad: async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);
    if (!roles?.some((r) => r.role === "admin")) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Property Sales & Installments — Rent & Loan Manager" },
      {
        name: "description",
        content:
          "Manage property inventory, bookings, installment plans, payments, ledgers and documents in one place.",
      },
      { property: "og:title", content: "Property Sales & Installments" },
      {
        property: "og:description",
        content: "Admin control centre for property sales, EMI schedules and collections.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PropertiesAdmin,
});

/* ------------------------------ shared hooks ------------------------------ */

function usePropertySettings() {
  return useQuery({
    queryKey: ["property_settings"],
    queryFn: async (): Promise<PropertySettings> => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "property_settings")
        .maybeSingle();
      return {
        ...DEFAULT_PROPERTY_SETTINGS,
        ...((data?.value as Partial<PropertySettings> | null) ?? {}),
      };
    },
  });
}

const emptyProperty = {
  id: "",
  name: "",
  code: "",
  type_id: "",
  building: "",
  floor: "",
  unit_number: "",
  address: "",
  description: "",
  area_sqft: 0,
  price_per_sqft: 0,
  total_price: 0,
  booking_amount: 0,
  min_down_payment: 0,
  max_down_payment: 0,
  status: "available",
  amenities: "",
  is_public: false,
  public_slug: "",
};

type PropertyForm = typeof emptyProperty;

/* --------------------------------- page ---------------------------------- */

function PropertiesAdmin() {
  const { data: settings } = usePropertySettings();
  const money = (n: number) => formatMoney(n, settings ?? DEFAULT_PROPERTY_SETTINGS);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Property Sales</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inventory, bookings, installment plans, collections and documents.
        </p>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="inventory">Properties</TabsTrigger>
          <TabsTrigger value="types">Types</TabsTrigger>
          <TabsTrigger value="bookings">Bookings</TabsTrigger>
          <TabsTrigger value="sales">Sales &amp; EMI</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <OverviewTab money={money} />
        </TabsContent>
        <TabsContent value="inventory" className="mt-6">
          <InventoryTab money={money} />
        </TabsContent>
        <TabsContent value="types" className="mt-6">
          <TypesTab />
        </TabsContent>
        <TabsContent value="bookings" className="mt-6">
          <BookingsTab money={money} />
        </TabsContent>
        <TabsContent value="sales" className="mt-6">
          <SalesTab money={money} settings={settings ?? DEFAULT_PROPERTY_SETTINGS} />
        </TabsContent>
        <TabsContent value="documents" className="mt-6">
          <DocumentsTab />
        </TabsContent>
        <TabsContent value="settings" className="mt-6">
          <SettingsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------- overview -------------------------------- */

function OverviewTab({ money }: { money: (n: number) => string }) {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["property", "overview"],
    queryFn: async () => {
      const [props, sales, payments, installments] = await Promise.all([
        supabase.from("properties").select("status, total_price").eq("is_archived", false),
        supabase.from("property_sales").select("sale_price, financed_amount, status"),
        supabase
          .from("property_payments")
          .select("amount, interest_component, penalty_component, payment_date")
          .eq("status", "success"),
        supabase
          .from("property_installments")
          .select("amount, penalty_amount, paid_amount, status, due_date"),
      ]);

      const p = props.data ?? [];
      const pay = payments.data ?? [];
      const inst = installments.data ?? [];
      const monthStart = new Date();
      monthStart.setDate(1);
      const monthIso = monthStart.toISOString().slice(0, 10);

      const outstanding = inst.reduce(
        (a, r) =>
          a +
          Math.max(
            0,
            Number(r.amount) + Number(r.penalty_amount) - Number(r.paid_amount),
          ),
        0,
      );

      return {
        available: p.filter((r) => r.status === "available").length,
        booked: p.filter((r) => r.status === "booked").length,
        sold: p.filter((r) => r.status === "sold").length,
        blocked: p.filter((r) => r.status === "blocked" || r.status === "maintenance").length,
        inventoryValue: p.reduce((a, r) => a + Number(r.total_price), 0),
        activeSales: (sales.data ?? []).filter((r) => r.status === "active").length,
        collected: pay.reduce((a, r) => a + Number(r.amount), 0),
        monthCollected: pay
          .filter((r) => r.payment_date >= monthIso)
          .reduce((a, r) => a + Number(r.amount), 0),
        interestIncome: pay.reduce((a, r) => a + Number(r.interest_component), 0),
        penaltyIncome: pay.reduce((a, r) => a + Number(r.penalty_component), 0),
        outstanding,
        overdue: inst.filter((r) => r.status === "overdue").length,
      };
    },
  });

  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function runPenalties() {
    setBusy(true);
    const res = await applyPropertyPenalties({ data: {} });
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(`Penalty engine updated ${res.updated} installment(s)`);
    qc.invalidateQueries({ queryKey: ["property"] });
  }

  async function runReminders() {
    setBusy(true);
    const res = await sendDueReminders({ data: { withinDays: 7 } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(`${res.sent} reminder(s) sent`);
  }

  const v = (n: number | undefined) => (isLoading ? "…" : String(n ?? 0));
  const m = (n: number | undefined) => (isLoading ? "…" : money(n ?? 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
        <Button variant="outline" size="sm" onClick={runPenalties} disabled={busy}>
          <AlertTriangle className="mr-2 h-4 w-4" /> Run penalty engine
        </Button>
        <Button variant="outline" size="sm" onClick={runReminders} disabled={busy}>
          <Bell className="mr-2 h-4 w-4" /> Send due reminders
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Available" value={v(data?.available)} />
        <Stat label="Booked" value={v(data?.booked)} />
        <Stat label="Sold" value={v(data?.sold)} />
        <Stat label="Blocked / maintenance" value={v(data?.blocked)} />
        <Stat label="Inventory value" value={m(data?.inventoryValue)} />
        <Stat label="Active sales" value={v(data?.activeSales)} />
        <Stat label="Total collection" value={m(data?.collected)} />
        <Stat label="This month" value={m(data?.monthCollected)} />
        <Stat label="Outstanding" value={m(data?.outstanding)} tone="warn" />
        <Stat label="Interest income" value={m(data?.interestIncome)} />
        <Stat label="Penalty income" value={m(data?.penaltyIncome)} />
        <Stat label="Overdue installments" value={v(data?.overdue)} tone="warn" />
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warn" }) {
  return (
    <Card style={{ boxShadow: "var(--shadow-card)" }}>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={`mt-2 text-2xl font-semibold tracking-tight ${tone === "warn" ? "text-amber-600 dark:text-amber-400" : ""}`}
        >
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

/* --------------------------------- types --------------------------------- */

function TypesTab() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["property_types"],
    queryFn: async () => {
      const { data } = await supabase.from("property_types").select("*").order("name");
      return data ?? [];
    },
  });

  async function add() {
    const trimmed = name.trim();
    if (trimmed.length < 2) return toast.error("Enter a type name");
    const { error } = await supabase
      .from("property_types")
      .insert({ name: trimmed, slug: slugify(trimmed) });
    if (error) return toast.error(error.message);
    setName("");
    toast.success("Property type added");
    qc.invalidateQueries({ queryKey: ["property_types"] });
  }

  async function toggle(id: string, is_active: boolean) {
    const { error } = await supabase.from("property_types").update({ is_active }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["property_types"] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("property_types").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Type removed");
    qc.invalidateQueries({ queryKey: ["property_types"] });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Property types</CardTitle>
        <CardDescription>
          Create unlimited categories — room, gala, shop, flat, office, warehouse, plot or your own.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="New property type"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <Button onClick={add}>
            <Plus className="mr-2 h-4 w-4" /> Add
          </Button>
        </div>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : data?.length ? (
          <div className="divide-y divide-border rounded-md border border-border">
            {data.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.slug}</p>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={t.is_active}
                    onCheckedChange={(v) => toggle(t.id, v)}
                    aria-label="Active"
                  />
                  <Button variant="ghost" size="icon" onClick={() => remove(t.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No types yet. Add your first one above.</p>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------- inventory -------------------------------- */

function InventoryTab({ money }: { money: (n: number) => string }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PropertyForm>(emptyProperty);
  const [saving, setSaving] = useState(false);
  const [gallery, setGallery] = useState<string[]>([]);

  const { data: types } = useQuery({
    queryKey: ["property_types"],
    queryFn: async () => {
      const { data } = await supabase.from("property_types").select("*").order("name");
      return data ?? [];
    },
  });

  const { data: rows, isLoading } = useQuery({
    queryKey: ["properties", showArchived],
    queryFn: async () => {
      const { data } = await supabase
        .from("properties")
        .select("*, property_types(name)")
        .eq("is_archived", showArchived)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (typeFilter !== "all" && r.type_id !== typeFilter) return false;
      if (!q) return true;
      return [r.name, r.code, r.building, r.floor, r.unit_number, r.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, statusFilter, typeFilter]);

  function openNew() {
    setForm({ ...emptyProperty });
    setGallery([]);
    setOpen(true);
  }

  function openEdit(row: any) {
    setForm({
      id: row.id,
      name: row.name ?? "",
      code: row.code ?? "",
      type_id: row.type_id ?? "",
      building: row.building ?? "",
      floor: row.floor ?? "",
      unit_number: row.unit_number ?? "",
      address: row.address ?? "",
      description: row.description ?? "",
      area_sqft: Number(row.area_sqft ?? 0),
      price_per_sqft: Number(row.price_per_sqft ?? 0),
      total_price: Number(row.total_price ?? 0),
      booking_amount: Number(row.booking_amount ?? 0),
      min_down_payment: Number(row.min_down_payment ?? 0),
      max_down_payment: Number(row.max_down_payment ?? 0),
      status: row.status ?? "available",
      amenities: (row.amenities ?? []).join(", "),
      is_public: !!row.is_public,
      public_slug: row.public_slug ?? "",
    });
    setGallery(Array.isArray(row.gallery) ? (row.gallery as string[]) : []);
    setOpen(true);
  }

  const autoTotal = computeTotalPrice(form.area_sqft, form.price_per_sqft);

  async function uploadImages(files: FileList | null) {
    if (!files?.length) return;
    const uploaded: string[] = [];
    for (const file of Array.from(files).slice(0, 8)) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} is larger than 10MB`);
        continue;
      }
      const path = `${form.code || "property"}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
      const { error } = await supabase.storage.from("property-media").upload(path, file);
      if (error) {
        toast.error(error.message);
        continue;
      }
      uploaded.push(path);
    }
    if (uploaded.length) {
      setGallery((g) => [...g, ...uploaded]);
      toast.success(`${uploaded.length} image(s) uploaded`);
    }
  }

  async function save() {
    if (form.name.trim().length < 2) return toast.error("Property name is required");
    if (form.code.trim().length < 2) return toast.error("Property code is required");
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      type_id: form.type_id || null,
      building: form.building.trim() || null,
      floor: form.floor.trim() || null,
      unit_number: form.unit_number.trim() || null,
      address: form.address.trim() || null,
      description: form.description.trim() || null,
      area_sqft: Number(form.area_sqft) || 0,
      price_per_sqft: Number(form.price_per_sqft) || 0,
      total_price: Number(form.total_price) || autoTotal,
      booking_amount: Number(form.booking_amount) || 0,
      min_down_payment: Number(form.min_down_payment) || 0,
      max_down_payment: Number(form.max_down_payment) || null,
      status: form.status,
      amenities: form.amenities
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
      gallery,
      is_public: form.is_public,
      public_slug: form.is_public
        ? form.public_slug || `${slugify(form.name)}-${slugify(form.code)}`
        : form.public_slug || null,
    };

    const res = form.id
      ? await supabase.from("properties").update(payload).eq("id", form.id)
      : await supabase.from("properties").insert(payload);
    setSaving(false);
    if (res.error) return toast.error(res.error.message);
    toast.success(form.id ? "Property updated" : "Property created");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["properties"] });
    qc.invalidateQueries({ queryKey: ["property", "overview"] });
  }

  async function archive(row: any) {
    const { error } = await supabase
      .from("properties")
      .update({ is_archived: !row.is_archived })
      .eq("id", row.id);
    if (error) return toast.error(error.message);
    toast.success(row.is_archived ? "Restored" : "Archived");
    qc.invalidateQueries({ queryKey: ["properties"] });
  }

  async function remove(row: any) {
    if (!confirm(`Delete ${row.name}? This cannot be undone.`)) return;
    const { error } = await supabase.from("properties").delete().eq("id", row.id);
    if (error) return toast.error(error.message);
    toast.success("Property deleted");
    qc.invalidateQueries({ queryKey: ["properties"] });
  }

  function share(row: any) {
    if (!row.is_public || !row.public_slug) {
      toast.error("Enable public sharing for this property first");
      return;
    }
    const url = `${window.location.origin}/p/${row.public_slug}`;
    navigator.clipboard.writeText(url);
    toast.success("Public link copied");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search name, code, building, address…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="available">Available</SelectItem>
              <SelectItem value="booked">Booked</SelectItem>
              <SelectItem value="sold">Sold</SelectItem>
              <SelectItem value="blocked">Blocked</SelectItem>
              <SelectItem value="maintenance">Maintenance</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {(types ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Switch id="arch" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch" className="text-sm">
              Archived
            </Label>
          </div>
          <Button onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" /> New property
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Property</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead className="text-right">Area</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      No properties found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <p className="font-medium">{r.name}</p>
                        <p className="text-xs text-muted-foreground">{r.code}</p>
                      </TableCell>
                      <TableCell>{r.property_types?.name ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {[r.building, r.floor && `Floor ${r.floor}`, r.unit_number]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </TableCell>
                      <TableCell className="text-right">{Number(r.area_sqft)} sq.ft</TableCell>
                      <TableCell className="text-right">{money(Number(r.price_per_sqft))}</TableCell>
                      <TableCell className="text-right font-medium">
                        {money(Number(r.total_price))}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => share(r)} title="Copy public link">
                            <Share2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => openEdit(r)} title="Edit">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => archive(r)} title="Archive">
                            <Archive className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => remove(r)} title="Delete">
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit property" : "New property"}</DialogTitle>
            <DialogDescription>
              Total price updates automatically from area × rate; you can override it.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Property name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Property code">
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
            <Field label="Property type">
              <Select
                value={form.type_id || undefined}
                onValueChange={(v) => setForm({ ...form, type_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {(types ?? [])
                    .filter((t) => t.is_active)
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="booked">Booked</SelectItem>
                  <SelectItem value="sold">Sold</SelectItem>
                  <SelectItem value="blocked">Blocked</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Building">
              <Input
                value={form.building}
                onChange={(e) => setForm({ ...form, building: e.target.value })}
              />
            </Field>
            <Field label="Floor">
              <Input value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} />
            </Field>
            <Field label="Unit / room number">
              <Input
                value={form.unit_number}
                onChange={(e) => setForm({ ...form, unit_number: e.target.value })}
              />
            </Field>
            <Field label="Area (sq.ft)">
              <Input
                type="number"
                min={0}
                value={form.area_sqft}
                onChange={(e) => {
                  const area = Number(e.target.value) || 0;
                  setForm({
                    ...form,
                    area_sqft: area,
                    total_price: computeTotalPrice(area, form.price_per_sqft),
                  });
                }}
              />
            </Field>
            <Field label="Price per sq.ft">
              <Input
                type="number"
                min={0}
                value={form.price_per_sqft}
                onChange={(e) => {
                  const rate = Number(e.target.value) || 0;
                  setForm({
                    ...form,
                    price_per_sqft: rate,
                    total_price: computeTotalPrice(form.area_sqft, rate),
                  });
                }}
              />
            </Field>
            <Field label={`Total price (auto: ${money(autoTotal)})`}>
              <Input
                type="number"
                min={0}
                value={form.total_price}
                onChange={(e) => setForm({ ...form, total_price: Number(e.target.value) || 0 })}
              />
            </Field>
            <Field label="Booking amount">
              <Input
                type="number"
                min={0}
                value={form.booking_amount}
                onChange={(e) => setForm({ ...form, booking_amount: Number(e.target.value) || 0 })}
              />
            </Field>
            <Field label="Minimum down payment">
              <Input
                type="number"
                min={0}
                value={form.min_down_payment}
                onChange={(e) => setForm({ ...form, min_down_payment: Number(e.target.value) || 0 })}
              />
            </Field>
            <Field label="Maximum down payment">
              <Input
                type="number"
                min={0}
                value={form.max_down_payment}
                onChange={(e) => setForm({ ...form, max_down_payment: Number(e.target.value) || 0 })}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Address">
                <Input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Description">
                <Textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Amenities (comma separated)">
                <Input
                  value={form.amenities}
                  onChange={(e) => setForm({ ...form, amenities: e.target.value })}
                  placeholder="Lift, Parking, Power backup"
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={`Gallery (${gallery.length} image(s))`}>
                <Input type="file" accept="image/*" multiple onChange={(e) => uploadImages(e.target.files)} />
              </Field>
              {gallery.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {gallery.map((g) => (
                    <span
                      key={g}
                      className="inline-flex items-center gap-2 rounded-md bg-secondary px-2 py-1 text-xs"
                    >
                      {g.split("/").pop()}
                      <button
                        type="button"
                        onClick={() => setGallery((list) => list.filter((x) => x !== g))}
                        className="text-destructive"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="sm:col-span-2 flex items-center justify-between rounded-md border border-border px-3 py-2">
              <div>
                <Label htmlFor="pub">Public share page</Label>
                <p className="text-xs text-muted-foreground">
                  Publishes a shareable page at /p/{form.public_slug || slugify(form.name || "slug")}
                </p>
              </div>
              <Switch
                id="pub"
                checked={form.is_public}
                onCheckedChange={(v) =>
                  setForm({
                    ...form,
                    is_public: v,
                    public_slug:
                      form.public_slug || `${slugify(form.name)}-${slugify(form.code)}`,
                  })
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save property"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

/* -------------------------------- bookings -------------------------------- */

function BookingsTab({ money }: { money: (n: number) => string }) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [saleFor, setSaleFor] = useState<any | null>(null);

  const { data: rows, isLoading } = useQuery({
    queryKey: ["property_bookings", statusFilter],
    queryFn: async () => {
      let q = supabase
        .from("property_bookings")
        .select("*, properties(id, name, code, total_price, booking_amount, min_down_payment), profiles(full_name, email, phone)")
        .order("created_at", { ascending: false });
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      const { data } = await q;
      return data ?? [];
    },
  });

  async function review(id: string, decision: "approved" | "rejected" | "cancelled") {
    setBusy(id);
    const res = await reviewPropertyBooking({ data: { bookingId: id, decision } });
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    toast.success(`Booking ${decision}`);
    qc.invalidateQueries({ queryKey: ["property_bookings"] });
    qc.invalidateQueries({ queryKey: ["properties"] });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <CardTitle className="text-base">Booking requests</CardTitle>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Buyer</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead className="text-right">Booking amount</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : rows?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      No booking requests.
                    </TableCell>
                  </TableRow>
                ) : (
                  (rows ?? []).map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>
                        <p className="font-medium">{b.profiles?.full_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{b.profiles?.email}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{b.properties?.name}</p>
                        <p className="text-xs text-muted-foreground">{b.properties?.code}</p>
                      </TableCell>
                      <TableCell className="text-right">{money(Number(b.booking_amount))}</TableCell>
                      <TableCell>{b.booking_date}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {b.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {b.status === "pending" && (
                            <>
                              <Button
                                size="sm"
                                disabled={busy === b.id}
                                onClick={() => review(b.id, "approved")}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy === b.id}
                                onClick={() => review(b.id, "rejected")}
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {b.status === "approved" && (
                            <Button size="sm" onClick={() => setSaleFor(b)}>
                              Create sale
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {saleFor && (
        <CreateSaleDialog
          booking={saleFor}
          money={money}
          onClose={() => setSaleFor(null)}
          onDone={() => {
            setSaleFor(null);
            qc.invalidateQueries({ queryKey: ["property_bookings"] });
            qc.invalidateQueries({ queryKey: ["property_sales"] });
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------ create sale ------------------------------- */

function CreateSaleDialog({
  booking,
  money,
  onClose,
  onDone,
}: {
  booking: any;
  money: (n: number) => string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { data: settings } = usePropertySettings();
  const s = settings ?? DEFAULT_PROPERTY_SETTINGS;
  const [form, setForm] = useState({
    sale_price: Number(booking.properties?.total_price ?? 0),
    booking_amount: Number(booking.booking_amount ?? 0),
    down_payment: Number(booking.properties?.min_down_payment ?? 0),
    discount: 0,
    interest_rate: s.default_interest_rate,
    interest_method: s.default_interest_method as PropertyInterestMethod,
    frequency: s.default_frequency as InstallmentFrequency,
    custom_interval_months: 1,
    tenure_count: s.default_tenure,
    processing_fee: s.default_processing_fee,
    penalty_type: s.default_penalty_type as PenaltyType,
    penalty_value: s.default_penalty_value,
    grace_days: s.default_grace_days,
    start_date: new Date().toISOString().slice(0, 10),
    agreement_no: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const financed = round2(
    form.sale_price - form.booking_amount - form.down_payment - form.discount,
  );
  const schedule = useMemo(
    () =>
      generatePropertySchedule({
        principal: Math.max(0, financed),
        annualRatePct: form.interest_rate,
        periods: form.tenure_count,
        frequency: form.frequency,
        customIntervalMonths: form.custom_interval_months,
        method: form.interest_method,
        startDate: form.start_date,
      }),
    [financed, form],
  );
  const totals = scheduleTotals(schedule);

  async function submit() {
    if (financed < 0) return toast.error("Down payment exceeds sale price");
    setSaving(true);
    const res = await createPropertySale({
      data: {
        property_id: booking.property_id,
        buyer_id: booking.buyer_id,
        booking_id: booking.id,
        sale_price: form.sale_price,
        booking_amount: form.booking_amount,
        down_payment: form.down_payment,
        discount: form.discount,
        interest_rate: form.interest_rate,
        interest_method: form.interest_method,
        frequency: form.frequency,
        custom_interval_months:
          form.frequency === "custom" ? form.custom_interval_months : null,
        tenure_count: form.tenure_count,
        processing_fee: form.processing_fee,
        penalty_type: form.penalty_type,
        penalty_value: form.penalty_value,
        grace_days: form.grace_days,
        start_date: form.start_date,
        agreement_no: form.agreement_no || null,
        notes: form.notes || null,
      },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Sale created with installment schedule");
    onDone();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create sale — {booking.properties?.name}</DialogTitle>
          <DialogDescription>
            Buyer: {booking.profiles?.full_name ?? booking.profiles?.email}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Sale price">
            <Input
              type="number"
              value={form.sale_price}
              onChange={(e) => setForm({ ...form, sale_price: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Booking amount">
            <Input
              type="number"
              value={form.booking_amount}
              onChange={(e) => setForm({ ...form, booking_amount: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Down payment">
            <Input
              type="number"
              value={form.down_payment}
              onChange={(e) => setForm({ ...form, down_payment: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Discount">
            <Input
              type="number"
              value={form.discount}
              onChange={(e) => setForm({ ...form, discount: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Interest rate (% p.a.)">
            <Input
              type="number"
              step="0.01"
              value={form.interest_rate}
              onChange={(e) => setForm({ ...form, interest_rate: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Interest method">
            <Select
              value={form.interest_method}
              onValueChange={(v) => setForm({ ...form, interest_method: v as PropertyInterestMethod })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="reducing">Reducing balance</SelectItem>
                <SelectItem value="flat">Flat</SelectItem>
                <SelectItem value="simple">Simple</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Frequency">
            <Select
              value={form.frequency}
              onValueChange={(v) => setForm({ ...form, frequency: v as InstallmentFrequency })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(FREQUENCY_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {form.frequency === "custom" && (
            <Field label="Custom interval (months)">
              <Input
                type="number"
                min={1}
                value={form.custom_interval_months}
                onChange={(e) =>
                  setForm({ ...form, custom_interval_months: Number(e.target.value) || 1 })
                }
              />
            </Field>
          )}
          <Field label="Number of installments">
            <Input
              type="number"
              min={1}
              value={form.tenure_count}
              onChange={(e) => setForm({ ...form, tenure_count: Number(e.target.value) || 1 })}
            />
          </Field>
          <Field label="Processing fee">
            <Input
              type="number"
              value={form.processing_fee}
              onChange={(e) => setForm({ ...form, processing_fee: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Penalty type">
            <Select
              value={form.penalty_type}
              onValueChange={(v) => setForm({ ...form, penalty_type: v as PenaltyType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PENALTY_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Penalty value">
            <Input
              type="number"
              value={form.penalty_value}
              onChange={(e) => setForm({ ...form, penalty_value: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Grace period (days)">
            <Input
              type="number"
              value={form.grace_days}
              onChange={(e) => setForm({ ...form, grace_days: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Start date">
            <Input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
            />
          </Field>
          <Field label="Agreement number">
            <Input
              value={form.agreement_no}
              onChange={(e) => setForm({ ...form, agreement_no: e.target.value })}
            />
          </Field>
        </div>

        <div className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-4">
          <Summary label="Financed" value={money(Math.max(0, financed))} />
          <Summary label="Installment" value={money(schedule[0]?.amount ?? 0)} />
          <Summary label="Total interest" value={money(totals.interest)} />
          <Summary label="Total payable" value={money(totals.total)} />
        </div>

        {schedule.length > 0 && (
          <div className="max-h-56 overflow-y-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead className="text-right">Principal</TableHead>
                  <TableHead className="text-right">Interest</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedule.map((r) => (
                  <TableRow key={r.installment_no}>
                    <TableCell>{r.installment_no}</TableCell>
                    <TableCell>{r.due_date}</TableCell>
                    <TableCell className="text-right">{money(r.principal_component)}</TableCell>
                    <TableCell className="text-right">{money(r.interest_component)}</TableCell>
                    <TableCell className="text-right font-medium">{money(r.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Creating…" : "Create sale"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tracking-tight">{value}</p>
    </div>
  );
}

/* --------------------------------- sales ---------------------------------- */

function SalesTab({
  money,
  settings,
}: {
  money: (n: number) => string;
  settings: PropertySettings;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [detail, setDetail] = useState<any | null>(null);
  const [allotOpen, setAllotOpen] = useState(false);
  const [allotBooking, setAllotBooking] = useState<any | null>(null);


  const { data: rows, isLoading } = useQuery({
    queryKey: ["property_sales"],
    queryFn: async () => {
      const { data } = await supabase
        .from("property_sales")
        .select("*, properties(name, code, building), profiles(full_name, email, phone)")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.properties?.name, r.properties?.code, r.profiles?.full_name, r.profiles?.email]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, statusFilter]);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search property or owner…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[170px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="defaulted">Defaulted</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={() => setAllotOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Allot property &amp; loan
          </Button>

        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Property</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead className="text-right">Sale price</TableHead>
                  <TableHead className="text-right">Financed</TableHead>
                  <TableHead className="text-right">EMI</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      No sales yet. Approve a booking or use “Allot property &amp; loan”.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <p className="font-medium">{r.properties?.name}</p>
                        <p className="text-xs text-muted-foreground">{r.properties?.code}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{r.profiles?.full_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{r.profiles?.email}</p>
                      </TableCell>
                      <TableCell className="text-right">{money(Number(r.sale_price))}</TableCell>
                      <TableCell className="text-right">{money(Number(r.financed_amount))}</TableCell>
                      <TableCell className="text-right font-medium">
                        {money(Number(r.installment_amount))}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.tenure_count} × {FREQUENCY_LABELS[r.frequency as InstallmentFrequency]} ·{" "}
                        {r.interest_rate}% {r.interest_method}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => setDetail(r)}>
                          Manage
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {allotOpen && (
        <AllotPropertyDialog
          money={money}
          onClose={() => setAllotOpen(false)}
          onPick={(b: any) => {
            setAllotOpen(false);
            setAllotBooking(b);
          }}
        />
      )}

      {allotBooking && (
        <CreateSaleDialog
          booking={allotBooking}
          money={money}
          onClose={() => setAllotBooking(null)}
          onDone={() => {
            setAllotBooking(null);
            qc.invalidateQueries({ queryKey: ["property_sales"] });
            qc.invalidateQueries({ queryKey: ["properties"] });
          }}
        />
      )}

      {detail && (
        <SaleDetailDialog
          sale={detail}
          money={money}
          settings={settings}
          onClose={() => setDetail(null)}
        />
      )}

    </div>
  );
}

/** Admin picks any user + any available property, then sets the loan/EMI plan. */
function AllotPropertyDialog({
  money,
  onClose,
  onPick,
}: {
  money: (n: number) => string;
  onClose: () => void;
  onPick: (booking: any) => void;
}) {
  const [userId, setUserId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [userSearch, setUserSearch] = useState("");

  const { data: users } = useQuery({
    queryKey: ["allot_users"],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, blacklisted")
        .order("full_name");
      return data ?? [];
    },
  });

  const { data: props } = useQuery({
    queryKey: ["allot_properties"],
    queryFn: async () => {
      const { data } = await supabase
        .from("properties")
        .select("*, property_types(name)")
        .eq("is_archived", false)
        .in("status", ["available", "booked"])
        .order("code");
      return data ?? [];
    },
  });

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users ?? [];
    return (users ?? []).filter((u) =>
      [u.full_name, u.email, u.phone].filter(Boolean).some((v) =>
        String(v).toLowerCase().includes(q),
      ),
    );
  }, [users, userSearch]);

  const property = (props ?? []).find((p) => p.id === propertyId);
  const user = (users ?? []).find((u) => u.id === userId);

  function next() {
    if (!userId) return toast.error("Select a person");
    if (!property) return toast.error("Select a property");
    if (user?.blacklisted) return toast.error("This person is blacklisted");
    onPick({
      id: null,
      property_id: property.id,
      buyer_id: userId,
      booking_amount: Number(property.booking_amount ?? 0),
      properties: property,
      profiles: user,
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Allot property &amp; approve loan</DialogTitle>
          <DialogDescription>
            Pick any tenant or buyer and allot a room, shop, gala, flat or plot — then set the loan
            and EMI plan on the next step.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Search person">
            <Input
              placeholder="Name, email or phone…"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
          </Field>
          <Field label="Allot to">
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Select person" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {filteredUsers.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.full_name ?? u.email} {u.blacklisted ? "(blacklisted)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Property">
            <Select value={propertyId} onValueChange={setPropertyId}>
              <SelectTrigger>
                <SelectValue placeholder="Select property" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {(props ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.code} · {p.name}
                    {p.property_types?.name ? ` · ${p.property_types.name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {property && (
            <div className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-3">
              <Summary label="Total price" value={money(Number(property.total_price ?? 0))} />
              <Summary label="Booking amount" value={money(Number(property.booking_amount ?? 0))} />
              <Summary
                label="Min down payment"
                value={money(Number(property.min_down_payment ?? 0))}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={next}>Continue to loan plan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function SaleDetailDialog({
  sale,
  money,
  settings,
  onClose,
}: {
  sale: any;
  money: (n: number) => string;
  settings: PropertySettings;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [payFor, setPayFor] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["property_sale_detail", sale.id],
    queryFn: async () => {
      const [inst, pay, ledger] = await Promise.all([
        supabase
          .from("property_installments")
          .select("*")
          .eq("sale_id", sale.id)
          .order("installment_no"),
        supabase
          .from("property_payments")
          .select("*")
          .eq("sale_id", sale.id)
          .order("payment_date", { ascending: false }),
        supabase
          .from("property_ledger_entries")
          .select("*")
          .eq("sale_id", sale.id)
          .order("entry_date"),
      ]);
      return {
        installments: inst.data ?? [],
        payments: pay.data ?? [],
        ledger: ledger.data ?? [],
      };
    },
  });

  const totals = useMemo(() => {
    const inst = data?.installments ?? [];
    const due = inst.reduce((a, r) => a + Number(r.amount) + Number(r.penalty_amount), 0);
    const paid = inst.reduce((a, r) => a + Number(r.paid_amount), 0);
    const penalty = inst.reduce((a, r) => a + Number(r.penalty_amount), 0);
    const next = inst.find((r) => r.status !== "paid" && r.status !== "waived");
    return { due: round2(due), paid: round2(paid), penalty: round2(penalty), next };
  }, [data]);

  async function runPenalty() {
    setBusy(true);
    const res = await applyPropertyPenalties({ data: { sale_id: sale.id } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Penalties recalculated");
    qc.invalidateQueries({ queryKey: ["property_sale_detail", sale.id] });
  }

  function printLedger() {
    const rows = (data?.ledger ?? [])
      .map(
        (l) =>
          `<tr><td>${l.entry_date}</td><td>${l.entry_type}</td><td>${l.description ?? ""}</td><td style="text-align:right">${Number(l.debit).toFixed(2)}</td><td style="text-align:right">${Number(l.credit).toFixed(2)}</td></tr>`,
      )
      .join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><title>Ledger — ${sale.properties?.name}</title>
      <style>body{font-family:system-ui;padding:24px}table{width:100%;border-collapse:collapse;margin-top:16px}
      th,td{border:1px solid #ddd;padding:8px;font-size:13px;text-align:left}th{background:#f5f5f5}</style></head>
      <body><h2>${sale.properties?.name} (${sale.properties?.code})</h2>
      <p>Owner: ${sale.profiles?.full_name ?? ""} · Agreement: ${sale.agreement_no ?? "—"}</p>
      <table><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Debit</th><th>Credit</th></tr></thead>
      <tbody>${rows}</tbody></table></body></html>`);
    w.document.close();
    w.print();
  }

  function printReceipt(p: any) {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><title>${p.receipt_no}</title>
      <style>body{font-family:system-ui;padding:32px;max-width:640px}h2{margin-bottom:4px}
      table{width:100%;border-collapse:collapse;margin-top:16px}td{padding:8px;border-bottom:1px solid #eee;font-size:14px}</style></head>
      <body><h2>Payment Receipt</h2><p>${p.receipt_no}</p>
      <table>
        <tr><td>Property</td><td>${sale.properties?.name} (${sale.properties?.code})</td></tr>
        <tr><td>Owner</td><td>${sale.profiles?.full_name ?? ""}</td></tr>
        <tr><td>Date</td><td>${p.payment_date}</td></tr>
        <tr><td>Amount</td><td><strong>${money(Number(p.amount))}</strong></td></tr>
        <tr><td>Principal</td><td>${money(Number(p.principal_component))}</td></tr>
        <tr><td>Interest</td><td>${money(Number(p.interest_component))}</td></tr>
        <tr><td>Penalty</td><td>${money(Number(p.penalty_component))}</td></tr>
        <tr><td>Mode</td><td>${p.mode ?? "—"}</td></tr>
        <tr><td>Reference</td><td>${p.reference ?? "—"}</td></tr>
      </table></body></html>`);
    w.document.close();
    w.print();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {sale.properties?.name} · {sale.properties?.code}
          </DialogTitle>
          <DialogDescription>
            Owner: {sale.profiles?.full_name ?? sale.profiles?.email} · Plan: {sale.tenure_count} ×{" "}
            {FREQUENCY_LABELS[sale.frequency as InstallmentFrequency]}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-4">
          <Summary label="Sale price" value={money(Number(sale.sale_price))} />
          <Summary label="Collected" value={money(totals.paid)} />
          <Summary label="Outstanding" value={money(round2(totals.due - totals.paid))} />
          <Summary label="Penalty" value={money(totals.penalty)} />
        </div>
        <Progress value={totals.due ? (totals.paid / totals.due) * 100 : 0} />

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={runPenalty} disabled={busy}>
            <AlertTriangle className="mr-2 h-4 w-4" /> Recalculate penalties
          </Button>
          <Button size="sm" variant="outline" onClick={printLedger}>
            <ReceiptText className="mr-2 h-4 w-4" /> Export ledger PDF
          </Button>
          {totals.next && (
            <Button size="sm" onClick={() => setPayFor(totals.next)}>
              Record payment for #{totals.next.installment_no}
            </Button>
          )}
        </div>

        <Tabs defaultValue="schedule">
          <TabsList>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
            <TabsTrigger value="ledger">Ledger</TabsTrigger>
          </TabsList>

          <TabsContent value="schedule" className="mt-4">
            <div className="max-h-80 overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead className="text-right">Principal</TableHead>
                    <TableHead className="text-right">Interest</TableHead>
                    <TableHead className="text-right">Penalty</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-6 text-center text-muted-foreground">
                        Loading…
                      </TableCell>
                    </TableRow>
                  ) : (
                    (data?.installments ?? []).map((i) => (
                      <TableRow key={i.id}>
                        <TableCell>{i.installment_no}</TableCell>
                        <TableCell>{i.due_date}</TableCell>
                        <TableCell className="text-right">
                          {money(Number(i.principal_component))}
                        </TableCell>
                        <TableCell className="text-right">
                          {money(Number(i.interest_component))}
                        </TableCell>
                        <TableCell className="text-right">
                          {money(Number(i.penalty_amount))}
                        </TableCell>
                        <TableCell className="text-right">{money(Number(i.paid_amount))}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize">
                            {i.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {i.status !== "paid" && (
                            <Button size="sm" variant="ghost" onClick={() => setPayFor(i)}>
                              Pay
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="payments" className="mt-4">
            <div className="max-h-80 overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Receipt</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Principal</TableHead>
                    <TableHead className="text-right">Interest</TableHead>
                    <TableHead className="text-right">Penalty</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.payments ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-6 text-center text-muted-foreground">
                        No payments recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (data?.payments ?? []).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{p.payment_date}</TableCell>
                        <TableCell className="text-xs">{p.receipt_no}</TableCell>
                        <TableCell className="text-right font-medium">
                          {money(Number(p.amount))}
                        </TableCell>
                        <TableCell className="text-right">
                          {money(Number(p.principal_component))}
                        </TableCell>
                        <TableCell className="text-right">
                          {money(Number(p.interest_component))}
                        </TableCell>
                        <TableCell className="text-right">
                          {money(Number(p.penalty_component))}
                        </TableCell>
                        <TableCell>{p.mode ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="ghost" onClick={() => printReceipt(p)}>
                            Receipt
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="ledger" className="mt-4">
            <div className="max-h-80 overflow-y-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.ledger ?? []).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.entry_date}</TableCell>
                      <TableCell className="capitalize">
                        {String(l.entry_type).replace("_", " ")}
                      </TableCell>
                      <TableCell>{l.description}</TableCell>
                      <TableCell className="text-right">{money(Number(l.debit))}</TableCell>
                      <TableCell className="text-right">{money(Number(l.credit))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>

        {payFor && (
          <RecordPaymentDialog
            sale={sale}
            installment={payFor}
            settings={settings}
            onClose={() => setPayFor(null)}
            onDone={() => {
              setPayFor(null);
              qc.invalidateQueries({ queryKey: ["property_sale_detail", sale.id] });
              qc.invalidateQueries({ queryKey: ["property_sales"] });
              qc.invalidateQueries({ queryKey: ["property", "overview"] });
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RecordPaymentDialog({
  sale,
  installment,
  settings,
  onClose,
  onDone,
}: {
  sale: any;
  installment: any;
  settings: PropertySettings;
  onClose: () => void;
  onDone: () => void;
}) {
  const outstanding = round2(
    Number(installment.amount) +
      Number(installment.penalty_amount) -
      Number(installment.paid_amount),
  );
  const [form, setForm] = useState({
    amount: outstanding,
    payment_date: new Date().toISOString().slice(0, 10),
    mode: "cash",
    reference: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (form.amount <= 0) return toast.error("Enter a valid amount");
    setSaving(true);
    const res = await recordPropertyPayment({
      data: {
        sale_id: sale.id,
        installment_id: installment.id,
        amount: form.amount,
        payment_date: form.payment_date,
        payment_type: "installment",
        mode: form.mode,
        reference: form.reference || null,
        notes: form.notes || null,
      },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(`Payment recorded · ${res.receipt_no}`);
    onDone();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment — installment #{installment.installment_no}</DialogTitle>
          <DialogDescription>
            Outstanding {formatMoney(outstanding, settings)} · due {installment.due_date}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Amount">
            <Input
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Payment date">
            <Input
              type="date"
              value={form.payment_date}
              onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
            />
          </Field>
          <Field label="Mode">
            <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="upi">UPI</SelectItem>
                <SelectItem value="bank_transfer">Bank transfer</SelectItem>
                <SelectItem value="cheque">Cheque</SelectItem>
                <SelectItem value="card">Card</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Reference">
            <Input
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
            />
          </Field>
          <Field label="Notes">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Record payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------- documents -------------------------------- */

function DocumentsTab() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [busy, setBusy] = useState<string | null>(null);

  const { data: rows, isLoading } = useQuery({
    queryKey: ["property_documents", statusFilter],
    queryFn: async () => {
      let q = supabase
        .from("property_documents")
        .select("*, profiles!property_documents_owner_id_fkey(full_name, email), properties(name, code)")
        .order("created_at", { ascending: false });
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      const { data } = await q;
      return data ?? [];
    },
  });

  async function review(id: string, status: "approved" | "rejected" | "reupload_requested") {
    setBusy(id);
    const res = await reviewPropertyDocument({ data: { id, status } });
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    toast.success("Document updated");
    qc.invalidateQueries({ queryKey: ["property_documents"] });
  }

  async function view(path: string) {
    const { data, error } = await supabase.storage
      .from("property-documents")
      .createSignedUrl(path, 300);
    if (error || !data) return toast.error(error?.message ?? "Could not open file");
    window.open(data.signedUrl, "_blank");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <CardTitle className="text-base">Owner documents</CardTitle>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[210px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending review</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="reupload_requested">Re-upload requested</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Owner</TableHead>
                  <TableHead>Document</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : rows?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      Nothing here.
                    </TableCell>
                  </TableRow>
                ) : (
                  (rows ?? []).map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <p className="font-medium">{d.profiles?.full_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{d.profiles?.email}</p>
                      </TableCell>
                      <TableCell>{d.title}</TableCell>
                      <TableCell>{d.category}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {d.properties?.code ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize">
                          {String(d.status).replace("_", " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => view(d.storage_path)}>
                            View
                          </Button>
                          <Button
                            size="sm"
                            disabled={busy === d.id}
                            onClick={() => review(d.id, "approved")}
                          >
                            <FileCheck2 className="mr-1 h-4 w-4" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy === d.id}
                            onClick={() => review(d.id, "rejected")}
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy === d.id}
                            onClick={() => review(d.id, "reupload_requested")}
                          >
                            Re-upload
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        Accepted categories: {DOCUMENT_CATEGORIES.join(", ")}.
      </p>
    </div>
  );
}

/* -------------------------------- settings -------------------------------- */

function SettingsTab() {
  const qc = useQueryClient();
  const { data } = usePropertySettings();
  const [cfg, setCfg] = useState<PropertySettings | null>(null);
  const [saving, setSaving] = useState(false);
  const current = cfg ?? data ?? DEFAULT_PROPERTY_SETTINGS;

  async function save() {
    setSaving(true);
    const res = await setAppSetting({
      data: { key: "property_settings", value: current as unknown as Record<string, unknown> },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error ?? "Failed to save");
    toast.success("Settings saved");
    qc.invalidateQueries({ queryKey: ["property_settings"] });
  }

  const set = (patch: Partial<PropertySettings>) => setCfg({ ...current, ...patch });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Settings2 className="h-5 w-5 text-primary" />
          <CardTitle>Module settings</CardTitle>
        </div>
        <CardDescription>
          Defaults applied to new sales, plus currency, numbering and tax rules.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <Field label="Currency code">
          <Input value={current.currency} onChange={(e) => set({ currency: e.target.value })} />
        </Field>
        <Field label="Locale (price format)">
          <Input value={current.locale} onChange={(e) => set({ locale: e.target.value })} />
        </Field>
        <Field label="Tax percent">
          <Input
            type="number"
            value={current.tax_percent}
            onChange={(e) => set({ tax_percent: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Receipt prefix">
          <Input
            value={current.receipt_prefix}
            onChange={(e) => set({ receipt_prefix: e.target.value })}
          />
        </Field>
        <Field label="Invoice prefix">
          <Input
            value={current.invoice_prefix}
            onChange={(e) => set({ invoice_prefix: e.target.value })}
          />
        </Field>
        <Field label="Default interest rate (%)">
          <Input
            type="number"
            value={current.default_interest_rate}
            onChange={(e) => set({ default_interest_rate: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Default interest method">
          <Select
            value={current.default_interest_method}
            onValueChange={(v) => set({ default_interest_method: v as PropertyInterestMethod })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="reducing">Reducing balance</SelectItem>
              <SelectItem value="flat">Flat</SelectItem>
              <SelectItem value="simple">Simple</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Default frequency">
          <Select
            value={current.default_frequency}
            onValueChange={(v) => set({ default_frequency: v as InstallmentFrequency })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(FREQUENCY_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Default tenure (installments)">
          <Input
            type="number"
            value={current.default_tenure}
            onChange={(e) => set({ default_tenure: Number(e.target.value) || 1 })}
          />
        </Field>
        <Field label="Default processing fee">
          <Input
            type="number"
            value={current.default_processing_fee}
            onChange={(e) => set({ default_processing_fee: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Default penalty type">
          <Select
            value={current.default_penalty_type}
            onValueChange={(v) => set({ default_penalty_type: v as PenaltyType })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PENALTY_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Default penalty value">
          <Input
            type="number"
            value={current.default_penalty_value}
            onChange={(e) => set({ default_penalty_value: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Default grace days">
          <Input
            type="number"
            value={current.default_grace_days}
            onChange={(e) => set({ default_grace_days: Number(e.target.value) || 0 })}
          />
        </Field>
        <div className="sm:col-span-3 flex justify-end">
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

void Building2;
void Copy;
