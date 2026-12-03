import pg from "pg";


export const DEFAULT_DATABASE_URL =
  "postgres://autopilot:autopilot_dev@127.0.0.1:5432/autopilot";

export function createDb(databaseUrl = DEFAULT_DATABASE_URL) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 3000,
  });
  return {
    query: (text, params) => pool.query(text, params),

    transaction: async (work) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await work({ query: (text, params) => client.query(text, params) });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}