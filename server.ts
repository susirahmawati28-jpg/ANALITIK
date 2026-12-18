import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  executeAssistantQuery,
  executeDecisionWorkflow,
  formatGeminiApiError,
  isGeminiKeyConfigured,
} from './src/lib/aiWorkflowCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function createNodeGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Support optional cross-origin frontend (e.g. Cloudflare Workers static frontend calling backend API)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const configured = isGeminiKeyConfigured(process.env.GEMINI_API_KEY);
    res.json({
      status: 'ok',
      aiConfigured: configured,
      engine: configured ? 'gemini_ai' : 'rule_based',
      runtime: 'node-express',
    });
  });

  app.all('/api/health', (req, res) => {
    res
      .status(405)
      .set('Allow', 'GET, OPTIONS')
      .json({ error: `Metode ${req.method} tidak diizinkan untuk /api/health. Gunakan metode GET.` });
  });

  // Protected Orchestrator + 5 Specialist Agents Pipeline
  app.post('/api/ai/run-decision-workflow', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await executeDecisionWorkflow({
        body: req.body as Record<string, unknown>,
        apiKey: process.env.GEMINI_API_KEY,
        createClient: createNodeGeminiClient,
      });
      res.json(result);
    } catch (error: unknown) {
      console.error('Error in /api/ai/run-decision-workflow:', error);
      const formatted = formatGeminiApiError(error);
      const prefix = formatted.status >= 500 ? 'Gagal memproses alur keputusan AI: ' : '';
      res.status(formatted.status).json({ error: `${prefix}${formatted.message}` });
    }
  });

  app.all('/api/ai/run-decision-workflow', (req, res) => {
    res
      .status(405)
      .set('Allow', 'POST, OPTIONS')
      .json({
        error: `Metode ${req.method} tidak diizinkan untuk /api/ai/run-decision-workflow. Gunakan metode POST.`,
      });
  });

  // Protected Integrated Business AI Assistant
  app.post('/api/ai/assistant', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await executeAssistantQuery({
        body: req.body as Record<string, unknown>,
        apiKey: process.env.GEMINI_API_KEY,
        createClient: createNodeGeminiClient,
      });
      res.json(result);
    } catch (error: unknown) {
      console.error('Error in /api/ai/assistant:', error);
      const formatted = formatGeminiApiError(error);
      const prefix = formatted.status >= 500 ? 'Gagal memproses pertanyaan asisten: ' : '';
      res.status(formatted.status).json({ error: `${prefix}${formatted.message}` });
    }
  });

  app.all('/api/ai/assistant', (req, res) => {
    res
      .status(405)
      .set('Allow', 'POST, OPTIONS')
      .json({
        error: `Metode ${req.method} tidak diizinkan untuk /api/ai/assistant. Gunakan metode POST.`,
      });
  });

  // Ensure any unknown /api/* route always returns valid JSON (never HTML or empty body)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Express error middleware to guarantee JSON errors (e.g., malformed JSON body or 413 payload too large)
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.path.startsWith('/api')) {
      next(err);
      return;
    }
    const status =
      err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan internal pada server API.';
    res.status(status).json({ error: message });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DecisionDesk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DecisionDesk server:', err);
  process.exit(1);
});
