type Provider = { id: string; key?: string; base: string };

const list = (): Provider[] => [
  { id: "gemini", key: process.env.GEMINI_API_KEY, base: "https://generativelanguage.googleapis.com/v1beta" },
  { id: "nvidia", key: process.env.NVIDIA_API_KEY, base: "https://integrate.api.nvidia.com/v1" },
  { id: "openai", key: process.env.OPENAI_API_KEY, base: "https://api.openai.com/v1" },
];

export const available = () => [...list().filter((p) => p.key).map((p) => p.id), "mock"];

function find(id: string) {
  const p = list().find((x) => x.id === id && x.key);
  if (!p) throw new Error("That provider has no API key.");
  return p as Required<Provider>;
}

async function call(p: Required<Provider>, path: string, body?: unknown) {
  const auth: Record<string, string> = p.id === "gemini" ? { "x-goog-api-key": p.key } : { Authorization: `Bearer ${p.key}` };
  const res = await fetch(p.base + path, {
    method: body ? "POST" : "GET",
    headers: { ...auth, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok) throw new Error(`${p.id} returned error ${res.status}.`);
  return res.json();
}

export async function models(id: string): Promise<string[]> {
  if (id === "mock") return ["mock"];
  const p = find(id);
  if (id !== "gemini") return (await call(p, "/models")).data.map((m: { id: string }) => m.id);
  const data = await call(p, "/models?pageSize=1000");
  return data.models
    .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m: { name: string }) => m.name.replace("models/", ""));
}

export async function generate(id: string, model: string, system: string, prompt: string) {
  if (id === "mock") {
    const text = system.includes("Director") ? '[{"agent":"script","task":"Sample task"}]' : "Mock reply. No AI was called.";
    return { text, tokens: 0 };
  }
  const p = find(id);
  if (id === "gemini") {
    const d = await call(p, `/models/${encodeURIComponent(model)}:generateContent`, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    });
    const text = d.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? "").join("");
    if (!text) throw new Error("The model returned no text.");
    return { text, tokens: d.usageMetadata?.totalTokenCount ?? 0 };
  }
  const d = await call(p, "/chat/completions", { model, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] });
  const text = d.choices?.[0]?.message?.content;
  if (!text) throw new Error("The model returned no text.");
  return { text, tokens: d.usage?.total_tokens ?? 0 };
}
