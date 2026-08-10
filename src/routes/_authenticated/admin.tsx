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
  head: () => ({ meta: [{ title: "Admin Dashboard — Rent & Loan Manager" }] }),
  component: AdminDashboard,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

async function fetchStats() {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthStartIso = monthStart.toISOString().slice(0, 10);

  const [
    roomsTotal,
    roomsOccupied,
    roomsVacant,
    roomsMaint,
    tenantsTotal,
    activeLeases,
    rentCollected,
    rentPending,
    depositsSum,
    activeLoans,
    loanPending,
  ] = await Promise.all([
    supabase.from("rooms").select("*", { count: "exact", head: true }),
    supabase.from("rooms").select("*", { count: "exact", head: true }).eq("status", "occupied"),
    supabase.from("rooms").select("*", { count: "exact", head: true }).eq("status", "vacant"),
    supabase.from("rooms").select("*", { count: "exact", head: true }).eq("status", "maintenance"),
    supabase.from("user_roles").select("*", { count: "exact", head: true }).eq("role", "tenant"),
    supabase.from("leases").select("*", { count: "exact", head: true }).eq("status", "active"),
    supabase
      .from("rent_payments")
      .select("amount")
      .eq("status", "paid")
      .gte("paid_date", monthStartIso),
    supabase.from("rent_payments").select("amount").eq("status", "pending"),
    supabase.from("leases").select("security_deposit").eq("status", "active"),
    supabase.from("loans").select("*", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("loan_payments").select("amount").eq("status", "pending"),
  ]);

  const sum = (rows: { amount?: number | null; security_deposit?: number | null }[] | null, key: "amount" | "security_deposit") =>
    (rows ?? []).reduce((acc, r) => acc + Number(r[key] ?? 0), 0);

  return {
    roomsTotal: roomsTotal.count ?? 0,
    roomsOccupied: roomsOccupied.count ?? 0,
    roomsVacant: roomsVacant.count ?? 0,
    roomsMaint: roomsMaint.count ?? 0,
    tenantsTotal: tenantsTotal.count ?? 0,
    activeLeases: activeLeases.count ?? 0,
    rentCollected: sum(rentCollected.data, "amount"),
    rentPending: sum(rentPending.data, "amount"),
    depositsSum: sum(depositsSum.data, "security_deposit"),
    activeLoans: activeLoans.count ?? 0,
    loanPending: sum(loanPending.data, "amount"),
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
          <h1 className="text-3xl font-semibold tracking-tight">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live overview of rooms, tenants, rent and loans.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<DoorOpen className="h-4 w-4" />} label="Total Rooms" value={fmt(s?.roomsTotal, isLoading)} />
        <StatCard icon={<DoorClosed className="h-4 w-4" />} label="Occupied" value={fmt(s?.roomsOccupied, isLoading)} />
        <StatCard icon={<DoorOpen className="h-4 w-4" />} label="Vacant" value={fmt(s?.roomsVacant, isLoading)} />
        <StatCard icon={<Wrench className="h-4 w-4" />} label="Maintenance" value={fmt(s?.roomsMaint, isLoading)} />
        <StatCard icon={<Users className="h-4 w-4" />} label="Tenants" value={fmt(s?.tenantsTotal, isLoading)} />
        <StatCard icon={<ClipboardList className="h-4 w-4" />} label="Active Leases" value={fmt(s?.activeLeases, isLoading)} />
        <StatCard icon={<IndianRupee className="h-4 w-4" />} label="Rent Collected (This Month)" value={isLoading ? "…" : inr(s?.rentCollected ?? 0)} />
        <StatCard icon={<AlertCircle className="h-4 w-4" />} label="Pending Rent" value={isLoading ? "…" : inr(s?.rentPending ?? 0)} tone="warn" />
        <StatCard icon={<PiggyBank className="h-4 w-4" />} label="Active Deposits" value={isLoading ? "…" : inr(s?.depositsSum ?? 0)} />
        <StatCard icon={<Landmark className="h-4 w-4" />} label="Active Loans" value={fmt(s?.activeLoans, isLoading)} />
        <StatCard icon={<AlertCircle className="h-4 w-4" />} label="Pending Loan EMIs" value={isLoading ? "…" : inr(s?.loanPending ?? 0)} tone="warn" />
      </div>

      <PendingPropertyRequestsCard />
      <SmsOtpToggleCard />
      <LoanConfigCard />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-primary" />
            <CardTitle>Quick Actions</CardTitle>
          </div>
          <CardDescription>Manage your property from here.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/rooms">Manage Rooms</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/profile">My Profile</Link>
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
          <CardTitle>Signup SMS OTP</CardTitle>
        </div>
        <CardDescription>
          When enabled, new users must verify their mobile via a 6-digit OTP during signup.
          When disabled, the phone is saved to their profile without verification.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between">
        <Label htmlFor="sms-otp-toggle" className="text-sm">
          {isLoading ? "Loading…" : enabled ? "OTP verification is ON" : "OTP verification is OFF"}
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
          <CardTitle>Loan configuration</CardTitle>
        </div>
        <CardDescription>
          Eligibility rules and penalty settings applied across all loans.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label>Interest rate (% per year)</Label>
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
            Shown to tenants while applying and prefilled on new loans.
          </p>
        </div>
        <div className="grid gap-2">
          <Label>Interest method</Label>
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
              <SelectItem value="reducing">Reducing balance</SelectItem>
              <SelectItem value="flat">Flat rate</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">

          <Label>Max loan amount (₹)</Label>
          <Input
            type="number"
            min={0}
            value={cfg.max_amount}
            onChange={(e) => setCfg({ ...cfg, max_amount: Number(e.target.value) || 0 })}
          />
        </div>
        <div className="grid gap-2">
          <Label>Max tenure (months)</Label>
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
