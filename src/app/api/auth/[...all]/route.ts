// Catch-all Better-Auth route. Handles /api/auth/sign-in, /api/auth/sign-up,
// /api/auth/session, etc. Better-Auth ships a Next.js handler factory.
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const { GET, POST } = toNextJsHandler(auth.handler);
