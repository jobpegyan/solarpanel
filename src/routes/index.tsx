import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import {
  LandingContentProvider,
  useLandingContent,
  useSiteImage,
} from "@/hooks/useLandingContent";
import { useEffect, useMemo, useState } from "react";
import {
  Menu,
  X,
  Building2,
  ShieldCheck,
  Cloud,
  Lock,
  Zap,
  Smartphone,
  Users,
  DoorOpen,
  IndianRupee,
  Bell,
  Landmark,
  FileText,
  Calculator,
  Percent,
  BarChart3,
  PieChart,
  KeyRound,
  Clock,
  FileCheck2,
  Sparkles,
  ArrowRight,
  ChevronDown,
  Sun,
  Moon,
  Mail,
  Phone,
  MapPin,
  Twitter,
  Linkedin,
  Github,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Property Sales & Loan Management — Home, Plot, Gala & Property Financing" },
      {
        name: "description",
        content:
          "All-in-one platform for property sales management (Homes, Plots, Galas) and property loans with flexible EMI calculations and document verification.",
      },
      { property: "og:title", content: "Property Sales & Loan Management" },
      {
        property: "og:description",
        content:
          "Buy, sell, and finance properties including Homes, Plots, Galas, and commercial units with automated loan EMI calculations.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Property Sales & Loan Management" },
      {
        name: "twitter:description",
        content:
          "Professional platform for Home, Plot, Gala sales and property loan management.",
      },
    ],
    links: [{ rel: "canonical", href: "/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Property & Loan Manager",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          description:
            "Platform for property sales (Homes, Plots, Galas) and loan EMI management.",
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "INR",
          },
        }),
      },
    ],
  }),
  component: LandingPage,
});

/* ------------------------- Dark mode ------------------------- */

function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const stored = localStorage.getItem("theme");
    const prefers = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = stored ? stored === "dark" : prefers;
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);
  const toggle = () => {
    setDark((d) => {
      const next = !d;
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("theme", next ? "dark" : "light");
      return next;
    });
  };
  return { dark, toggle };
}

/* ------------------------- Root ------------------------- */

function LandingPage() {
  const { session, role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading || !session) return;
    if (role === "admin") navigate({ to: "/admin", replace: true });
    else if (role === "buyer") navigate({ to: "/buyer", replace: true });
    else if (role === "tenant") navigate({ to: "/dashboard", replace: true });
  }, [loading, session, role, navigate]);

  return (
    <LandingContentProvider>
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main>
        <Hero />
        <TrustBar />
        <Features />
        <HowItWorks />
        <ScreenshotShowcase />
        <LandingImageGallery />
        <Benefits />
        <LoanCalculator />
        
        <Testimonials />
        <FAQ />
        <Contact />
        <CTABand />
      </main>
      <Footer />
    </div>
    </LandingContentProvider>
  );
}

/* ------------------------- Header ------------------------- */

function Header() {
  const { dark, toggle } = useDarkMode();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const nav = [
    { label: "Home", href: "#home" },
    { label: "Features", href: "#features" },
    { label: "Calculator", href: "#calculator" },
    { label: "FAQ", href: "#faq" },
    { label: "Contact", href: "#contact" },
  ];

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all ${
        scrolled
          ? "border-b border-border/60 bg-background/80 backdrop-blur-md"
          : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <a href="#home" className="flex items-center">
          <Logo />
        </a>
        <nav className="hidden items-center gap-1 md:flex">
          {nav.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <button
            onClick={toggle}
            aria-label="Toggle theme"
            className="rounded-md p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link
            to="/auth"
            className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground sm:inline-flex"
          >
            Login
          </Link>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link to="/auth">
              Get Started
              <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
          <button
            className="rounded-md p-2 text-muted-foreground md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-border bg-background md:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3">
            {nav.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                {n.label}
              </a>
            ))}
            <div className="mt-2 flex gap-2">
              <Button asChild variant="outline" size="sm" className="flex-1">
                <Link to="/auth">Login</Link>
              </Button>
              <Button asChild size="sm" className="flex-1">
                <Link to="/auth">Get Started</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

/* ------------------------- Hero ------------------------- */

function Hero() {
  const c = useLandingContent();
  const heroImage = useSiteImage(c.hero_image);
  return (
    <section id="home" className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, color-mix(in oklab, var(--primary) 18%, transparent), transparent 70%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[600px]"
        style={{
          backgroundImage:
            "linear-gradient(to bottom, transparent, var(--background)), radial-gradient(circle at 20% 10%, color-mix(in oklab, var(--primary) 14%, transparent), transparent 40%), radial-gradient(circle at 80% 20%, color-mix(in oklab, var(--accent) 12%, transparent), transparent 40%)",
        }}
      />

      <div className="mx-auto max-w-7xl px-4 pb-24 pt-16 sm:px-6 sm:pt-24 lg:pt-28">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            {c.badge}
          </div>
          <h1 className="mt-6 text-balance text-4xl font-semibold tracking-tight sm:text-6xl">
            {c.hero_title_prefix}{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "var(--gradient-primary)" }}
            >
              {c.hero_title_highlight}
            </span>{" "}
            {c.hero_title_suffix}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base text-muted-foreground sm:text-lg">
            {c.hero_subtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className="h-11 px-6">
              <Link to="/auth">
                {c.cta_primary_label}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <a
              href="#contact"
              className="inline-flex h-11 items-center rounded-md border border-border bg-background/60 px-6 text-sm font-medium backdrop-blur transition hover:bg-secondary"
            >
              {c.cta_secondary_label}
            </a>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {c.hero_note}
          </p>
        </div>

        <div className="relative mx-auto mt-16 max-w-5xl">
          <div
            className="rounded-2xl border border-border bg-card p-2 shadow-2xl"
            style={{ boxShadow: "var(--shadow-elegant)" }}
          >
            {heroImage ? (
              <img
                src={heroImage}
                alt="Product screenshot"
                className="w-full rounded-xl object-cover"
                loading="lazy"
              />
            ) : (
              <DashboardMockup />
            )}
          </div>

          {/* Floating stats */}
          <FloatingStat
            className="absolute -left-4 top-8 hidden sm:flex"
            icon={<IndianRupee className="h-4 w-4" />}
            label={c.stat1_label}
            value={c.stat1_value}
            trend={c.stat1_trend}
          />
          <FloatingStat
            className="absolute -right-4 bottom-10 hidden sm:flex"
            icon={<Users className="h-4 w-4" />}
            label={c.stat2_label}
            value={c.stat2_value}
            trend={c.stat2_trend}
          />
        </div>
      </div>
    </section>
  );
}

function FloatingStat({
  className = "",
  icon,
  label,
  value,
  trend,
}: {
  className?: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  trend: string;
}) {
  return (
    <div
      className={`items-center gap-3 rounded-xl border border-border bg-card/95 p-3 pr-4 backdrop-blur ${className}`}
      style={{ boxShadow: "var(--shadow-elegant)" }}
    >
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-secondary text-primary">
        {icon}
      </span>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-semibold">{value}</p>
        <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
          {trend}
        </p>
      </div>
    </div>
  );
}

/* ------------------------- Dashboard mockup (pure CSS) ------------------------- */

function DashboardMockup() {
  return (
    <div className="overflow-hidden rounded-xl bg-background">
      {/* Faux title bar */}
      <div className="flex items-center justify-between border-b border-border bg-secondary/50 px-4 py-2.5">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
        </div>
        <div className="hidden text-xs text-muted-foreground sm:block">
          app.rentaro.io/admin
        </div>
        <div className="w-10" />
      </div>

      <div className="grid grid-cols-12 gap-4 p-4 sm:p-6">
        <aside className="col-span-12 rounded-lg border border-border bg-secondary/40 p-3 sm:col-span-3">
          <div className="flex items-center gap-2 pb-3">
            <span
              className="grid h-7 w-7 place-items-center rounded-md text-primary-foreground"
              style={{ background: "var(--gradient-primary)" }}
            >
              <Building2 className="h-4 w-4" />
            </span>
            <p className="text-sm font-semibold">Rentaro</p>
          </div>
          {["Dashboard", "Rooms", "Tenants", "Rent", "Loans", "Reports"].map(
            (item, i) => (
              <div
                key={item}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
                  i === 0
                    ? "bg-background font-medium text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                {item}
              </div>
            ),
          )}
        </aside>

        <div className="col-span-12 space-y-4 sm:col-span-9">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { l: "Rooms", v: "42" },
              { l: "Tenants", v: "128" },
              { l: "Collected", v: "₹4.8L" },
              { l: "Pending", v: "₹62K" },
            ].map((s) => (
              <div key={s.l} className="rounded-lg border border-border bg-card p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {s.l}
                </p>
                <p className="mt-1 text-lg font-semibold">{s.v}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
            <div className="rounded-lg border border-border bg-card p-4 lg:col-span-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Collection this month</p>
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  +18%
                </span>
              </div>
              <div className="mt-4 flex h-28 items-end gap-2">
                {[38, 52, 44, 68, 58, 76, 64, 88, 72, 92, 84, 96].map((h, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t"
                    style={{
                      height: `${h}%`,
                      background:
                        i > 8
                          ? "var(--gradient-primary)"
                          : "color-mix(in oklab, var(--primary) 30%, transparent)",
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4 lg:col-span-2">
              <p className="text-sm font-medium">Upcoming EMIs</p>
              <ul className="mt-3 space-y-2 text-xs">
                {[
                  { n: "Rohit S.", a: "₹8,450", d: "Nov 05" },
                  { n: "Ananya M.", a: "₹12,200", d: "Nov 07" },
                  { n: "Karan D.", a: "₹6,800", d: "Nov 10" },
                ].map((r) => (
                  <li
                    key={r.n}
                    className="flex items-center justify-between rounded-md bg-secondary/40 px-2.5 py-2"
                  >
                    <span className="font-medium">{r.n}</span>
                    <span className="text-muted-foreground">{r.d}</span>
                    <span className="font-semibold">{r.a}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------- Trust bar ------------------------- */

function TrustBar() {
  const c = useLandingContent();
  const items = [
    { icon: <ShieldCheck className="h-4 w-4" />, label: "Secure Documents" },
    { icon: <Cloud className="h-4 w-4" />, label: "Cloud Backup" },
    { icon: <Lock className="h-4 w-4" />, label: "Encrypted Data" },
    { icon: <Zap className="h-4 w-4" />, label: "Fast Setup" },
    { icon: <Smartphone className="h-4 w-4" />, label: "Fully Responsive" },
  ];
  return (
    <section className="border-y border-border bg-secondary/30">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {c.trust_title && (
          <p className="mb-4 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {c.trust_title}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
          {items.map((it) => (
            <div
              key={it.label}
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <span className="text-primary">{it.icon}</span>
              {it.label}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------- Features ------------------------- */

const featureList = [
  { icon: Users, title: "Tenant Management", desc: "One profile per tenant with KYC, contact info, occupation and complete history." },
  { icon: DoorOpen, title: "Room Management", desc: "Track every unit, floor, type, deposit and availability in real time." },
  { icon: IndianRupee, title: "Rent Collection", desc: "Generate monthly invoices in one click and record payments as they land." },
  { icon: Bell, title: "Automated Reminders", desc: "Never chase rent again — tenants get gentle nudges before every due date." },
  { icon: Landmark, title: "Loan Approval Workflow", desc: "Review requests, set terms, and approve private tenant loans with a full audit trail." },
  { icon: FileText, title: "Document Storage", desc: "Encrypted, signed-URL access for agreements, KYC and receipts. Nothing goes missing." },
  { icon: Calculator, title: "EMI Calculator", desc: "Standard amortization engine builds the full monthly schedule the moment a loan is issued." },
  { icon: Percent, title: "Interest Calculation", desc: "Flat and reducing-balance interest computed automatically — no spreadsheets required." },
  { icon: BarChart3, title: "Reports", desc: "Collection performance, outstanding balances and portfolio views for any date range." },
  { icon: PieChart, title: "Analytics", desc: "See where your income comes from and where your risk lives, at a glance." },
  { icon: KeyRound, title: "Role-Based Access", desc: "Admins run the property. Tenants see only their own leases, payments and documents." },
];

function Features() {
  const c = useLandingContent();
  return (
    <section id="features" className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <SectionHeader
        eyebrow={c.features_eyebrow}
        title={c.features_title}
        description="Purpose-built for landlords who take property seriously — no bolted-on spreadsheets, no manual receipts."
      />
      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {featureList.map((f) => (
          <div
            key={f.title}
            className="group rounded-2xl border border-border bg-card p-6 transition hover:-translate-y-0.5 hover:border-primary/40"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <div
              className="grid h-10 w-10 place-items-center rounded-lg text-primary-foreground transition group-hover:scale-105"
              style={{ background: "var(--gradient-primary)" }}
            >
              <f.icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------- How it works ------------------------- */

const steps = [
  { title: "Add Property", desc: "Create rooms with rent, deposit and unit details in seconds." },
  { title: "Add Tenant", desc: "Invite a tenant or create their profile with contact and KYC info." },
  { title: "Collect Deposit", desc: "Assign the lease, record the deposit and set the monthly rent." },
  { title: "Tenant Applies for Loan", desc: "Tenants request a private loan directly from their dashboard." },
  { title: "Approve", desc: "Review terms, set interest and tenure, and approve in one click." },
  { title: "Track EMI", desc: "Rentaro generates the full schedule and follows every payment to close." },
];

function HowItWorks() {
  const c = useLandingContent();
  return (
    <section className="relative overflow-hidden bg-secondary/30 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeader
          eyebrow={c.how_eyebrow}
          title={c.how_title}
          description="A workflow that matches how real landlords actually run their properties."
        />
        <div className="relative mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {steps.map((s, i) => (
            <div
              key={s.title}
              className="relative rounded-2xl border border-border bg-card p-6"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <div
                className="grid h-9 w-9 place-items-center rounded-lg font-semibold text-primary-foreground"
                style={{ background: "var(--gradient-primary)" }}
              >
                {i + 1}
              </div>
              <h3 className="mt-4 text-base font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------- Screenshot showcase ------------------------- */

function ScreenshotShowcase() {
  const c = useLandingContent();
  const [tab, setTab] = useState<"dashboard" | "loans" | "reports" | "settings">("dashboard");
  const tabs = [
    { id: "dashboard" as const, label: "Tenant dashboard" },
    { id: "loans" as const, label: "Loan management" },
    { id: "reports" as const, label: "Reports" },
    { id: "settings" as const, label: "Settings" },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <SectionHeader
        eyebrow={c.showcase_eyebrow}
        title={c.showcase_title}
        description="Every screen is designed to be readable, fast and printable — because paperwork always comes back."
      />
      <div className="mt-10 flex flex-wrap justify-center gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
              tab === t.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        className="mt-8 overflow-hidden rounded-2xl border border-border bg-card p-2"
        style={{ boxShadow: "var(--shadow-elegant)" }}
      >
        {tab === "dashboard" && <MockTenantDashboard />}
        {tab === "loans" && <MockLoans />}
        {tab === "reports" && <MockReports />}
        {tab === "settings" && <MockSettings />}
      </div>
    </section>
  );
}

function MockTenantDashboard() {
  return (
    <div className="grid gap-3 rounded-xl bg-background p-4 sm:grid-cols-3">
      {[
        { l: "Current room", v: "Room 204", h: "1BHK · Floor 2" },
        { l: "Monthly rent", v: "₹18,000", h: "Since 12 Feb 2025" },
        { l: "Active loan", v: "₹1,20,000", h: "38% repaid" },
      ].map((c) => (
        <div key={c.l} className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{c.l}</p>
          <p className="mt-1 text-xl font-semibold">{c.v}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{c.h}</p>
        </div>
      ))}
      <div className="sm:col-span-3">
        <TableMock
          head={["Due", "Amount", "Status", "Method"]}
          rows={[
            ["Oct 05", "₹18,000", "Paid", "UPI"],
            ["Nov 05", "₹18,000", "Paid", "Bank"],
            ["Dec 05", "₹18,000", "Pending", "—"],
          ]}
        />
      </div>
    </div>
  );
}

function MockLoans() {
  return (
    <div className="rounded-xl bg-background p-4">
      <div className="rounded-lg border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">Principal</p>
            <p className="text-2xl font-semibold">₹1,20,000</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">EMI</p>
            <p className="text-2xl font-semibold">₹10,676</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Rate / Tenure</p>
            <p className="text-2xl font-semibold">12% · 12mo</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Outstanding</p>
            <p className="text-2xl font-semibold">₹74,200</p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full"
            style={{ width: "38%", background: "var(--gradient-primary)" }}
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">38% repaid</p>
      </div>
      <div className="mt-4">
        <TableMock
          head={["#", "Due", "Amount", "Status"]}
          rows={[
            ["1", "Apr 05", "₹10,676", "Paid"],
            ["2", "May 05", "₹10,676", "Paid"],
            ["3", "Jun 05", "₹10,676", "Paid"],
            ["4", "Jul 05", "₹10,676", "Paid"],
            ["5", "Aug 05", "₹10,676", "Pending"],
          ]}
        />
      </div>
    </div>
  );
}

function MockReports() {
  return (
    <div className="grid gap-3 rounded-xl bg-background p-4 sm:grid-cols-2">
      <div className="rounded-lg border border-border p-4">
        <p className="text-sm font-medium">Rent collection</p>
        <p className="mt-1 text-2xl font-semibold">92%</p>
        <div className="mt-4 flex h-24 items-end gap-1">
          {[40, 52, 44, 68, 58, 76, 64, 88, 72, 92, 84, 96].map((h, i) => (
            <div
              key={i}
              className="flex-1 rounded-t"
              style={{
                height: `${h}%`,
                background: "color-mix(in oklab, var(--primary) 55%, transparent)",
              }}
            />
          ))}
        </div>
      </div>
      <div className="rounded-lg border border-border p-4">
        <p className="text-sm font-medium">EMI performance</p>
        <p className="mt-1 text-2xl font-semibold">₹2.4L / ₹2.6L</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full"
            style={{ width: "92%", background: "var(--gradient-primary)" }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          92% of EMIs collected on time this quarter.
        </p>
      </div>
    </div>
  );
}

function MockSettings() {
  return (
    <div className="rounded-xl bg-background p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { l: "Organization name", v: "Sharma Properties LLP" },
          { l: "Default currency", v: "INR (₹)" },
          { l: "Time zone", v: "Asia/Kolkata" },
          { l: "Rent due day", v: "5th of every month" },
        ].map((s) => (
          <div key={s.l} className="rounded-lg border border-border p-4">
            <p className="text-xs text-muted-foreground">{s.l}</p>
            <p className="mt-1 text-sm font-semibold">{s.v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function TableMock({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2 text-left font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border">
              {r.map((c, j) => (
                <td key={j} className="px-4 py-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------- Benefits ------------------------- */

const benefits = [
  { icon: Clock, title: "Save time every month", desc: "Rent generation, EMI schedules and reminders that used to take hours are now one click." },
  { icon: FileCheck2, title: "Reduce paperwork", desc: "Digital receipts, agreements and KYC — always searchable, never lost." },
  { icon: Calculator, title: "Automatic calculations", desc: "Interest, EMI and outstanding balances update themselves as payments come in." },
  { icon: ShieldCheck, title: "Secure documents", desc: "Every file is encrypted at rest and only served through short-lived signed URLs." },
  { icon: BarChart3, title: "Professional reports", desc: "Beautiful, printable exports your accountant will actually thank you for." },
  { icon: Sparkles, title: "Easy management", desc: "Designed so a non-technical property owner can run everything on their phone." },
];

function Benefits() {
  const c = useLandingContent();
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <SectionHeader
        eyebrow={c.benefits_eyebrow}
        title={c.benefits_title}
        description="Rentaro replaces WhatsApp reminders, notebook ledgers and duplicated spreadsheets with one calm dashboard."
      />
      <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {benefits.map((b) => (
          <div key={b.title} className="flex gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <b.icon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold">{b.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{b.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------- Loan calculator ------------------------- */

function LoanCalculator() {
  const c = useLandingContent();
  const [principal, setPrincipal] = useState(150000);
  const [rate, setRate] = useState(12);
  const [months, setMonths] = useState(18);

  const { emi, total, interest } = useMemo(() => {
    const r = rate / 100 / 12;
    const p = principal;
    const n = months;
    if (n <= 0 || p <= 0) return { emi: 0, total: 0, interest: 0 };
    const emi = r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const total = emi * n;
    return { emi, total, interest: total - p };
  }, [principal, rate, months]);

  const inr = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(n || 0);

  return (
    <section id="calculator" className="bg-secondary/30 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeader
          eyebrow={c.calculator_eyebrow}
          title={c.calculator_title}
          description="See exactly what an EMI schedule looks like before you talk to a tenant."
        />
        <div
          className="mt-12 grid gap-8 rounded-2xl border border-border bg-card p-6 sm:p-10 md:grid-cols-2"
          style={{ boxShadow: "var(--shadow-elegant)" }}
        >
          <div className="space-y-6">
            <Range
              label="Loan amount"
              value={principal}
              min={10000}
              max={2000000}
              step={5000}
              display={inr(principal)}
              onChange={setPrincipal}
            />
            <Range
              label="Interest rate (% p.a.)"
              value={rate}
              min={0}
              max={36}
              step={0.5}
              display={`${rate}%`}
              onChange={setRate}
            />
            <Range
              label="Duration (months)"
              value={months}
              min={3}
              max={60}
              step={1}
              display={`${months} months`}
              onChange={setMonths}
            />
          </div>
          <div className="grid gap-4">
            <ResultCard label="Monthly EMI" value={inr(emi)} accent />
            <div className="grid gap-4 sm:grid-cols-2">
              <ResultCard label="Total interest" value={inr(interest)} />
              <ResultCard label="Total payable" value={inr(total)} />
            </div>
            <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
              Rentaro builds this exact schedule the moment you approve a loan —
              every EMI, every date, ready to collect.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <Label className="text-sm text-muted-foreground">{label}</Label>
        <span className="text-sm font-semibold">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[color:var(--primary)]"
      />
    </div>
  );
}

function ResultCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-5 ${
        accent ? "border-primary/30 text-primary-foreground" : "border-border bg-secondary/40"
      }`}
      style={accent ? { background: "var(--gradient-primary)" } : undefined}
    >
      <p className={`text-xs ${accent ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}


/* ------------------------- Testimonials ------------------------- */

const testimonials = [
  {
    quote:
      "We were juggling three notebooks and a spreadsheet for 42 units. Rentaro cut our monthly close from two days to about forty minutes.",
    name: "Priya Sharma",
    role: "Landlord · Pune, 42 units",
  },
  {
    quote:
      "The loan module is what sold me. My tenants can request a small loan and I have every EMI on record — no more informal IOUs.",
    name: "Rajesh Menon",
    role: "Property owner · Kochi",
  },
  {
    quote:
      "Onboarding took twenty minutes. My accountant now downloads a CSV every quarter and the audit paperwork is done.",
    name: "Ananya Rao",
    role: "Managing partner · Sharma Properties",
  },
];

function Testimonials() {
  const c = useLandingContent();
  return (
    <section className="bg-secondary/30 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeader
          eyebrow={c.testimonials_eyebrow}
          title={c.testimonials_title}
        />
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {testimonials.map((t) => (
            <figure
              key={t.name}
              className="flex flex-col rounded-2xl border border-border bg-card p-6"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <div className="text-primary" aria-hidden>
                <svg className="h-6 w-6" viewBox="0 0 32 32" fill="currentColor">
                  <path d="M9.6 8C5.4 8 2 11.4 2 15.6V24h9.6v-8.4H6.4c0-1.8 1.4-3.2 3.2-3.2V8Zm16 0c-4.2 0-7.6 3.4-7.6 7.6V24h9.6v-8.4h-5.2c0-1.8 1.4-3.2 3.2-3.2V8Z" />
                </svg>
              </div>
              <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-foreground">
                "{t.quote}"
              </blockquote>
              <figcaption className="mt-6">
                <p className="text-sm font-semibold">{t.name}</p>
                <p className="text-xs text-muted-foreground">{t.role}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------- FAQ ------------------------- */

const faqs = [
  {
    q: "Is Rentaro suitable for a single property owner?",
    a: "Absolutely. It works just as well for a single property as it does for a large portfolio, and everything scales up cleanly as you grow.",
  },
  {
    q: "How are private tenant loans handled?",
    a: "You set the principal, interest rate and tenure. Rentaro computes the EMI using the standard amortization formula and generates a full monthly schedule you can mark paid as payments arrive.",
  },
  {
    q: "Do you support both flat and reducing-balance interest?",
    a: "Yes. The default is reducing balance (standard EMI), and you can adjust the schedule per loan if you want to use flat interest instead.",
  },
  {
    q: "Is my tenants' data secure?",
    a: "All documents are stored encrypted at rest and accessed through short-lived signed URLs. Row-level security ensures a tenant can only ever see their own leases, payments and files.",
  },
  {
    q: "Can tenants see everything I see?",
    a: "No. Tenants sign in to a completely separate view that only shows their own rent history, active loans, EMI schedule and documents you've shared with them.",
  },
  {
    q: "Do I need to install anything?",
    a: "Rentaro is fully web-based. Sign in from any modern browser — the interface is responsive and works on your phone.",
  },
  {
    q: "How does rent generation work?",
    a: "Once a month, you click 'Generate rent' — Rentaro creates a pending invoice for every active lease and skips any month you've already invoiced.",
  },
  {
    q: "Can I export data for my accountant?",
    a: "Yes. Every report — rent, EMIs, loans, tenants — exports to CSV that opens directly in Excel or Google Sheets.",
  },
  {
    q: "What happens if I cancel?",
    a: "Your data is retained for 30 days after cancellation so you can re-activate or export everything. After that, it is permanently deleted.",
  },
  {
    q: "Do I need to pay a subscription?",
    a: "No. This is a private, single-owner setup — there are no plans or recurring subscription fees to manage.",
  },
  {
    q: "Do you offer onboarding help?",
    a: "Every Professional and Enterprise account gets a guided onboarding call. We'll help you import your first tenants and configure rent generation.",
  },
];

function FAQ() {
  const c = useLandingContent();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
      <SectionHeader
        eyebrow={c.faq_eyebrow}
        title={c.faq_title}
        description="Still unsure? Reach out — we usually reply the same day."
      />
      <div className="mt-12 divide-y divide-border rounded-2xl border border-border bg-card">
        {faqs.map((f, i) => {
          const isOpen = open === i;
          return (
            <div key={f.q}>
              <button
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
              >
                <span className="font-medium">{f.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-6 text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------- Contact ------------------------- */

function Contact() {
  const c = useLandingContent();
  const [sending, setSending] = useState(false);
  return (
    <section id="contact" className="bg-secondary/30 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeader
          eyebrow={c.contact_eyebrow}
          title={c.contact_title}
          description="Ask a question, book a demo, or say hi. We read every message."
        />
        <div className="mt-14 grid gap-8 md:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSending(true);
              setTimeout(() => {
                setSending(false);
                toast.success("Thanks — we'll be in touch within one business day.");
                (e.target as HTMLFormElement).reset();
              }, 700);
            }}
            className="rounded-2xl border border-border bg-card p-6 sm:p-8"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="name">Name</Label>
                <Input id="name" required placeholder="Priya Sharma" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required placeholder="you@company.com" />
              </div>
            </div>
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="subject">Subject</Label>
              <Input id="subject" placeholder="Demo request" />
            </div>
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="message">Message</Label>
              <Textarea id="message" rows={5} required placeholder="How can we help?" />
            </div>
            <Button type="submit" className="mt-6 w-full" disabled={sending}>
              {sending ? "Sending…" : "Send message"}
            </Button>
          </form>

          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <ContactCard icon={<Phone className="h-4 w-4" />} title="Phone" line1={c.contact_phone} line2={c.contact_phone_note} />
              <ContactCard icon={<Mail className="h-4 w-4" />} title="Email" line1={c.contact_email} line2={c.contact_email_note} />
              <ContactCard icon={<MapPin className="h-4 w-4" />} title="Office" line1={c.contact_office} line2={c.contact_office_note} />
              <ContactCard icon={<Building2 className="h-4 w-4" />} title="Sales" line1={c.contact_sales} line2={c.contact_sales_note} />
            </div>
            <div
              className="relative h-64 overflow-hidden rounded-2xl border border-border"
              style={{ boxShadow: "var(--shadow-card)" }}
              aria-label="Office location map"
            >
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    "linear-gradient(135deg, color-mix(in oklab, var(--primary) 12%, transparent), color-mix(in oklab, var(--accent) 10%, transparent)), repeating-linear-gradient(0deg, transparent 0 24px, color-mix(in oklab, var(--foreground) 6%, transparent) 24px 25px), repeating-linear-gradient(90deg, transparent 0 24px, color-mix(in oklab, var(--foreground) 6%, transparent) 24px 25px)",
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <div
                  className="grid h-12 w-12 place-items-center rounded-full text-primary-foreground"
                  style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-elegant)" }}
                >
                  <MapPin className="h-5 w-5" />
                </div>
              </div>
              <div className="absolute bottom-3 left-3 rounded-md bg-background/90 px-3 py-1.5 text-xs backdrop-blur">
                Rentaro HQ · Bengaluru
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContactCard({
  icon,
  title,
  line1,
  line2,
}: {
  icon: React.ReactNode;
  title: string;
  line1: string;
  line2: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-primary">
        {icon}
        <p className="text-xs font-semibold uppercase tracking-wider">{title}</p>
      </div>
      <p className="mt-2 text-sm font-medium">{line1}</p>
      <p className="text-xs text-muted-foreground">{line2}</p>
    </div>
  );
}

/* ------------------------- CTA band ------------------------- */

function CTABand() {
  const c = useLandingContent();
  return (
    <section className="mx-auto max-w-7xl px-4 pb-24 pt-4 sm:px-6">
      <div
        className="relative overflow-hidden rounded-3xl p-10 text-center sm:p-16"
        style={{ background: "var(--gradient-primary)" }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.35), transparent 40%), radial-gradient(circle at 80% 80%, rgba(255,255,255,0.2), transparent 40%)",
          }}
        />
        <div className="relative">
          <h2 className="text-3xl font-semibold tracking-tight text-primary-foreground sm:text-4xl">
            {c.cta_band_title}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-primary-foreground/90">
            {c.cta_band_subtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" variant="secondary" className="h-11 px-6">
              <Link to="/auth">
                {c.cta_band_button}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <a
              href="#contact"
              className="inline-flex h-11 items-center rounded-md border border-white/30 bg-white/10 px-6 text-sm font-medium text-primary-foreground backdrop-blur transition hover:bg-white/20"
            >
              Book Demo
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------- Footer ------------------------- */

function Footer() {
  const c = useLandingContent();
  const cols = [
    {
      title: "Product",
      items: [
        { label: "Features", href: "#features" },
        { label: "Calculator", href: "#calculator" },
        { label: "Login", to: "/auth" as const },
      ],
    },
    {
      title: "Company",
      items: [
        { label: "Contact", href: "#contact" },
        { label: "FAQ", href: "#faq" },
      ],
    },
    {
      title: "Legal",
      items: [
        { label: "Privacy Policy", to: "/privacy" as const },
        { label: "Terms of Service", to: "/terms" as const },
        { label: "Refund Policy", to: "/refunds" as const },
      ],
    },
    {
      title: "Support",
      items: [
        { label: "hello@rentaro.io", href: "mailto:hello@rentaro.io" },
        { label: "+91 98765 43210", href: "tel:+919876543210" },
      ],
    },
  ];
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-6">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-4 max-w-xs text-sm text-muted-foreground">
              {c.footer_tagline}
            </p>
            <div className="mt-6 flex gap-3">
              <SocialIcon aria="Twitter"><Twitter className="h-4 w-4" /></SocialIcon>
              <SocialIcon aria="LinkedIn"><Linkedin className="h-4 w-4" /></SocialIcon>
              <SocialIcon aria="GitHub"><Github className="h-4 w-4" /></SocialIcon>
            </div>
          </div>
          {cols.map((col) => (
            <div key={col.title}>
              <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
                {col.title}
              </p>
              <ul className="mt-4 space-y-2 text-sm">
                {col.items.map((it) => (
                  <li key={it.label}>
                    {"to" in it && it.to ? (
                      <Link
                        to={it.to}
                        className="text-muted-foreground transition hover:text-foreground"
                      >
                        {it.label}
                      </Link>
                    ) : (
                      <a
                        href={it.href}
                        className="text-muted-foreground transition hover:text-foreground"
                      >
                        {it.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Rentaro Technologies. All rights reserved.</p>
          <p>Made with care in Bengaluru, India.</p>
        </div>
      </div>
    </footer>
  );
}

function SocialIcon({ aria, children }: { aria: string; children: React.ReactNode }) {
  return (
    <a
      href="#"
      aria-label={aria}
      className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground transition hover:border-primary/40 hover:text-primary"
    >
      {children}
    </a>
  );
}

/* ------------------------- Shared bits ------------------------- */

function SectionHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {eyebrow}
        </p>
      )}
      <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {description && (
        <p className="mt-4 text-base text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

/* ------------------------- Landing Image Gallery ------------------------- */

function LandingImageGallery() {
  const c = useLandingContent();
  const images = c.gallery_images ?? [];
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  if (images.length === 0) return null;

  return (
    <section className="relative bg-secondary/20 py-20 border-y border-border/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeader
          eyebrow="Gallery"
          title="Property & Project Highlights"
          description="Explore high resolution photos of our premier residential homes, commercial galas and developed plots."
        />

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {images.map((img, idx) => (
            <LandingGalleryCard
              key={`${img}-${idx}`}
              path={img}
              index={idx}
              onClick={(url) => setSelectedImage(url)}
            />
          ))}
        </div>
      </div>

      {/* Lightbox Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedImage(null)}
        >
          <div className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl bg-card border border-border p-2">
            <img
              src={selectedImage}
              alt="Gallery preview"
              className="max-h-[80vh] w-full object-contain rounded-lg"
            />
            <button
              onClick={() => setSelectedImage(null)}
              className="absolute top-4 right-4 rounded-full bg-black/60 p-2 text-white hover:bg-black/80 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function LandingGalleryCard({
  path,
  index,
  onClick,
}: {
  path: string;
  index: number;
  onClick: (url: string) => void;
}) {
  const url = useSiteImage(path);
  if (!url) return null;

  return (
    <div
      onClick={() => onClick(url)}
      className="group relative cursor-pointer overflow-hidden rounded-2xl border border-border/80 bg-card transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
    >
      <div className="aspect-[4/3] w-full overflow-hidden">
        <img
          src={url}
          alt={`Highlight ${index + 1}`}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 flex items-end p-4">
        <span className="text-sm font-medium text-white flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-primary" />
          Click to view full image
        </span>
      </div>
    </div>
  );
}
