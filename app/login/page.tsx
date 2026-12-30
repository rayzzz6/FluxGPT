"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Mode = "in" | "up" | "forgot" | "reset";
const titles = { in: "Sign in", up: "Create account", forgot: "Send reset link", reset: "Save new password" };

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const reset = new URLSearchParams(location.search).has("reset");
    const linkError = new URLSearchParams(location.hash.slice(1)).get("error_description");
    if (reset) setMode("reset");
    if (linkError) setMsg(`${linkError}. Request a new link.`);
    const sub = supabase?.auth.onAuthStateChange((_, session) => { if (session && !reset) router.replace("/"); });
    return () => sub?.data.subscription.unsubscribe();
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return setMsg("Sign-in is not set up yet.");
    setBusy(true); setMsg("");
    const redirect = `${location.origin}/login`;
    const { data, error } =
      mode === "in" ? await supabase.auth.signInWithPassword({ email, password })
      : mode === "up" ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
      : mode === "forgot" ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${redirect}?reset=1` })
      : await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (mode === "reset") router.replace("/");
    else if (mode === "forgot") setMsg("If that email has an account, a reset link is on its way.");
    else if (!(data && "session" in data && data.session)) setMsg("Check your email to confirm your account.");
  }

  const go = (m: Mode) => { setMode(m); setMsg(""); };
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <p className="text-4xl font-bold">FluxGPT</p>
        <p className="text-muted">Create. Connect. Automate.</p>
        <h1 className="text-xl">{titles[mode]}</h1>
        {mode !== "reset" && <input required type="email" autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        {mode !== "forgot" && <div className="space-y-2">
          <input required minLength={mode === "in" ? 1 : 8} type={show ? "text" : "password"} autoComplete={mode === "in" ? "current-password" : "new-password"}
            placeholder={mode === "in" ? "Password" : "Password (8 or more characters)"} aria-label="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="link" onClick={() => setShow(!show)}>{show ? "Hide password" : "Show password"}</button>
        </div>}
        <button className="btn w-full" disabled={busy}>{busy ? "Working…" : titles[mode]}</button>
        <p role="status" className="text-flux">{msg}</p>
        <div className="flex justify-between">
          <button type="button" className="link" onClick={() => go(mode === "in" ? "up" : "in")}>{mode === "in" ? "Create account" : "Back to sign in"}</button>
          {mode === "in" && <button type="button" className="link" onClick={() => go("forgot")}>Forgot password?</button>}
        </div>
      </form>
    </main>
  );
}
