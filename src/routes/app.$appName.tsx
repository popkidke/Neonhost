import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  fetchLogs,
  restartDeployment,
  deleteDeployment,
  getAppStatus,
  listDeployments,
} from "@/server/heroku.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  RefreshCw,
  RotateCw,
  Trash2,
  ExternalLink,
  Loader2,
  Activity,
  Terminal,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/app/$appName")({
  component: AppDetail,
  head: ({ params }) => ({
    meta: [{ title: `${params.appName} · NeonHost` }],
  }),
});

type Deployment = {
  id: string;
  app_name: string;
  status: string;
  web_url: string | null;
  session_id: string | null;
  created_at: string;
};

function AppDetail() {
  const { appName } = Route.useParams();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [deployment, setDeployment] = useState<Deployment | null>(null);
  const [logs, setLogs] = useState("");
  const [logsLoading, setLogsLoading] = useState(false);
  const [dynos, setDynos] = useState<Array<{ name: string; state: string; type: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const list = useServerFn(listDeployments);
  const logsFn = useServerFn(fetchLogs);
  const statusFn = useServerFn(getAppStatus);
  const restartFn = useServerFn(restartDeployment);
  const deleteFn = useServerFn(deleteDeployment);

  const loadAll = useCallback(async () => {
    try {
      const { deployments } = await list({});
      const found = (deployments as Deployment[]).find((d) => d.app_name === appName);
      if (!found) {
        toast.error("Deployment not found");
        navigate({ to: "/dashboard" });
        return;
      }
      setDeployment(found);
      // load status + logs in parallel — don't fail the page if either errors
      const [s, l] = await Promise.allSettled([
        statusFn({ data: { appName } }),
        logsFn({ data: { appName } }),
      ]);
      if (s.status === "fulfilled" && s.value.ok) setDynos(s.value.dynos as any);
      if (l.status === "fulfilled") {
        if (l.value.ok) setLogs(l.value.logs);
        else setLogs(l.value.error || "No logs available yet. Build may still be running.");
      } else {
        setLogs("Logs are temporarily unavailable.");
      }
    } catch (e) {
      console.error(e);
      toast.error("Couldn't load this deployment. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [appName, list, logsFn, statusFn, navigate]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
      return;
    }
    if (user) loadAll();
  }, [user, authLoading, navigate, loadAll]);

  const refreshLogs = async () => {
    setLogsLoading(true);
    try {
      const [l, s] = await Promise.all([
        logsFn({ data: { appName } }),
        statusFn({ data: { appName } }),
      ]);
      if (l.ok) {
        setLogs(l.logs);
        toast.success("Logs refreshed");
      } else {
        toast.error(l.error || "Failed to fetch logs");
      }
      if (s.ok) setDynos(s.dynos as any);
    } finally {
      setLogsLoading(false);
    }
  };

  const restart = async () => {
    setActionLoading(true);
    try {
      const r = await restartFn({ data: { appName } });
      if (r.ok) toast.success("Restart initiated");
      else toast.error("Restart failed");
    } finally {
      setActionLoading(false);
    }
  };

  const remove = async () => {
    if (!deployment) return;
    setActionLoading(true);
    try {
      await deleteFn({ data: { appName, id: deployment.id } });
      toast.success("App deleted");
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading || !deployment) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="flex h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  const isRunning = dynos.some((d) => d.state === "up");

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="container mx-auto max-w-5xl px-4 py-10">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </Button>

        {/* Header card */}
        <div className="rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold">{appName}</h1>
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                <Badge
                  variant="outline"
                  className={
                    isRunning
                      ? "bg-success/20 text-success border-success/40"
                      : "bg-warning/20 text-warning border-warning/40"
                  }
                >
                  <span className="h-2 w-2 rounded-full bg-current mr-1.5 animate-pulse" />
                  {isRunning ? "Running" : deployment.status}
                </Badge>
                {deployment.web_url && (
                  <a
                    href={deployment.web_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1 font-mono"
                  >
                    {deployment.web_url}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={refreshLogs}
                disabled={logsLoading || actionLoading}
              >
                <RefreshCw className={`h-4 w-4 ${logsLoading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                variant="glow"
                size="sm"
                onClick={restart}
                disabled={actionLoading}
              >
                <RotateCw className="h-4 w-4" />
                Restart
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm" disabled={actionLoading}>
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this bot?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently destroy the Heroku app <strong>{appName}</strong>{" "}
                      and remove it from your dashboard. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={remove}>Yes, delete</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </div>

        {/* Dynos */}
        {dynos.length > 0 && (
          <div className="mt-6 rounded-2xl border border-border bg-gradient-card p-6 shadow-card">
            <div className="flex items-center gap-2 mb-4">
              <Activity className="h-4 w-4 text-primary" />
              <h2 className="font-display font-semibold">Dynos</h2>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {dynos.map((d) => (
                <div
                  key={d.name}
                  className="flex items-center justify-between rounded-lg border border-border bg-surface/40 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm">{d.name}</span>
                    <Badge variant="outline" className="text-xs">
                      {d.type}
                    </Badge>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      d.state === "up"
                        ? "bg-success/20 text-success border-success/40"
                        : "bg-warning/20 text-warning border-warning/40"
                    }
                  >
                    {d.state}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Logs */}
        <div className="mt-6 rounded-2xl border border-border bg-gradient-card shadow-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-surface/40 px-4 py-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-primary" />
              <h2 className="font-display font-semibold">Logs</h2>
            </div>
            <span className="text-xs text-muted-foreground font-mono">
              last 200 lines
            </span>
          </div>
          <pre className="max-h-[500px] overflow-auto bg-background/40 p-4 text-xs font-mono leading-relaxed text-muted-foreground whitespace-pre-wrap break-words">
            {logs || "Waiting for logs…"}
          </pre>
        </div>
      </div>
    </div>
  );
}
