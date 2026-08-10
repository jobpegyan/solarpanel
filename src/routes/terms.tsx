import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "./privacy";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Rentaro" },
      { name: "description", content: "The terms that govern your use of Rentaro." },
      { property: "og:title", content: "Terms of Service — Rentaro" },
      { property: "og:description", content: "The terms that govern your use of Rentaro." },
      { property: "og:url", content: "/terms" },
    ],
    links: [{ rel: "canonical", href: "/terms" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalShell title="Terms of Service" updated="Updated 15 July 2026">
      <p>These terms govern your use of Rentaro. By creating an account, you agree to be bound by them.</p>
      <h2>Your account</h2>
      <p>You are responsible for maintaining the confidentiality of your credentials and for all activity that occurs under your account. You must be at least 18 years old to use Rentaro.</p>
      <h2>Acceptable use</h2>
      <p>You agree not to misuse the service, attempt to disrupt it, or use it to store or transmit unlawful content. Rentaro is intended for legitimate property management and private lending activities compliant with applicable law.</p>
      <h2>Fees and billing</h2>
      <p>Paid plans are billed in advance on a monthly or yearly basis. You may cancel at any time from your account settings. Fees paid are non-refundable except as described in our Refund Policy.</p>
      <h2>Data ownership</h2>
      <p>You retain full ownership of the data you upload. We only use it to provide the service to you.</p>
      <h2>Service availability</h2>
      <p>We aim for 99.9% monthly uptime but do not guarantee uninterrupted service. We may perform scheduled maintenance with reasonable notice.</p>
      <h2>Liability</h2>
      <p>Rentaro is provided "as is". To the maximum extent permitted by law, our aggregate liability is limited to the fees you paid in the 12 months preceding the claim.</p>
      <h2>Changes</h2>
      <p>We may update these terms from time to time. We will notify you of material changes by email or an in-app notice at least 30 days before they take effect.</p>
      <h2>Contact</h2>
      <p>Questions? Email <a href="mailto:legal@rentaro.io">legal@rentaro.io</a>.</p>
    </LegalShell>
  );
}
