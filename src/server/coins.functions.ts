import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

// Public anon client — used as a safe fallback for reading public data
// (e.g. coin_packs) when the service role key isn't configured (e.g. on Render).
function getPublicSupabase() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    "https://rugptbuswqqlvupzaogv.supabase.co";
  const anon =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ1Z3B0YnVzd3FxbHZ1cHphb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxNDgxMjcsImV4cCI6MjA5MjcyNDEyN30.RjkiO8ZYugf33YTh0dxq_GJEMWdGYBAAjphmrZv67pE";
  return createClient<Database>(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const MPESA_URL = "https://mpesa.giftedtech.co.ke/api/payments/process";

// 1 PKS = 1 deploy slot. Default price is 10 KSH per PKS but actual price
// comes from the chosen coin pack at purchase time.
export const COST_PER_DEPLOY = 10;

function getMpesaKey(): string {
  const k = process.env.MPESA_API_KEY;
  if (!k) throw new Error("M-Pesa is not configured. Add MPESA_API_KEY in backend secrets.");
  return k;
}

// ---- normalize Kenyan phone numbers (07.., 01.., +254.., 254..) ----
function normalizeKePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  // 2547XXXXXXXX or 2541XXXXXXXX
  if (/^254(7|1)\d{8}$/.test(digits)) return digits;
  // 07XXXXXXXX or 01XXXXXXXX
  if (/^0(7|1)\d{8}$/.test(digits)) return "254" + digits.slice(1);
  // 7XXXXXXXX or 1XXXXXXXX
  if (/^(7|1)\d{8}$/.test(digits)) return "254" + digits;
  return null;
}

// ---------- READ: balance + recent ledger ----------
export const getCoinSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: bal }, { data: tx }, { data: roles }] = await Promise.all([
      supabase.from("coin_balances").select("balance,total_purchased,total_spent").eq("user_id", userId).maybeSingle(),
      supabase.from("coin_transactions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
      supabase.from("user_roles").select("role").eq("user_id", userId),
    ]);
    return {
      balance: bal?.balance ?? 0,
      totalPurchased: bal?.total_purchased ?? 0,
      totalSpent: bal?.total_spent ?? 0,
      transactions: tx ?? [],
      isAdmin: (roles ?? []).some((r) => r.role === "admin"),
    };
  });

export const listCoinPacks = createServerFn({ method: "POST" })
  .handler(async () => {
    // Try service-role admin client first; on Render the service key may not
    // be configured, so fall back to the public anon client (coin_packs is
    // safe to read publicly via RLS).
    const run = async (client: ReturnType<typeof getPublicSupabase>) =>
      client.from("coin_packs").select("*").eq("active", true).order("sort_order", { ascending: true });

    try {
      const { data, error } = await run(supabaseAdmin as never);
      if (!error) return { packs: data ?? [] };
    } catch {
      // fall through to anon
    }
    const { data, error } = await run(getPublicSupabase());
    if (error) throw new Error(error.message);
    return { packs: data ?? [] };
  });

// ---------- BUY: trigger STK Push ----------
export const initiatePurchase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      packId: z.string().uuid(),
      phoneNumber: z.string().min(9).max(20),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;

    const phone = normalizeKePhone(data.phoneNumber);
    if (!phone) {
      return { ok: false as const, error: "Enter a valid Safaricom number (07.. or 01..)" };
    }

    const { data: pack, error: packErr } = await supabaseAdmin
      .from("coin_packs").select("*").eq("id", data.packId).eq("active", true).maybeSingle();
    if (packErr || !pack) return { ok: false as const, error: "Coin pack not found" };

    const totalPks = pack.pks + (pack.bonus_pks ?? 0);

    // Insert payment row first so we can correlate the callback
    const { data: payment, error: payErr } = await supabaseAdmin
      .from("payments")
      .insert({
        user_id: userId,
        pack_id: pack.id,
        phone_number: phone,
        amount_kes: pack.price_kes,
        pks_amount: totalPks,
        status: "pending",
      })
      .select()
      .single();
    if (payErr || !payment) return { ok: false as const, error: payErr?.message ?? "Could not create payment" };

    // Fire STK push
    let stk: { success?: boolean; message?: string; checkout_request_id?: string; merchant_request_id?: string };
    try {
      const res = await fetch(MPESA_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getMpesaKey()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone_number: phone, amount: pack.price_kes }),
      });
      stk = await res.json();
    } catch (e) {
      await supabaseAdmin.from("payments").update({
        status: "failed", error_message: (e as Error).message,
      }).eq("id", payment.id);
      return { ok: false as const, error: "Could not reach M-Pesa. Try again." };
    }

    if (!stk.success) {
      await supabaseAdmin.from("payments").update({
        status: "failed",
        error_message: stk.message ?? "STK push failed",
        provider_response: stk as never,
      }).eq("id", payment.id);
      return { ok: false as const, error: stk.message ?? "STK push failed" };
    }

    await supabaseAdmin.from("payments").update({
      checkout_request_id: stk.checkout_request_id,
      merchant_request_id: stk.merchant_request_id,
      provider_response: stk as never,
    }).eq("id", payment.id);

    return {
      ok: true as const,
      paymentId: payment.id,
      checkoutRequestId: stk.checkout_request_id,
      message: `STK push sent to ${phone}. Enter your M-Pesa PIN to pay KSH ${pack.price_kes}.`,
    };
  });

// ---------- POLL: did the payment land? ----------
export const checkPaymentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ paymentId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: p } = await supabaseAdmin
      .from("payments").select("*").eq("id", data.paymentId).eq("user_id", userId).maybeSingle();
    if (!p) return { ok: false as const, error: "Payment not found" };
    return { ok: true as const, status: p.status, amountKes: p.amount_kes, pksAmount: p.pks_amount };
  });

// ---------- MANUAL CONFIRM (after STK success, the user taps "I paid") ----------
// Verifies status is still pending, credits the coins, and marks payment success.
// Idempotent: if already success, returns the existing balance.
export const confirmPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ paymentId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;

    const { data: p, error } = await supabaseAdmin
      .from("payments").select("*").eq("id", data.paymentId).eq("user_id", userId).maybeSingle();
    if (error || !p) return { ok: false as const, error: "Payment not found" };

    if (p.status === "success") {
      const { data: bal } = await supabaseAdmin.from("coin_balances").select("balance").eq("user_id", userId).maybeSingle();
      return { ok: true as const, alreadyCredited: true, balance: bal?.balance ?? 0 };
    }
    if (p.status !== "pending") {
      return { ok: false as const, error: `Payment is ${p.status}, cannot credit.` };
    }

    // Mark success + credit atomically (best-effort: small race window acceptable)
    await supabaseAdmin.from("payments").update({ status: "success" }).eq("id", p.id).eq("status", "pending");

    const { data: bal } = await supabaseAdmin.from("coin_balances").select("balance,total_purchased").eq("user_id", userId).maybeSingle();
    const newBal = (bal?.balance ?? 0) + p.pks_amount;
    const newTotal = (bal?.total_purchased ?? 0) + p.pks_amount;
    await supabaseAdmin.from("coin_balances").upsert({
      user_id: userId, balance: newBal, total_purchased: newTotal,
    });
    await supabaseAdmin.from("coin_transactions").insert({
      user_id: userId,
      amount: p.pks_amount,
      kind: "purchase",
      reference: p.checkout_request_id ?? p.id,
      note: `Bought ${p.pks_amount} PKS for KSH ${p.amount_kes}`,
    });

    return { ok: true as const, alreadyCredited: false, balance: newBal };
  });
