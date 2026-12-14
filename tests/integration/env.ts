import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../../supabase/functions/.env.local", import.meta.url), "utf8")
    .split("\n").filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
export const BASE = process.env.FUNCTIONS_URL ?? "http://127.0.0.1:54321/functions/v1";
export const WEIGH_TOKEN = env.WEIGH_TOKEN;
export const WIDGET_TOKEN = env.WIDGET_TOKEN;
export const CONNECTOR_SECRET = env.CONNECTOR_SECRET;
export const OWNER_ID = env.OWNER_ID;
