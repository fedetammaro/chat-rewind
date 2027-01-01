import { createWorkerCore } from './worker-core.ts';
import type { WorkerRequest } from './worker-core.ts';

const core = createWorkerCore();
self.onmessage = (e: MessageEvent<WorkerRequest>): void => {
  self.postMessage(core(e.data));
};
