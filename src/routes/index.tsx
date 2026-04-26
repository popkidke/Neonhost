import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import {
  Rocket,
  Zap,
  Shield,
  Activity,
  Github,
  Terminal,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "NeonHost — Deploy WhatsApp bots in one click" },
      {
        name: "description",
        content:
          "A beautiful, modern hosting panel for NEON-MD WhatsApp bots. Deploy to Heroku from your browser with logs, restarts, and one-tap session pairing.",
      },
      { property: "og:title", content: "NeonHost — Deploy WhatsApp bots in one click" },
      {
        property: "og:description",
        content: "Deploy NEON-MD WhatsApp bots to Heroku from a beautiful panel.",
      },
    ],
  }),
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      {/* HERO */}
      <section className="relative overflow-hidden bg-hero">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,oklch(from_var(--primary)_l_c_h/0.15),transparent_60%)]" />
        <div className="container relative mx-auto px-4 pt-20 pb-28 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-4 py-1.5 text-xs font-medium backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>Powered by Heroku · Built for NEON-MD</span>
          </div>

          <h1 className="mt-8 font-display text-5xl font-bold tracking-tight sm:text-6xl md:text-7xl">
            Deploy your bot.
            <br />
            <span className="text-gradient">In sixty seconds.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            A premium hosting panel for NEON-MD WhatsApp bots. Pair your session, deploy to your
            own Heroku account, and watch logs in real time — all from a panel that actually
            looks great.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="xl" variant="hero" asChild>
              <Link to="/auth">
                <Rocket className="h-5 w-5" />
                Deploy your bot
              </Link>
            </Button>
            <Button size="xl" variant="outline" asChild>
              <a
                href="https://github.com/popkidmain/NEON-MD"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Github className="h-5 w-5" />
                View NEON-MD repo
              </a>
            </Button>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {["No credit card", "Your own Heroku", "Live logs", "1-click restart"].map((x) => (
              <div key={x} className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                {x}
              </div>
            ))}
          </div>
        </div>

        {/* Floating preview card */}
        <div className="container relative mx-auto px-4 pb-20">
          <div className="mx-auto max-w-4xl rounded-2xl border border-border glass shadow-card overflow-hidden animate-float">
            <div className="flex items-center gap-2 border-b border-border bg-surface/40 px-4 py-3">
              <div className="flex gap-1.5">
                <span className="h-3 w-3 rounded-full bg-destructive/70" />
                <span className="h-3 w-3 rounded-full bg-warning/70" />
                <span className="h-3 w-3 rounded-full bg-success/70" />
              </div>
              <span className="ml-2 text-xs text-muted-foreground font-mono">
                neon-md-bot · production
              </span>
              <span className="ml-auto text-xs text-success flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
                Running
              </span>
            </div>
            <div className="bg-background/40 p-6 font-mono text-xs text-muted-foreground space-y-1 text-left">
              <div>
                <span className="text-success">▶</span> heroku build started…
              </div>
              <div>
                <span className="text-success">✓</span> dependencies installed (1142 packages)
              </div>
              <div>
                <span className="text-success">✓</span> SESSION_ID configured
              </div>
              <div>
                <span className="text-success">✓</span> deployed v1.0.0
              </div>
              <div>
                <span className="text-primary">●</span> NEON-MD connected to WhatsApp
              </div>
              <div className="text-foreground">
                <span className="text-accent">$</span> bot online · listening for commands
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="container mx-auto px-4 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
            Everything Heroku.{" "}
            <span className="text-gradient">Nothing complicated.</span>
          </h2>
          <p className="mt-4 text-muted-foreground">
            We handle the API calls. You get a clean dashboard.
          </p>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Zap,
              title: "One-click deploy",
              text: "Paste your SESSION_ID, pick an app name, and we ship the NEON-MD repo to your Heroku account.",
            },
            {
              icon: Terminal,
              title: "Live build logs",
              text: "Stream Heroku build output and runtime logs directly into your dashboard. No CLI required.",
            },
            {
              icon: Activity,
              title: "Restart & monitor",
              text: "Restart dynos, check status, view config vars — all from a panel that respects your time.",
            },
            {
              icon: Shield,
              title: "Your account, your control",
              text: "Bots deploy to YOUR Heroku account. We never touch your dynos. Your API key stays encrypted.",
            },
            {
              icon: Sparkles,
              title: "4 stunning themes",
              text: "Neon, Heroku Purple, Cyber Terminal, and Glass. Switch instantly. Made for serious developers.",
            },
            {
              icon: Rocket,
              title: "Built for NEON-MD",
              text: "Pre-configured environment variables, optimal stack, and one-tap session pairing built in.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="group relative rounded-2xl border border-border bg-gradient-card p-6 shadow-card transition-all hover:border-primary/50 hover:shadow-glow"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
                <f.icon className="h-5 w-5 text-primary-foreground" />
              </div>
              <h3 className="font-display text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-4 py-24">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-10 text-center shadow-card sm:p-16">
          <div className="absolute inset-0 bg-hero opacity-50" />
          <div className="relative">
            <h2 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
              Ready to launch your bot?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
              Sign up free. Add your Heroku API key. Deploy. That's it.
            </p>
            <Button size="xl" variant="hero" className="mt-8" asChild>
              <Link to="/auth">
                <Rocket className="h-5 w-5" />
                Start deploying
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/50 py-8 text-center text-xs text-muted-foreground">
        <div className="container mx-auto px-4">
          NeonHost · A panel for{" "}
          <a
            href="https://github.com/popkidmain/NEON-MD"
            className="text-primary hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            NEON-MD
          </a>
          . Not affiliated with Heroku, Inc.
        </div>
      </footer>
    </div>
  );
}
