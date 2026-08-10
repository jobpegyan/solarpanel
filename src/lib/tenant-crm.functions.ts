import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(context: { supabase: any; userId: string }) {
  const { data: isAdmin, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!isAdmin) throw new Error("Forbidden: admins only");
}

const optStr = z.string().trim().max(500).optional().or(z.literal(""));
const optShort = z.string().trim().max(120).optional().or(z.literal(""));
const optLong = z.string().trim().max(2000).optional().or(z.literal(""));

const crmInput = z.object({
  id: z.string().uuid(),
  nominee_name: optShort,
  nominee_relation: optShort,
  nominee_phone: z.string().trim().max(20).optional().or(z.literal("")),
  company_name: optShort,
  office_address: optStr,
  reference_person_name: optShort,
  reference_person_phone: z.string().trim().max(20).optional().or(z.literal("")),
  reference_person_relation: optShort,
  blacklisted: z.boolean().optional(),
  blacklist_notes: optLong,
  previous_rental_history: optLong,
  kyc_status: z.enum(["pending", "verified", "rejected"]).optional(),
  occupation: optShort,
});

const nullify = (v: string | undefined) => (v && v.length > 0 ? v : null);

export const updateTenantCrm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => crmInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const patch: {
      nominee_name?: string | null;
      nominee_relation?: string | null;
      nominee_phone?: string | null;
      company_name?: string | null;
      office_address?: string | null;
      reference_person_name?: string | null;
      reference_person_phone?: string | null;
      reference_person_relation?: string | null;
      blacklist_notes?: string | null;
      previous_rental_history?: string | null;
      occupation?: string | null;
      blacklisted?: boolean;
      kyc_status?: "pending" | "verified" | "rejected";
    } = {};
    const strFields = [
      "nominee_name",
      "nominee_relation",
      "nominee_phone",
      "company_name",
      "office_address",
      "reference_person_name",
      "reference_person_phone",
      "reference_person_relation",
      "blacklist_notes",
      "previous_rental_history",
      "occupation",
    ] as const;
    for (const f of strFields) {
      if (data[f] !== undefined) patch[f] = nullify(data[f] as string | undefined);
    }
    if (data.blacklisted !== undefined) patch.blacklisted = data.blacklisted;
    if (data.kyc_status !== undefined) patch.kyc_status = data.kyc_status;

    const { error } = await supabaseAdmin.from("profiles").update(patch).eq("id", data.id);

    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

const familyCreate = z.object({
  tenant_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  relation: z.string().trim().max(60).optional().or(z.literal("")),
  age: z.number().int().min(0).max(150).optional().nullable(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const addFamilyMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => familyCreate.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("tenant_family_members").insert({
      tenant_id: data.tenant_id,
      name: data.name,
      relation: nullify(data.relation),
      age: data.age ?? null,
      phone: nullify(data.phone),
      notes: nullify(data.notes),
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

const familyUpdate = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  relation: z.string().trim().max(60).optional().or(z.literal("")),
  age: z.number().int().min(0).max(150).optional().nullable(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const updateFamilyMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => familyUpdate.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const patch: {
      name?: string;
      relation?: string | null;
      age?: number | null;
      phone?: string | null;
      notes?: string | null;
    } = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.relation !== undefined) patch.relation = nullify(data.relation);
    if (data.age !== undefined) patch.age = data.age;
    if (data.phone !== undefined) patch.phone = nullify(data.phone);
    if (data.notes !== undefined) patch.notes = nullify(data.notes);
    const { error } = await context.supabase
      .from("tenant_family_members")
      .update(patch)
      .eq("id", data.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

const familyDelete = z.object({ id: z.string().uuid() });
export const deleteFamilyMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => familyDelete.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("tenant_family_members")
      .delete()
      .eq("id", data.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });
