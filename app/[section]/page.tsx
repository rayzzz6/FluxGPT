import { notFound } from "next/navigation";
import { sections, slug } from "@/lib/nav";
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const name = sections.find((s) => slug(s) === section);
  if (!name) notFound();
  return (<><h1 className="text-3xl font-bold">{name}</h1><p className="mt-3 text-zinc-400">Not built yet.</p></>);
}
