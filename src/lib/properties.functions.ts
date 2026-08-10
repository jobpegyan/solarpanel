import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  computePropertyPenalty,
  generatePropertySchedule,
  makeReceiptNo,
  round2,
  DEFAULT_PROPERTY_SETTINGS,
  type PenaltyType,
  type PropertyInterestMethod,
  type InstallmentFrequency,
} from "@/lib/property-utils";

type Ctx = { supabase: any; userId: string };

async function assertAdmin(context: Ctx) {
  const { data: isAdmin, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!isAdmin) throw new Error("Forbidden: admins only");
}

async function notify(
  db: any,
  userId: string,
  title: string,
  body: string,
  kind = "info",
  link?: string,
) {
  await db.from("property_notifications").insert({
    user_id: userId,
    title,
    body,
    kind,
    link: link ?? null,
  });
}

async function audit(
  db: any,
  actorId: string,
  action: string,
  entity: string,
  entityId: string | null,
  meta: Record<string, unknown> = {},
) {
  await db.from("property_audit_logs").insert({
    actor_id: actorId,
    action,
    entity,
    entity_id: entityId,
    meta,
  });
}

async function loadSettings(db: any) {
  const { data } = await db
    .from("app_settings")
    .select("value")
    .eq("key", "property_settings")
    .maybeSingle();
  return { ...DEFAULT_PROPERTY_SETTINGS, ...((data?.value as Record<string, unknown>) ?? {}) };
}

/* ------------------------------------------------------------------ */
/* Booking review                                                      */
/* ------------------------------------------------------------------ */

export const reviewPropertyBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        decision: z.enum(["approved", "rejected", "cancelled"]),
        adminNote: z.string().trim().max(1000).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const db = (context as Ctx).supabase;

    const { data: booking, error: bErr } = await db
      .from("property_bookings")
      .select("*, properties(id, name, code)")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (bErr || !booking) return { ok: false as const, error: bErr?.message ?? "Booking not found" };

    const { error } = await db
      .from("property_bookings")
      .update({
        status: data.decision,
        admin_note: data.adminNote ?? null,
        reviewed_by: (context as Ctx).userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.bookingId);
    if (error) return { ok: false as const, error: error.message };

    if (data.decision === "approved") {
      await db.from("properties").update({ status: "booked" }).eq("id", booking.property_id);
    } else {
      const { data: others } = await db
        .from("property_bookings")
        .select("id")
        .eq("property_id", booking.property_id)
        .eq("status", "approved");
      if (!others?.length) {
        await db.from("properties").update({ status: "available" }).eq("id", booking.property_id);
      }
    }

    const label = booking.properties?.name ?? "Property";
    await notify(
      db,
      booking.buyer_id,
      `Booking ${data.decision}`,
      `Your booking for ${label} was ${data.decision}.${data.adminNote ? ` Note: ${data.adminNote}` : ""}`,
      data.decision === "approved" ? "success" : "warning",
    );
    await audit(db, (context as Ctx).userId, `booking.${data.decision}`, "property_bookings", data.bookingId);

    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Sale + installment schedule                                         */
/* ------------------------------------------------------------------ */

const saleInput = z.object({
  property_id: z.string().uuid(),
  buyer_id: z.string().uuid(),
  booking_id: z.string().uuid().optional().nullable(),
  sale_price: z.number().nonnegative(),
  booking_amount: z.number().nonnegative().default(0),
  down_payment: z.number().nonnegative().default(0),
  interest_rate: z.number().min(0).max(100).default(0),
  interest_method: z.enum(["reducing", "flat", "simple"]),
  frequency: z.enum(["monthly", "quarterly", "half_yearly", "yearly", "custom"]),
  custom_interval_months: z.number().int().min(1).max(60).optional().nullable(),
  tenure_count: z.number().int().min(1).max(600),
  processing_fee: z.number().nonnegative().default(0),
  penalty_type: z.enum([
    "fixed_daily",
    "fixed_weekly",
    "fixed_monthly",
    "fixed_once",
    "percent_daily",
    "percent_once",
  ]),
  penalty_value: z.number().nonnegative().default(0),
  grace_days: z.number().int().min(0).max(365).default(0),
  discount: z.number().nonnegative().default(0),
  start_date: z.string().min(10).max(10),
  agreement_no: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const createPropertySale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => saleInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const db = (context as Ctx).supabase;

    const financed = round2(
      data.sale_price - data.booking_amount - data.down_payment - data.discount,
    );
    if (financed < 0) return { ok: false as const, error: "Down payment exceeds sale price" };

    const schedule = generatePropertySchedule({
      principal: financed,
      annualRatePct: data.interest_rate,
      periods: data.tenure_count,
      frequency: data.frequency as InstallmentFrequency,
      customIntervalMonths: data.custom_interval_months ?? null,
      method: data.interest_method as PropertyInterestMethod,
      startDate: data.start_date,
    });

    const { data: sale, error } = await db
      .from("property_sales")
      .insert({
        property_id: data.property_id,
        buyer_id: data.buyer_id,
        booking_id: data.booking_id ?? null,
        sale_price: data.sale_price,
        booking_amount: data.booking_amount,
        down_payment: data.down_payment,
        financed_amount: financed,
        interest_rate: data.interest_rate,
        interest_method: data.interest_method,
        frequency: data.frequency,
        custom_interval_months: data.custom_interval_months ?? null,
        tenure_count: data.tenure_count,
        installment_amount: schedule[0]?.amount ?? 0,
        processing_fee: data.processing_fee,
        penalty_type: data.penalty_type,
        penalty_value: data.penalty_value,
        grace_days: data.grace_days,
        discount: data.discount,
        start_date: data.start_date,
        agreement_no: data.agreement_no ?? null,
        notes: data.notes ?? null,
      })
      .select("id")
      .single();
    if (error || !sale) return { ok: false as const, error: error?.message ?? "Failed to create sale" };

    if (schedule.length) {
      const { error: iErr } = await db.from("property_installments").insert(
        schedule.map((row) => ({
          sale_id: sale.id,
          buyer_id: data.buyer_id,
          installment_no: row.installment_no,
          due_date: row.due_date,
          amount: row.amount,
          principal_component: row.principal_component,
          interest_component: row.interest_component,
        })),
      );
      if (iErr) return { ok: false as const, error: iErr.message };
    }

    const ledger: Record<string, unknown>[] = [
      {
        sale_id: sale.id,
        buyer_id: data.buyer_id,
        entry_date: data.start_date,
        entry_type: "booking",
        description: "Agreed sale value",
        debit: data.sale_price,
        credit: 0,
      },
    ];
    if (data.booking_amount > 0)
      ledger.push({
        sale_id: sale.id,
        buyer_id: data.buyer_id,
        entry_date: data.start_date,
        entry_type: "down_payment",
        description: "Booking amount received",
        debit: 0,
        credit: data.booking_amount,
      });
    if (data.down_payment > 0)
      ledger.push({
        sale_id: sale.id,
        buyer_id: data.buyer_id,
        entry_date: data.start_date,
        entry_type: "down_payment",
        description: "Down payment received",
        debit: 0,
        credit: data.down_payment,
      });
    if (data.discount > 0)
      ledger.push({
        sale_id: sale.id,
        buyer_id: data.buyer_id,
        entry_date: data.start_date,
        entry_type: "discount",
        description: "Discount allowed",
        debit: 0,
        credit: data.discount,
      });
    if (data.processing_fee > 0)
      ledger.push({
        sale_id: sale.id,
        buyer_id: data.buyer_id,
        entry_date: data.start_date,
        entry_type: "adjustment",
        description: "Processing fee",
        debit: data.processing_fee,
        credit: 0,
      });
    await db.from("property_ledger_entries").insert(ledger);

    await db.from("properties").update({ status: "sold" }).eq("id", data.property_id);
    if (data.booking_id) {
      await db.from("property_bookings").update({ status: "approved" }).eq("id", data.booking_id);
    }

    await notify(
      db,
      data.buyer_id,
      "Agreement ready",
      `Your property sale has been registered. ${schedule.length} installment(s) scheduled.`,
      "success",
    );
    await audit(db, (context as Ctx).userId, "sale.create", "property_sales", sale.id, {
      financed,
    });

    return { ok: true as const, id: sale.id as string };
  });

/* ------------------------------------------------------------------ */
/* Payments                                                            */
/* ------------------------------------------------------------------ */

export const recordPropertyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        sale_id: z.string().uuid(),
        installment_id: z.string().uuid().optional().nullable(),
        amount: z.number().positive(),
        payment_date: z.string().min(10).max(10),
        payment_type: z.enum([
          "booking",
          "down_payment",
          "installment",
          "penalty",
          "prepayment",
          "other",
        ]),
        mode: z.string().trim().max(40).optional().nullable(),
        reference: z.string().trim().max(80).optional().nullable(),
        notes: z.string().trim().max(1000).optional().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const db = (context as Ctx).supabase;
    const settings = await loadSettings(db);

    const { data: sale, error: sErr } = await db
      .from("property_sales")
      .select("*")
      .eq("id", data.sale_id)
      .maybeSingle();
    if (sErr || !sale) return { ok: false as const, error: sErr?.message ?? "Sale not found" };

    let principal = 0;
    let interest = 0;
    let penalty = 0;

    if (data.installment_id) {
      const { data: inst } = await db
        .from("property_installments")
        .select("*")
        .eq("id", data.installment_id)
        .maybeSingle();
      if (!inst) return { ok: false as const, error: "Installment not found" };

      const outstanding = round2(
        Number(inst.amount) + Number(inst.penalty_amount) - Number(inst.paid_amount),
      );
      let left = data.amount;
      penalty = Math.min(left, Number(inst.penalty_amount));
      left = round2(left - penalty);
      interest = Math.min(left, Number(inst.interest_component));
      left = round2(left - interest);
      principal = round2(Math.max(0, left));

      const newPaid = round2(Number(inst.paid_amount) + data.amount);
      const fullyPaid = newPaid + 0.5 >= round2(Number(inst.amount) + Number(inst.penalty_amount));
      await db
        .from("property_installments")
        .update({
          paid_amount: newPaid,
          paid_date: fullyPaid ? data.payment_date : inst.paid_date,
          status: fullyPaid ? "paid" : "partial",
        })
        .eq("id", inst.id);
      void outstanding;
    } else {
      principal = data.amount;
    }

    const { count } = await db
      .from("property_payments")
      .select("*", { count: "exact", head: true });
    const receiptNo = makeReceiptNo(settings.receipt_prefix, (count ?? 0) + 1);

    const { error: pErr } = await db.from("property_payments").insert({
      sale_id: data.sale_id,
      buyer_id: sale.buyer_id,
      installment_id: data.installment_id ?? null,
      payment_date: data.payment_date,
      amount: data.amount,
      principal_component: principal,
      interest_component: interest,
      penalty_component: penalty,
      payment_type: data.payment_type,
      mode: data.mode ?? null,
      reference: data.reference ?? null,
      receipt_no: receiptNo,
      notes: data.notes ?? null,
      created_by: (context as Ctx).userId,
    });
    if (pErr) return { ok: false as const, error: pErr.message };

    await db.from("property_ledger_entries").insert({
      sale_id: data.sale_id,
      buyer_id: sale.buyer_id,
      entry_date: data.payment_date,
      entry_type: "payment",
      description: `Payment received (${receiptNo})`,
      debit: 0,
      credit: data.amount,
    });

    // close the sale when nothing is left pending
    const { data: pending } = await db
      .from("property_installments")
      .select("id")
      .eq("sale_id", data.sale_id)
      .neq("status", "paid")
      .neq("status", "waived");
    if (!pending?.length) {
      await db.from("property_sales").update({ status: "completed" }).eq("id", data.sale_id);
    }

    await notify(
      db,
      sale.buyer_id,
      "Payment received",
      `We received your payment. Receipt ${receiptNo}.`,
      "success",
    );
    await audit(db, (context as Ctx).userId, "payment.record", "property_sales", data.sale_id, {
      amount: data.amount,
      receiptNo,
    });

    return { ok: true as const, receipt_no: receiptNo };
  });

/* ------------------------------------------------------------------ */
/* Penalty engine                                                      */
/* ------------------------------------------------------------------ */

export const applyPropertyPenalties = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ sale_id: z.string().uuid().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const db = (context as Ctx).supabase;
    const today = new Date().toISOString().slice(0, 10);

    let saleQuery = db.from("property_sales").select("*").eq("status", "active");
    if (data.sale_id) saleQuery = saleQuery.eq("id", data.sale_id);
    const { data: sales, error } = await saleQuery;
    if (error) return { ok: false as const, error: error.message };

    let updated = 0;
    for (const sale of sales ?? []) {
      const { data: rows } = await db
        .from("property_installments")
        .select("*")
        .eq("sale_id", sale.id)
        .in("status", ["pending", "partial", "overdue"])
        .lt("due_date", today);

      for (const inst of rows ?? []) {
        const penalty = computePropertyPenalty({
          installmentAmount: Number(inst.amount),
          dueDate: inst.due_date,
          todayIso: today,
          penaltyType: sale.penalty_type as PenaltyType,
          penaltyValue: Number(sale.penalty_value),
          graceDays: Number(sale.grace_days),
        });
        const changed =
          round2(penalty) !== round2(Number(inst.penalty_amount)) || inst.status === "pending";
        if (!changed) continue;

        await db
          .from("property_installments")
          .update({
            penalty_amount: penalty,
            status: Number(inst.paid_amount) > 0 ? "partial" : "overdue",
          })
          .eq("id", inst.id);

        if (penalty > Number(inst.penalty_amount)) {
          await db.from("property_ledger_entries").insert({
            sale_id: sale.id,
            buyer_id: sale.buyer_id,
            entry_date: today,
            entry_type: "penalty",
            description: `Late fee on installment #${inst.installment_no}`,
            debit: round2(penalty - Number(inst.penalty_amount)),
            credit: 0,
          });
          await notify(
            db,
            sale.buyer_id,
            "Late fee applied",
            `A late fee has been added to installment #${inst.installment_no}.`,
            "warning",
          );
        }
        updated += 1;
      }
    }

    await audit(db, (context as Ctx).userId, "penalty.run", "property_sales", data.sale_id ?? null, {
      updated,
    });
    return { ok: true as const, updated };
  });

/* ------------------------------------------------------------------ */
/* Document review                                                     */
/* ------------------------------------------------------------------ */

export const reviewPropertyDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["approved", "rejected", "reupload_requested"]),
        review_notes: z.string().trim().max(1000).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const db = (context as Ctx).supabase;

    const { data: doc, error } = await db
      .from("property_documents")
      .update({
        status: data.status,
        review_notes: data.review_notes ?? null,
        reviewed_by: (context as Ctx).userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select("owner_id, title")
      .maybeSingle();
    if (error) return { ok: false as const, error: error.message };

    if (doc) {
      await notify(
        db,
        doc.owner_id,
        `Document ${data.status.replace("_", " ")}`,
        `${doc.title}: ${data.status.replace("_", " ")}.${data.review_notes ? ` ${data.review_notes}` : ""}`,
        data.status === "approved" ? "success" : "warning",
      );
    }
    await audit(db, (context as Ctx).userId, `document.${data.status}`, "property_documents", data.id);
    return { ok: true as const };
  });

/* ------------------------------------------------------------------ */
/* Installment due reminders                                           */
/* ------------------------------------------------------------------ */

export const sendDueReminders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ withinDays: z.number().int().min(1).max(60).default(7) }).parse(data ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const db = (context as Ctx).supabase;
    const today = new Date();
    const until = new Date(today.getTime() + data.withinDays * 86400000)
      .toISOString()
      .slice(0, 10);

    const { data: rows, error } = await db
      .from("property_installments")
      .select("id, buyer_id, installment_no, due_date, amount")
      .in("status", ["pending", "partial"])
      .gte("due_date", today.toISOString().slice(0, 10))
      .lte("due_date", until);
    if (error) return { ok: false as const, error: error.message };

    for (const r of rows ?? []) {
      await notify(
        db,
        r.buyer_id,
        "Installment due soon",
        `Installment #${r.installment_no} of ${r.amount} is due on ${r.due_date}.`,
        "info",
      );
    }
    return { ok: true as const, sent: rows?.length ?? 0 };
  });
