import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';

/**
 * Starts the Express backend backed by an ephemeral in-memory MongoDB server
 * for local full-stack E2E verification before connecting MongoDB Atlas.
 */
async function startMemoryDevServer() {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'cadence_local_dev_secret_key_change_in_prod';
  process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
  process.env.CLIENT_URL =
    process.env.CLIENT_URL || 'http://localhost:5173,http://localhost:4173';
  const port = Number(process.env.PORT) || 5000;

  const mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await connectDB(uri);
  console.log(`Connected to in-memory MongoDB at ${uri}`);

  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`Test backend listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoServer.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startMemoryDevServer().catch((err) => {
  console.error('Failed to start in-memory backend:', err);
  process.exit(1);
});
