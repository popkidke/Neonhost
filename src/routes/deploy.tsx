import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDeployment, getProfile } from "@/server/heroku.functions";
import { getCoinSummary } from "@/server/coins.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Rocket, Loader2, ExternalLink, Sparkles, Coins } from "lucide-react";
import { EnvVarsEditor, type EnvVar } from "@/components/EnvVarsEditor";
import { NEON_MD_PRESETS, RESERVED_KEYS } from "@/lib/envPresets";

export const Route = createFileRoute("/deploy")({
  component: DeployPage,
  head: () => ({ meta: [{ title: "Deploy a bot · NeonHost" }] }),
});

const KEY_RE = /^[A-Z][A-Z0-9_]*$/;

const buildInitialVars = (): EnvVar[] =>
  NEON_MD_PRESETS.filter((p) => p.core).map((p) => ({
    id: crypto.randomUUID(),
    key: p.key,
    value: p.defaultValue,
    secret: p.secret,
  }));

function DeployPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [appName, setAppName] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [envVars, setEnvVars] = useState<EnvVar[]>(buildInitialVars);
  const [deploying, setDeploying] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);

  const profile = useServerFn(getProfile);
  const deployFn = useServerFn(createDeployment);
  const summary = useServerFn(getCoinSummary);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
      return;
    }
    if (user) {
      profile({}).then((p) => setHasKey(p.hasHerokuKey));
      summary({}).then((s) => setBalance(s.balance));
    }
  }, [user, authLoading, navigate, profile, summary]);

  const validation = useMemo(() => {
    const errors: string[] = [];
    const seen = new Set<string>();
    for (const v of envVars) {
      const k = v.key.trim();
      if (!k) {
        errors.push("Empty variable name");
        continue;
      }
      if (!KEY_RE.test(k)) errors.push(`"${k}" — must be UPPER_SNAKE_CASE`);
      if (RESERVED_KEYS.has(k)) errors.push(`"${k}" is reserved`);
      if (seen.has(k)) errors.push(`Duplicate key: ${k}`);
      seen.add(k);
    }
    return { ok: errors.length === 0, errors };
  }, [envVars]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.ok) {
      toast.error(validation.errors[0]);
      return;
    }
    setDeploying(true);
    try {
      const cleaned = envVars
        .filter((v) => v.key.trim() && !RESERVED_KEYS.has(v.key.trim()))
        .map((v) => ({ key: v.key.trim(), value: v.value }));

      const r = await deployFn({
        data: {
          appName: appName.trim().toLowerCase(),
          sessionId: sessionId.trim(),
          envVars: cleaned,
        },
      });
      if (r.ok) {
        toast.success("🚀 Build started! 10 PKS charged. Watch the logs to track progress.");
        navigate({
          to: "/app/$appName",
          params: { appName: appName.trim().toLowerCase() },
        });
      } else {
        toast.error(r.error);
        if ("needCoins" in r && r.needCoins) {
          setTimeout(() => navigate({ to: "/buy-coins" }), 800);
        }
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeploying(false);
    }
  };

  if (hasKey === false) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="container mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="font-display text-2xl font-bold">Connect Heroku first</h1>
          <p className="mt-2 text-muted-foreground">
            You need to add a Heroku API key before you can deploy.
          </p>
          <Button variant="hero" className="mt-6" asChild>
            <Link to="/settings">Add Heroku API key</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="container mx-auto max-w-3xl px-4 py-10">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </Button>

        <div className="mb-6">
          <h1 className="font-display text-3xl font-bold">Deploy a NEON-MD bot</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Each deployment costs <span className="font-semibold text-foreground">10 PKS</span> (1 deploy slot).
          </p>
        </div>

        {/* Coin balance / insufficient warning */}
        <div className={`mb-6 rounded-2xl border p-4 flex items-center gap-3 ${
          balance !== null && balance < 10
            ? "border-destructive/50 bg-destructive/10"
            : "border-primary/40 bg-gradient-card shadow-card"
        }`}>
          <Coins className="h-6 w-6 text-primary shrink-0" />
          <div className="flex-1">
            <div className="font-semibold">
              {balance === null ? "Loading balance…" : `${balance} PKS available`}
            </div>
            {balance !== null && balance < 10 && (
              <div className="text-xs text-muted-foreground mt-0.5">
                You need 10 PKS to deploy. Top up with M-Pesa to continue.
              </div>
            )}
          </div>
          <Button size="sm" variant={balance !== null && balance < 10 ? "hero" : "outline"} asChild>
            <Link to="/buy-coins">Buy PKS</Link>
          </Button>
        </div>

        {/* Session ID helper */}
        <div className="mb-6 rounded-2xl border border-primary/40 bg-gradient-card p-5 shadow-card">
          <div className="flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-display font-semibold">Need a SESSION_ID?</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Pair your WhatsApp on the official session loader and copy the SESSION_ID.
              </p>
              <Button size="sm" variant="outline" className="mt-3" asChild>
                <a
                  href="https://popkidmegasessionloader-e798641163ad.herokuapp.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open Session Loader
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>
        </div>

        <form
          onSubmit={submit}
          className="space-y-6 rounded-2xl border border-border bg-gradient-card p-6 shadow-card"
        >
          <div className="space-y-2">
            <Label htmlFor="app">App name</Label>
            <Input
              id="app"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="my-neon-bot"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-z][a-z0-9-]+"
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              Your app will live at{" "}
              <span className="font-mono">
                {appName || "name"}.herokuapp.com
              </span>
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="sid">SESSION_ID</Label>
            <Textarea
              id="sid"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              placeholder="Paste your SESSION_ID here…"
              rows={4}
              required
              className="font-mono text-xs"
            />
            <p className="text-xs text-muted-foreground">
              This is set automatically as the <span className="font-mono">SESSION_ID</span>{" "}
              config var.
            </p>
          </div>

          <div className="border-t border-border pt-6">
            <EnvVarsEditor vars={envVars} onChange={setEnvVars} />
          </div>

          {!validation.ok && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <p className="font-medium">Fix these before deploying:</p>
              <ul className="mt-1 list-disc list-inside space-y-0.5">
                {validation.errors.slice(0, 3).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <Button
            type="submit"
            variant="hero"
            size="lg"
            className="w-full"
            disabled={deploying || hasKey === null || !validation.ok || (balance !== null && balance < 10)}
          >
            {deploying ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Deploying to Heroku…
              </>
            ) : (
              <>
                <Rocket className="h-5 w-5" />
                Deploy bot
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
