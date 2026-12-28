import path from 'node:path';
import { HorlogDatabase } from './db.js';
import { createApiServer } from './app.js';

const PORT = Number(process.env.HORLOG_PORT ?? 3456);
const DB_PATH =
  process.env.HORLOG_DB_PATH ?? path.resolve(process.cwd(), 'data', 'horlog.sqlite');

async function main() {
  const db = await HorlogDatabase.open(DB_PATH);
  const server = createApiServer(db);

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`[Horlog API] Rodando em http://127.0.0.1:${PORT}`);
    console.log(`[Horlog API] Banco SQLite: ${DB_PATH}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[Horlog API] Erro ao iniciar:', err);
  process.exit(1);
});
