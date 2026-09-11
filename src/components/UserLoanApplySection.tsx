import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  DEFAULT_LOAN_CONFIG,
  type LoanConfig,
  computeEmi,
  checkEligibility,
} from "@/lib/loan-utils";
import {
  Landmark,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Plus,
  Loader2,
  XCircle,
  IndianRupee,
} from "lucide-react";
import { toast } from "sonner";

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

export function UserLoanApplySection() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const uid = user?.id;

  const [openApply, setOpenApply] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [expandedLoanId, setExpandedLoanId] = useState<string | null>(null);

  // Form states
  const [requestedAmount, setRequestedAmount] = useState<number>(50000);
  const [requestedTenure, setRequestedTenure] = useState<number>(12);
  const [purpose, setPurpose] = useState<string>("Property Purchase Down Payment");

  // Payment dialog state
  const [payEmi, setPayEmi] = useState<any | null>(null);
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState("UPI");
  const [payRef, setPayRef] = useState("");
  const [paying, setPaying] = useState(false);

  // 1. Fetch Loan Config
  const { data: config = DEFAULT_LOAN_CONFIG } = useQuery({
    queryKey: ["app_settings", "loan_config"],
    queryFn: async (): Promise<LoanConfig> => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "loan_config")
        .maybeSingle();
      return { ...DEFAULT_LOAN_CONFIG, ...((data?.value as Partial<LoanConfig> | null) ?? {}) };
    },
  });

  // 2. Fetch User Profile (KYC status)
  const { data: profile } = useQuery({
    queryKey: ["user-profile-loan", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, kyc_status, blacklisted")
        .eq("id", uid!)
        .maybeSingle();
      return data;
    },
  });

  // 3. Fetch User Active Loans
  const { data: activeLoans = [] } = useQuery({
    queryKey: ["user-active-loans", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loans")
        .select("*")
        .eq("tenant_id", uid!)
        .eq("status", "active")
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // 4. Fetch User Overdue / Pending EMIs
  const { data: userEmis = [] } = useQuery({
    queryKey: ["user-loan-emis", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loan_payments")
        .select("*")
        .eq("tenant_id", uid!)
        .order("due_date", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  // 5. Fetch User Loan Applications
  const { data: applications = [] } = useQuery({
    queryKey: ["user-loan-applications", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loan_applications")
        .select("*")
        .eq("tenant_id", uid!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const overdueEmiCount = userEmis.filter((e) => e.status === "overdue").length;

  // Eligibility evaluation
  const eligibility = checkEligibility({
    requestedAmount,
    requestedTenure,
    kycStatus: profile?.kyc_status ?? "pending",
    activeLoansCount: activeLoans.length,
    overdueEmiCount,
    config,
  });

  // Live EMI calculation
  const calculatedEmi = computeEmi(
    requestedAmount,
    config.default_interest_rate,
    requestedTenure,
    config.default_interest_method,
  );
  const totalPayable = calculatedEmi * requestedTenure;
  const totalInterest = Math.max(0, totalPayable - requestedAmount);

  async function handleApplyLoan() {
    if (!uid) return;
    if (!purpose.trim()) {
      toast.error("Please specify the purpose of the loan.");
      return;
    }
    if (!eligibility.eligible) {
      toast.error("You are currently not eligible based on eligibility criteria.");
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from("loan_applications").insert({
      tenant_id: uid,
      amount: requestedAmount,
      tenure_months: requestedTenure,
      purpose: purpose.trim(),
      status: "pending",
      eligibility_check: eligibility.checks as any,
    });
    setSubmitting(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Loan application submitted successfully! Admin will review & approve.");
    setOpenApply(false);
    qc.invalidateQueries({ queryKey: ["user-loan-applications", uid] });
  }

  async function handlePayEmiSubmit() {
    if (!payEmi) return;
    setPaying(true);
    const { error } = await supabase
      .from("loan_payments")
      .update({
        status: "paid",
        paid_date: payDate,
        method: payMethod,
        reference: payRef.trim() || null,
      })
      .eq("id", payEmi.id);
    setPaying(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("EMI payment recorded successfully!");
    setPayEmi(null);
    setPayRef("");
    qc.invalidateQueries({ queryKey: ["user-loan-emis", uid] });
    qc.invalidateQueries({ queryKey: ["user-active-loans", uid] });
  }

  return (
    <div className="space-y-6">
      {/* Eligibility Header Card */}
      <Card className="border-primary/20 bg-gradient-to-r from-primary/5 via-background to-background">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-primary/10 p-3 text-primary">
                <Landmark className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-xl">प्रॉपर्टी और होम लोन (Home Loans &amp; Financing)</CardTitle>
                <CardDescription>
                  घर, प्लॉट और कमर्शियल गाला की आसान मासिक किश्तों (EMI) पर वित्तपोषण प्राप्त करें।
                </CardDescription>
              </div>
            </div>
            <Button
              onClick={() => setOpenApply(true)}
              className="gap-2 shadow-sm"
              disabled={!uid}
            >
              <Plus className="h-4 w-4" />
              लोन के लिए आवेदन करें
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-card p-3">
              <span className="text-xs text-muted-foreground">अधिकतम लोन पात्रता</span>
              <p className="mt-1 text-lg font-semibold text-foreground">{inr(config.max_amount)}</p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <span className="text-xs text-muted-foreground">ब्याज दर</span>
              <p className="mt-1 text-lg font-semibold text-foreground">
                {config.default_interest_rate}% प्रति वर्ष ({config.default_interest_method === "reducing" ? "घटती दर" : "फ्लैट दर"})
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <span className="text-xs text-muted-foreground">अधिकतम लोन अवधि</span>
              <p className="mt-1 text-lg font-semibold text-foreground">
                {config.max_tenure_months} महीने तक
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Applications & Active Loans Tabs */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Applications Status */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                मेरे लोन आवेदन (My Applications)
              </CardTitle>
              <Badge variant="outline">{applications.length} जमा किए गए</Badge>
            </div>
            <CardDescription>
              अपने जमा किए गए लोन आवेदनों की स्वीकृति स्थिति देखें।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {applications.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                अभी तक कोई लोन आवेदन जमा नहीं किया गया है। लोन के लिए "आवेदन करें" पर क्लिक करें।
              </p>
            ) : (
              applications.map((app) => (
                <div
                  key={app.id}
                  className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{inr(app.amount)}</span>
                      <span className="text-xs text-muted-foreground">({app.tenure_months} महीने)</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{app.purpose}</p>
                    <p className="text-[11px] text-muted-foreground/80 mt-1">
                      आवेदन तिथि: {new Date(app.created_at).toLocaleDateString("hi-IN")}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {app.status === "pending" && (
                      <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/20 dark:text-amber-400">
                        <Clock className="mr-1 h-3 w-3" />
                        स्वीकृति हेतु लंबित (Pending)
                      </Badge>
                    )}
                    {app.status === "approved" && (
                      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:text-emerald-400">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        स्वीकृत एवं सक्रिय (Approved)
                      </Badge>
                    )}
                    {app.status === "rejected" && (
                      <Badge className="bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-500/20 dark:text-red-400">
                        <XCircle className="mr-1 h-3 w-3" />
                        अस्वीकृत (Rejected)
                      </Badge>
                    )}
                    {app.admin_note && (
                      <span className="text-[11px] italic text-muted-foreground">
                        टिप्पणी: {app.admin_note}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Active Loans & Due EMIs */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-primary" />
                सक्रिय लोन और EMI किश्तें
              </CardTitle>
              <Badge variant="outline">{activeLoans.length} सक्रिय</Badge>
            </div>
            <CardDescription>
              अपनी लोन तालिका देखें और मासिक EMI का भुगतान करें।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeLoans.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                वर्तमान में कोई सक्रिय लोन नहीं है। स्वीकृत लोन यहाँ दिखाई देंगे।
              </p>
            ) : (
              activeLoans.map((loan) => {
                const loanEmis = userEmis.filter((e) => e.loan_id === loan.id);
                const nextEmi = loanEmis.find((e) => e.status !== "paid");
                const paidEmis = loanEmis.filter((e) => e.status === "paid" && e.paid_date);
                const lastPaidEmi = paidEmis.length > 0 ? paidEmis[paidEmis.length - 1] : null;

                return (
                  <div key={loan.id} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-sm">{inr(loan.principal)} लोन खाते</p>
                        <p className="text-xs text-muted-foreground">
                          EMI: {inr(loan.emi_amount)}/माह · {loan.tenure_months} महीने
                        </p>
                      </div>
                      <Badge variant="secondary" className="capitalize">
                        {loan.status === "active" ? "सक्रिय" : loan.status}
                      </Badge>
                    </div>

                    {lastPaidEmi && lastPaidEmi.paid_date ? (
                      <div className="rounded-md bg-emerald-50 dark:bg-emerald-500/10 p-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                        <span>अंतिम किश्त भुगतान तिथि:</span>
                        <strong className="font-semibold">
                          {new Date(lastPaidEmi.paid_date).toLocaleDateString("hi-IN")}{" "}
                          {lastPaidEmi.method ? `द्वारा ${lastPaidEmi.method.toUpperCase()}` : ""}
                        </strong>
                      </div>
                    ) : (
                      <div className="rounded-md bg-secondary/50 p-2 text-xs text-muted-foreground">
                        अंतिम किश्त: अभी तक कोई किश्त भुगतान दर्ज नहीं हुआ
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/60">
                      <span>प्रगति: {paidEmis.length} / {loan.tenure_months} किश्तें जमा</span>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setExpandedLoanId(expandedLoanId === loan.id ? null : loan.id)}
                        >
                          {expandedLoanId === loan.id ? "EMI किश्तें छुपाएं" : `EMI किश्त तालिका देखें (${loanEmis.length})`}
                        </Button>
                        {nextEmi && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setPayEmi(nextEmi);
                              setPayDate(new Date().toISOString().slice(0, 10));
                            }}
                          >
                            अगली किश्त जमा करें ({inr(nextEmi.amount)})
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Full EMI Schedule Table */}
                    {expandedLoanId === loan.id && (
                      <div className="mt-3 overflow-x-auto rounded-md border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-secondary/40">
                              <TableHead>#</TableHead>
                              <TableHead>नियत तिथि (Due Date)</TableHead>
                              <TableHead>कुल EMI</TableHead>
                              <TableHead>मूलधन (Principal)</TableHead>
                              <TableHead>ब्याज (Interest)</TableHead>
                              <TableHead>पेनाल्टी</TableHead>
                              <TableHead>स्थिति</TableHead>
                              <TableHead>भुगतान तिथि</TableHead>
                              <TableHead>भुगतान विवरण</TableHead>
                              <TableHead className="text-right">कार्रवाई</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {loanEmis.length === 0 ? (
                              <TableRow>
                                <TableCell colSpan={10} className="py-4 text-center text-xs text-muted-foreground">
                                  No EMI installments found.
                                </TableCell>
                              </TableRow>
                            ) : (
                              loanEmis.map((e) => {
                                const isPaid = e.status === "paid";
                                const overdue = !isPaid && new Date(e.due_date) < new Date(new Date().toDateString());
                                return (
                                  <TableRow key={e.id}>
                                    <TableCell className="font-medium">{e.installment_no}</TableCell>
                                    <TableCell className="whitespace-nowrap">
                                      {new Date(e.due_date).toLocaleDateString("en-IN")}
                                    </TableCell>
                                    <TableCell className="font-semibold text-foreground">{inr(Number(e.amount))}</TableCell>
                                    <TableCell className="text-muted-foreground">{inr(Number(e.principal_component ?? 0))}</TableCell>
                                    <TableCell className="text-muted-foreground">{inr(Number(e.interest_component ?? 0))}</TableCell>
                                    <TableCell className={Number(e.penalty_amount ?? 0) > 0 ? "text-red-600 font-medium" : "text-muted-foreground"}>
                                      {inr(Number(e.penalty_amount ?? 0))}
                                    </TableCell>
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
                                    <TableCell className="text-right">
                                      {!isPaid && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-7 text-xs"
                                          onClick={() => {
                                            setPayEmi(e);
                                            setPayDate(new Date().toISOString().slice(0, 10));
                                          }}
                                        >
                                          Pay EMI
                                        </Button>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                );
                              })
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Apply Loan Dialog */}
      <Dialog open={openApply} onOpenChange={setOpenApply}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Landmark className="h-5 w-5 text-primary" />
              होम लोन आवेदन फ़ॉर्म (Apply for Property Loan)
            </DialogTitle>
            <DialogDescription>
              एडमिन समीक्षा और स्वीकृति के लिए अपना लोन आवेदन सबमिट करें।
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="amount">वांछित लोन राशि (₹)</Label>
              <Input
                id="amount"
                type="number"
                min={5000}
                max={config.max_amount}
                step={5000}
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(Number(e.target.value) || 0)}
              />
              <p className="text-[11px] text-muted-foreground">
                अधिकतम लोन सीमा: {inr(config.max_amount)}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tenure">लोन अवधि (महीने)</Label>
              <Input
                id="tenure"
                type="number"
                min={3}
                max={config.max_tenure_months}
                value={requestedTenure}
                onChange={(e) => setRequestedTenure(Number(e.target.value) || 1)}
              />
              <p className="text-[11px] text-muted-foreground">
                अधिकतम लोन अवधि: {config.max_tenure_months} महीने
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="purpose">लोन लेने का उद्देश्य (Purpose)</Label>
              <Textarea
                id="purpose"
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="उदा. घर खरीद, गाला बुकिंग एडवांस, जमीन किश्त"
              />
            </div>

            {/* Live EMI Preview Box */}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2 text-xs">
              <div className="flex justify-between font-medium text-sm text-foreground">
                <span>अनुमानित मासिक EMI:</span>
                <span className="text-primary font-bold">{inr(calculatedEmi)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>कुल मूलधन (Principal):</span>
                <span>{inr(requestedAmount)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>कुल अनुमानित ब्याज ({config.default_interest_rate}% p.a.):</span>
                <span>{inr(totalInterest)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground border-t border-primary/10 pt-1">
                <span>कुल देय राशि (Total Payable):</span>
                <span className="font-semibold text-foreground">{inr(totalPayable)}</span>
              </div>
            </div>

            {/* Eligibility Checklist */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">पात्रता जांच (Eligibility Check):</Label>
              <div className="space-y-1 rounded-md border border-border bg-secondary/30 p-2.5 text-xs">
                {eligibility.checks.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="text-muted-foreground">{c.rule}</span>
                    <span className="flex items-center gap-1 font-medium">
                      {c.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-red-500" />
                      )}
                      <span className={c.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}>
                        {c.detail}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenApply(false)}>
              रद्द करें (Cancel)
            </Button>
            <Button
              onClick={handleApplyLoan}
              disabled={submitting || !eligibility.eligible}
              className="gap-2"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              आवेदन सबमिट करें (Submit)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pay EMI Dialog */}
      <Dialog open={!!payEmi} onOpenChange={() => setPayEmi(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>EMI किश्त का भुगतान करें</DialogTitle>
            <DialogDescription>
              किश्त सं. #{payEmi?.installment_no} का भुगतान दर्ज करें (नियत तिथि: {payEmi?.due_date})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="rounded-lg border border-border p-3 text-center">
              <span className="text-xs text-muted-foreground">EMI किश्त राशि</span>
              <p className="text-2xl font-bold text-primary">{inr(payEmi?.amount ?? 0)}</p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="pay-date">भुगतान तिथि (Payment Date)</Label>
              <Input
                id="pay-date"
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pay-method">भुगतान का माध्यम (Method)</Label>
              <Input
                id="pay-method"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                placeholder="UPI, गूगल पे, बैंक ट्रांसफर, कैश"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pay-ref">ट्रांजैक्शन / UTR नंबर (Reference)</Label>
              <Input
                id="pay-ref"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="उदा. UTR123456789"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPayEmi(null)}>
              रद्द करें
            </Button>
            <Button onClick={handlePayEmiSubmit} disabled={paying}>
              {paying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              भुगतान दर्ज करें (Submit)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
