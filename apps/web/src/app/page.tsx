import { checkAnthropic } from "@resumith/llm";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { App } from "@/components/App.tsx";
import { isExample } from "@/lib/server.ts";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!isExample()) return <App problem={await checkAnthropic().catch(() => null)} />;
  const read = (name: string) => readFile(join(process.cwd(), "../../examples", name), "utf8");
  return <App problem={null} example={{ resume: await read("resume-en.md"), job: await read("job-en.md") }} />;
}
