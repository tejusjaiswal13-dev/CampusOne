export const demoEnabled = import.meta.env.VITE_DEMO_MODE === "true";
const base = (
  import.meta.env.VITE_API_URL || "/api"
).replace(/\/$/, "");
let token = sessionStorage.getItem("campus-api-token");
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export const setToken = (value: string | null) => {
  token = value;
  if (value) sessionStorage.setItem("campus-api-token", value);
  else sessionStorage.removeItem("campus-api-token");
};
export const hasToken = () => !!token;
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  timeoutMs = 12_000,
): Promise<T> {
  const requestToken = token;
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiError(0, "Server unreachable. Check your connection.");
  }
  if (response.status === 204) return undefined as T;
  let data: { error?: string } & Record<string, unknown>;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(response.status, "Invalid server response");
  }
  if (!response.ok) {
    if (response.status === 401 && requestToken && requestToken === token) {
      setToken(null);
      window.dispatchEvent(new Event("campus-session-expired"));
    }
    throw new ApiError(response.status, data.error || "Request failed", data);
  }
  return data as T;
}
