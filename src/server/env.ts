import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { ReliefError } from "./errors";

let loaded = false;

export function loadEnv(): void {
  if (loaded) {
    return;
  }
  loaded = true;
  const files = [process.env.RELIEFFLOW_ENV_FILE, ".env.local", ".env"].filter((name): name is string => Boolean(name));
  for (const name of files) {
    const file = path.resolve(process.cwd(), name);
    if (!existsSync(file)) {
      continue;
    }
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      if (line.trimStart().startsWith("#")) {
        continue;
      }
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!match) {
        continue;
      }
      const [, key, raw] = match;
      if (process.env[key] === undefined) {
        process.env[key] = raw.replace(/^["']|["']$/g, "");
      }
    }
  }
}

export function env(name: string): string | undefined {
  loadEnv();
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) {
    throw new ReliefError("config.missing", { name }, 503);
  }
  return value;
}
