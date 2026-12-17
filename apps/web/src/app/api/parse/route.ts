import { parseResume } from "@resumith/core";
import { streamSteps } from "@/lib/server.ts";
import { ParseBody } from "@/lib/types.ts";

export const POST = (request: Request) =>
  streamSteps(request, ParseBody, (runner, { resume }) => parseResume(runner, resume));
