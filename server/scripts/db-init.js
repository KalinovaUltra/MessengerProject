import "dotenv/config";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const schemaPath = fileURLToPath(new URL("../schema.sql", import.meta.url));
const seedPath = fileURLToPath(new URL("../seed.sql", import.meta.url));

const result = spawnSync(
  "psql",
  [
    "-h",
    process.env.DB_HOST ?? "localhost",
    "-p",
    process.env.DB_PORT ?? "5432",
    "-U",
    process.env.DB_USER ?? "postgres",
    "-d",
    process.env.DB_NAME ?? "tgchat",
    "-v",
    "ON_ERROR_STOP=1",
    "-f",
    schemaPath,
    "-f",
    seedPath,
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PGPASSWORD: process.env.DB_PASSWORD ?? "123",
    },
  },
);

if (result.error) {
  console.error(`Failed to run psql: ${result.error.message}`);
  process.exitCode = 1;
} else if (result.status !== 0) {
  process.exitCode = result.status ?? 1;
}
