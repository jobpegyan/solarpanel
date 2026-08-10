import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SMSALERT_URL = "https://www.smsalert.co.in/api/push.json";

const inputSchema = z.object({
  tenantId: z.string().uuid(),
  message: z.string().min(1).max(1000),
});

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D+/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits.length >= 10 ? digits : null;
}

export const sendLoanSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    // Only admins can trigger
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const apiKey = process.env.SMSALERT_API_KEY;
    if (!apiKey) return { ok: false, error: "SMSALERT_API_KEY not configured" };

    const sender = process.env.SMSALERT_SENDER_ID || "SMSALT";

    // Look up tenant phone (admin uses service role to read any profile)
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof, error: profErr } = await supabaseAdmin
      .from("profiles")
      .select("phone, full_name")
      .eq("id", data.tenantId)
      .maybeSingle();
    if (profErr) return { ok: false, error: profErr.message };
    if (!prof?.phone) return { ok: false, error: "Tenant phone not set" };

    const mobileno = normalizePhone(prof.phone);
    if (!mobileno) return { ok: false, error: "Invalid phone number" };

    const body = new URLSearchParams({
      apikey: apiKey,
      sender,
      mobileno,
      text: data.message,
    });

    try {
      const res = await fetch(SMSALERT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      const text = await res.text();
      if (!res.ok) {
        console.error("SMS Alert failed", res.status, text);
        return { ok: false as const, error: `Provider ${res.status}: ${text}` };
      }
      return { ok: true as const, response: text };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("SMS Alert network error", msg);
      return { ok: false, error: msg };
    }
  });
