import { createFileRoute } from "@tanstack/react-router";
import { LegalShell } from "./privacy";

export const Route = createFileRoute("/refunds")({
  head: () => ({
    meta: [
      { title: "Refund Policy — Rentaro" },
      { name: "description", content: "How refunds work at Rentaro." },
      { property: "og:title", content: "Refund Policy — Rentaro" },
      { property: "og:description", content: "How refunds work at Rentaro." },
      { property: "og:url", content: "/refunds" },
    ],
    links: [{ rel: "canonical", href: "/refunds" }],
  }),
  component: RefundsPage,
});

function RefundsPage() {
  return (
    <LegalShell title="Refund Policy" updated="Updated 15 July 2026">
      <p>We want you to be genuinely satisfied with Rentaro. This policy explains when we issue refunds.</p>
      <h2>14-day money back</h2>
      <p>If you are on a paid plan and cancel within 14 days of your first paid charge, we will refund that charge in full. Just write to <a href="mailto:billing@rentaro.io">billing@rentaro.io</a> from the email on your account.</p>
      <h2>Yearly subscriptions</h2>
      <p>Yearly subscriptions cancelled after 14 days are not eligible for a pro-rated refund. You will continue to have access until the end of the billing period.</p>
      <h2>Monthly subscriptions</h2>
      <p>Monthly subscriptions cancelled after 14 days are not refunded for the current month; access continues until the end of the current billing period.</p>
      <h2>Exceptions</h2>
      <p>If our service has been materially unavailable for an extended period due to a fault on our side, we may issue service credits or refunds at our discretion. Contact <a href="mailto:billing@rentaro.io">billing@rentaro.io</a> with details.</p>
      <h2>How to request</h2>
      <p>Email <a href="mailto:billing@rentaro.io">billing@rentaro.io</a> with your account email and the charge you would like refunded. Approved refunds appear on the original payment method within 7-10 business days.</p>
    </LegalShell>
  );
}
