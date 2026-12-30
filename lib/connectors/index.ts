export type Connector = {
  id: string;
  name: string;
  auth: "api_key";
  permissions: string;
  actions: string[];
  rateLimit: string;
  verify(token: string): Promise<string>; // returns account name, throws on failure
};

async function getJson(url: string, token: string) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": "FluxGPT" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 401 || res.status === 403) throw new Error("The service rejected this token.");
  if (!res.ok) throw new Error(`The service returned error ${res.status}.`);
  return res.json();
}

// AI keys are checked by listing models, which costs nothing.
const ai = (id: string, name: string, url: string, headers: (k: string) => Record<string, string>): Connector => ({
  id, name, auth: "api_key", permissions: "Paste an API key. The provider bills your API usage.",
  actions: ["Run tasks"], rateLimit: "Set by your provider plan",
  async verify(key) {
    const res = await fetch(url, { headers: headers(key), cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`${name} rejected this key (error ${res.status}).`);
    return `Key ending ${key.slice(-4)}`;
  },
});

export const connectors: Connector[] = [
  ai("anthropic", "Claude", "https://api.anthropic.com/v1/models", (k) => ({ "x-api-key": k, "anthropic-version": "2023-06-01" })),
  ai("openai", "ChatGPT (OpenAI)", "https://api.openai.com/v1/models", (k) => ({ Authorization: `Bearer ${k}` })),
  ai("gemini", "Gemini", "https://generativelanguage.googleapis.com/v1beta/models", (k) => ({ "x-goog-api-key": k })),
  {
    id: "github", name: "GitHub", auth: "api_key",
    permissions: "Fine-grained token with read-only access",
    actions: ["Check the account"],
    rateLimit: "5,000 requests per hour with a personal token",
    async verify(token) {
      return (await getJson("https://api.github.com/user", token)).login;
    },
  },
  {
    id: "cloudflare", name: "Cloudflare", auth: "api_key",
    permissions: "User API token with the least access you need",
    actions: ["Check the token"],
    rateLimit: "See Cloudflare's API limits",
    async verify(token) {
      const data = await getJson("https://api.cloudflare.com/client/v4/user/tokens/verify", token);
      if (data.result?.status !== "active") throw new Error("This token is not active.");
      return `Token ${String(data.result.id).slice(0, 8)}`;
    },
  },
];
