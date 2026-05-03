import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { useServerFn } from "@tanstack/react-start";
import {
  adminListUsers, adminGrantCoins, adminListAllDeployments,
  adminDeleteDeployment, adminListPayments, adminGrantCoinsByEmail,
} from "@/server/admin.functions";
import { getCoinSummary } from "@/server/coins.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Shield, Trash2, Coins, Mail, ArrowLeft, Sparkles, Crown } from "lucide-react";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
  head: () => ({ meta: [{ title: "Admin · POPKID Host" }] }),
});

type AdminUser = {
  id: string; email: string | null; display_name: string | null;
  balance: number; total_purchased: number; total_spent: number;
  roles: string[]; deployments: number; created_at: string;
};
type AdminDeploy = {
  id: string; app_name: string; status: string; user_id: string;
  owner_email: string | null; created_at: string; web_url: string | null;
};
type AdminPay = {
  id: string; owner_email: string | null; phone_number: string;
  amount_kes: number; pks_amount: number; status: string; created_at: string;
};

function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [deps, setDeps] = useState<AdminDeploy[]>([]);
  const [pays, setPays] = useState<AdminPay[]>([]);
  const [loading, setLoading] = useState(true);

  const summary = useServerFn(getCoinSummary);
  const usersFn = useServerFn(adminListUsers);
  const grantFn = useServerFn(adminGrantCoins);
  const grantByEmailFn = useServerFn(adminGrantCoinsByEmail);
  const depsFn = useServerFn(adminListAllDeployments);
  const delDepFn = useServerFn(adminDeleteDeployment);
  const paysFn = useServerFn(adminListPayments);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [u, d, p] = await Promise.all([usersFn({}), depsFn({}), paysFn({})]);
      setUsers(u.users as AdminUser[]);
      setDeps(d.deployments as AdminDeploy[]);
      setPays(p.payments as AdminPay[]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setLoading(false); }
  }, [usersFn, depsFn, paysFn]);

  useEffect(() => {
    if (!authLoading && !user) { navigate({ to: "/auth" }); return; }
    if (user) {
      summary({}).then((s) => {
        setAllowed(s.isAdmin);
        if (s.isAdmin) refresh(); else setLoading(false);
      });
    }
  }, [user, authLoading, navigate, summary, refresh]);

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

  if (!allowed) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="container mx-auto max-w-xl px-4 py-20 text-center">
          <Shield className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h1 className="font-display text-2xl font-bold">Admin only</h1>
          <p className="mt-2 text-muted-foreground">You don't have access to this area.</p>
          <Button className="mt-6" asChild><Link to="/dashboard">Back to dashboard</Link></Button>
        </div>
      </div>
    );
  }

  const grant = async (uid: string, amount: number, note: string) => {
    try {
      const r = await grantFn({ data: { userId: uid, amount, note } });
      if (r.ok) { toast.success(`Balance updated to ${r.balance} PKS`); refresh(); }
    } catch (e) { toast.error((e as Error).message); }
  };

  const delDep = async (d: AdminDeploy) => {
    if (!confirm(`Delete bot "${d.app_name}"? This removes it from Heroku and the database.`)) return;
    try {
      await delDepFn({ data: { id: d.id, appName: d.app_name } });
      toast.success("Bot deleted");
      refresh();
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="container mx-auto max-w-6xl px-4 py-10">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/dashboard"><ArrowLeft className="h-4 w-4" />Back</Link>
        </Button>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <Shield className="h-7 w-7 text-primary" /> Admin Panel
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {users.length} users · {deps.length} bots · {pays.length} payments
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Badge className="bg-gradient-primary border-0 gap-1"><Crown className="h-3 w-3" /> Free unlimited deploys</Badge>
          <Badge variant="outline" className="border-primary/40 text-primary gap-1"><Sparkles className="h-3 w-3" /> Grant any coins to any user</Badge>
          <Badge variant="outline" className="gap-1"><Mail className="h-3 w-3" /> See every user email</Badge>
          <Badge variant="outline" className="gap-1"><Trash2 className="h-3 w-3" /> Delete any bot</Badge>
        </div>

        <GrantByEmailCard onGrant={async (email, amount, note) => {
          try {
            const r = await grantByEmailFn({ data: { email, amount, note } });
            if (!r.ok) { toast.error(r.error); return false; }
            toast.success(`${email} now has ${r.balance} PKS`);
            refresh();
            return true;
          } catch (e) { toast.error((e as Error).message); return false; }
        }} />

        <Tabs defaultValue="users" className="mt-6">
          <TabsList>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="bots">Bots</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="mt-4 space-y-3">
            {users.map((u) => (
              <UserRow key={u.id} u={u} onGrant={grant} />
            ))}
          </TabsContent>

          <TabsContent value="bots" className="mt-4 space-y-2">
            {deps.length === 0 && <p className="text-sm text-muted-foreground">No deployments.</p>}
            {deps.map((d) => (
              <div key={d.id} className="flex items-center gap-3 rounded-xl border border-border bg-gradient-card p-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold truncate">{d.app_name}</span>
                    <Badge variant="outline">{d.status}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    <Mail className="inline h-3 w-3 mr-1" />{d.owner_email ?? d.user_id}
                  </div>
                </div>
                <Button size="sm" variant="destructive" onClick={() => delDep(d)}>
                  <Trash2 className="h-4 w-4" />Delete
                </Button>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="payments" className="mt-4 space-y-2">
            {pays.length === 0 && <p className="text-sm text-muted-foreground">No payments yet.</p>}
            {pays.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-gradient-card p-3 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{p.owner_email ?? "—"}</div>
                  <div className="text-xs text-muted-foreground font-mono">{p.phone_number}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">KSH {p.amount_kes} → {p.pks_amount} PKS</div>
                  <Badge variant="outline" className={
                    p.status === "success" ? "border-success/40 text-success" :
                    p.status === "pending" ? "border-warning/40 text-warning" :
                    "border-destructive/40 text-destructive"
                  }>{p.status}</Badge>
                </div>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function UserRow({ u, onGrant }: { u: AdminUser; onGrant: (uid: string, amt: number, note: string) => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("10");
  const [note, setNote] = useState("");
  const isAdmin = u.roles.includes("admin");

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-gradient-card p-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold truncate">{u.email ?? "(no email)"}</span>
          {isAdmin && <Badge className="bg-gradient-primary border-0">admin</Badge>}
        </div>
        <div className="text-xs text-muted-foreground">
          {u.deployments} bot{u.deployments === 1 ? "" : "s"} · purchased {u.total_purchased} · spent {u.total_spent}
        </div>
      </div>
      <div className="text-right">
        <div className="font-bold flex items-center gap-1"><Coins className="h-4 w-4 text-primary" />{u.balance} PKS</div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="outline">Adjust</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>Adjust coins for {u.email}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm">Amount (negative to deduct)</label>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <label className="text-sm">Note (optional)</label>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason" />
            </div>
            <Button
              variant="hero" className="w-full"
              onClick={() => { onGrant(u.id, parseInt(amount, 10) || 0, note); setOpen(false); }}
            >Apply</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GrantByEmailCard({
  onGrant,
}: {
  onGrant: (email: string, amount: number, note: string) => Promise<boolean>;
}) {
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("10");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const amt = parseInt(amount, 10);
    if (!email.trim() || !amt) return;
    setBusy(true);
    const ok = await onGrant(email.trim(), amt, note);
    setBusy(false);
    if (ok) { setEmail(""); setNote(""); setAmount("10"); }
  };

  return (
    <div className="mt-5 rounded-2xl border border-primary/40 bg-gradient-card p-5 shadow-card">
      <div className="flex items-center gap-2 mb-3">
        <Crown className="h-5 w-5 text-primary" />
        <h2 className="font-display text-lg font-bold">Grant coins by email</h2>
      </div>
      <p className="text-xs text-muted-foreground mb-3">
        Type any active user's email (or your own) and the amount of PKS to credit. Use a negative number to deduct.
      </p>
      <div className="grid gap-2 sm:grid-cols-[2fr_auto_2fr_auto]">
        <Input
          type="email" placeholder="user@example.com"
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          type="number" placeholder="PKS amount"
          className="sm:w-32" value={amount} onChange={(e) => setAmount(e.target.value)}
        />
        <Input
          placeholder="Note (optional)"
          value={note} onChange={(e) => setNote(e.target.value)}
        />
        <Button variant="hero" onClick={submit} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
          Credit
        </Button>
      </div>
    </div>
  );
}
