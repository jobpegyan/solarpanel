import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Save, Upload, X, Plus, Trash2, Image as ImageIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { setAppSetting } from "@/lib/app-settings.functions";
import {
  DEFAULT_LANDING_CONTENT,
  LANDING_CONTENT_KEY,
  type LandingContent,
} from "@/lib/landing-content";
import { useLandingContentQuery, useSiteImage } from "@/hooks/useLandingContent";

export const Route = createFileRoute("/_authenticated/site-editor")({
  component: SiteEditorPage,
  head: () => ({
    meta: [
      { title: "Site Editor — Rentaro Admin" },
      {
        name: "description",
        content:
          "Edit the Rentaro marketing website content, hero image and contact details.",
      },
      { property: "og:title", content: "Site Editor — Rentaro Admin" },
      {
        property: "og:description",
        content: "Update landing page copy and images without touching code.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type Group = { title: string; fields: (keyof LandingContent)[]; long?: (keyof LandingContent)[] };

const GROUPS: Group[] = [
  {
    title: "Hero",
    fields: [
      "badge",
      "hero_title_prefix",
      "hero_title_highlight",
      "hero_title_suffix",
      "hero_subtitle",
      "cta_primary_label",
      "cta_secondary_label",
      "hero_note",
      "stat1_label",
      "stat1_value",
      "stat1_trend",
      "stat2_label",
      "stat2_value",
      "stat2_trend",
    ],
    long: ["hero_subtitle"],
  },
  { title: "Trust bar", fields: ["trust_title"] },
  {
    title: "Section headings",
    fields: [
      "features_eyebrow",
      "features_title",
      "how_eyebrow",
      "how_title",
      "showcase_eyebrow",
      "showcase_title",
      "benefits_eyebrow",
      "benefits_title",
      "calculator_eyebrow",
      "calculator_title",
      "testimonials_eyebrow",
      "testimonials_title",
      "faq_eyebrow",
      "faq_title",
      "contact_eyebrow",
      "contact_title",
    ],
  },
  {
    title: "Contact details",
    fields: [
      "contact_phone",
      "contact_phone_note",
      "contact_email",
      "contact_email_note",
      "contact_office",
      "contact_office_note",
      "contact_sales",
      "contact_sales_note",
    ],
  },
  {
    title: "Call to action & footer",
    fields: ["cta_band_title", "cta_band_subtitle", "cta_band_button", "footer_tagline"],
    long: ["cta_band_subtitle", "footer_tagline"],
  },
];

function label(key: string) {
  return key.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

function SiteEditorPage() {
  const { role, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: remote, isFetched } = useLandingContentQuery();

  const [form, setForm] = useState<LandingContent>(DEFAULT_LANDING_CONTENT);
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const heroPreview = useSiteImage(form.hero_image);

  useEffect(() => {
    if (!loading && role !== "admin") navigate({ to: "/" });
  }, [loading, role, navigate]);

  useEffect(() => {
    if (isFetched && remote && !hydrated) {
      setForm(remote);
      setHydrated(true);
    }
  }, [isFetched, remote, hydrated]);

  const dirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(remote ?? DEFAULT_LANDING_CONTENT),
    [form, remote],
  );

  const set = (key: keyof LandingContent, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function save(next?: LandingContent) {
    const payload = next ?? form;
    setSaving(true);
    try {
      const res = await setAppSetting({
        data: { key: LANDING_CONTENT_KEY, value: payload },
      });
      if (!res.ok) throw new Error(res.error);
      await queryClient.invalidateQueries({ queryKey: ["landing-content"] });
      toast.success("Landing page updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be under 10MB");
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `landing/hero-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("site-assets")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw error;
      const next = { ...form, hero_image: path };
      setForm(next);
      await save(next);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  if (loading || role !== "admin") {
    return (
      <div className="grid place-items-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Site editor</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Edit the public landing page content and hero image. Changes go live
            immediately.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setForm(DEFAULT_LANDING_CONTENT)}
            disabled={saving}
          >
            Reset to defaults
          </Button>
          <Button onClick={() => save()} disabled={saving || !dirty}>
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save changes
          </Button>
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Hero image</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload a screenshot or photo. Leave empty to show the built-in dashboard
          illustration.
        </p>
        <div className="mt-4 flex flex-wrap items-start gap-4">
          <div className="grid h-40 w-64 place-items-center overflow-hidden rounded-lg border border-border bg-secondary/40">
            {heroPreview ? (
              <img
                src={heroPreview}
                alt="Hero preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs text-muted-foreground">
                Default illustration
              </span>
            )}
          </div>
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
              }}
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                Upload image
              </Button>
              {form.hero_image && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const next = { ...form, hero_image: "" };
                    setForm(next);
                    void save(next);
                  }}
                  disabled={uploading || saving}
                >
                  <X className="mr-2 h-4 w-4" />
                  Remove
                </Button>
              )}
            </div>
            <div className="w-80 space-y-1">
              <Label htmlFor="hero_image">Or paste an image URL</Label>
              <Input
                id="hero_image"
                value={form.hero_image}
                onChange={(e) => set("hero_image", e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>
        </div>
      </section>

      {/* Landing Page Image Gallery Manager */}
      <GalleryManagerSection
        images={form.gallery_images ?? []}
        onChange={(nextImages) => {
          const next = { ...form, gallery_images: nextImages };
          setForm(next);
          void save(next);
        }}
      />

      {GROUPS.map((group) => (
        <section
          key={group.title}
          className="mt-6 rounded-xl border border-border bg-card p-5"
        >
          <h2 className="text-sm font-semibold">{group.title}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {group.fields.map((key) => {
              const isLong = group.long?.includes(key);
              return (
                <div
                  key={key}
                  className={`space-y-1 ${isLong ? "sm:col-span-2" : ""}`}
                >
                  <Label htmlFor={key}>{label(key)}</Label>
                  {isLong ? (
                    <Textarea
                      id={key}
                      rows={3}
                      value={form[key]}
                      onChange={(e) => set(key, e.target.value)}
                    />
                  ) : (
                    <Input
                      id={key}
                      value={form[key]}
                      onChange={(e) => set(key, e.target.value)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <div className="sticky bottom-4 mt-8 flex justify-end">
        <Button onClick={() => save()} disabled={saving || !dirty} size="lg">
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Save changes
        </Button>
      </div>
    </div>
  );
}

function GalleryManagerSection({
  images,
  onChange,
}: {
  images: string[];
  onChange: (next: string[]) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFilesUpload(files: FileList) {
    const validFiles = Array.from(files).filter(
      (f) => f.size <= 10 * 1024 * 1024,
    );
    if (validFiles.length === 0) {
      toast.error("Please select images under 10MB each");
      return;
    }

    setUploading(true);
    const newPaths: string[] = [];
    try {
      for (const file of validFiles) {
        const ext = file.name.split(".").pop() ?? "jpg";
        const path = `landing/gallery-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error } = await supabase.storage
          .from("site-assets")
          .upload(path, file, { upsert: true, contentType: file.type });
        if (error) throw error;
        newPaths.push(path);
      }
      onChange([...images, ...newPaths]);
      toast.success(`${newPaths.length} image(s) added to gallery`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleAddUrl() {
    if (!newUrl.trim()) return;
    onChange([...images, newUrl.trim()]);
    setNewUrl("");
    toast.success("Image URL added to gallery");
  }

  function handleRemove(index: number) {
    const next = [...images];
    next.splice(index, 1);
    onChange(next);
  }

  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            Landing Page Image Gallery
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Add photos of properties, galas, and key highlights to feature on the website.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleFilesUpload(e.target.files);
              }
            }}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="gap-2"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Upload Images
          </Button>
        </div>
      </div>

      {/* URL Add Box */}
      <div className="mt-4 flex max-w-md items-center gap-2">
        <Input
          placeholder="Paste image URL (https://...)"
          value={newUrl}
          onChange={(e) => setNewUrl(e.target.value)}
          className="h-8 text-xs"
        />
        <Button size="sm" variant="secondary" onClick={handleAddUrl} className="h-8 text-xs whitespace-nowrap">
          Add URL
        </Button>
      </div>

      {/* Image Grid */}
      <div className="mt-5">
        {images.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
            No gallery images added yet. Click "Upload Images" or paste a URL above.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {images.map((path, idx) => (
              <GalleryItemPreview
                key={`${path}-${idx}`}
                path={path}
                index={idx}
                onRemove={() => handleRemove(idx)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function GalleryItemPreview({
  path,
  index,
  onRemove,
}: {
  path: string;
  index: number;
  onRemove: () => void;
}) {
  const url = useSiteImage(path);
  return (
    <div className="group relative aspect-video overflow-hidden rounded-lg border border-border bg-secondary/30">
      {url ? (
        <img
          src={url}
          alt={`Gallery image ${index + 1}`}
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
        />
      ) : (
        <div className="grid h-full place-items-center text-xs text-muted-foreground">
          Loading...
        </div>
      )}
      <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 flex items-center justify-center gap-2">
        <Button
          size="icon"
          variant="destructive"
          className="h-7 w-7"
          title="Delete Image"
          onClick={onRemove}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
