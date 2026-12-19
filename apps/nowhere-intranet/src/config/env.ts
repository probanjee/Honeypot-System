/**
 * VIGILANCE Nowhere Esports Intranet - Environment Configuration
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Automatically load local .env file if available
try {
  if (typeof (process as any).loadEnvFile === 'function') {
    const candidates = [
      path.resolve(process.cwd(), '.env'),
      path.resolve(__dirname, '..', '..', '.env'),
      path.resolve(process.cwd(), '..', '..', '.env'),
    ];
    for (const envPath of candidates) {
      if (fs.existsSync(envPath)) {
        (process as any).loadEnvFile(envPath);
        break;
      }
    }
  }
} catch {
  // Graceful fallback when .env is absent
}

export interface EnvConfig {
  nodeEnv: string;
  port: number;
  mongoUri: string;
  mongoDbName: string;
  rulesPath: string;
  sensorId: string;
  maxBodySizeBytes: number;
  backendApiUrl: string;
  sensorIngestSecret: string;
  opsApiSecret: string;
  kafkaBrokers: string[];
  adminPortalUrl: string;
  socRadarUrl: string;
  operatorUser: string;
  operatorPassword: string;
  sessionSecret: string;
}

export function loadEnvConfig(): EnvConfig {
  const isProd = (process.env.NODE_ENV || 'development') === 'production';
  const rawBrokers = (process.env.KAFKA_BROKERS || '').trim();
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017',
    mongoDbName: process.env.MONGO_DB_NAME || (process.env.NODE_ENV === 'test' ? 'vigilance_evidence_test' : 'vigilance_evidence'),
    rulesPath: process.env.RULES_PATH || '../../configs/honeypot-rules.yaml',
    sensorId: process.env.SENSOR_ID || 'nowhere-intranet',
    maxBodySizeBytes: parseInt(process.env.MAX_BODY_SIZE_BYTES || '4096', 10),
    backendApiUrl: (process.env.BACKEND_API_URL || (isProd ? '' : 'http://127.0.0.1:8000')).replace(/\/$/, ''),
    sensorIngestSecret: process.env.SENSOR_INGEST_SECRET || 'dev-vigilance-sensor-secret-change-in-prod',
    opsApiSecret: process.env.OPS_API_SECRET || 'dev-vigilance-ops-secret-change-in-prod',
    kafkaBrokers: rawBrokers ? rawBrokers.split(',').map((b) => b.trim()).filter(Boolean) : [],
    adminPortalUrl: process.env.ADMIN_PORTAL_URL || (isProd ? 'https://honeypot-system-rho.vercel.app/' : 'http://localhost:3001/'),
    socRadarUrl: process.env.SOC_RADAR_URL || (isProd ? 'https://vigilance-soc-radar.vercel.app/' : 'http://localhost:5173/'),
    operatorUser: process.env.OPERATOR_USERNAME || process.env.ADMIN_USER || 'admin',
    operatorPassword: process.env.OPERATOR_PASSWORD || process.env.ADMIN_PASS || 'nowhere-ops-2026',
    sessionSecret: process.env.SESSION_SECRET || 'dev-nowhere-ops-session-secret-change-in-prod',
  };
}
