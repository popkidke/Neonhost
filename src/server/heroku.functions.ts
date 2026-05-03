import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const HEROKU_API = "https://api.heroku.com";
const HEADERS = (token: string) => ({
  Accept: "application/vnd.heroku+json; version=3",
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});

const REPO_TARBALL = "https://github.com/popkidmain/NEON-MD/tarball/main";

function getPlatformKey(): string {
  // Try runtime env first (Lovable Cloud, Render env vars), then build-time
  // inlined env (works on Render when set as VITE_HEROKU_PLATFORM_API_KEY at build time).
  const key =
    process.env.HEROKU_PLATFORM_API_KEY ||
    process.env.VITE_HEROKU_PLATFORM_API_KEY ||
    (import.meta.env.VITE_HEROKU_PLATFORM_API_KEY as string | undefined);
  if (!key) {
    throw new Error(
      "Hosting platform is not configured. If self-hosting on Render, add HEROKU_PLATFORM_API_KEY (or VITE_HEROKU_PLATFORM_API_KEY) as an environment variable in your Render service settings, then redeploy.",
    );
  }
  return key;
}

// Kept for signature compatibility; ignores per-user key and uses platform key.
async function getKey(_supabase: unknown, _userId: string): Promise<string> {
  return getPlatformKey();
}

export const saveHerokuKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ apiKey: z.string().min(20).max(200) }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // verify the key
    const res = await fetch(`${HEROKU_API}/account`, { headers: HEADERS(data.apiKey) });
    if (!res.ok) {
      return { ok: false as const, error: "Invalid Heroku API key" };
    }
    const account = await res.json();
    const { error } = await supabase
      .from("profiles")
      .update({ heroku_api_key: data.apiKey })
      .eq("id", userId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, email: account.email as string };
  });

export const getProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("profiles")
      .select("display_name, email")
      .eq("id", userId)
      .single();
    return {
      display_name: data?.display_name ?? null,
      email: data?.email ?? null,
      // Hosting key is managed by the platform — always available to users.
      hasHerokuKey: true,
    };
  });

export const listDeployments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("deployments")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { deployments: data ?? [] };
  });

export const createDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      appName: z
        .string()
        .min(3)
        .max(30)
        .regex(/^[a-z][a-z0-9-]+$/, "Lowercase letters, numbers, and dashes only"),
      sessionId: z.string().min(5).max(5000),
      envVars: z
        .array(
          z.object({
            key: z
              .string()
              .min(1)
              .max(64)
              .regex(/^[A-Z][A-Z0-9_]*$/, "Use UPPER_SNAKE_CASE"),
            value: z.string().max(10000),
          }),
        )
        .max(50)
        .optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const apiKey = await getKey(supabase, userId);

    // ---- Admin gets unlimited free deploys ----
    const { data: adminRole } = await supabase
      .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
    const isAdmin = !!adminRole;

    // ---- Charge 10 PKS per deployment (1 deploy slot = 10 PKS) ----
    const DEPLOY_COST = 10;
    const { data: bal } = await supabase
      .from("coin_balances").select("balance,total_spent").eq("user_id", userId).maybeSingle();
    const currentBalance = bal?.balance ?? 0;
    if (!isAdmin && currentBalance < DEPLOY_COST) {
      return {
        ok: false as const,
        error: `You need ${DEPLOY_COST} PKS to deploy a bot. Your balance is ${currentBalance} PKS. Buy more coins to continue.`,
        needCoins: true,
      };
    }

    // 1. Create app
    const createRes = await fetch(`${HEROKU_API}/apps`, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({ name: data.appName, region: "us", stack: "heroku-24" }),
    });
    const appPayload = await createRes.json();
    if (!createRes.ok) {
      return { ok: false as const, error: appPayload.message ?? "Failed to create app" };
    }

    // 2. Build full config var map: SESSION_ID always, plus user-supplied vars.
    //    Reserved keys (SESSION_ID) cannot be overridden by the env-var editor.
    const configVars: Record<string, string> = { SESSION_ID: data.sessionId };
    for (const { key, value } of data.envVars ?? []) {
      if (key === "SESSION_ID") continue;
      configVars[key] = value;
    }

    await fetch(`${HEROKU_API}/apps/${data.appName}/config-vars`, {
      method: "PATCH",
      headers: HEADERS(apiKey),
      body: JSON.stringify(configVars),
    });

    // 3. Trigger build from tarball
    const buildRes = await fetch(`${HEROKU_API}/apps/${data.appName}/builds`, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({ source_blob: { url: REPO_TARBALL, version: "main" } }),
    });
    const build = await buildRes.json();

    // 4. Save in DB
    const { data: row, error } = await supabase
      .from("deployments")
      .insert({
        user_id: userId,
        app_name: data.appName,
        session_id: data.sessionId,
        status: buildRes.ok ? "building" : "failed",
        heroku_app_id: appPayload.id,
        web_url: appPayload.web_url,
        last_log: build.output_stream_url ?? null,
      })
      .select()
      .single();

    if (error) return { ok: false as const, error: error.message };

    // 5. Charge the coins now that the deployment row exists (admins deploy free)
    if (buildRes.ok && !isAdmin) {
      const newBal = currentBalance - DEPLOY_COST;
      const newSpent = (bal?.total_spent ?? 0) + DEPLOY_COST;
      await supabase.from("coin_balances").upsert({
        user_id: userId, balance: newBal, total_spent: newSpent,
      });
      await supabase.from("coin_transactions").insert({
        user_id: userId,
        amount: -DEPLOY_COST,
        kind: "deploy_charge",
        reference: row.id,
        note: `Deployed ${data.appName}`,
      });
    }

    return { ok: true as const, deployment: row };
  });

export const restartDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ appName: z.string() }).parse)
  .handler(async ({ data, context }) => {
    const apiKey = await getKey(context.supabase, context.userId);
    const res = await fetch(`${HEROKU_API}/apps/${data.appName}/dynos`, {
      method: "DELETE",
      headers: HEADERS(apiKey),
    });
    return { ok: res.ok };
  });

export const deleteDeployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ appName: z.string(), id: z.string() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const apiKey = await getKey(supabase, userId);
    await fetch(`${HEROKU_API}/apps/${data.appName}`, {
      method: "DELETE",
      headers: HEADERS(apiKey),
    });
    await supabase.from("deployments").delete().eq("id", data.id).eq("user_id", userId);
    return { ok: true };
  });

export const fetchLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ appName: z.string() }).parse)
  .handler(async ({ data, context }) => {
    try {
      const apiKey = await getKey(context.supabase, context.userId);
      const sessionRes = await fetch(`${HEROKU_API}/apps/${data.appName}/log-sessions`, {
        method: "POST",
        headers: HEADERS(apiKey),
        body: JSON.stringify({ lines: 200, tail: false }),
      });
      const sessionData = await sessionRes.json();
      if (!sessionRes.ok || !sessionData.logplex_url) {
        return { ok: false as const, logs: "", error: sessionData.message ?? "No logs available" };
      }
      const logsRes = await fetch(sessionData.logplex_url);
      const logs = await logsRes.text();
      return { ok: true as const, logs };
    } catch (e) {
      return { ok: false as const, logs: "", error: (e as Error).message };
    }
  });

export const getAppStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ appName: z.string() }).parse)
  .handler(async ({ data, context }) => {
    try {
      const apiKey = await getKey(context.supabase, context.userId);
      const res = await fetch(`${HEROKU_API}/apps/${data.appName}/dynos`, {
        headers: HEADERS(apiKey),
      });
      if (!res.ok) return { ok: false as const, dynos: [] };
      const dynos = await res.json();
      return { ok: true as const, dynos };
    } catch {
      return { ok: false as const, dynos: [] };
    }
  });
