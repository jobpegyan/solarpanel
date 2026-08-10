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

const createInput = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(72),
  full_name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

export const createBuyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => createInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (error || !created.user) {
      return { ok: false as const, error: error?.message || "Failed to create user" };
    }
    const uid = created.user.id;

    const { error: pErr } = await supabaseAdmin
      .from("profiles")
      .update({ full_name: data.full_name, phone: data.phone ? data.phone : null })
      .eq("id", uid);
    if (pErr) return { ok: false as const, error: pErr.message };

    // Replace the default 'tenant' role with 'buyer'
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid).eq("role", "tenant");
    const { error: rErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: uid, role: "buyer" as never });
    if (rErr) return { ok: false as const, error: rErr.message };

    return { ok: true as const, id: uid };
  });

const updateInput = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  occupation: z.string().trim().max(120).optional().or(z.literal("")),
});

export const updateBuyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => updateInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch: {
      full_name?: string;
      phone?: string | null;
      address?: string | null;
      occupation?: string | null;
    } = {};

    if (data.full_name !== undefined) patch.full_name = data.full_name;
    if (data.phone !== undefined) patch.phone = data.phone ? data.phone : null;
    if (data.address !== undefined) patch.address = data.address ? data.address : null;
    if (data.occupation !== undefined) patch.occupation = data.occupation ? data.occupation : null;
    const { error } = await supabaseAdmin.from("profiles").update(patch).eq("id", data.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

const deleteInput = z.object({ id: z.string().uuid() });

export const deleteBuyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => deleteInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.id === context.userId) {
      return { ok: false as const, error: "You cannot delete your own account" };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

/** List all users with the 'buyer' role (admin only) */
export const listBuyers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "buyer" as never);
    if (error) return { ok: false as const, error: error.message, buyers: [] };
    const ids = (roles ?? []).map((r: { user_id: string }) => r.user_id);
    if (ids.length === 0) return { ok: true as const, buyers: [] };
    const { data: profiles, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, phone, created_at")
      .in("id", ids)
      .order("created_at", { ascending: false });
    if (pErr) return { ok: false as const, error: pErr.message, buyers: [] };
    return { ok: true as const, buyers: profiles ?? [] };
  });
