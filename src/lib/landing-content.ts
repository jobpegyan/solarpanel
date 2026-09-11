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
  badge: "नया — स्वचालित EMI किश्त तालिका और डिजिटल रसीदें",
  hero_title_prefix: "प्रॉपर्टी बिक्री और",
  hero_title_highlight: "फाइनेंस एवं होम लोन",
  hero_title_suffix: "एक ही जगह प्रबंधित करें।",
  hero_subtitle:
    "घर, प्लॉट और कमर्शियल गाला की बिक्री, ग्राहकों हेतु होम लोन पात्रता जांचने और मासिक EMI किश्तों का पूर्ण हिसाब रखने के लिए भारत का आधुनिक डिजिटल प्लेटफ़ॉर्म।",
  cta_primary_label: "मुफ़्त शुरुआत करें",
  cta_secondary_label: "डेमो देखें",
  hero_note: "कोई क्रेडिट कार्ड आवश्यक नहीं · तुरंत खाता बनाएं · 24/7 सहायता",
  hero_image: "",
  stat1_label: "कुल वितरित लोन राशि",
  stat1_value: "₹4,82,00,000",
  stat1_trend: "+18% इस महीने",
  stat2_label: "सक्रिय ग्राहक",
  stat2_value: "128",
  stat2_trend: "94% समय पर किश्त",

  trust_title: "भारत भर के हज़ारों प्रॉपर्टी खरीदारों और मालिकों द्वारा विश्वसनीय",

  features_eyebrow: "मुख्य विशेषताएं",
  features_title: "प्रॉपर्टी बिक्री और होम लोन प्रबंधन की संपूर्ण डिजिटल सुविधाएं",
  features_subtitle: "",

  how_eyebrow: "यह कैसे काम करता है",
  how_title: "प्रॉपर्टी बुकिंग से लोन स्वीकृति तक 6 आसान चरण",
  how_subtitle: "",

  showcase_eyebrow: "डैशबोर्ड झलक",
  showcase_title: "दैनिक उपयोग के लिए आसान और तेज़ प्लेटफ़ॉर्म",
  showcase_subtitle: "",

  benefits_eyebrow: "लाभ",
  benefits_title: "प्रॉपर्टी मालिकों और ग्राहकों के लिए परेशानी-मुक्त अनुभव",
  benefits_subtitle: "",

  calculator_eyebrow: "लाइव गणना करें",
  calculator_title: "होम लोन EMI कैलकुलेटर",
  calculator_subtitle: "",

  pricing_eyebrow: "मूल्य योजना",
  pricing_title: "पारदर्शी और सरल दरें",
  pricing_subtitle: "",

  testimonials_eyebrow: "ग्राहक समीक्षाएं",
  testimonials_title: "हमारे संतुष्ट ग्राहक क्या कहते हैं",
  testimonials_subtitle: "",

  faq_eyebrow: "सामान्य प्रश्न (FAQ)",
  faq_title: "आपके मन में उठने वाले प्रश्नों के उत्तर",
  faq_subtitle: "",

  contact_eyebrow: "संपर्क करें",
  contact_title: "हमारी सहायता टीम से बात करें",
  contact_subtitle: "",
  contact_phone: "+91 98765 43210",
  contact_phone_note: "सोम-शनि, सुबह 10 से शाम 7 बजे तक",
  contact_email: "support@harshdevelopers.com",
  contact_email_note: "24 घंटे में उत्तर",
  contact_office: "मुख्य कार्यालय, हर्ष डेवलपर्स",
  contact_office_note: "भारत",
  contact_sales: "sales@harshdevelopers.com",
  contact_sales_note: "बिजनेस पूछताछ के लिए",

  cta_band_title: "क्या आप अपनी प्रॉपर्टी और लोन आसानी से प्रबंधित करने के लिए तैयार हैं?",
  cta_band_subtitle: "आज ही अपना खाता बनाएं और डिजिटल होम लोन सेवाओं का लाभ उठाएं।",
  cta_band_button: "अभी मुफ़्त शुरुआत करें",

  footer_tagline:
    "प्रॉपर्टी बिक्री, बुकिंग, कमर्शियल गाला और होम लोन — सब कुछ एक ही स्थान पर।",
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
