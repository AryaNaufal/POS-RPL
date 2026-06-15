import { MySQLQueryClient } from "./types";
import { createMySqlEmulator } from "./emulator";

export function createClient(): MySQLQueryClient {
  return createMySqlEmulator() as unknown as MySQLQueryClient;
}

