import { createClient } from "@supabase/supabase-js";
import { agents } from "@/lib/ai/agents";
import { available, generate, models } from "@/lib/ai/providers";

export const maxDuration = 60;

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  const user = url && key && token ? (await createClient(url, key).auth.getUser(token)).data.user : null;
  // Only the owner may spend the API keys.
  if (!user?.email || user.email !== process.env.ALLOWED_EMAIL)
    return Response.json({ error: "Not allowed. Sign in with the ALLOWED_EMAIL account." }, { status: 403 });
  try {
    const b = await req.json();
    if (b.action === "providers") return Response.json({ providers: available() });
    if (b.action === "models") return Response.json({ models: await models(b.provider) });
    if (!Object.hasOwn(agents, b.agent) || typeof b.prompt !== "string" || b.prompt.length > 20000)
      throw new Error("Invalid request.");
    return Response.json(await generate(b.provider, b.model, agents[b.agent], b.prompt));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Request failed." }, { status: 400 });
  }
}
