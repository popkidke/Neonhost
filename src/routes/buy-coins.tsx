import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useServerFn } from "@tanstack/react-start";
import {
  getCoinSummary,
  listCoinPacks,
  initiatePurchase,
  confirmPayment,
} from "@/server/coins.functions";
import { toast } from "sonner";
import { Coins, Loader2, Sparkles, Zap, Crown, Rocket, ArrowLeft, Check } from "lucide-react";
import coinImage from "@/assets/popkid-coin.jpg";

export const Route = createFileRoute("/buy-coins")({
  component: BuyCoinsPage,
  head: () => ({ meta: [{ title: "Buy PKS coins · POPKID Host" }] }),
});

type Pack = {
  id: string;
  name: string;
  pks: number;
  price_kes: number;
  bonus_pks: number;
};

const packIcons = [Sparkles, Zap, Rocket, Crown];

function BuyCoinsPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [packs, setPacks] = useState<Pack[]>([]);
  const [balance, setBalance] = useState(0);
  const [phone, setPhone] = useState("");
  const [selectedPack, setSelectedPack] = useState<Pack | null>(null);
  const [pendingPaymentId, setPendingPaymentId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const summary = useServerFn(getCoinSummary);
  const packsFn = useServerFn(listCoinPacks);
  const initiate = useServerFn(initiatePurchase);
  const confirm = useServerFn(confirmPayment);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
      return;
    }
    if (user) {
      Promise.all([summary({}), packsFn({})]).then(([s, p]) => {
        setBalance(s.balance);
        setPacks(p.packs as Pack[]);
      });
    }
  }, [user, authLoading, navigate, summary, packsFn]);

  const startPurchase = async (pack: Pack) => {
    if (!phone.trim()) {
      toast.error("Enter your Safaricom number first");
      return;
    }
    setSelectedPack(pack);
    setBusy(true);
    try {
      const r = await initiate({ data: { packId: pack.id, phoneNumber: phone.trim() } });
      if (!r.ok) {
        toast.error(r.error);
        setSelectedPack(null);
        return;
      }
      setPendingPaymentId(r.paymentId);
      toast.success(r.message);
    } catch (e) {
      toast.error((e as Error).message);
      setSelectedPack(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!pendingPaymentId) return;
    setConfirming(true);
    try {
      const r = await confirm({ data: { paymentId: pendingPaymentId } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.alreadyCredited ? "Coins already credited!" : "Payment confirmed — coins added!");
      setBalance(r.balance);
      setPendingPaymentId(null);
      setSelectedPack(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <div className="container mx-auto max-w-5xl px-4 py-10">
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link to="/dashboard"><ArrowLeft className="h-4 w-4" />Back</Link>
        </Button>

        <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end mb-8">
          <div>
            <h1 className="font-display text-3xl font-bold flex items-center gap-2">
              <Coins className="h-8 w-8 text-primary" /> Buy PKS Coins
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              10 PKS = 1 deploy slot = KSH 100. Pay instantly with M-Pesa STK Push.
            </p>
          </div>
          <div className="rounded-2xl border border-primary/40 bg-gradient-card px-5 py-3 shadow-card">
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Your balance</div>
            <div className="text-2xl font-bold font-display flex items-center gap-2">
              <Coins className="h-5 w-5 text-primary" /> {balance} PKS
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-gradient-card p-5 shadow-card mb-6">
          <Label htmlFor="phone">Safaricom number for STK Push</Label>
          <Input
            id="phone" value={phone} onChange={(e) => setPhone(e.target.value)}
            placeholder="07XXXXXXXX or 01XXXXXXXX"
            className="mt-2 font-mono" inputMode="tel"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Accepts both <span className="font-mono">07..</span> and <span className="font-mono">01..</span> Safaricom numbers.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {packs.map((p, i) => {
            const Icon = packIcons[i % packIcons.length];
            const total = p.pks + p.bonus_pks;
            const isSelected = selectedPack?.id === p.id && pendingPaymentId;
            return (
              <div key={p.id} className="relative rounded-2xl border border-border bg-gradient-card p-5 shadow-card flex flex-col">
                {p.bonus_pks > 0 && (
                  <Badge className="absolute -top-2 right-4 bg-gradient-primary border-0">
                    +{p.bonus_pks} bonus
                  </Badge>
                )}
                <Icon className="h-7 w-7 text-primary mb-3" />
                <h3 className="font-display text-lg font-bold">{p.name}</h3>
                <div className="mt-2 text-3xl font-bold font-display flex items-baseline gap-1">
                  {total}<span className="text-sm font-normal text-muted-foreground">PKS</span>
                </div>
                <div className="text-sm text-muted-foreground">= {total / 10} deploy slot{total / 10 === 1 ? "" : "s"}</div>
                <div className="mt-3 text-xl font-semibold">KSH {p.price_kes}</div>
                <Button
                  variant="hero" className="mt-4 w-full"
                  disabled={busy || !!pendingPaymentId}
                  onClick={() => startPurchase(p)}
                >
                  {busy && selectedPack?.id === p.id ? (
                    <><Loader2 className="h-4 w-4 animate-spin" />Sending STK…</>
                  ) : isSelected ? "STK sent" : "Buy with M-Pesa"}
                </Button>
              </div>
            );
          })}
        </div>

        {pendingPaymentId && selectedPack && (
          <div className="mt-8 rounded-2xl border border-primary/50 bg-gradient-card p-6 shadow-glow">
            <div className="flex items-start gap-4">
              <img src={coinImage} alt="POPKID coin" className="h-20 w-20 rounded-xl object-cover" />
              <div className="flex-1">
                <h3 className="font-display text-xl font-bold">Complete your payment</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Check your phone for the M-Pesa prompt and enter your PIN to pay
                  <span className="font-semibold text-foreground"> KSH {selectedPack.price_kes}</span>.
                  Once paid, tap the button below to credit your <span className="font-semibold text-foreground">
                    {selectedPack.pks + selectedPack.bonus_pks} PKS</span>.
                </p>
                <Button
                  variant="hero" size="lg" className="mt-4"
                  onClick={handleConfirm} disabled={confirming}
                >
                  {confirming ? <><Loader2 className="h-4 w-4 animate-spin" />Confirming…</> : <><Check className="h-4 w-4" />I've paid — credit my coins</>}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
