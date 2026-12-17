import { tailorResume, withIds } from "@resumith/core";
import { streamSteps } from "@/lib/server.ts";
import { TailorBody } from "@/lib/types.ts";

export const POST = (request: Request) =>
  streamSteps(request, TailorBody, (runner, { resume, ...input }) => tailorResume(runner, { ...input, base: withIds(resume) }));
