import Link from "next/link";
export default function Home() {
  return (<div className="max-w-xl space-y-5">
    <h1 className="text-4xl font-bold">What will you make today?</h1>
    <p className="text-muted">Connect an AI service with your own API key, then give it a task.</p>
    <Link href="/connections" className="card block"><b>Connect your AI</b><br />Claude, ChatGPT (OpenAI) or Gemini</Link>
    <Link href="/ai-workspace" className="card block"><b>Open the workspace</b><br />Plan and run a task step by step</Link>
  </div>);
}
