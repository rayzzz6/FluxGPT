"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

const links = [["/", "Home"], ["/ai-workspace", "AI Workspace"], ["/connections", "Connections"]];

export default function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    if (path === "/login") return;
    const sub = supabase?.auth.onAuthStateChange((_, s) => {
      if (s) setEmail(s.user.email ?? "");
      else { setEmail(null); router.replace("/login"); }
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [path, router]);
  if (path === "/login") return <>{children}</>;
  if (email === null) return <p className="p-6">{supabase ? "Loading…" : "Sign-in is not set up yet."}</p>;
  return (
    <div className="min-h-screen md:flex">
      <header className="border-b border-line bg-panel p-4 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r">
        <Link href="/" className="text-2xl font-bold">FluxGPT</Link>
        <nav className="mt-4 flex gap-1 overflow-x-auto md:flex-col">
          {links.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2 ${path === href ? "bg-flux text-ink" : "text-muted"}`}>{name}</Link>)}
        </nav>
        <div className="mt-3 flex justify-between gap-3 text-sm text-muted md:mt-auto md:flex-col">
          <span className="truncate">{email}</span>
          <button className="link text-left" onClick={() => supabase?.auth.signOut()}>Sign out</button>
        </div>
      </header>
      <main className="flex-1 p-5 md:p-10">{children}</main>
    </div>
  );
}
