import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDeployment, getProfile } from "@/server/heroku.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Rocket, Loader2, ExternalLink, Sparkles } from "lucide-react";

export const Route = createFileRoute("/deploy")({
  component: DeployPage,
  head: () => ({ meta: [{ title: "Deploy a bot · NeonHost" }] }),
});

function DeployPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [appName, setAppName] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [ownerNumber, setOwnerNumber] = useState("");
  const [prefix, setPrefix] = useState(".");
  const [deploying, setDeploying] = useState(false);

  const profile = useServerFn(getProfile);
  const deployFn = useServerFn(createDeployment);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
      return;
    }
    if (user) profile({}).then((p) => setHasKey(p.hasHerokuKey));
  }, [user, authLoading, navigate, profile]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeploying(true);
    try {
      const r = await deployFn({
        data: {
          appName: appName.trim().toLowerCase(),
          sessionId: sessionId.trim(),
          ownerNumber: ownerNumber.trim() || undefined,
          prefix: prefix.trim() || undefined,
        },
      });
      if (r.ok) {
        toast.success("🚀 Build started! Watch the logs to track progress.");
        navigate({ to: "/app/$appName", params: { appName: appName.trim().toLowerCase() } });
      } else {
        toast.error(r.error);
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
      <div className="container mx-auto max-w-2xl px-4 py-10">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </Button>

        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold">Deploy a NEON-MD bot</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure your bot and we'll ship it to your Heroku account.
          </p>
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
          className="space-y-5 rounded-2xl border border-border bg-gradient-card p-6 shadow-card"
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
              Your app will live at <span className="font-mono">{appName || "name"}.herokuapp.com</span>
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
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="owner">OWNER_NUMBER (optional)</Label>
              <Input
                id="owner"
                value={ownerNumber}
                onChange={(e) => setOwnerNumber(e.target.value)}
                placeholder="2348012345678"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pre">PREFIX</Label>
              <Input
                id="pre"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="."
                maxLength={3}
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="hero"
            size="lg"
            className="w-full"
            disabled={deploying || hasKey === null}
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
