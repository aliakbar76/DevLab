import net from 'node:net';

export async function waitForHttpOk(
  url: string,
  options: {
    timeoutMs?: number;
    intervalMs?: number;
    validate?: (body: string, status: number) => boolean | Promise<boolean>;
    label?: string;
  } = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? 120_000;
  const intervalMs = options.intervalMs ?? 500;
  const label = options.label ?? url;
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no response yet';

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3_000) });
      const body = await response.text();
      const ok =
        options.validate != null
          ? await options.validate(body, response.status)
          : response.ok;
      if (ok) {
        return;
      }
      lastError = `status=${response.status} body=${body.slice(0, 200)}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Timed out waiting for ${label}. Last error: ${lastError}`);
}

/**
 * Detect an occupied port by attempting a TCP connect.
 * Does not kill unknown processes — fails closed with an actionable message.
 */
export async function assertPortFree(host: string, port: number, label: string) {
  const hosts = Array.from(new Set([host, '127.0.0.1', '::1']));

  for (const probeHost of hosts) {
    const inUse = await new Promise<boolean>((resolve) => {
      const socket = net.connect({ host: probeHost, port });
      socket.setTimeout(750);
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('timeout', () => {
        socket.destroy();
        resolve(false);
      });
      socket.once('error', () => {
        resolve(false);
      });
    });

    if (inUse) {
      throw new Error(
        `Port conflict: ${label} needs ${probeHost}:${port}, but something else is already listening. Stop the conflicting E2E/dev process manually — the orchestrator will not kill unknown processes.`,
      );
    }
  }
}
