import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

const HEROKU_API = "https://api.heroku.com";
const herokuHeaders = (token: string) => ({
  Accept: "application/vnd.heroku+json; version=3",
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});
function getHerokuKey(): string {
  const k =
    process.env.HEROKU_PLATFORM_API_KEY ||
    process.env.VITE_HEROKU_PLATFORM_API_KEY ||
    (import.meta.env.VITE_HEROKU_PLATFORM_API_KEY as string | undefined);
  if (!k) throw new Error("Hosting platform key not configured.");
  return k;
}

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (!data) throw new Error("Admin access required");
}

// ---------- LIST USERS (with balance, role, deploy count) ----------
export const adminListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data: profiles } = await supabaseAdmin
      .from("profiles").select("id,email,display_name,created_at").order("created_at", { ascending: false });
    const { data: balances } = await supabaseAdmin
      .from("coin_balances").select("user_id,balance,total_purchased,total_spent");
    const { data: roles } = await supabaseAdmin
      .from("user_roles").select("user_id,role");
    const { data: deps } = await supabaseAdmin
      .from("deployments").select("user_id");

    const balMap = new Map((balances ?? []).map((b) => [b.user_id, b]));
    const roleMap = new Map<string, string[]>();
    for (const r of roles ?? []) {
      const arr = roleMap.get(r.user_id) ?? [];
      arr.push(r.role);
      roleMap.set(r.user_id, arr);
    }
    const depCount = new Map<string, number>();
    for (const d of deps ?? []) depCount.set(d.user_id, (depCount.get(d.user_id) ?? 0) + 1);

    return {
      users: (profiles ?? []).map((p) => ({
        id: p.id,
        email: p.email,
        display_name: p.display_name,
        created_at: p.created_at,
        balance: balMap.get(p.id)?.balance ?? 0,
        total_purchased: balMap.get(p.id)?.total_purchased ?? 0,
        total_spent: balMap.get(p.id)?.total_spent ?? 0,
        roles: roleMap.get(p.id) ?? ["user"],
        deployments: depCount.get(p.id) ?? 0,
      })),
    };
  });

// ---------- GRANT COINS ----------
export const adminGrantCoins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    userId: z.string().uuid(),
    amount: z.number().int().refine((n) => n !== 0, "Amount cannot be zero"),
    note: z.string().max(200).optional(),
  }).parse)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: bal } = await supabaseAdmin
      .from("coin_balances").select("balance").eq("user_id", data.userId).maybeSingle();
    const newBal = Math.max(0, (bal?.balance ?? 0) + data.amount);
    await supabaseAdmin.from("coin_balances").upsert({ user_id: data.userId, balance: newBal });
    await supabaseAdmin.from("coin_transactions").insert({
      user_id: data.userId,
      amount: data.amount,
      kind: data.amount > 0 ? "admin_grant" : "refund",
      note: data.note ?? (data.amount > 0 ? "Admin granted coins" : "Admin deducted coins"),
    });
    return { ok: true, balance: newBal };
  });

// ---------- GRANT COINS BY EMAIL (admin shortcut) ----------
export const adminGrantCoinsByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    email: z.string().email(),
    amount: z.number().int().refine((n) => n !== 0, "Amount cannot be zero"),
    note: z.string().max(200).optional(),
  }).parse)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const email = data.email.trim().toLowerCase();
    const { data: profile } = await supabaseAdmin
      .from("profiles").select("id,email").ilike("email", email).maybeSingle();
    if (!profile) {
      return { ok: false as const, error: `No active user with email ${email}` };
    }
    const { data: bal } = await supabaseAdmin
      .from("coin_balances").select("balance").eq("user_id", profile.id).maybeSingle();
    const newBal = Math.max(0, (bal?.balance ?? 0) + data.amount);
    await supabaseAdmin.from("coin_balances").upsert({ user_id: profile.id, balance: newBal });
    await supabaseAdmin.from("coin_transactions").insert({
      user_id: profile.id,
      amount: data.amount,
      kind: data.amount > 0 ? "admin_grant" : "refund",
      note: data.note ?? (data.amount > 0 ? `Admin granted ${data.amount} PKS` : `Admin deducted ${-data.amount} PKS`),
    });
    return { ok: true as const, email: profile.email, balance: newBal };
  });

// ---------- LIST ALL DEPLOYMENTS ----------
export const adminListAllDeployments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data: deps } = await supabaseAdmin
      .from("deployments").select("*").order("created_at", { ascending: false });
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id,email");
    const emailMap = new Map((profiles ?? []).map((p) => [p.id, p.email]));
    return {
      deployments: (deps ?? []).map((d) => ({ ...d, owner_email: emailMap.get(d.user_id) ?? null })),
    };
  });

// ---------- ADMIN DELETE BOT ----------
export const adminDeleteDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), appName: z.string() }).parse)
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    try {
      await fetch(`${HEROKU_API}/apps/${data.appName}`, {
        method: "DELETE", headers: herokuHeaders(getHerokuKey()),
      });
    } catch {
      // continue — still remove DB record
    }
    await supabaseAdmin.from("deployments").delete().eq("id", data.id);
    return { ok: true };
  });

// ---------- LIST PAYMENTS ----------
export const adminListPayments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data: pays } = await supabaseAdmin
      .from("payments").select("*").order("created_at", { ascending: false }).limit(200);
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id,email");
    const emailMap = new Map((profiles ?? []).map((p) => [p.id, p.email]));
    return {
      payments: (pays ?? []).map((p) => ({ ...p, owner_email: emailMap.get(p.user_id) ?? null })),
    };
  });
