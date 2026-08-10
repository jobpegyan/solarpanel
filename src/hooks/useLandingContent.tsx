import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_LANDING_CONTENT,
  LANDING_CONTENT_KEY,
  mergeLandingContent,
  type LandingContent,
} from "@/lib/landing-content";

const LandingContentContext = createContext<LandingContent>(DEFAULT_LANDING_CONTENT);

export function useLandingContentQuery() {
  return useQuery({
    queryKey: ["landing-content"],
    queryFn: async () => {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", LANDING_CONTENT_KEY)
        .maybeSingle();
      return mergeLandingContent(data?.value);
    },
    initialData: DEFAULT_LANDING_CONTENT,
  });
}

export function LandingContentProvider({ children }: { children: ReactNode }) {
  const { data } = useLandingContentQuery();
  return (
    <LandingContentContext.Provider value={data ?? DEFAULT_LANDING_CONTENT}>
      {children}
    </LandingContentContext.Provider>
  );
}

export function useLandingContent(): LandingContent {
  return useContext(LandingContentContext);
}

/** Resolve a stored image reference (storage path in `site-assets`, or a full URL) to a usable src. */
export function useSiteImage(ref: string | undefined | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (!ref) {
      setUrl(null);
      return;
    }
    if (/^https?:\/\//.test(ref)) {
      setUrl(ref);
      return;
    }
    supabase.storage
      .from("site-assets")
      .createSignedUrl(ref, 60 * 60 * 24)
      .then(({ data }) => {
        if (active) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [ref]);
  return url;
}
