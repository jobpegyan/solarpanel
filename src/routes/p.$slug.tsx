import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getPublicProperty } from "@/lib/public-property.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { formatMoney } from "@/lib/property-utils";
import { MapPin, Ruler, IndianRupee, Building2 } from "lucide-react";

export const Route = createFileRoute("/p/$slug")({
  loader: async ({ params }) => {
    const res = await getPublicProperty({ data: { slug: params.slug } });
    if (!res.ok) throw notFound();
    return res;
  },
  head: ({ loaderData }) => {
    const p = loaderData?.property;
    const title = p ? `${p.name} · ${p.code} — Property for Sale` : "Property for Sale";
    const description = p
      ? `${p.type ?? "Property"} of ${p.area_sqft} sq.ft at ${formatMoney(p.price_per_sqft)}/sq.ft. Total value ${formatMoney(p.total_price)}. Flexible installment plans available.`
      : "View property details, pricing and installment options.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  errorComponent: () => (
    <div className="flex min-h-screen items-center justify-center p-6 text-center">
      <p className="text-muted-foreground">This property page could not be loaded.</p>
    </div>
  ),
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Property not available</h1>
      <p className="text-muted-foreground">This listing is private or no longer shared.</p>
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </div>
  ),
  component: PublicPropertyPage,
});

function PublicPropertyPage() {
  const { property, images } = Route.useLoaderData();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link to="/">
            <Logo />
          </Link>
          <Badge variant="secondary" className="capitalize">
            {property.status}
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
        <div>
          <p className="text-sm font-medium text-primary">{property.type ?? "Property"}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            {property.name}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-4 w-4" /> {property.code}
            </span>
            {property.building && <span>{property.building}</span>}
            {property.floor && <span>Floor {property.floor}</span>}
            {property.unit_number && <span>Unit {property.unit_number}</span>}
          </p>
        </div>

        {images.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(images as string[]).map((src: string, i: number) => (
              <img
                key={src}
                src={src}
                alt={`${property.name} photo ${i + 1}`}
                loading="lazy"
                className={`w-full rounded-xl border border-border object-cover ${i === 0 ? "sm:col-span-2 h-72 sm:h-96" : "h-48"}`}
              />
            ))}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat icon={<Ruler className="h-4 w-4" />} label="Area" value={`${property.area_sqft} sq.ft`} />
          <Stat
            icon={<IndianRupee className="h-4 w-4" />}
            label="Rate"
            value={`${formatMoney(property.price_per_sqft)} / sq.ft`}
          />
          <Stat
            icon={<IndianRupee className="h-4 w-4" />}
            label="Total price"
            value={formatMoney(property.total_price)}
          />
        </div>

        {property.description && (
          <Card>
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold">About this property</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                {property.description}
              </p>
            </CardContent>
          </Card>
        )}

        {property.amenities.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <h2 className="text-lg font-semibold">Amenities</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {(property.amenities as string[]).map((a: string) => (
                  <Badge key={a} variant="secondary">
                    {a}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="grid gap-4 p-6 sm:grid-cols-3">
            <div>
              <p className="text-sm text-muted-foreground">Booking amount</p>
              <p className="text-lg font-semibold">{formatMoney(property.booking_amount)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Minimum down payment</p>
              <p className="text-lg font-semibold">{formatMoney(property.min_down_payment)}</p>
            </div>
            {property.address && (
              <div>
                <p className="text-sm text-muted-foreground">Location</p>
                <p className="inline-flex items-start gap-1 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {property.address}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/auth">Sign in to book this property</Link>
          </Button>
          <Button variant="outline" size="lg" onClick={() => window.print()}>
            Print / Save PDF
          </Button>
        </div>
      </main>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {icon} {label}
        </p>
        <p className="mt-2 text-xl font-semibold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  );
}
