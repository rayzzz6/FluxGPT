"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  async function run(mode: "in" | "up") {
    if (!supabase) return setMsg("Add Supabase keys first.");
    setMsg("Working…");
    const creds = { email, password };
    const { data, error } = mode === "in" ? await supabase.auth.signInWithPassword(creds) : await supabase.auth.signUp(creds);
    if (error) return setMsg(error.message);
    if (data.session) router.push("/");
    else setMsg("Check your email to confirm your account.");
  }
  const input = "w-full rounded border border-line bg-panel p-3";
  return (
    <div className="max-w-sm space-y-3">
      <h1 className="text-3xl font-bold">Sign in</h1>
      <input className={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={input} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="rounded bg-flux px-4 py-2 text-black" onClick={() => run("in")}>Sign in</button>
      <button className="ml-3" onClick={() => run("up")}>Create account</button>
      <p role="status">{msg}</p>
    </div>
  );
}
