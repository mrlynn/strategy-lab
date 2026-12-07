import { MongoClient, type Db } from "mongodb";
import { getDbEnv } from "./env";

interface Cached {
  client: MongoClient;
  dbName: string;
}

// Survive Next.js hot reloads in development without opening new pools.
const globalForMongo = globalThis as typeof globalThis & { __strategyLabMongo?: Cached };

export function getMongoClient(): MongoClient {
  return getCached().client;
}

export function getDb(): Db {
  const { client, dbName } = getCached();
  return client.db(dbName);
}

export async function closeMongo(): Promise<void> {
  const cached = globalForMongo.__strategyLabMongo;
  globalForMongo.__strategyLabMongo = undefined;
  await cached?.client.close();
}

function getCached(): Cached {
  if (!globalForMongo.__strategyLabMongo) {
    const env = getDbEnv();
    globalForMongo.__strategyLabMongo = {
      client: new MongoClient(env.MONGODB_URI, { appName: "strategy-lab" }),
      dbName: env.MONGODB_DB,
    };
  }
  return globalForMongo.__strategyLabMongo;
}
