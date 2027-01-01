import type { WorkerRequest, WorkerResponse } from './worker-core.ts';

/** One worker per add-year screen; requests are answered in order. */
export function createParser(): { run(req: WorkerRequest): Promise<WorkerResponse>; terminate(): void } {
  const worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
  return {
    run: (req) =>
      new Promise((resolve, reject) => {
        worker.onmessage = (e: MessageEvent<WorkerResponse>) => resolve(e.data);
        worker.onerror = (e) => reject(new Error(e.message));
        worker.postMessage(req);
      }),
    terminate: () => worker.terminate(),
  };
}
