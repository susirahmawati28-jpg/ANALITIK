import { GoogleGenAI } from '@google/genai/web';
import firebaseConfig from '../firebase-applet-config.json';
import {
  ApiHttpError,
  executeAssistantQuery,
  executeDecisionWorkflow,
  formatGeminiApiError,
  isGeminiKeyConfigured,
} from './lib/aiWorkflowCore.ts';
import { verifyFirebaseIdToken } from './lib/firebaseJwtEdge.ts';

interface AssetsBinding {
  fetch: (input: Request | string, init?: RequestInit) => Promise<Response>;
}

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  ASSETS?: AssetsBinding;
}

export interface WorkerExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
  passThroughOnException: () => void;
}

function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

function jsonResponse(
  request: Request,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): Response {
  const payload = JSON.stringify(body);
  return new Response(payload, {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(request),
      ...extraHeaders,
    },
  });
}

async function parseJsonRequestBody(request: Request): Promise<Record<string, unknown>> {
  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();
  const rawBody = await request.text();
  if (!rawBody || !rawBody.trim()) {
    throw new ApiHttpError(400, 'Body permintaan kosong. Kirim payload JSON yang valid.');
  }
  if (contentType && !contentType.includes('application/json') && !contentType.includes('text/plain')) {
    throw new ApiHttpError(
      415,
      `Tipe konten '${contentType}' tidak didukung. Gunakan Content-Type: application/json.`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new ApiHttpError(400, 'Body permintaan bukan format JSON yang valid.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiHttpError(400, 'Payload JSON harus berupa objek.');
  }
  return parsed as Record<string, unknown>;
}

async function authenticateWorkerRequest(request: Request) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiHttpError(401, 'Akses ditolak: Token autentikasi tidak ditemukan.');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new ApiHttpError(401, 'Akses ditolak: Token autentikasi kosong.');
  }
  try {
    return await verifyFirebaseIdToken(token, firebaseConfig.projectId);
  } catch (error) {
    console.error('Worker Firebase token verification error:', error);
    throw new ApiHttpError(401, 'Akses ditolak: Sesi login tidak valid atau telah kedaluwarsa.');
  }
}

export async function handleApiRequest(request: Request, env: WorkerEnv, url: URL): Promise<Response> {
  const method = request.method.toUpperCase();
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(request),
    });
  }

  try {
    if (pathname === '/api/health') {
      if (method !== 'GET') {
        return jsonResponse(
          request,
          405,
          { error: `Metode ${method} tidak diizinkan untuk /api/health. Gunakan metode GET.` },
          { Allow: 'GET, OPTIONS' },
        );
      }
      const configured = isGeminiKeyConfigured(env.GEMINI_API_KEY);
      return jsonResponse(request, 200, {
        status: 'ok',
        aiConfigured: configured,
        engine: configured ? 'gemini_ai' : 'rule_based',
        runtime: 'cloudflare-worker',
      });
    }

    if (pathname === '/api/ai/run-decision-workflow') {
      if (method !== 'POST') {
        return jsonResponse(
          request,
          405,
          {
            error: `Metode ${method} tidak diizinkan untuk /api/ai/run-decision-workflow. Gunakan metode POST.`,
          },
          { Allow: 'POST, OPTIONS' },
        );
      }

      await authenticateWorkerRequest(request);
      const body = await parseJsonRequestBody(request);
      const result = await executeDecisionWorkflow({
        body,
        apiKey: env.GEMINI_API_KEY,
        createClient: (apiKey) => new GoogleGenAI({ apiKey }),
      });
      return jsonResponse(request, 200, result);
    }

    if (pathname === '/api/ai/assistant') {
      if (method !== 'POST') {
        return jsonResponse(
          request,
          405,
          { error: `Metode ${method} tidak diizinkan untuk /api/ai/assistant. Gunakan metode POST.` },
          { Allow: 'POST, OPTIONS' },
        );
      }

      await authenticateWorkerRequest(request);
      const body = await parseJsonRequestBody(request);
      const result = await executeAssistantQuery({
        body,
        apiKey: env.GEMINI_API_KEY,
        createClient: (apiKey) => new GoogleGenAI({ apiKey }),
      });
      return jsonResponse(request, 200, result);
    }

    return jsonResponse(request, 404, {
      error: `Endpoint API ${pathname} tidak ditemukan.`,
    });
  } catch (error: unknown) {
    console.error(`Worker API error on ${method} ${pathname}:`, error);
    const formatted = formatGeminiApiError(error);
    const prefix =
      pathname === '/api/ai/run-decision-workflow' && formatted.status >= 500
        ? 'Gagal memproses alur keputusan AI: '
        : pathname === '/api/ai/assistant' && formatted.status >= 500
          ? 'Gagal memproses pertanyaan asisten: '
          : '';
    return jsonResponse(request, formatted.status, {
      error: `${prefix}${formatted.message}`,
    });
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, _ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env, url);
    }

    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status === 404 && request.method.toUpperCase() === 'GET') {
        const accept = request.headers.get('Accept') || '';
        if (accept.includes('text/html') && !url.pathname.includes('.')) {
          const indexUrl = new URL('/index.html', url.origin);
          return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
        }
      }
      return assetResponse;
    }

    return jsonResponse(request, 503, {
      error: 'Layanan aset statis DecisionDesk belum terpasang pada Worker ini.',
    });
  },
};
