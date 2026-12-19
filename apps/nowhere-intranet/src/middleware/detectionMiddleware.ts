/**
 * VIGILANCE Nowhere Esports Intranet - Detection Middleware
 * In-line request classification, scoring, and asynchronous evidence staging.
 */

import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { SignatureEngine } from '../engine/signatureEngine.js';
import { SeverityScorer } from '../engine/scorer.js';
import { IEvidenceRepository } from '../repository/evidenceRepository.interface.js';
import { redactHeaders, redactObject, boundAndRedactRawBody } from '../engine/redaction.js';
import { RawEvidenceRecord, SecurityContext } from '../models/types.js';

// Augment Express Request interface to include securityContext
declare global {
  namespace Express {
    interface Request {
      securityContext?: SecurityContext;
    }
  }
}

export interface DetectionIngestConfig {
  ingestUrl?: string;
  sensorSecret?: string;
  sensorId?: string;
}

function classifySourceOrigin(req: Request, path: string, userAgent: string): string {
  if (
    req.headers['x-attack-simulation'] ||
    userAgent.includes('Nowhere-Admin-Probe-Simulator') ||
    userAgent.includes('VIGILANCE-Synthetic-Tester')
  ) {
    return 'admin-probe';
  }
  const lower = path.toLowerCase();
  if (
    lower.startsWith('/.env') ||
    lower.startsWith('/admin') ||
    lower.startsWith('/exec') ||
    lower.startsWith('/wp-config') ||
    lower.startsWith('/backup')
  ) {
    return 'canary-trap';
  }
  return 'intranet-web';
}

export function createDetectionMiddleware(
  signatureEngine: SignatureEngine,
  severityScorer: SeverityScorer,
  evidenceRepo: IEvidenceRepository,
  ingestConfig?: DetectionIngestConfig
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const eventId = uuidv4();
      const path = req.path;
      const userAgent = req.headers['user-agent'] as string || '';
      const remoteIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || '127.0.0.1';
      const remotePort = req.socket.remotePort || 0;

      // 1. Run signature evaluation across bounded request surfaces
      const matches = signatureEngine.evaluate({
        path,
        query: req.query as Record<string, unknown>,
        headers: req.headers as Record<string, string>,
        body: req.body,
      });

      // 2. Compute deterministic severity score & contextual modifiers
      const severity = severityScorer.calculate(matches, {
        path,
        userAgent,
      });

      // A request is flagged if severity score > 0 or if canary decoys were hit
      const isSuspicious = severity.clamped_score > 0 || matches.length > 0;

      let mongoRawId: string | undefined;

      // 3. If suspicious, persist immutable raw evidence and optionally bridge to backend HTTP ingest
      if (isSuspicious) {
        const { text: boundedBody, bytes: payloadBytes } = boundAndRedactRawBody(req.body);
        const sanitizedHeaders = redactHeaders(req.headers as Record<string, string>);
        const sanitizedQuery = redactObject(req.query);
        const detectedAt = new Date();

        const evidenceRecord: RawEvidenceRecord = {
          event_id: eventId,
          timestamp: detectedAt,
          publish_status: 'PENDING',
          published_at: null,
          retry_count: 0,
          request: {
            method: req.method,
            url: req.originalUrl || req.url,
            path,
            query: sanitizedQuery as Record<string, unknown>,
            headers: sanitizedHeaders,
            body_raw: boundedBody,
            payload_size_bytes: payloadBytes,
          },
          client: {
            remote_ip: remoteIp,
            remote_port: remotePort,
            user_agent: userAgent,
          },
          detection: {
            matched_signatures: matches,
            severity_score: severity.clamped_score,
            severity_level: severity.severity_level,
            applied_modifiers: severity.applied_modifiers,
          },
        };

        try {
          mongoRawId = await evidenceRepo.saveEvidence(evidenceRecord);
        } catch (dbErr) {
          // Log explicit database failure without crashing the sensor HTTP request
          console.error(`[EVIDENCE_PERSISTENCE_FAILED] Event ${eventId} failed to persist in evidence store: ${(dbErr as Error).message}`);
        }

        res.setHeader('X-Vigilance-Event-Id', eventId);

        const ingestUrl = ingestConfig?.ingestUrl?.replace(/\/$/, '');
        if (ingestUrl && ingestConfig?.sensorSecret) {
          const sourceOrigin = classifySourceOrigin(req, path, userAgent);
          const payload = {
            event_id: eventId,
            mongo_raw_id: mongoRawId && !mongoRawId.startsWith('mongo_') ? mongoRawId : eventId.replace(/-/g, '').slice(0, 24),
            timestamp: detectedAt.toISOString(),
            source: {
              ip: remoteIp.replace(/^::ffff:/, ''),
              port: remotePort,
            },
            detection: {
              severity_score: severity.clamped_score,
              severity_level: severity.severity_level,
              matched_rules: matches.map((m) => ({
                rule_id: m.rule_id,
                rule_name: m.rule_name,
                category: m.category,
                weight: m.severity_weight,
              })),
            },
            request: {
              method: req.method,
              path: req.originalUrl || path,
              protocol: req.protocol ? req.protocol.toUpperCase() + '/1.1' : 'HTTP/1.1',
              user_agent: userAgent || null,
            },
            sensor_id: ingestConfig.sensorId || 'nowhere-intranet',
            source_origin: sourceOrigin,
            pipeline_mode: 'http-ingest',
          };

          const deliver = async (): Promise<string> => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2500);
            try {
              const resp = await fetch(`${ingestUrl}/api/v1/ingest`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Sensor-Secret': ingestConfig.sensorSecret!,
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
              });
              if (resp.ok) {
                const body = (await resp.json().catch(() => ({}))) as { status?: string };
                return body.status === 'duplicate' ? 'duplicate' : 'ingested';
              }
              console.warn(`[INGEST_BRIDGE_WARN] HTTP ${resp.status} for event ${eventId}`);
              return 'failed';
            } catch (ingestErr) {
              console.warn(`[INGEST_BRIDGE_WARN] Event ${eventId} delivery failed: ${(ingestErr as Error).message}`);
              return 'failed';
            } finally {
              clearTimeout(timer);
            }
          };

          if (String(req.headers['x-probe-ack'] || '').toLowerCase() === 'true') {
            const statusLabel = await deliver();
            res.setHeader('X-Vigilance-Ingest-Status', statusLabel);
          } else {
            void deliver();
          }
        }
      }

      // 4. Attach security context to request for downstream logging or telemetry
      req.securityContext = {
        event_id: eventId,
        timestamp: new Date(),
        is_suspicious: isSuspicious,
        severity,
        matched_signatures: matches,
        mongo_raw_id: mongoRawId,
      };

      next();
    } catch (err) {
      console.error(`[DETECTION_MIDDLEWARE_ERROR] Error evaluating request: ${(err as Error).message}`);
      next(); // Fail open for the honeypot: continue to decoy response
    }
  };
}
