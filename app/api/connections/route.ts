import { createClient } from "@supabase/supabase-js";
import { connectors } from "@/lib/connectors";
import { encrypt } from "@/lib/crypto";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function session(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!url || !key || !token) return null;
  const db = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data } = await db.auth.getUser(token);
  return data.user ? { db, user: data.user } : null;
}

export async function POST(req: Request) {
  const s = await session(req);
  if (!s) return fail("Sign in first.", 401);
  const body = await req.json().catch(() => null);
  const connector = connectors.find((c) => c.id === body?.connector);
  const secret = typeof body?.token === "string" ? body.token.trim() : "";
  if (!connector || !secret || secret.length > 500) return fail("Choose a service and paste its token.");
  try {
    const account = await connector.verify(secret);
    const { error } = await s.db.from("connections").upsert(
      { user_id: s.user.id, connector_id: connector.id, account, secret: encrypt(secret) },
      { onConflict: "user_id,connector_id,account" },
    );
    if (error) return fail("Could not save the connection.", 500);
    await s.db.from("connection_logs").insert({ connector_id: connector.id, event: `Connected ${account}` });
    return Response.json({ account });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Connection failed.";
    await s.db.from("connection_logs").insert({ connector_id: connector.id, event: `Failed: ${message}` });
    return fail(message);
  }
}
