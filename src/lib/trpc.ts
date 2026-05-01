// Browser-side tRPC client. Components use `trpc.institution.list.useQuery()` etc.
"use client";
import { createTRPCReact } from "@trpc/react-query";
import type { AppRouter } from "@/server/routers/_app";

export const trpc = createTRPCReact<AppRouter>();
