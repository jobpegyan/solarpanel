import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setAppSetting } from "@/lib/app-settings.functions";
import { DEFAULT_LOAN_CONFIG, type LoanConfig } from "@/lib/loan-utils";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import {
  DoorOpen,
  DoorClosed,
  Users,
  IndianRupee,
  AlertCircle,
  PiggyBank,
  Landmark,
  ClipboardList,
  Wrench,
  RefreshCw,
  MessageSquare,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin")({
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
  head: () => ({ meta: [{ title: "Admin Dashboard — Property Sales & Loan Manager" }] }),
  component: AdminDashboard,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

async function fetchStats() {
  const [
    propertiesTotal,
    galasTotal,
    activeLoans,
    loanPending,
    loansData,
    pendingBookings,
  ] = await Promise.all([
    supabase.from("properties").select("*", { count: "exact", head: true }),
    supabase.from("galas").select("*", { count: "exact", head: true }),
    supabase.from("loans").select("*", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("loan_payments").select("amount").eq("status", "pending"),
    supabase.from("loans").select("principal"),
    supabase.from("property_bookings").select("*", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  const sumAmount = (rows: { amount?: number | null }[] | null) =>
    (rows ?? []).reduce((acc, r) => acc + Number(r.amount ?? 0), 0);
  const sumPrincipal = (rows: { principal?: number | null }[] | null) =>
    (rows ?? []).reduce((acc, r) => acc + Number(r.principal ?? 0), 0);

  return {
    propertiesTotal: propertiesTotal.count ?? 0,
    galasTotal: galasTotal.count ?? 0,
    activeLoans: activeLoans.count ?? 0,
    loanPending: sumAmount(loanPending.data),
    loanDisbursed: sumPrincipal(loansData.data),
    pendingBookings: pendingBookings.count ?? 0,
  };
}

function AdminDashboard() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: fetchStats,
    refetchOnWindowFocus: true,
  });

  const s = data;

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">एडमिन डैशबोर्ड</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            प्रॉपर्टी बिक्री, कमर्शियल गाला, बुकिंग और होम लोन का लाइव ओवरव्यू।
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          रिफ्रेश करें
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard icon={<DoorOpen className="h-4 w-4" />} label="बिक्री हेतु उपलब्ध प्रॉपर्टीज़" value={fmt(s?.propertiesTotal, isLoading)} />
        <StatCard icon={<DoorOpen className="h-4 w-4" />} label="कमर्शियल गाला (Galas)" value={fmt(s?.galasTotal, isLoading)} />
        <StatCard icon={<ClipboardList className="h-4 w-4" />} label="लंबित प्रॉपर्टी बुकिंग" value={fmt(s?.pendingBookings, isLoading)} tone={s?.pendingBookings ? "warn" : undefined} />
        <StatCard icon={<Landmark className="h-4 w-4" />} label="सक्रिय लोन खाते (Active Loans)" value={fmt(s?.activeLoans, isLoading)} />
        <StatCard icon={<IndianRupee className="h-4 w-4" />} label="कुल वितरित लोन राशि" value={isLoading ? "…" : inr(s?.loanDisbursed ?? 0)} />
        <StatCard icon={<AlertCircle className="h-4 w-4" />} label="बकाया लोन EMI किश्तें" value={isLoading ? "…" : inr(s?.loanPending ?? 0)} tone="warn" />
      </div>

      <PendingPropertyRequestsCard />
      <PendingLoanApplicationsCard />
      <SmsOtpToggleCard />
      <LoanConfigCard />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" />
            <CardTitle>क्विक एक्शन (Quick Actions)</CardTitle>
          </div>
          <CardDescription>प्रॉपर्टी लिस्टिंग, गाला, लोन और वेबसाइट प्रबंधित करें।</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/properties">प्रॉपर्टीज़ प्रबंधित करें</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/galas">गाला प्रबंधित करें</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/loans">होम लोन प्रबंधित करें</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/site-editor">वेबसाइट एडिटर</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function PendingPropertyRequestsCard() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "pending_property_bookings"],
    queryFn: async () => {
      const { data } = await supabase
        .from("property_bookings")
        .select("id, booking_amount, booking_date, properties(name, code), profiles(full_name, email)")
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(5);
      return data ?? [];
    },
    refetchOnWindowFocus: true,
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" />
            <CardTitle>Property requests</CardTitle>
            {!isLoading && (data?.length ?? 0) > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                {data?.length} pending
              </span>
            )}
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/properties">Review all</Link>
          </Button>
        </div>
        <CardDescription>
          Applications submitted by tenants and buyers awaiting your approval.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (data?.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">No pending property requests.</p>
        ) : (
          (data ?? []).map((b: any) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {b.profiles?.full_name ?? b.profiles?.email ?? "—"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {b.properties?.name} {b.properties?.code ? `· ${b.properties.code}` : ""} ·{" "}
                  {b.booking_date}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">{inr(Number(b.booking_amount ?? 0))}</span>
                <Button asChild size="sm">
                  <Link to="/properties">Review</Link>
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function PendingLoanApplicationsCard() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "pending_loan_applications"],
    queryFn: async () => {
      const { data: apps, error } = await supabase
        .from("loan_applications")
        .select("id, amount, tenure_months, purpose, created_at, tenant_id")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const ids = Array.from(new Set((apps ?? []).map((a) => a.tenant_id)));
      const profMap = new Map<string, string>();
      if (ids.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", ids);
        (profs ?? []).forEach((p) =>
          profMap.set(p.id, p.full_name || p.email || "Unknown"),
        );
      }
      return (apps ?? []).map((a) => ({
        ...a,
        applicant: profMap.get(a.tenant_id) ?? "Unknown",
      }));
    },
    refetchOnWindowFocus: true,
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-primary" />
            <CardTitle>Pending Loan Applications</CardTitle>
            {!isLoading && (data?.length ?? 0) > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                {data?.length} pending
              </span>
            )}
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/loans">Review & Approve</Link>
          </Button>
        </div>
        <CardDescription>
          Loan requests submitted by property buyers awaiting your eligibility approval.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (data?.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">No pending loan applications.</p>
        ) : (
          (data ?? []).map((a: any) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">{a.applicant}</p>
                <p className="text-xs text-muted-foreground">
                  Requested {inr(Number(a.amount))} · {a.tenure_months} mo · {a.purpose}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  {new Date(a.created_at).toLocaleDateString()}
                </span>
                <Button asChild size="sm">
                  <Link to="/loans">Approve / Reject</Link>
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function SmsOtpToggleCard() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["app_settings", "sms_signup_otp_enabled"],
    queryFn: async () => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "sms_signup_otp_enabled")
        .maybeSingle();
      return data?.value !== false;
    },
  });
  const [saving, setSaving] = useState(false);
  const enabled = !!data;

  async function toggle(next: boolean) {
    setSaving(true);
    const res = await setAppSetting({ data: { key: "sms_signup_otp_enabled", value: next } });
    setSaving(false);
    if (!res.ok) return toast.error(res.error ?? "Failed to update");
    toast.success(next ? "SMS OTP on signup enabled" : "SMS OTP on signup disabled");
    qc.invalidateQueries({ queryKey: ["app_settings", "sms_signup_otp_enabled"] });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" />
          <CardTitle>साइनअप मोबाइल OTP सत्यापन</CardTitle>
        </div>
        <CardDescription>
          चालू होने पर, नए ग्राहकों को खाता बनाते समय 6-अंकों का मोबाइल OTP सत्यापित करना अनिवार्य होगा।
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between">
        <Label htmlFor="sms-otp-toggle" className="text-sm">
          {isLoading ? "लोड हो रहा है…" : enabled ? "OTP सत्यापन चालू (ON) है" : "OTP सत्यापन बंद (OFF) है"}
        </Label>
        <Switch
          id="sms-otp-toggle"
          checked={enabled}
          disabled={isLoading || saving}
          onCheckedChange={toggle}
        />
      </CardContent>
    </Card>
  );
}

function LoanConfigCard() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["app_settings", "loan_config"],
    queryFn: async () => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "loan_config")
        .maybeSingle();
      return { ...DEFAULT_LOAN_CONFIG, ...((data?.value as Partial<LoanConfig> | null) ?? {}) };
    },
  });
  const [cfg, setCfg] = useState<LoanConfig>(DEFAULT_LOAN_CONFIG);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setCfg(data);
  }, [data]);

  async function save() {
    setSaving(true);
    const res = await setAppSetting({
      data: { key: "loan_config", value: cfg as unknown as Record<string, unknown> },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error ?? "Failed to save");
    toast.success("Loan config saved");
    qc.invalidateQueries({ queryKey: ["app_settings", "loan_config"] });
    qc.invalidateQueries({ queryKey: ["loan-config"] });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Landmark className="h-5 w-5 text-primary" />
          <CardTitle>होम लोन नियम एवं पात्रता सेटिंग्स</CardTitle>
        </div>
        <CardDescription>
          सभी लोन आवेदनों पर लागू होने वाले ब्याज दर, अधिकतम सीमा और पेनल्टी नियम।
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label>डिफ़ॉल्ट ब्याज दर (% प्रति वर्ष)</Label>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={cfg.default_interest_rate}
            onChange={(e) =>
              setCfg({ ...cfg, default_interest_rate: Number(e.target.value) || 0 })
            }
          />
          <p className="text-xs text-muted-foreground">
            ग्राहकों को लोन आवेदन करते समय दिखाई देने वाली प्राथमिक ब्याज दर।
          </p>
        </div>
        <div className="grid gap-2">
          <Label>ब्याज गणना विधि (Interest Method)</Label>
          <Select
            value={cfg.default_interest_method}
            onValueChange={(v) =>
              setCfg({ ...cfg, default_interest_method: v as LoanConfig["default_interest_method"] })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="reducing">घटती शेष राशि (Reducing balance)</SelectItem>
              <SelectItem value="flat">समान फ्लैट दर (Flat rate)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">

          <Label>अधिकतम लोन पात्रता राशि (₹)</Label>
          <Input
            type="number"
            min={0}
            value={cfg.max_amount}
            onChange={(e) => setCfg({ ...cfg, max_amount: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="grid gap-2">
          <Label>अधिकतम लोन अवधि (माह)</Label>
          <Input
            type="number"
            min={1}
            value={cfg.max_tenure_months}
            onChange={(e) =>
              setCfg({ ...cfg, max_tenure_months: Number(e.target.value) || 1 })
            }
          />
        </div>
        <div className="grid gap-2">
          <Label>Minimum KYC</Label>
          <Select
            value={cfg.min_kyc}
            onValueChange={(v) => setCfg({ ...cfg, min_kyc: v as LoanConfig["min_kyc"] })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Any</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
          <Label htmlFor="allow-multi">Allow multiple active loans</Label>
          <Switch
            id="allow-multi"
            checked={cfg.allow_multiple_active}
            onCheckedChange={(v) => setCfg({ ...cfg, allow_multiple_active: v })}
          />
        </div>
        <div className="grid gap-2">
          <Label>Penalty % per day (of EMI)</Label>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={cfg.penalty_pct_per_day}
            onChange={(e) =>
              setCfg({ ...cfg, penalty_pct_per_day: Number(e.target.value) || 0 })
            }
          />
        </div>
        <div className="grid gap-2">
          <Label>Grace days</Label>
          <Input
            type="number"
            min={0}
            value={cfg.penalty_grace_days}
            onChange={(e) =>
              setCfg({ ...cfg, penalty_grace_days: Number(e.target.value) || 0 })
            }
          />
        </div>
        <div className="grid gap-2">
          <Label>Flat penalty (₹)</Label>
          <Input
            type="number"
            min={0}
            value={cfg.penalty_flat}
            onChange={(e) =>
              setCfg({ ...cfg, penalty_flat: Number(e.target.value) || 0 })
            }
          />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <Button onClick={save} disabled={saving || isLoading}>
            {saving ? "Saving…" : "Save config"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function fmt(n: number | undefined, loading: boolean) {
  if (loading) return "…";
  return String(n ?? 0);
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "warn";
}) {
  return (
    <Card style={{ boxShadow: "var(--shadow-card)" }}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <span
            className={`rounded-md p-1.5 ${
              tone === "warn"
                ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                : "bg-secondary text-secondary-foreground"
            }`}
          >
            {icon}
          </span>
        </div>
        <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  );
}
