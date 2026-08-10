// Pure calculation helpers for the loan system. Safe to import in browser or server.

export type InterestMethod = "reducing" | "flat";

export interface LoanConfig {
  max_amount: number;
  max_tenure_months: number;
  min_kyc: "pending" | "submitted" | "verified" | "rejected";
  allow_multiple_active: boolean;
  penalty_pct_per_day: number; // e.g. 0.1 means 0.1% per day of overdue amount
  penalty_grace_days: number;
  penalty_flat: number; // one-time flat fee per overdue emi (added when first crossing grace)
  default_interest_rate: number; // annual %, shown to applicants and prefilled for new loans
  default_interest_method: InterestMethod;
}

export const DEFAULT_LOAN_CONFIG: LoanConfig = {
  max_amount: 200000,
  max_tenure_months: 36,
  min_kyc: "verified",
  allow_multiple_active: false,
  penalty_pct_per_day: 0.1,
  penalty_grace_days: 3,
  penalty_flat: 100,
  default_interest_rate: 12,
  default_interest_method: "reducing",
};


export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function computeEmi(
  principal: number,
  annualRatePct: number,
  months: number,
  method: InterestMethod = "reducing",
): number {
  if (months <= 0 || principal <= 0) return 0;
  if (method === "flat") {
    const totalInterest = (principal * annualRatePct * months) / (12 * 100);
    return Math.round((principal + totalInterest) / months);
  }
  const r = annualRatePct / 100 / 12;
  if (r === 0) return Math.round(principal / months);
  const emi = (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  return Math.round(emi);
}

export interface ScheduleRow {
  installment_no: number;
  due_date: string; // yyyy-mm-dd
  amount: number;
  principal_component: number;
  interest_component: number;
}

/** Generate an amortized schedule (reducing) or flat schedule. */
export function generateSchedule(params: {
  principal: number;
  annualRatePct: number;
  months: number;
  startDate: string; // yyyy-mm-dd (loan start; first EMI 1 month later)
  method: InterestMethod;
  startInstallmentNo?: number;
}): ScheduleRow[] {
  const { principal, annualRatePct, months, startDate, method, startInstallmentNo = 1 } = params;
  const emi = computeEmi(principal, annualRatePct, months, method);
  const [y, m, d] = startDate.split("-").map(Number);
  const rows: ScheduleRow[] = [];

  if (method === "flat") {
    const monthlyInterest = round2((principal * annualRatePct) / (12 * 100));
    const monthlyPrincipal = round2(principal / months);
    for (let i = 0; i < months; i++) {
      const due = new Date(y, m - 1 + i + 1, d);
      rows.push({
        installment_no: startInstallmentNo + i,
        due_date: due.toISOString().slice(0, 10),
        amount: emi,
        principal_component: monthlyPrincipal,
        interest_component: monthlyInterest,
      });
    }
    return rows;
  }

  let balance = principal;
  const r = annualRatePct / 100 / 12;
  for (let i = 0; i < months; i++) {
    const interest = round2(balance * r);
    let principalPart = round2(emi - interest);
    if (i === months - 1) principalPart = round2(balance); // last row absorbs rounding
    balance = round2(balance - principalPart);
    const due = new Date(y, m - 1 + i + 1, d);
    rows.push({
      installment_no: startInstallmentNo + i,
      due_date: due.toISOString().slice(0, 10),
      amount: round2(principalPart + interest),
      principal_component: principalPart,
      interest_component: interest,
    });
  }
  return rows;
}

/** Foreclosure amount = outstanding principal + interest accrued this period (reducing) or
 * outstanding principal + pro-rated remaining interest (flat). */
export function computePayoff(params: {
  outstandingPrincipal: number;
  annualRatePct: number;
  method: InterestMethod;
  remainingMonths: number;
}): { payoff: number; interestPortion: number } {
  const { outstandingPrincipal, annualRatePct, method, remainingMonths } = params;
  if (method === "reducing") {
    const interest = round2((outstandingPrincipal * annualRatePct) / (12 * 100));
    return { payoff: round2(outstandingPrincipal + interest), interestPortion: interest };
  }
  // flat — remaining interest = P0 * r * remainingMonths / 12 (approx on original principal share)
  const interest = round2((outstandingPrincipal * annualRatePct * remainingMonths) / (12 * 100));
  return { payoff: round2(outstandingPrincipal + interest), interestPortion: interest };
}

export interface EligibilityInput {
  requestedAmount: number;
  requestedTenure: number;
  kycStatus: string | null;
  activeLoansCount: number;
  overdueEmiCount: number;
  config: LoanConfig;
}

export interface EligibilityResult {
  eligible: boolean;
  checks: { rule: string; ok: boolean; detail: string }[];
}

export function checkEligibility(input: EligibilityInput): EligibilityResult {
  const { requestedAmount, requestedTenure, kycStatus, activeLoansCount, overdueEmiCount, config } = input;
  const kycOrder = ["pending", "submitted", "rejected", "verified"];
  const kycOk =
    kycStatus === config.min_kyc ||
    (config.min_kyc === "verified" && kycStatus === "verified") ||
    (config.min_kyc === "submitted" && ["submitted", "verified"].includes(kycStatus ?? "")) ||
    config.min_kyc === "pending";
  const checks = [
    {
      rule: "Amount within limit",
      ok: requestedAmount > 0 && requestedAmount <= config.max_amount,
      detail: `Requested ₹${requestedAmount} · max ₹${config.max_amount}`,
    },
    {
      rule: "Tenure within limit",
      ok: requestedTenure > 0 && requestedTenure <= config.max_tenure_months,
      detail: `Requested ${requestedTenure} mo · max ${config.max_tenure_months} mo`,
    },
    {
      rule: `KYC ≥ ${config.min_kyc}`,
      ok: kycOk,
      detail: `Current: ${kycStatus ?? "unknown"}`,
    },
    {
      rule: "No overdue EMIs",
      ok: overdueEmiCount === 0,
      detail: `${overdueEmiCount} overdue installment(s)`,
    },
    {
      rule: config.allow_multiple_active ? "Multiple active allowed" : "No other active loan",
      ok: config.allow_multiple_active ? true : activeLoansCount === 0,
      detail: `${activeLoansCount} active loan(s)`,
    },
  ];
  // silence unused
  void kycOrder;
  return { eligible: checks.every((c) => c.ok), checks };
}

/** Compute penalty for an overdue installment given config. */
export function computePenalty(params: {
  amount: number;
  dueDate: string;
  todayIso: string;
  config: LoanConfig;
}): number {
  const { amount, dueDate, todayIso, config } = params;
  const due = new Date(dueDate).getTime();
  const today = new Date(todayIso).getTime();
  const daysLate = Math.floor((today - due) / (1000 * 60 * 60 * 24));
  if (daysLate <= config.penalty_grace_days) return 0;
  const overdueDays = daysLate - config.penalty_grace_days;
  const pct = (amount * config.penalty_pct_per_day * overdueDays) / 100;
  return round2(config.penalty_flat + pct);
}
