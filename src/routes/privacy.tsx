import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Rentaro" },
      { name: "description", content: "How Rentaro collects, uses and protects your data." },
      { property: "og:title", content: "Privacy Policy — Rentaro" },
      { property: "og:description", content: "How Rentaro collects, uses and protects your data." },
      { property: "og:url", content: "/privacy" },
    ],
    links: [{ rel: "canonical", href: "/privacy" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <LegalShell title="Privacy Policy" updated="Updated 15 July 2026">
    <p>Rentaro Technologies ("Rentaro", "we", "us") builds property management software for landlords in India. This policy explains what personal information we collect, why we collect it, and how you can control it.</p>
    <h2>Information we collect</h2>
    <p>We collect the information you provide directly — your name, email address, phone number, property and tenant records, uploaded documents, and payment records. We also collect technical information such as your IP address, device, and browser type when you use the service.</p>
    <h2>How we use it</h2>
    <p>We use your data to operate the platform, authenticate you, generate invoices and reports, send transactional notifications, and improve the product. We do not sell your data.</p>
    <h2>Storage and security</h2>
    <p>All data is encrypted in transit using TLS and encrypted at rest. Documents are served through short-lived signed URLs. Row-level security enforces strict tenant isolation at the database layer.</p>
    <h2>Sharing</h2>
    <p>We share data only with sub-processors necessary to run the service (hosting, email delivery). We do not disclose personal data to third parties for marketing.</p>
    <h2>Your rights</h2>
    <p>You may request access, correction or deletion of your personal data at any time by writing to privacy@rentaro.io. We respond within 30 days.</p>
    <h2>Contact</h2>
    <p>For privacy questions, email <a href="mailto:privacy@rentaro.io">privacy@rentaro.io</a>.</p>
  </LegalShell>;
}

export function LegalShell({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Legal
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{updated}</p>
        <article className="prose prose-sm mt-10 max-w-none text-foreground [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-muted-foreground [&_a]:text-primary [&_a]:underline">
          {children}
        </article>
      </main>
    </div>
  );
}
