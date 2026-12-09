export class StaffError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function staffRequest<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  const timeout = AbortSignal.timeout(20_000);
  const response = await fetch("/api/v1/staff/" + endpoint, {
    ...options,
    cache: "no-store",
    signal: options?.signal
      ? AbortSignal.any([timeout, options.signal])
      : timeout,
    headers: options?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new StaffError(
      response.status,
      typeof payload?.detail === "string"
        ? payload.detail
        : "The staff request could not be completed.",
    );
  }
  return response.json() as Promise<T>;
}

export function describeError(issue: unknown): string {
  return issue instanceof Error
    ? issue.message
    : "Something went wrong. Try again.";
}
