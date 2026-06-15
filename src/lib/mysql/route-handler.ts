import { MySQLQueryClient } from "./types";
import { createMySqlEmulator } from "./emulator";

export async function createClient(): Promise<MySQLQueryClient> {
  return createMySqlEmulator() as unknown as MySQLQueryClient;
}

