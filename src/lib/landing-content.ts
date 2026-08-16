/** Editable marketing-site content. Stored in app_settings under key `landing_content`. */

export interface LandingContent {
  badge: string;
  hero_title_prefix: string;
  hero_title_highlight: string;
  hero_title_suffix: string;
  hero_subtitle: string;
  cta_primary_label: string;
  cta_secondary_label: string;
  hero_note: string;
  /** Storage path in the `site-assets` bucket, or a full https URL. Empty = show the built-in dashboard mockup. */
  hero_image: string;
  stat1_label: string;
  stat1_value: string;
  stat1_trend: string;
  stat2_label: string;
  stat2_value: string;
  stat2_trend: string;

  trust_title: string;

  features_eyebrow: string;
  features_title: string;
  features_subtitle: string;

  how_eyebrow: string;
  how_title: string;
  how_subtitle: string;

  showcase_eyebrow: string;
  showcase_title: string;
  showcase_subtitle: string;

  benefits_eyebrow: string;
  benefits_title: string;
  benefits_subtitle: string;

  calculator_eyebrow: string;
  calculator_title: string;
  calculator_subtitle: string;

  pricing_eyebrow: string;
  pricing_title: string;
  pricing_subtitle: string;

  testimonials_eyebrow: string;
  testimonials_title: string;
  testimonials_subtitle: string;

  faq_eyebrow: string;
  faq_title: string;
  faq_subtitle: string;

  contact_eyebrow: string;
  contact_title: string;
  contact_subtitle: string;
  contact_phone: string;
  contact_phone_note: string;
  contact_email: string;
  contact_email_note: string;
  contact_office: string;
  contact_office_note: string;
  contact_sales: string;
  contact_sales_note: string;

  cta_band_title: string;
  cta_band_subtitle: string;
  cta_band_button: string;

  footer_tagline: string;
  gallery_images: string[];
}

export const DEFAULT_LANDING_CONTENT: LandingContent = {
  badge: "New — Automated EMI schedules & printable receipts",
  hero_title_prefix: "Manage",
  hero_title_highlight: "Rent & Private Loans",
  hero_title_suffix: "in one place.",
  hero_subtitle:
    "A complete software for landlords to manage tenants, rent collection, deposits, documents and private loans — with automated EMI and interest calculations built in.",
  cta_primary_label: "Start Free",
  cta_secondary_label: "Book Demo",
  hero_note: "No credit card required · 14-day free trial · Cancel anytime",
  hero_image: "",
  stat1_label: "Rent collected",
  stat1_value: "₹4,82,000",
  stat1_trend: "+18% MoM",
  stat2_label: "Active tenants",
  stat2_value: "128",
  stat2_trend: "94% on-time",

  trust_title: "Trusted by property owners across India",

  features_eyebrow: "Features",
  features_title: "Everything you need to run rentals and private loans",
  features_subtitle: "",

  how_eyebrow: "How it works",
  how_title: "From listing to loan closure in six clear steps",
  how_subtitle: "",

  showcase_eyebrow: "A closer look",
  showcase_title: "Built for daily use, not for demos",
  showcase_subtitle: "",

  benefits_eyebrow: "Benefits",
  benefits_title: "Landlords get their weekends back",
  benefits_subtitle: "",

  calculator_eyebrow: "Try it live",
  calculator_title: "Loan calculator",
  calculator_subtitle: "",

  pricing_eyebrow: "Pricing",
  pricing_title: "Simple pricing, no surprises",
  pricing_subtitle: "",

  testimonials_eyebrow: "Loved by landlords",
  testimonials_title: "What our customers say",
  testimonials_subtitle: "",

  faq_eyebrow: "FAQ",
  faq_title: "Answers before you ask",
  faq_subtitle: "",

  contact_eyebrow: "Contact",
  contact_title: "Talk to a real human",
  contact_subtitle: "",
  contact_phone: "+91 98765 43210",
  contact_phone_note: "Mon-Sat, 10am-7pm IST",
  contact_email: "hello@rentaro.io",
  contact_email_note: "Replies within a day",
  contact_office: "7th floor, Prestige Atrium",
  contact_office_note: "Bengaluru 560001, India",
  contact_sales: "sales@rentaro.io",
  contact_sales_note: "For teams of 5+",

  cta_band_title: "Ready to simplify rent and loans?",
  cta_band_subtitle: "Set up your properties in minutes and collect smarter from day one.",
  cta_band_button: "Get started free",

  footer_tagline:
    "Rent, deposits, documents and private loans — managed in one clean dashboard.",
  gallery_images: [],
};

export const LANDING_CONTENT_KEY = "landing_content";

export function mergeLandingContent(value: unknown): LandingContent {
  if (!value || typeof value !== "object") return DEFAULT_LANDING_CONTENT;
  const raw = value as Record<string, unknown>;
  const out = { ...DEFAULT_LANDING_CONTENT };
  for (const [k, v] of Object.entries(raw)) {
    if (k in out) {
      if (k === "gallery_images" && Array.isArray(v)) {
        out.gallery_images = v.filter((item): item is string => typeof item === "string");
      } else if (typeof v === "string") {
        (out as any)[k] = v;
      }
    }
  }
  return out;
}
