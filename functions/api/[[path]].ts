import { handleApiRequest, type WorkerEnv } from '../../src/worker.ts';

interface PagesFunctionContext {
  request: Request;
  env: WorkerEnv;
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  return handleApiRequest(context.request, context.env, url);
}
