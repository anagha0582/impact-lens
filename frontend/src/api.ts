import type { AnalyzeResponse } from "./types";

export const MAX_BYTES = 2 * 1024 * 1024; // matches the backend limit

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function request(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new ApiError("BACKEND_UNREACHABLE", "Could not reach the ImpactLens backend. Check that it is running on port 8000.");
  }
}

async function failure(res: Response): Promise<ApiError> {
  try {
    const body = await res.json();
    if (body?.error?.code) return new ApiError(body.error.code, body.error.message);
  } catch {
    /* not JSON: fall through */
  }
  return new ApiError(`HTTP_${res.status}`, `The server returned an unexpected response (HTTP ${res.status}).`);
}

export async function analyze(file: Blob, filename: string): Promise<AnalyzeResponse> {
  const form = new FormData();
  form.append("file", file, filename);
  const res = await request("/api/analyze", { method: "POST", body: form });
  if (!res.ok) throw await failure(res);
  return (await res.json()) as AnalyzeResponse;
}

/** Downloads the synthetic CSV from the backend, then analyses it like any upload. */
export async function analyzeSample(): Promise<AnalyzeResponse> {
  const res = await request("/api/sample");
  if (!res.ok) throw await failure(res);
  return analyze(await res.blob(), "sample_clean.csv");
}
