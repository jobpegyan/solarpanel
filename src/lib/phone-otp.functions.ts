import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SMSALERT_URL = "https://www.smsalert.co.in/api/push.json";

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D+/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return null;
}

async function pushSms(mobileno: string, text: string) {
  const apiKey = process.env.SMSALERT_API_KEY;
  if (!apiKey) return { ok: false as const, error: "SMSALERT_API_KEY not configured" };
  const sender = process.env.SMSALERT_SENDER_ID || "SMSALT";
  const body = new URLSearchParams({ apikey: apiKey, sender, mobileno, text });
  try {
    const res = await fetch(SMSALERT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const responseText = await res.text();
    if (!res.ok) return { ok: false as const, error: `Provider ${res.status}: ${responseText}` };
    return { ok: true as const, response: responseText };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
  }
}

export const sendPhoneOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ phone: z.string().min(6).max(20) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const mobileno = normalizePhone(data.phone);
    if (!mobileno) return { ok: false as const, error: "Invalid phone number" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Rate-limit: max 3 unverified sends per user in last 10 min
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("phone_otps")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .gte("created_at", tenMinAgo);
    if ((count ?? 0) >= 3) {
      return { ok: false as const, error: "Too many OTP requests. Please wait a few minutes." };
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expires_at = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error } = await supabaseAdmin.from("phone_otps").insert({
      user_id: context.userId,
      phone: mobileno,
      code,
      expires_at,
    });
    if (error) return { ok: false as const, error: error.message };

    const smsRes = await pushSms(
      mobileno,
      `Your verification code is ${code}. Valid for 10 minutes. Do not share this OTP.`,
    );
    if (!smsRes.ok) return { ok: false as const, error: smsRes.error };

    return { ok: true as const, phone: mobileno };
  });

export const verifyPhoneOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        phone: z.string().min(6).max(20),
        code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mobileno = normalizePhone(data.phone);
    if (!mobileno) return { ok: false as const, error: "Invalid phone number" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: rows, error: selErr } = await supabaseAdmin
      .from("phone_otps")
      .select("*")
      .eq("user_id", context.userId)
      .eq("phone", mobileno)
      .eq("verified", false)
      .order("created_at", { ascending: false })
      .limit(1);
    if (selErr) return { ok: false as const, error: selErr.message };

    const row = rows?.[0];
    if (!row) return { ok: false as const, error: "No pending OTP. Please request a new one." };

    if (new Date(row.expires_at).getTime() < Date.now()) {
      return { ok: false as const, error: "OTP expired. Please request a new one." };
    }
    if (row.attempts >= 5) {
      return { ok: false as const, error: "Too many attempts. Please request a new OTP." };
    }
    if (row.code !== data.code) {
      await supabaseAdmin
        .from("phone_otps")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
      return { ok: false as const, error: "Incorrect code" };
    }

    await supabaseAdmin.from("phone_otps").update({ verified: true }).eq("id", row.id);
    const { error: upErr } = await supabaseAdmin
      .from("profiles")
      .update({ phone: mobileno })
      .eq("id", context.userId);
    if (upErr) return { ok: false as const, error: upErr.message };

    return { ok: true as const, phone: mobileno };
  });
