// Client for the background-job worker (sibling repo worker.app-our-venues.com,
// .NET + Hangfire). The app only enqueues; the worker writes its results back
// onto the celebration (archivedAt, archiveError, …) in the shared database.
//
// Env: WORKER_URL (e.g. http://localhost:5080, or http://worker:8080 inside
// docker-compose) and WORKER_API_KEY (same value as the worker's).

export class WorkerUnavailableError extends Error {}

export async function enqueueArchiveJob(celebrationId: string): Promise<void> {
  const url = process.env.WORKER_URL;
  const apiKey = process.env.WORKER_API_KEY;
  if (!url || !apiKey) throw new WorkerUnavailableError("WORKER_URL / WORKER_API_KEY not set");

  let res: Response;
  try {
    res = await fetch(`${url.replace(/\/$/, "")}/jobs/archive/${encodeURIComponent(celebrationId)}`, {
      method: "POST",
      headers: { "X-Api-Key": apiKey },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new WorkerUnavailableError(`Worker unreachable: ${(error as Error).message}`);
  }
  if (!res.ok) throw new WorkerUnavailableError(`Worker answered ${res.status}`);
}
