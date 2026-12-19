/**
 * VIGILANCE Nowhere Esports Intranet - Server Entry Point
 * Starts HTTP server, connects to MongoDB, and registers graceful shutdown hooks.
 */

import { loadEnvConfig } from './config/env.js';
import { createApp } from './app.js';
import { IEvidenceRepository } from './repository/evidenceRepository.interface.js';
import { MockEvidenceRepository } from './repository/mockEvidenceRepository.js';
import { MongoEvidenceRepository } from './repository/mongoEvidenceRepository.js';
import { KafkaProducer } from './kafka/kafkaProducer.js';
import { OutboxPublisher } from './kafka/outboxPublisher.js';

async function bootstrap() {
  const env = loadEnvConfig();
  console.log('===============================================================');
  console.log('   VIGILANCE HONEYPOT SENSOR: NOWHERE ESPORTS INTRANET         ');
  console.log('===============================================================');
  console.log(`[INIT] Environment: ${env.nodeEnv}`);
  console.log(`[INIT] Target HTTP Port: ${env.port}`);

  let evidenceRepo: IEvidenceRepository;
  let closeStore: (() => Promise<void>) | null = null;
  let outboxPublisher: OutboxPublisher | null = null;
  let kafkaProducer: KafkaProducer | null = null;
  if (process.env.USE_MOCK_EVIDENCE === 'true') {
    console.log('[INIT] USE_MOCK_EVIDENCE=true -> Using explicit MockEvidenceRepository');
    evidenceRepo = new MockEvidenceRepository();
  } else {
    console.log(`[INIT] Connecting to MongoDB Evidence Store at ${env.mongoUri}...`);
    const mongoRepo = new MongoEvidenceRepository({
      uri: env.mongoUri,
      dbName: env.mongoDbName,
    });

    try {
      await mongoRepo.connect();
      console.log(`[INIT] MongoDB connected successfully (Database: ${env.mongoDbName})`);
      evidenceRepo = mongoRepo;
      closeStore = () => mongoRepo.close();
    } catch (err) {
      console.error(`\n[FATAL] MongoDB connection failed: ${(err as Error).message}`);
      console.error('[DIAGNOSTIC] Ensure MongoDB is running locally on port 27017 or launch via Docker:');
      console.error('             docker run -d -p 127.0.0.1:27017:27017 --name vigilance-mongo mongo:7.0');
      console.error('[POLICY] Per VIGILANCE ADR-006, silent in-memory fallback is disabled in development.\n');
      process.exit(1);
    }
  }

  if (env.kafkaBrokers.length > 0 && process.env.USE_MOCK_EVIDENCE !== 'true') {
    try {
      kafkaProducer = new KafkaProducer({ brokers: env.kafkaBrokers });
      await kafkaProducer.connect();
      outboxPublisher = new OutboxPublisher(evidenceRepo, kafkaProducer);
      outboxPublisher.start();
      console.log(`[INIT] Kafka OutboxPublisher active (brokers: ${env.kafkaBrokers.join(',')})`);
    } catch (err) {
      console.warn(`[INIT] Kafka unavailable, relying on HTTP ingest bridge: ${(err as Error).message}`);
      kafkaProducer = null;
      outboxPublisher = null;
    }
  }

  const app = createApp({
    evidenceRepository: evidenceRepo,
    rulesPath: env.rulesPath,
    maxBodySizeBytes: env.maxBodySizeBytes,
    ingestConfig: env.backendApiUrl
      ? {
          ingestUrl: env.backendApiUrl,
          sensorSecret: env.sensorIngestSecret,
          sensorId: env.sensorId,
        }
      : undefined,
  });

  const server = app.listen(env.port, () => {
    console.log(`[READY] Nowhere Esports Intranet active on http://127.0.0.1:${env.port}`);
    console.log(`[READY] Backend ingest bridge: ${env.backendApiUrl || 'disabled'}`);
    console.log('[READY] Decoy pages: http://127.0.0.1:' + env.port + '/');
    console.log('[READY] Tournament API: http://127.0.0.1:' + env.port + '/api/v1/tournaments');
    console.log('[READY] Canary Traps: http://127.0.0.1:' + env.port + '/.env, /admin');
    console.log('===============================================================\n');
  });

  // Graceful shutdown handling
  const shutdown = async (signal: string) => {
    console.log(`\n[SHUTDOWN] Received ${signal}. Closing HTTP listener and store connections...`);
    server.close(async () => {
      if (outboxPublisher) {
        await outboxPublisher.stop();
      }
      if (kafkaProducer) {
        await kafkaProducer.disconnect();
      }
      if (closeStore) {
        await closeStore();
      }
      console.log('[SHUTDOWN] Clean exit completed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch(err => {
  console.error('[BOOTSTRAP_ERROR]', err);
  process.exit(1);
});
