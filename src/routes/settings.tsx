import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ShieldCheck, Sparkles } from "lucide-react";

export const Route = createFileRoute("/settings")({
  component: Settings,
  head: () => ({ meta: [{ title: "Settings · NeonHost" }] }),
});

function Settings() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
    }
  }, [user, authLoading, navigate]);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="container mx-auto max-w-2xl px-4 py-10">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
        </Button>

        <h1 className="font-display text-3xl font-bold">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your NeonHost account
        </p>

        <div className="mt-8 rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow shrink-0">
              <ShieldCheck className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-xl font-semibold">Hosting</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-success/20 px-2 py-0.5 text-xs font-medium text-success">
                  <Sparkles className="h-3 w-3" />
                  Managed
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Hosting infrastructure is managed by NeonHost — no API keys, no
                configuration. Just paste your session ID on the Deploy page
                and we handle the rest.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-surface/30 p-6">
          <h3 className="font-display font-semibold">Account</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as{" "}
            <span className="font-mono text-foreground">{user?.email}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
