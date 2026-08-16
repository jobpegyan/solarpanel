import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, LogIn, UserPlus, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { sendPhoneOtp, verifyPhoneOtp } from "@/lib/phone-otp.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Rent & Loan Manager" },
      { name: "description", content: "Sign in with your email and password." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

const emailSchema = z.string().trim().email("Enter a valid email").max(255);
const passwordSchema = z.string().min(6, "Password must be at least 6 characters").max(72);
const nameSchema = z.string().trim().min(2, "Enter your full name").max(100);
const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+0-9\s-]{10,20}$/, "Enter a valid mobile number");

function AuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  // OTP dialog state
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpPhone, setOtpPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function goHomeByRole() {
    const uid = (await supabase.auth.getUser()).data.user?.id;
    let dest: "/admin" | "/dashboard" | "/buyer" = "/dashboard";
    if (uid) {
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", uid);
      if (roles?.some((r) => r.role === "admin")) dest = "/admin";
      else if (roles?.some((r) => r.role === "buyer")) dest = "/buyer";
    }
    navigate({ to: dest, replace: true });
  }

  async function signIn() {
    const e1 = emailSchema.safeParse(email);
    const p1 = passwordSchema.safeParse(password);
    if (!e1.success) return toast.error(e1.error.issues[0].message);
    if (!p1.success) return toast.error(p1.error.issues[0].message);

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: e1.data,
      password: p1.data,
    });
    setLoading(false);
    if (error) {
      if (error.message === "Failed to fetch" || error.message.includes("fetch")) {
        return toast.error("Database connection failed (Supabase project unreachable). Check internet connection or update Supabase URL in .env.");
      }
      return toast.error(error.message);
    }
    toast.success("Signed in");
    await goHomeByRole();
  }

  async function signUp() {
    const e1 = emailSchema.safeParse(email);
    const p1 = passwordSchema.safeParse(password);
    const n1 = nameSchema.safeParse(fullName);
    const ph = phoneSchema.safeParse(phone);
    if (!n1.success) return toast.error(n1.error.issues[0].message);
    if (!e1.success) return toast.error(e1.error.issues[0].message);
    if (!p1.success) return toast.error(p1.error.issues[0].message);
    if (!ph.success) return toast.error(ph.error.issues[0].message);

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: e1.data,
      password: p1.data,
      options: {
        data: { full_name: n1.data },
        emailRedirectTo: `${window.location.origin}/`,
      },
    });
    setLoading(false);
    if (error) return toast.error(error.message);

    // Check if SMS OTP on signup is enabled by admin
    const { data: setting } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "sms_signup_otp_enabled")
      .maybeSingle();
    const otpEnabled = setting?.value !== false;

    if (!data.session) {
      toast.success("Account created — please sign in" + (otpEnabled ? " to verify your mobile" : ""));
      setTab("signin");
      return;
    }

    if (!otpEnabled) {
      // Save phone directly without OTP
      await supabase.from("profiles").update({ phone: ph.data }).eq("id", data.session.user.id);
      toast.success("Account created");
      await goHomeByRole();
      return;
    }

    toast.success("Account created. Verifying your mobile…");
    setOtpPhone(ph.data);
    setOtpCode("");
    setOtpOpen(true);
    setOtpSending(true);
    const res = await sendPhoneOtp({ data: { phone: ph.data } });
    setOtpSending(false);
    if (!res.ok) {
      toast.error(res.error);
    } else {
      toast.success("OTP sent to your mobile");
    }
  }

  async function resendOtp() {
    if (!otpPhone) return;
    setOtpSending(true);
    const res = await sendPhoneOtp({ data: { phone: otpPhone } });
    setOtpSending(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("OTP resent");
  }

  async function verifyOtp() {
    if (!/^\d{6}$/.test(otpCode)) return toast.error("Enter the 6-digit OTP");
    setOtpVerifying(true);
    const res = await verifyPhoneOtp({ data: { phone: otpPhone, code: otpCode } });
    setOtpVerifying(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Mobile verified");
    setOtpOpen(false);
    await goHomeByRole();
  }

  async function skipOtp() {
    setOtpOpen(false);
    toast.info("You can verify your mobile later from your profile");
    await goHomeByRole();
  }

  return (
    <div
      className="flex min-h-screen items-center justify-center p-4"
      style={{ background: "var(--gradient-subtle)" }}
    >
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        <Card className="border-border/50" style={{ boxShadow: "var(--shadow-elegant)" }}>
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Welcome</CardTitle>
            <CardDescription>Sign in or create your account</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={tab} onValueChange={(v) => setTab(v as "signin" | "signup")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Sign up</TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="mt-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email-signin">Email</Label>
                  <Input
                    id="email-signin"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password-signin">Password</Label>
                  <Input
                    id="password-signin"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && signIn()}
                  />
                </div>
                <Button className="w-full" onClick={signIn} disabled={loading}>
                  {loading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="mr-2 h-4 w-4" />
                  )}
                  Sign in
                </Button>
              </TabsContent>

              <TabsContent value="signup" className="mt-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name-signup">Full name</Label>
                  <Input
                    id="name-signup"
                    type="text"
                    placeholder="John Doe"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email-signup">Email</Label>
                  <Input
                    id="email-signup"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone-signup">Mobile number</Label>
                  <Input
                    id="phone-signup"
                    type="tel"
                    placeholder="10-digit mobile e.g. 98XXXXXXXX"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    We'll send a 6-digit OTP to verify this number.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password-signup">Password</Label>
                  <Input
                    id="password-signup"
                    type="password"
                    placeholder="At least 6 characters"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && signUp()}
                  />
                </div>
                <Button className="w-full" onClick={signUp} disabled={loading}>
                  {loading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="mr-2 h-4 w-4" />
                  )}
                  Create account
                </Button>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          <Link to="/" className="hover:text-foreground">
            ← Back to home
          </Link>
        </p>
      </div>

      <Dialog open={otpOpen} onOpenChange={setOtpOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" /> Verify your mobile
            </DialogTitle>
            <DialogDescription>
              Enter the 6-digit OTP sent to {otpPhone || "your mobile"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && verifyOtp()}
            />
            <button
              type="button"
              onClick={resendOtp}
              disabled={otpSending}
              className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {otpSending ? "Sending…" : "Resend OTP"}
            </button>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="ghost" onClick={skipOtp}>
              Skip for now
            </Button>
            <Button onClick={verifyOtp} disabled={otpVerifying || otpCode.length !== 6}>
              {otpVerifying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Verify
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
