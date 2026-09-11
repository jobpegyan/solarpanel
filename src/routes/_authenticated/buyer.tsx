import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { round2 } from "@/lib/loan-utils";
import { UserLoanApplySection } from "@/components/UserLoanApplySection";

export const Route = createFileRoute("/_authenticated/buyer")({
  component: BuyerPortal,
  head: () => ({
    meta: [
      { title: "My Gala Portal | Rent & Loan Manager" },
      {
        name: "description",
        content:
          "Track your gala purchase: booking deposits, payment ledger, owner-financed EMI schedule and sale documents.",
      },
      { property: "og:title", content: "My Gala Portal" },
      {
        property: "og:description",
        content: "Your gala purchase, deposits, EMIs and documents in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const inr = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function BuyerPortal() {
  const { user, role } = useAuth();
  const uid = user?.id;

  const { data: profile } = useQuery({
    queryKey: ["buyer-profile", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email, phone")
        .eq("id", uid!)
        .maybeSingle();
      return data;
    },
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["buyer-sales", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_sales")
        .select("*, galas(gala_number, floor, area_sqft)")
        .eq("buyer_id", uid!)
        .order("sale_date", { ascending: false });
      if (error) throw error;
      return data as unknown as {
        id: string;
        sale_price: number;
        booking_amount: number;
        sale_date: string;
        status: string;
        galas: { gala_number: string; floor: string | null; area_sqft: number } | null;
      }[];
    },
  });

  const { data: ledger = [] } = useQuery({
    queryKey: ["buyer-ledger", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_deposit_transactions")
        .select("*")
        .eq("buyer_id", uid!)
        .order("transaction_date", { ascending: true });
      if (error) throw error;
      return data as {
        id: string;
        sale_id: string;
        transaction_type: string;
        amount: number;
        transaction_date: string;
        reason: string | null;
        refund_status: string | null;
      }[];
    },
  });

  const { data: loans = [] } = useQuery({
    queryKey: ["buyer-loans", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_loans")
        .select("*")
        .eq("buyer_id", uid!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as {
        id: string;
        principal: number;
        emi_amount: number;
        interest_rate: number;
        interest_method: string;
        tenure_months: number;
        status: string;
        outstanding_principal: number | null;
      }[];
    },
  });

  const { data: emis = [] } = useQuery({
    queryKey: ["buyer-emis", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gala_loan_payments")
        .select("*")
        .eq("buyer_id", uid!)
        .order("due_date", { ascending: true });
      if (error) throw error;
      return data as {
        id: string;
        loan_id: string;
        amount: number;
        due_date: string;
        status: string;
        installment_no: number | null;
        principal_component?: number | null;
        interest_component?: number | null;
        paid_date?: string | null;
        method?: string | null;
        reference?: string | null;
      }[];
    },
  });

  const { data: docs = [] } = useQuery({
    queryKey: ["buyer-docs", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, title, category, storage_path, created_at")
        .eq("tenant_id", uid!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function openDoc(path: string) {
    const { data, error } = await supabase.storage
      .from("tenant-documents")
      .createSignedUrl(path, 60);
    if (error) return toast.error(error.message);
    window.open(data.signedUrl, "_blank");
  }

  const totalPrice = sales.reduce((s, r) => s + Number(r.sale_price), 0);
  const paid = ledger
    .filter((l) => l.transaction_type === "deposit")
    .reduce((s, r) => s + Number(r.amount), 0);
  const outstandingLoan = loans
    .filter((l) => l.status === "active")
    .reduce((s, l) => s + Number(l.outstanding_principal ?? l.principal), 0);
  const nextEmi = emis.find((e) => e.status !== "paid");

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            नमस्ते {profile?.full_name?.split(" ")[0] || "ग्राहक"} 👋
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            आपकी प्रॉपर्टी खरीदारी, जमा राशि, और होम लोन का पूर्ण विवरण।
          </p>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["खरीदे गए गाला/प्रॉपर्टी", String(sales.length)],
            ["कुल कुल मूल्य", inr(totalPrice)],
            ["कुल जमा राशि", inr(paid)],
            ["बकाया लोन राशि", inr(outstandingLoan)],
          ].map(([l, v]) => (
            <Card key={l}>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{l}</p>
                <p className="mt-1 text-xl font-semibold">{v}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {nextEmi && (
          <Card className="mt-6 border-primary/40">
            <CardContent className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">अगली EMI किश्त नियत तिथि</p>
                <p className="text-xs text-muted-foreground">
                  किश्त सं. #{nextEmi.installment_no} · नियत तिथि: {nextEmi.due_date}
                </p>
              </div>
              <p className="text-xl font-semibold">{inr(Number(nextEmi.amount))}</p>
            </CardContent>
          </Card>
        )}

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">मेरी प्रॉपर्टीज एवं कमर्शियल गाला</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {sales.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                अभी तक कोई गाला या प्रॉपर्टी बुकिंग दर्ज नहीं हुई है।
              </p>
            )}
            {sales.map((s) => {
              const salePaid = ledger
                .filter((l) => l.sale_id === s.id && l.transaction_type === "deposit")
                .reduce((a, b) => a + Number(b.amount), 0);
              const pct = s.sale_price ? Math.min(100, (salePaid / Number(s.sale_price)) * 100) : 0;
              return (
                <div key={s.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">गाला सं. {s.galas?.gala_number ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.galas?.floor ? `मंजिल ${s.galas.floor} · ` : ""}
                        {s.galas?.area_sqft || 0} वर्ग फ़ीट · बुकिंग तिथि: {s.sale_date}
                      </p>
                    </div>
                    <Badge variant="secondary">{s.status === "active" ? "सक्रिय" : s.status}</Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress value={pct} className="h-2" />
                    <span className="whitespace-nowrap text-xs text-muted-foreground">
                      {inr(salePaid)} / {inr(Number(s.sale_price))}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    शेष राशि: {inr(round2(Number(s.sale_price) - salePaid))}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div className="mt-6">
          <UserLoanApplySection />
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">भुगतान एवं डिपॉजिट खाता (Payment Ledger)</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>तिथि</TableHead>
                    <TableHead>प्रकार</TableHead>
                    <TableHead>राशि</TableHead>
                    <TableHead>विवरण / कारण</TableHead>
                    <TableHead>रिफंड स्थिति</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledger.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        अभी कोई प्रविष्टि नहीं है।
                      </TableCell>
                    </TableRow>
                  )}
                  {ledger.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.transaction_date}</TableCell>
                      <TableCell>
                        <Badge variant={l.transaction_type === "deposit" ? "default" : "secondary"}>
                          {l.transaction_type === "deposit" ? "डिपॉजिट" : l.transaction_type}
                        </Badge>
                      </TableCell>
                      <TableCell>{inr(Number(l.amount))}</TableCell>
                      <TableCell>{l.reason || "—"}</TableCell>
                      <TableCell>{l.refund_status || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Owner financing (EMI)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loans.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No loan taken from the owner yet.
              </p>
            )}
            {loans.map((loan) => {
              const rows = emis.filter((e) => e.loan_id === loan.id);
              const paidCount = rows.filter((r) => r.status === "paid").length;
              return (
                <div key={loan.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {inr(Number(loan.principal))} @ {loan.interest_rate}% ·{" "}
                        {loan.tenure_months} months ({loan.interest_method})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        EMI {inr(Number(loan.emi_amount))} · outstanding{" "}
                        {inr(Number(loan.outstanding_principal ?? loan.principal))}
                      </p>
                    </div>
                    <Badge variant={loan.status === "active" ? "default" : "secondary"}>
                      {loan.status}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress
                      value={rows.length ? (paidCount / rows.length) * 100 : 0}
                      className="h-2"
                    />
                    <span className="whitespace-nowrap text-xs text-muted-foreground">
                      {paidCount}/{rows.length} EMIs paid
                    </span>
                  </div>
                  <div className="mt-4 overflow-x-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-secondary/30">
                          <TableHead>#</TableHead>
                          <TableHead>Due Date</TableHead>
                          <TableHead>Total EMI</TableHead>
                          <TableHead>Principal</TableHead>
                          <TableHead>Interest</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Paid Date</TableHead>
                          <TableHead>Method &amp; Ref</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rows.map((e) => {
                          const isPaid = e.status === "paid";
                          const overdue =
                            !isPaid &&
                            new Date(e.due_date) < new Date(new Date().toDateString());
                          return (
                            <TableRow key={e.id}>
                              <TableCell className="font-medium">{e.installment_no}</TableCell>
                              <TableCell className="whitespace-nowrap">
                                {new Date(e.due_date).toLocaleDateString("en-IN")}
                              </TableCell>
                              <TableCell className="font-semibold">{inr(Number(e.amount))}</TableCell>
                              <TableCell className="text-muted-foreground">{inr(Number(e.principal_component ?? 0))}</TableCell>
                              <TableCell className="text-muted-foreground">{inr(Number(e.interest_component ?? 0))}</TableCell>
                              <TableCell>
                                {isPaid ? (
                                  <Badge className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">Paid</Badge>
                                ) : overdue ? (
                                  <Badge className="border-0 bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400">Overdue</Badge>
                                ) : (
                                  <Badge className="border-0 bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">Pending</Badge>
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-xs">
                                {e.paid_date ? (
                                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                    {new Date(e.paid_date).toLocaleDateString("en-IN")}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {e.method ? (
                                  <span>
                                    <span className="uppercase font-medium text-foreground">{e.method}</span>
                                    {e.reference ? ` (${e.reference})` : ""}
                                  </span>
                                ) : (
                                  "—"
                                )}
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

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">My documents</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {docs.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No documents shared yet.
              </p>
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
                    <p className="text-xs text-muted-foreground">{d.category}</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => openDoc(d.storage_path)}>
                  View
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
