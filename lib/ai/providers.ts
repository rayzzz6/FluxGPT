type Provider = { id: string; key?: string; base: string };

export type Keys = Record<string, string>;
const bases: Record<string, string> = {
  anthropic: "https://api.anthropic.com/v1",
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  nvidia: "https://integrate.api.nvidia.com/v1",
};

export const available = (keys: Keys) => [...Object.keys(bases).filter((id) => keys[id]), "mock"];

function find(id: string, keys: Keys) {
  if (!Object.hasOwn(bases, id) || !keys[id]) throw new Error("Connect this provider first.");
  return { id, key: keys[id], base: bases[id] };
}

async function call(p: ReturnType<typeof find>, path: string, body?: unknown) {
  const auth: Record<string, string> = p.id === "anthropic" ? { "x-api-key": p.key, "anthropic-version": "2023-06-01" } : p.id === "gemini" ? { "x-goog-api-key": p.key } : { Authorization: `Bearer ${p.key}` };
  const res = await fetch(p.base + path, {
    method: body ? "POST" : "GET",
    headers: { ...auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(280000),
  });
  if (!res.ok) throw new Error(`${p.id} returned error ${res.status}.`);
  return res.json();
}

export async function models(id: string, keys: Keys): Promise<string[]> {
  if (id === "mock") return ["mock"];
  const p = find(id, keys);
  if (id !== "gemini") return (await call(p, "/models")).data.map((m: { id: string }) => m.id);
  const data = await call(p, "/models?pageSize=1000");
  return data.models
    .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m: { name: string }) => m.name.replace("models/", ""));
}

export async function generate(keys: Keys, id: string, model: string, system: string, prompt: string) {
  if (id === "mock") {
    const text = system.includes("Director") ? '[{"agent":"script","task":"Sample task"}]' : "Mock reply. No AI was called.";
    return { text, tokens: 0 };
  }
  const p = find(id, keys);
  if (id === "gemini") {
    const d = await call(p, `/models/${encodeURIComponent(model)}:generateContent`, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    });
    const text = d.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? "").join("");
    if (!text) throw new Error("The model returned no text.");
    return { text, tokens: d.usageMetadata?.totalTokenCount ?? 0 };
  }
  if (id === "anthropic") {
    const a = await call(p, "/messages", { model, max_tokens: 4096, system, messages: [{ role: "user", content: prompt }] });
    const out = a.content?.map((x: { text?: string }) => x.text ?? "").join("");
    if (!out) throw new Error("The model returned no text.");
    return { text: out, tokens: (a.usage?.input_tokens ?? 0) + (a.usage?.output_tokens ?? 0) };
  }
  const d = await call(p, "/chat/completions", { model, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] });
  const text = d.choices?.[0]?.message?.content;
  if (!text) throw new Error("The model returned no text.");
  return { text, tokens: d.usage?.total_tokens ?? 0 };
}
