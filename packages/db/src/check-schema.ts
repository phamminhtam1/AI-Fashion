import postgres from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "./schema.js";

const client = postgres(
  process.env.DATABASE_URL ?? "postgres://elane:elane@localhost:5432/elane",
  { max: 1 },
);

try {
  const columns = await client<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = 'public'
  `;
  const actual = new Set(columns.map((column) => `${column.table_name}.${column.column_name}`));
  const missing: string[] = [];
  for (const table of Object.values(schema)) {
    const config = getTableConfig(table);
    for (const column of config.columns) {
      const name = `${config.name}.${column.name}`;
      if (!actual.has(name)) missing.push(name);
    }
  }
  if (missing.length) {
    throw new Error(`Database schema is missing columns: ${missing.join(", ")}. Add and run the corresponding migrations.`);
  }
  console.log(`Schema check passed: ${Object.keys(schema).length} tables match the required columns.`);
} finally {
  await client.end();
}
