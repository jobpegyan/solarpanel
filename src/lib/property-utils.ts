// Pure calculation helpers for the Property Sale & Installment module.
// Safe to import from browser or server code.

export type PropertyInterestMethod = "reducing" | "flat" | "simple";
export type InstallmentFrequency =
  | "monthly"
  | "quarterly"
  | "half_yearly"
  | "yearly"
  | "custom";
export type PenaltyType =
  | "fixed_daily"
  | "fixed_weekly"
  | "fixed_monthly"
  | "fixed_once"
  | "percent_daily"
  | "percent_once";

export interface PropertySettings {
  currency: string;
  locale: string;
  receipt_prefix: string;
  invoice_prefix: string;
  default_interest_rate: number;
  default_interest_method: PropertyInterestMethod;
  default_frequency: InstallmentFrequency;
  default_tenure: number;
  default_grace_days: number;
  default_penalty_type: PenaltyType;
  default_penalty_value: number;
  default_processing_fee: number;
  tax_percent: number;
}

export const DEFAULT_PROPERTY_SETTINGS: PropertySettings = {
  currency: "INR",
  locale: "en-IN",
  receipt_prefix: "RCPT",
  invoice_prefix: "INV",
  default_interest_rate: 12,
  default_interest_method: "reducing",
  default_frequency: "monthly",
  default_tenure: 24,
  default_grace_days: 5,
  default_penalty_type: "fixed_daily",
  default_penalty_value: 100,
  default_processing_fee: 0,
  tax_percent: 0,
};

export const FREQUENCY_LABELS: Record<InstallmentFrequency, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half Yearly",
  yearly: "Yearly",
  custom: "Custom",
};

export const PENALTY_LABELS: Record<PenaltyType, string> = {
  fixed_daily: "Fixed amount per day",
  fixed_weekly: "Fixed amount per week",
  fixed_monthly: "Fixed amount per month",
  fixed_once: "Fixed amount (one time)",
  percent_daily: "% of installment per day",
  percent_once: "% of installment (one time)",
};

export const DOCUMENT_CATEGORIES = [
  "Aadhaar",
  "PAN",
  "Passport",
  "Photo",
  "Address Proof",
  "Income Proof",
  "Bank Statement",
  "Booking Form",
  "Agreement",
  "Sale Agreement",
  "Possession Letter",
  "NOC",
  "Other",
] as const;

export function round2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function intervalMonths(
  frequency: InstallmentFrequency,
  customInterval?: number | null,
): number {
  switch (frequency) {
    case "monthly":
      return 1;
    case "quarterly":
      return 3;
    case "half_yearly":
      return 6;
    case "yearly":
      return 12;
    case "custom":
      return Math.max(1, Number(customInterval) || 1);
  }
}

export function formatMoney(
  value: number,
  settings: Pick<PropertySettings, "currency" | "locale"> = DEFAULT_PROPERTY_SETTINGS,
) {
  try {
    return new Intl.NumberFormat(settings.locale || "en-IN", {
      style: "currency",
      currency: settings.currency || "INR",
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  } catch {
    return `${Math.round(Number(value) || 0)}`;
  }
}

export function computeTotalPrice(areaSqft: number, pricePerSqft: number) {
  return round2((Number(areaSqft) || 0) * (Number(pricePerSqft) || 0));
}

export interface PropertyScheduleRow {
  installment_no: number;
  due_date: string;
  amount: number;
  principal_component: number;
  interest_component: number;
}

export interface ScheduleParams {
  principal: number;
  annualRatePct: number;
  periods: number;
  frequency: InstallmentFrequency;
  customIntervalMonths?: number | null;
  method: PropertyInterestMethod;
  startDate: string; // yyyy-mm-dd
}

function addMonthsIso(startIso: string, months: number) {
  const [y, m, d] = startIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1 + months, d || 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

/** Generate a full installment schedule for a property sale. */
export function generatePropertySchedule(params: ScheduleParams): PropertyScheduleRow[] {
  const {
    principal,
    annualRatePct,
    periods,
    frequency,
    customIntervalMonths,
    method,
    startDate,
  } = params;
  const step = intervalMonths(frequency, customIntervalMonths);
  const n = Math.max(1, Math.floor(periods));
  const P = Math.max(0, Number(principal) || 0);
  const rows: PropertyScheduleRow[] = [];
  if (P === 0) return rows;

  if (method === "reducing") {
    const r = ((Number(annualRatePct) || 0) / 100) * (step / 12);
    const emi =
      r === 0
        ? P / n
        : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    let balance = P;
    for (let i = 0; i < n; i++) {
      const interest = round2(balance * r);
      let principalPart = round2(emi - interest);
      if (i === n - 1) principalPart = round2(balance);
      balance = round2(balance - principalPart);
      rows.push({
        installment_no: i + 1,
        due_date: addMonthsIso(startDate, step * (i + 1)),
        amount: round2(principalPart + interest),
        principal_component: principalPart,
        interest_component: interest,
      });
    }
    return rows;
  }

  // flat + simple: interest on the original principal for the whole tenure
  const totalMonths = step * n;
  const totalInterest = round2((P * (Number(annualRatePct) || 0) * totalMonths) / (12 * 100));
  const interestPer = round2(totalInterest / n);
  const principalPer = round2(P / n);
  let principalLeft = P;
  for (let i = 0; i < n; i++) {
    const principalPart = i === n - 1 ? round2(principalLeft) : principalPer;
    principalLeft = round2(principalLeft - principalPart);
    rows.push({
      installment_no: i + 1,
      due_date: addMonthsIso(startDate, step * (i + 1)),
      amount: round2(principalPart + interestPer),
      principal_component: principalPart,
      interest_component: interestPer,
    });
  }
  return rows;
}

export function scheduleTotals(rows: PropertyScheduleRow[]) {
  return rows.reduce(
    (acc, r) => ({
      principal: round2(acc.principal + r.principal_component),
      interest: round2(acc.interest + r.interest_component),
      total: round2(acc.total + r.amount),
    }),
    { principal: 0, interest: 0, total: 0 },
  );
}

export function daysBetween(fromIso: string, toIso: string) {
  const a = new Date(`${fromIso}T00:00:00`).getTime();
  const b = new Date(`${toIso}T00:00:00`).getTime();
  return Math.floor((b - a) / 86400000);
}

/** Penalty for one overdue installment, according to the sale's penalty rules. */
export function computePropertyPenalty(params: {
  installmentAmount: number;
  dueDate: string;
  todayIso: string;
  penaltyType: PenaltyType;
  penaltyValue: number;
  graceDays: number;
}): number {
  const { installmentAmount, dueDate, todayIso, penaltyType, penaltyValue, graceDays } =
    params;
  const value = Number(penaltyValue) || 0;
  if (value <= 0) return 0;
  const late = daysBetween(dueDate, todayIso);
  const overdueDays = late - (Number(graceDays) || 0);
  if (overdueDays <= 0) return 0;

  switch (penaltyType) {
    case "fixed_daily":
      return round2(value * overdueDays);
    case "fixed_weekly":
      return round2(value * Math.ceil(overdueDays / 7));
    case "fixed_monthly":
      return round2(value * Math.ceil(overdueDays / 30));
    case "fixed_once":
      return round2(value);
    case "percent_daily":
      return round2((installmentAmount * value * overdueDays) / 100);
    case "percent_once":
      return round2((installmentAmount * value) / 100);
  }
}

export function makeReceiptNo(prefix: string, seq: number) {
  const year = new Date().getFullYear();
  return `${prefix || "RCPT"}-${year}-${String(seq).padStart(5, "0")}`;
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
