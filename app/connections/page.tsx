"use client";
import { useCallback, useEffect, useState } from "react";
import { connectors } from "@/lib/connectors";
import { supabase } from "@/lib/supabase";

type Row = { id: string; connector_id: string; account: string };

export default function Connections() {
  const [rows, setRows] = useState<Row[]>([]);
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("connections").select("id,connector_id,account");
    if (error) setMsg("Could not load connections. Run the 0002 migration.");
    else setRows(data);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function connect(id: string) {
    const session = (await supabase?.auth.getSession())?.data.session;
    if (!session) return setMsg("Sign in first.");
    setBusy(true);
    setMsg("Checking token…");
    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ connector: id, token: tokens[id] }),
      });
      const data = await res.json();
      setMsg(res.ok ? `Connected ${data.account}.` : data.error);
      if (res.ok) { setTokens((t) => ({ ...t, [id]: "" })); await load(); }
    } catch {
      setMsg("Network error. Try again.");
    }
    setBusy(false);
  }

  async function disconnect(row: Row) {
    if (!supabase || !window.confirm(`Disconnect ${row.account}?`)) return;
    const { error } = await supabase.from("connections").delete().eq("id", row.id);
    setMsg(error ? "Could not disconnect." : "Disconnected. Also revoke the token at the service.");
    await load();
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold">Connections</h1>
      <p role="status" className="my-3 text-flux">{msg}</p>
      {connectors.map((c) => (
        <section key={c.id} className="border-t border-line py-5">
          <h2 className="text-xl font-bold">{c.name}</h2>
          <p className="text-zinc-400">{c.permissions}</p>
          {rows.filter((r) => r.connector_id === c.id).map((r) => (
            <p key={r.id} className="mt-2 flex justify-between">{r.account}<button onClick={() => disconnect(r)}>Disconnect</button></p>
          ))}
          <input type="password" autoComplete="off" placeholder="API token" aria-label={`${c.name} API token`}
            className="my-3 w-full rounded border border-line bg-panel p-3"
            value={tokens[c.id] ?? ""} onChange={(e) => setTokens({ ...tokens, [c.id]: e.target.value })} />
          <button disabled={busy || !tokens[c.id]} onClick={() => connect(c.id)}
            className="rounded bg-flux px-4 py-2 text-black disabled:opacity-40">Connect {c.name}</button>
        </section>
      ))}
    </div>
  );
}
