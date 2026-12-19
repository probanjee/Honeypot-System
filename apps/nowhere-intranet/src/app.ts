/**
 * VIGILANCE Nowhere Esports Intranet - Express Application Factory
 * Configures view engine, middleware pipeline, detection engine, and route hierarchy.
 */

import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { configureBodyParsers } from './middleware/bodyParser.js';
import { createDetectionMiddleware, DetectionIngestConfig } from './middleware/detectionMiddleware.js';
import { safeErrorHandler } from './middleware/errorHandler.js';
import { webRouter } from './routes/web.js';
import { apiRouter } from './routes/api.js';
import { canaryRouter } from './routes/canary.js';
import { SignatureEngine } from './engine/signatureEngine.js';
import { SeverityScorer } from './engine/scorer.js';
import { IEvidenceRepository } from './repository/evidenceRepository.interface.js';
import { loadAndValidateRules } from './config/rules.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppOptions {
  evidenceRepository: IEvidenceRepository;
  rulesPath?: string;
  maxBodySizeBytes?: number;
  ingestConfig?: DetectionIngestConfig;
}

export function createApp(optionsOrRepo: AppOptions | IEvidenceRepository): express.Application {
  const options: AppOptions = 'saveEvidence' in optionsOrRepo 
    ? { evidenceRepository: optionsOrRepo } 
    : optionsOrRepo;
  const app = express();

  // 1. Configure EJS view engine with multi-environment path discovery
  let viewsPath = path.join(__dirname, 'views');
  if (!fs.existsSync(viewsPath)) {
    if (fs.existsSync(path.join(__dirname, '..', 'src', 'views'))) {
      viewsPath = path.join(__dirname, '..', 'src', 'views');
    } else if (fs.existsSync(path.join(process.cwd(), 'src', 'views'))) {
      viewsPath = path.join(process.cwd(), 'src', 'views');
    } else if (fs.existsSync(path.join(process.cwd(), 'apps', 'nowhere-intranet', 'src', 'views'))) {
      viewsPath = path.join(process.cwd(), 'apps', 'nowhere-intranet', 'src', 'views');
    }
  }
  app.set('view engine', 'ejs');
  app.set('views', viewsPath);

  // 1b. Static asset serving for Nowhere Esports logo, styles, and media
  const staticCandidates = [
    path.join(__dirname, 'public'),
    path.join(__dirname, '..', 'src', 'public'),
    path.join(__dirname, '..', 'public'),
    path.join(process.cwd(), 'public'),
    path.join(process.cwd(), 'src', 'public'),
    path.join(process.cwd(), 'apps', 'nowhere-intranet', 'public'),
    path.join(process.cwd(), 'apps', 'nowhere-intranet', 'src', 'public'),
  ];
  for (const staticDir of staticCandidates) {
    if (fs.existsSync(staticDir)) {
      app.use(express.static(staticDir));
    }
  }

  // 2. Configure bounded body parsers (4KB hard limit)
  configureBodyParsers(app, options.maxBodySizeBytes || 4096);

  // 3. Initialize Signature Engine & Severity Scorer
  const rulesConfig = loadAndValidateRules(options.rulesPath);
  const signatureEngine = new SignatureEngine(rulesConfig);
  const severityScorer = new SeverityScorer();

  // 4. Register In-line Honeypot Detection Middleware
  app.use(createDetectionMiddleware(
    signatureEngine,
    severityScorer,
    options.evidenceRepository,
    options.ingestConfig
  ));

  // 5. Mount Canary & Trap Routes (highest precedence for honeytokens)
  app.use(canaryRouter);

  // 6. Mount Web Decoy Views
  app.use(webRouter);

  // 7. Mount Mock REST APIs
  app.use('/api', apiRouter);

  // 8. 404 Handler for unmatched routes
  app.use((req, res) => {
    if (req.accepts('html')) {
      res.status(404).render('errors/404', {
        title: '404 - Page Not Found',
        message: `The requested path '${req.path}' does not exist on this intranet node.`,
      });
      return;
    }
    res.status(404).json({
      status: 'error',
      error: 'NotFound',
      message: `The endpoint '${req.path}' does not exist.`,
    });
  });

  // 9. Safe Global Error Handler
  app.use(safeErrorHandler);

  return app;
}
