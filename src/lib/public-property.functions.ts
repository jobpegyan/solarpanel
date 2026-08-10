import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Public, read-only view of a shared property page. No auth required. */
export const getPublicProperty = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: z.string().min(1).max(80) }).parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: property, error } = await supabaseAdmin
      .from("properties")
      .select(
        "id, name, code, building, floor, unit_number, address, description, area_sqft, price_per_sqft, total_price, booking_amount, min_down_payment, status, amenities, gallery, is_public, is_archived, property_types(name)",
      )
      .eq("public_slug", data.slug)
      .maybeSingle();

    if (error || !property || !property.is_public || property.is_archived) {
      return { ok: false as const };
    }

    const paths = Array.isArray(property.gallery) ? (property.gallery as string[]) : [];
    const images: string[] = [];
    for (const p of paths.slice(0, 12)) {
      const { data: signed } = await supabaseAdmin.storage
        .from("property-media")
        .createSignedUrl(p, 60 * 60 * 24 * 7);
      if (signed?.signedUrl) images.push(signed.signedUrl);
    }

    return {
      ok: true as const,
      property: {
        name: property.name,
        code: property.code,
        type: property.property_types?.name ?? null,
        building: property.building,
        floor: property.floor,
        unit_number: property.unit_number,
        address: property.address,
        description: property.description,
        area_sqft: Number(property.area_sqft),
        price_per_sqft: Number(property.price_per_sqft),
        total_price: Number(property.total_price),
        booking_amount: Number(property.booking_amount),
        min_down_payment: Number(property.min_down_payment),
        status: property.status,
        amenities: (property.amenities as string[]) ?? [],
      },
      images,
    };
  });
