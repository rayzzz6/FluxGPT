import { createClient } from "@supabase/supabase-js";
import { agents } from "@/lib/ai/agents";
import { decrypt } from "@/lib/crypto";
import { available, generate, models } from "@/lib/ai/providers";

export const maxDuration = 300;

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!url || !key || !token) return Response.json({ error: "Sign in first." }, { status: 401 });
  const db = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const user = (await db.auth.getUser(token)).data.user;
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    const keys: Record<string, string> = {};
    // Only the owner may spend the server's API keys.
    if (user.email_confirmed_at && user.email === process.env.ALLOWED_EMAIL)
      for (const id of ["nvidia", "gemini", "openai", "anthropic"]) keys[id] = process.env[`${id.toUpperCase()}_API_KEY`] ?? "";
    const { data } = await db.from("connections").select("connector_id,secret").order("created_at");
    for (const row of data ?? [])
      if (["anthropic", "openai", "gemini"].includes(row.connector_id)) keys[row.connector_id] = decrypt(row.secret);
    const b = await req.json();
    if (b.action === "providers") return Response.json({ providers: available(keys) });
    if (b.action === "models") return Response.json({ models: await models(b.provider, keys) });
    if (!Object.hasOwn(agents, b.agent) || typeof b.prompt !== "string" || b.prompt.length > 20000)
      throw new Error("Invalid request.");
    return Response.json(await generate(keys, b.provider, b.model, agents[b.agent], b.prompt));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Request failed." }, { status: 400 });
  }
}
