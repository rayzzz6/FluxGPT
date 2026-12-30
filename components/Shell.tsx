"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { sections, slug } from "@/lib/nav";
import { supabase } from "@/lib/supabase";

export default function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(!supabase);
  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => {
      if (!data.session && path !== "/login") router.replace("/login");
      else setReady(true);
    });
  }, [path, router]);
  if (!ready && path !== "/login") return <p className="p-6">Loading…</p>;
  return (
    <div className="min-h-screen md:flex">
      <header className="border-b border-line p-4 md:w-60 md:border-b-0 md:border-r">
        <div className="flex justify-between">
          <Link href="/" className="text-xl font-bold">FluxGPT</Link>
          <button className="md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
        </div>
        <nav className={`${open ? "block" : "hidden"} mt-4 md:block`}>
          {["Overview", ...sections].map((s) => {
            const href = s === "Overview" ? "/" : `/${slug(s)}`;
            return <Link key={s} href={href} onClick={() => setOpen(false)} className={`block py-2 ${path === href ? "text-flux" : "text-zinc-400"}`}>{s}</Link>;
          })}
        </nav>
      </header>
      <main className="flex-1 p-6 md:p-10">
        {!supabase && <p className="mb-6 text-flux">Demo mode: add your Supabase keys to turn on sign-in.</p>}
        {children}
      </main>
    </div>
  );
}
