import { MySQLQueryClient } from "./types";
import { createMySqlEmulator } from "./emulator";

export function createServiceClient(): MySQLQueryClient {
  return createMySqlEmulator() as unknown as MySQLQueryClient;
}


