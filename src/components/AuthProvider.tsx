import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

const canForwardAuthTo = (url: URL) =>
  url.hostname === "popkidhost.onrender.com" ||
  url.hostname.endsWith(".lovable.app") ||
  url.hostname === "localhost" ||
  url.hostname === "127.0.0.1";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setLoading(false);
    });
    const loadSession = async () => {
      const hash = typeof window !== "undefined" ? new URLSearchParams(window.location.hash.slice(1)) : null;
      const accessToken = hash?.get("access_token");
      const refreshToken = hash?.get("refresh_token");

      if (accessToken && refreshToken) {
        const returnTo = new URLSearchParams(window.location.search).get("return_to");
        if (returnTo) {
          try {
            const target = new URL(returnTo);
            if (target.origin !== window.location.origin && canForwardAuthTo(target)) {
              window.location.replace(`${target.origin}${target.pathname}${target.search}${window.location.hash}`);
              return;
            }
          } catch {
            // Ignore malformed return targets and continue signing in on this origin.
          }
        }

        const { data } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        setSession(data.session);
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      } else {
        const { data } = await supabase.auth.getSession();
        setSession(data.session);
      }
      setLoading(false);
    };
    loadSession();
    return () => sub.subscription.unsubscribe();
  }, []);

  // Install a fetch interceptor that attaches the Supabase access token to
  // server-function requests (TanStack Start RPC endpoints under /_serverFn/).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const w = window as unknown as { __nh_fetch_patched?: boolean; fetch: typeof fetch };
    if (w.__nh_fetch_patched) return;
    w.__nh_fetch_patched = true;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      try {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const isServerFn =
          url.includes("/_serverFn/") || url.includes("_serverFn");
        if (isServerFn) {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          if (token) {
            const headers = new Headers(init?.headers || {});
            if (!headers.has("authorization")) {
              headers.set("authorization", `Bearer ${token}`);
            }
            return originalFetch(input as RequestInfo, { ...init, headers });
          }
        }
      } catch {
        // fall through
      }
      return originalFetch(input as RequestInfo, init);
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <Ctx.Provider value={{ user: session?.user ?? null, session, loading, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
