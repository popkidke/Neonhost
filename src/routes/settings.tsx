import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveHerokuKey, getProfile } from "@/server/heroku.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, KeyRound, Loader2, ExternalLink, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/settings")({
  component: Settings,
  head: () => ({ meta: [{ title: "Settings · NeonHost" }] }),
});

function Settings() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [apiKey, setApiKey] = useState("");
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  const save = useServerFn(saveHerokuKey);
  const profile = useServerFn(getProfile);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
      return;
    }
    if (user) profile({}).then((p) => setHasKey(p.hasHerokuKey));
  }, [user, authLoading, navigate, profile]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await save({ data: { apiKey: apiKey.trim() } });
      if (r.ok) {
        toast.success(`Heroku account verified: ${r.email}`);
        setHasKey(true);
        setApiKey("");
      } else {
        toast.error(r.error);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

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
        <p className="mt-1 text-sm text-muted-foreground">Manage your Heroku integration</p>

        <div className="mt-8 rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow shrink-0">
              <KeyRound className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-semibold">Heroku API Key</h2>
                {hasKey && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/20 px-2 py-0.5 text-xs font-medium text-success">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                We use this to deploy bots to <strong>your</strong> Heroku account. The key is
                stored encrypted and never exposed to other users.
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="key">API Key</Label>
              <Textarea
                id="key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="HRKU-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                rows={3}
                required
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Get your key from{" "}
                <a
                  href="https://dashboard.heroku.com/account"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline inline-flex items-center gap-1"
                >
                  Heroku Account Settings <ExternalLink className="h-3 w-3" />
                </a>{" "}
                → API Key → Reveal
              </p>
            </div>

            <Button type="submit" variant="hero" disabled={saving || !apiKey}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying…
                </>
              ) : hasKey ? (
                "Update API key"
              ) : (
                "Save API key"
              )}
            </Button>
          </form>
        </div>

        <div className="mt-6 rounded-2xl border border-border bg-surface/30 p-6">
          <h3 className="font-display font-semibold">Account</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Signed in as <span className="font-mono text-foreground">{user?.email}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
