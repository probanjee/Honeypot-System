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
}

export function loadEnvConfig(): EnvConfig {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017',
    mongoDbName: process.env.MONGO_DB_NAME || (process.env.NODE_ENV === 'test' ? 'vigilance_evidence_test' : 'vigilance_evidence'),
    rulesPath: process.env.RULES_PATH || '../../configs/honeypot-rules.yaml',
    sensorId: process.env.SENSOR_ID || 'honeypot-nowhere-01',
    maxBodySizeBytes: parseInt(process.env.MAX_BODY_SIZE_BYTES || '4096', 10),
  };
}
