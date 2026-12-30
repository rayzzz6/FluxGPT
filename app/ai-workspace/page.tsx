"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Step = { agent: string; task: string; state: string; output?: string };

async function api(body: object) {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  const res = await fetch("/api/ai", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

export default function Workspace() {
  const [providers, setProviders] = useState<string[]>([]);
  const [provider, setProvider] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [tokens, setTokens] = useState(0);
  const fail = (e: Error) => setMsg(e.message);

  useEffect(() => { api({ action: "providers" }).then((d) => { setProviders(d.providers); setProvider(d.providers[0]); }).catch(fail); }, []);
  useEffect(() => {
    if (!provider) return;
    setModel(""); setModels([]);
    api({ action: "models", provider }).then((d) => { setModels(d.models); if (provider === "mock") setModel("mock"); }).catch(fail);
  }, [provider]);

  async function run() {
    setBusy(true); setSteps([]); setTokens(0); setMsg("Director is planning…");
    let list: Step[] = [];
    let current = 0;
    try {
      const plan = await api({ provider, model, agent: "director", prompt });
      setTokens(plan.tokens);
      const json = plan.text.match(/\[[\s\S]*\]/)?.[0];
      if (!json) throw new Error("The Director did not return a plan. Try again.");
      list = JSON.parse(json).slice(0, 4).map((s: Step) => ({ agent: s.agent, task: s.task, state: "Pending" }));
      setSteps([...list]); setMsg("");
      let context = prompt;
      for (current = 0; current < list.length; current++) {
        list[current].state = "Running"; setSteps([...list]);
        const r = await api({ provider, model, agent: list[current].agent, prompt: `${context}\n\nYour task: ${list[current].task}`.slice(-20000) });
        list[current] = { ...list[current], state: "Completed", output: r.text };
        context += `\n\n${r.text}`;
        setSteps([...list]); setTokens((t) => t + r.tokens);
      }
    } catch (e) {
      if (list[current]) { list[current].state = "Failed"; setSteps([...list]); }
      fail(e as Error);
    }
    setBusy(false);
  }

  const box = "w-full rounded border border-line bg-panel p-3";
  return (
    <div className="max-w-xl space-y-3">
      <h1 className="text-3xl font-bold">AI Workspace</h1>
      <select aria-label="Provider" className={box} value={provider} onChange={(e) => setProvider(e.target.value)}>
        {providers.map((p) => <option key={p}>{p}</option>)}
      </select>
      <select aria-label="Model" className={box} value={model} onChange={(e) => setModel(e.target.value)}>
        <option value="">Choose a model</option>
        {models.map((m) => <option key={m}>{m}</option>)}
      </select>
      <textarea aria-label="Instruction" className={box} rows={5} placeholder="What should FluxGPT do?" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <button className="rounded bg-flux px-4 py-2 text-black disabled:opacity-40" disabled={busy || !model || !prompt.trim()} onClick={run}>Run</button>
      <p role="status" className="text-flux">{msg}</p>
      {steps.map((s, i) => (
        <section key={i} className="border-t border-line py-3">
          <h2 className="font-bold">{s.agent}: {s.state}</h2>
          <p className="text-zinc-400">{s.task}</p>
          {s.output && <pre className="mt-2 whitespace-pre-wrap font-sans">{s.output}</pre>}
        </section>
      ))}
      {tokens > 0 && <p className="text-zinc-400">{tokens} tokens used</p>}
    </div>
  );
}
