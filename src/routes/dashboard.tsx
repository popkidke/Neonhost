import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { listDeployments, getProfile } from "@/server/heroku.functions";
import { useServerFn } from "@tanstack/react-start";
import {
  Rocket,
  Plus,
  KeyRound,
  Loader2,
  ExternalLink,
  Activity,
  AlertCircle,
} from "lucide-react";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
  head: () => ({ meta: [{ title: "Dashboard · NeonHost" }] }),
});

type Deployment = {
  id: string;
  app_name: string;
  status: string;
  web_url: string | null;
  created_at: string;
};

function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const list = useServerFn(listDeployments);
  const profile = useServerFn(getProfile);

  const refresh = useCallback(async () => {
    setLoadError(null);
    setLoading(true);
    try {
      const [{ deployments: d }, p] = await Promise.all([list({}), profile({})]);
      setDeployments(d as Deployment[]);
      setHasKey(p.hasHerokuKey);
    } catch (e) {
      console.error(e);
      setLoadError(
        e instanceof Error ? e.message : "Could not load your deployments. Please try again.",
      );
      setDeployments([]);
      setHasKey(true);
    } finally {
      setLoading(false);
    }
  }, [list, profile]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
      return;
    }
    if (user) refresh();
  }, [user, authLoading, navigate, refresh]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="flex h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="container mx-auto px-4 py-10">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold">Your bots</h1>
            <p className="text-sm text-muted-foreground">
              {deployments.length === 0
                ? "Deploy your first NEON-MD bot to get started"
                : `${deployments.length} deployment${deployments.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <Button variant="hero" size="lg" asChild>
            <Link to="/deploy">
              <Plus className="h-4 w-4" />
              New deployment
            </Link>
          </Button>
        </div>

        {hasKey === false && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4">
            <AlertCircle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium">Heroku API key required</p>
              <p className="text-sm text-muted-foreground">
                Add your Heroku API key to start deploying bots.
              </p>
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link to="/settings">
                <KeyRound className="h-4 w-4" />
                Add key
              </Link>
            </Button>
          </div>
        )}

        {loadError && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium">Couldn't load your deployments</p>
              <p className="text-sm text-muted-foreground">{loadError}</p>
            </div>
            <Button size="sm" variant="outline" onClick={refresh}>
              Retry
            </Button>
          </div>
        )}

        <div className="mt-8 grid gap-4">
          {deployments.length === 0 ? (
            <EmptyState />
          ) : (
            deployments.map((d) => <DeploymentCard key={d.id} d={d} />)
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface/30 p-12 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
        <Rocket className="h-8 w-8 text-primary-foreground" />
      </div>
      <h3 className="font-display text-xl font-semibold">No bots yet</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        Spin up your first NEON-MD bot. It only takes about a minute.
      </p>
      <Button variant="hero" className="mt-6" asChild>
        <Link to="/deploy">
          <Plus className="h-4 w-4" />
          Deploy your first bot
        </Link>
      </Button>
    </div>
  );
}

function DeploymentCard({ d }: { d: Deployment }) {
  const statusColor =
    d.status === "building"
      ? "bg-warning/20 text-warning border-warning/40"
      : d.status === "failed"
        ? "bg-destructive/20 text-destructive border-destructive/40"
        : "bg-success/20 text-success border-success/40";

  return (
    <Link
      to="/app/$appName"
      params={{ appName: d.app_name }}
      className="group relative flex flex-col gap-4 rounded-2xl border border-border bg-gradient-card p-5 shadow-card transition-all hover:border-primary/50 hover:shadow-glow sm:flex-row sm:items-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-primary shadow-glow shrink-0">
        <Rocket className="h-6 w-6 text-primary-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-display text-lg font-semibold truncate">{d.app_name}</h3>
          <Badge variant="outline" className={statusColor}>
            <Activity className="h-3 w-3 mr-1" />
            {d.status}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground font-mono truncate">
          {d.web_url ?? "—"}
        </p>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        Created {new Date(d.created_at).toLocaleDateString()}
        <ExternalLink className="h-4 w-4 opacity-50 group-hover:opacity-100 transition" />
      </div>
    </Link>
  );
}
