import { matchJob, withIds } from "@resumith/core";
import { streamSteps } from "@/lib/server.ts";
import { MatchBody } from "@/lib/types.ts";

export const POST = (request: Request) =>
  streamSteps(request, MatchBody, (runner, { resume, ...input }) => matchJob(runner, { ...input, base: withIds(resume) }));
