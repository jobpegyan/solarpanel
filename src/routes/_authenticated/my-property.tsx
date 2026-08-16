import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  DEFAULT_PROPERTY_SETTINGS,
  DOCUMENT_CATEGORIES,
  formatMoney,
  round2,
  FREQUENCY_LABELS,
  type InstallmentFrequency,
  type PropertySettings,
} from "@/lib/property-utils";
import { Share2, Upload, Bell } from "lucide-react";
import { UserLoanApplySection } from "@/components/UserLoanApplySection";

export const Route = createFileRoute("/_authenticated/my-property")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "My Property — Rent & Loan Manager" },
      {
        name: "description",
        content:
          "Track your property purchase: installments, payments, receipts, documents and dues.",
      },
      { property: "og:title", content: "My Property" },
      {
        property: "og:description",
        content: "Your property purchase, installment schedule and payment history.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyProperty,
});

function MyProperty() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const uid = user?.id;

  const { data: settings } = useQuery({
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
  const money = (n: number) => formatMoney(n, settings ?? DEFAULT_PROPERTY_SETTINGS);

  const { data, isLoading } = useQuery({
    queryKey: ["my-property", uid],
    enabled: !!uid,
    queryFn: async () => {
      const [sales, bookings, available, notifications, documents] = await Promise.all([
        supabase
          .from("property_sales")
          .select("*, properties(*)")
          .eq("buyer_id", uid!)
          .order("created_at", { ascending: false }),
        supabase
          .from("property_bookings")
          .select("*, properties(name, code)")
          .eq("buyer_id", uid!)
          .order("created_at", { ascending: false }),
        supabase
          .from("properties")
          .select(
            "id, name, code, total_price, booking_amount, min_down_payment, area_sqft, price_per_sqft, status, public_slug, building, floor, property_types(name)",
          )
          .eq("status", "available")
          .eq("is_archived", false),
        supabase
          .from("property_notifications")
          .select("*")
          .eq("user_id", uid!)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("property_documents")
          .select("*")
          .eq("owner_id", uid!)
          .order("created_at", { ascending: false }),
      ]);
      const saleIds = (sales.data ?? []).map((s) => s.id);
      const [inst, pays] = await Promise.all([
        saleIds.length
          ? supabase
              .from("property_installments")
              .select("*")
              .in("sale_id", saleIds)
              .order("installment_no")
          : Promise.resolve({ data: [] as any[] }),
        saleIds.length
          ? supabase
              .from("property_payments")
              .select("*")
              .in("sale_id", saleIds)
              .order("payment_date", { ascending: false })
          : Promise.resolve({ data: [] as any[] }),
      ]);
      return {
        sales: sales.data ?? [],
        bookings: bookings.data ?? [],
        available: available.data ?? [],
        notifications: notifications.data ?? [],
        documents: documents.data ?? [],
        installments: inst.data ?? [],
        payments: pays.data ?? [],
      };
    },
  });

  const sale = data?.sales?.[0];
  const installments = (data?.installments ?? []).filter((i) => i.sale_id === sale?.id);
  const totalDue = round2(
    installments.reduce((a, r) => a + Number(r.amount) + Number(r.penalty_amount), 0),
  );
  const totalPaid = round2(installments.reduce((a, r) => a + Number(r.paid_amount), 0));
  const next = installments.find((i) => i.status !== "paid" && i.status !== "waived");
  const totalInterest = round2(
    installments.reduce((a, r) => a + Number(r.interest_component), 0),
  );
  const totalPenalty = round2(installments.reduce((a, r) => a + Number(r.penalty_amount), 0));
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [wantSqft, setWantSqft] = useState<string>("");
  const availableTypes = Array.from(
    new Set(
      (data?.available ?? []).map((p: any) => p.property_types?.name).filter(Boolean) as string[],
    ),
  );
  const availableList = (data?.available ?? []).filter((p: any) =>
    typeFilter === "all" ? true : p.property_types?.name === typeFilter,
  );

  async function book(propertyId: string, amount: number) {
    const { error } = await supabase.from("property_bookings").insert({
      property_id: propertyId,
      buyer_id: uid!,
      booking_amount: amount,
      status: "pending",
    });
    if (error) return toast.error(error.message);
    toast.success("Booking request sent for approval");
    qc.invalidateQueries({ queryKey: ["my-property"] });
  }

  function share() {
    const slug = sale?.properties?.public_slug;
    const url = slug ? `${window.location.origin}/p/${slug}` : window.location.href;
    navigator.clipboard.writeText(url);
    toast.success("Link copied");
  }

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My Property</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your purchase, installments, receipts and documents.
          </p>
        </div>
        {sale && (
          <Button variant="outline" size="sm" onClick={share}>
            <Share2 className="mr-2 h-4 w-4" /> Share
          </Button>
        )}
      </div>

      {sale ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Mini label="Property" value={sale.properties?.name ?? "—"} />
            <Mini label="Area" value={`${Number(sale.properties?.area_sqft ?? 0)} sq.ft`} />
            <Mini label="Sale price" value={money(Number(sale.sale_price))} />
            <Mini label="Paid" value={money(totalPaid + Number(sale.down_payment) + Number(sale.booking_amount))} />
            <Mini label="Remaining" value={money(Math.max(0, round2(totalDue - totalPaid)))} />
            <Mini label="Next due" value={next ? `${next.due_date}` : "All clear"} />
            <Mini label="Next amount" value={next ? money(Number(next.amount) + Number(next.penalty_amount)) : "—"} />
            <Mini label="Rate" value={`${sale.interest_rate}% ${sale.interest_method}`} />
          </div>
          <Progress value={totalDue ? (totalPaid / totalDue) * 100 : 0} />

          <Card>
            <CardHeader>
              <CardTitle>Loan &amp; EMI plan</CardTitle>
              <CardDescription>
                {sale.properties?.name}
                {sale.properties?.code ? ` (${sale.properties.code})` : ""} — approved finance
                details.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Mini label="Property price" value={money(Number(sale.sale_price))} />
              <Mini label="Booking amount" value={money(Number(sale.booking_amount))} />
              <Mini label="Down payment" value={money(Number(sale.down_payment))} />
              <Mini label="Loan (financed)" value={money(Number(sale.financed_amount))} />
              <Mini label="Interest rate" value={`${sale.interest_rate}% p.a. (${sale.interest_method})`} />
              <Mini
                label="EMI"
                value={`${money(Number(sale.installment_amount))} / ${FREQUENCY_LABELS[sale.frequency as InstallmentFrequency] ?? sale.frequency}`}
              />
              <Mini label="Tenure" value={`${sale.tenure_count} installments`} />
              <Mini label="Total payable" value={money(totalDue)} />
              <Mini label="Interest payable" value={money(totalInterest)} />
              <Mini label="Penalty charged" value={money(totalPenalty)} />
              <Mini label="Paid so far" value={money(totalPaid)} />
              <Mini label="Outstanding" value={money(Math.max(0, round2(totalDue - totalPaid)))} />
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>No property yet</CardTitle>
            <CardDescription>Request a booking on an available property below.</CardDescription>
          </CardHeader>
        </Card>
      )}

      <Tabs defaultValue={sale ? "schedule" : "available"}>
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger value="available">Available</TabsTrigger>
          <TabsTrigger value="bookings">My bookings</TabsTrigger>
          <TabsTrigger value="loans">Apply for Loan</TabsTrigger>
          <TabsTrigger value="schedule">Installments</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="alerts">Notifications</TabsTrigger>
        </TabsList>

        <TabsContent value="loans" className="mt-4">
          <UserLoanApplySection />
        </TabsContent>

        <TabsContent value="available" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Label className="text-sm">Property type</Label>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-56">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {availableTypes.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Label className="text-sm">Area needed (sq.ft)</Label>
            <Input
              type="number"
              min={0}
              placeholder="e.g. 100"
              className="w-32"
              value={wantSqft}
              onChange={(e) => setWantSqft(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              {availableList.length} property(ies) open for application
            </p>
          </div>


          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {availableList.length === 0 ? (
              <p className="text-sm text-muted-foreground">No properties available right now.</p>
            ) : (
              availableList.map((p: any) => (
                <Card key={p.id}>
                  <CardContent className="space-y-2 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.code}</p>
                      </div>
                      {p.property_types?.name && (
                        <Badge variant="secondary">{p.property_types.name}</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[p.building, p.floor && `Floor ${p.floor}`].filter(Boolean).join(" · ") ||
                        "—"}
                    </p>
                    <p className="text-sm">
                      {Number(p.area_sqft)} sq.ft · {money(Number(p.price_per_sqft))}/sq.ft
                    </p>
                    <p className="text-lg font-semibold">{money(Number(p.total_price))}</p>
                    {Number(wantSqft) > 0 && (
                      <p className="rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground">
                        For {Number(wantSqft)} sq.ft at {money(Number(p.price_per_sqft))}/sq.ft ={" "}
                        <span className="font-semibold">
                          {money(Number(wantSqft) * Number(p.price_per_sqft))}
                        </span>
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Min. down payment {money(Number(p.min_down_payment))}
                    </p>
                    <Button
                      size="sm"
                      className="w-full"
                      onClick={() => book(p.id, Number(p.booking_amount))}
                    >
                      Apply · book for {money(Number(p.booking_amount))}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="bookings" className="mt-4">
          <SimpleTable
            head={["Property", "Amount", "Date", "Status"]}
            rows={(data?.bookings ?? []).map((b) => [
              `${b.properties?.name ?? ""} (${b.properties?.code ?? ""})`,
              money(Number(b.booking_amount)),
              b.booking_date,
              <Badge key={b.id} variant="secondary" className="capitalize">
                {b.status}
              </Badge>,
            ])}
          />
        </TabsContent>

        <TabsContent value="schedule" className="mt-4">
          <SimpleTable
            head={["#", "Due date", "Amount", "Penalty", "Paid", "Status"]}
            rows={installments.map((i) => [
              i.installment_no,
              i.due_date,
              money(Number(i.amount)),
              money(Number(i.penalty_amount)),
              money(Number(i.paid_amount)),
              <Badge key={i.id} variant="secondary" className="capitalize">
                {i.status}
              </Badge>,
            ])}
          />
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <SimpleTable
            head={["Date", "Receipt", "Amount", "Interest", "Penalty", "Mode"]}
            rows={(data?.payments ?? []).map((p) => [
              p.payment_date,
              p.receipt_no ?? "—",
              money(Number(p.amount)),
              money(Number(p.interest_component)),
              money(Number(p.penalty_component)),
              p.mode ?? "—",
            ])}
          />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <DocumentsPanel
            ownerId={uid!}
            propertyId={sale?.property_id ?? null}
            saleId={sale?.id ?? null}
            documents={data?.documents ?? []}
            onChanged={() => qc.invalidateQueries({ queryKey: ["my-property"] })}
          />
        </TabsContent>

        <TabsContent value="alerts" className="mt-4 space-y-3">
          {(data?.notifications ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            (data?.notifications ?? []).map((n) => (
              <Card key={n.id}>
                <CardContent className="flex items-start gap-3 p-4">
                  <Bell className="mt-0.5 h-4 w-4 text-primary" />
                  <div>
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ boxShadow: "var(--shadow-card)" }}>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-lg font-semibold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              {head.map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={head.length} className="py-8 text-center text-muted-foreground">
                  Nothing to show.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r, i) => (
                <TableRow key={i}>
                  {r.map((c, j) => (
                    <TableCell key={j}>{c}</TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function DocumentsPanel({
  ownerId,
  propertyId,
  saleId,
  documents,
  onChanged,
}: {
  ownerId: string;
  propertyId: string | null;
  saleId: string | null;
  documents: any[];
  onChanged: () => void;
}) {
  const [category, setCategory] = useState<string>(DOCUMENT_CATEGORIES[0]);
  const [uploading, setUploading] = useState(false);

  async function upload(file: File | null) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error("File must be under 10MB");
    setUploading(true);
    const safe = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
    const path = `${ownerId}/${crypto.randomUUID()}-${safe}`;
    const { error } = await supabase.storage.from("property-documents").upload(path, file);
    if (error) {
      setUploading(false);
      return toast.error(error.message);
    }
    const { error: dErr } = await supabase.from("property_documents").insert({
      owner_id: ownerId,
      property_id: propertyId,
      sale_id: saleId,
      category,
      title: file.name,
      storage_path: path,
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: ownerId,
    });
    setUploading(false);
    if (dErr) return toast.error(dErr.message);
    toast.success("Document uploaded for review");
    onChanged();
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
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="grid gap-2">
            <Label className="text-xs text-muted-foreground">Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label className="text-xs text-muted-foreground">
              <Upload className="mr-1 inline h-3 w-3" /> File (max 10MB)
            </Label>
            <Input
              type="file"
              disabled={uploading}
              onChange={(e) => upload(e.target.files?.[0] ?? null)}
            />
          </div>
        </CardContent>
      </Card>

      <SimpleTable
        head={["Document", "Category", "Status", "Note", "Open"]}
        rows={documents.map((d) => [
          d.title,
          d.category,
          <Badge key={d.id} variant="secondary" className="capitalize">
            {String(d.status).replace("_", " ")}
          </Badge>,
          d.review_notes ?? "—",
          <Button key={`${d.id}-b`} size="sm" variant="ghost" onClick={() => view(d.storage_path)}>
            View
          </Button>,
        ])}
      />
    </div>
  );
}
