
/*
  Local development: "localhost" and "127.0.0.1" count as DIFFERENT sites for cookies.
  If the page is opened at http://localhost:5173 but the API is called at 127.0.0.1:8000,
  the browser never sends the login-refresh cookie and you get logged out after 15 minutes.
  So when both are local, the API address simply follows the address in the browser bar.
*/
function resolveApiUrl() {
  const configured = import.meta.env.VITE_API_URL || "http://localhost:8000";
  try {
    const api = new URL(configured);
    const local = new Set(["localhost", "127.0.0.1"]);
    if (local.has(api.hostname) && local.has(window.location.hostname)) {
      api.hostname = window.location.hostname;
    }
    return api.origin;
  } catch {
    return configured.replace(/\/+$/, "");
  }
}

export const API_URL = resolveApiUrl();

export const FALLBACK_ROLES = [
  "AI/ML Engineer",
  "Data Analyst",
  "Python Developer",
  "Frontend Developer",
  "UI/UX Designer",
  "Product Manager",
  "Digital Marketing Specialist",
  "Cybersecurity Analyst",
];

function readError(data, status) {
  if (data && typeof data.detail === "string") return data.detail;

  if (data && Array.isArray(data.detail)) {
    const msg = data.detail
      .map((d) => (d.msg || "").replace(/^Value error, /, ""))
      .filter(Boolean)
      .join(" ");
    if (msg) return msg;
  }

  if (status === 401) return "Please login to continue.";
  if (status === 403) return "Your account does not have permission for this action.";
  if (status === 429) return "Too many requests. Please wait a minute and try again.";

  return "Something went wrong. Please try again.";
}

let refreshing = null;

export function refreshAccessToken() {
  if (!refreshing) {
    refreshing = fetch(`${API_URL}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = new Error("Session expired");
          // Only a real 401 means "logged out". A 5xx / 429 is a temporary server problem.
          err.expired = res.status === 401;
          throw err;
        }
        const data = await res.json();
        localStorage.setItem("prepmate_token", data.access_token);
        localStorage.setItem("prepmate_user", JSON.stringify(data.user));
        return data;
      })
      .catch((err) => {
        if (err.expired === undefined) {
          // fetch itself failed (offline / server down)
          err.expired = false;
          err.network = true;
        }
        throw err;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

const REQUEST_TIMEOUT_MS = 120_000; // AI calls can take a while, but never hang forever

export async function request(path, options = {}, retried = false) {
  const token = localStorage.getItem("prepmate_token");
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res;

  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      credentials: "include",
      signal: options.signal || controller.signal,
    });
  } catch (err) {
    const e = new Error(
      err?.name === "AbortError"
        ? "The request took too long. Please try again."
        : "We couldn't reach the server. Please check your connection."
    );
    e.network = true;
    throw e;
  } finally {
    clearTimeout(timer);
  }

  // Access token expired: quietly get a new one and repeat the same request once
  if (res.status === 401 && token && !retried) {
    let refreshed = false;
    try {
      await refreshAccessToken();
      refreshed = true;
    } catch (refreshError) {
      if (refreshError.network || refreshError.expired === false) {
        // Server unreachable / temporarily failing: do NOT log the person out.
        const e = new Error("We couldn't reach the server. Please try again in a moment.");
        e.network = true;
        throw e;
      }
      /* really expired: the session-expired handling below logs out */
    }
    // Outside the try/catch on purpose: errors of the repeated request are its own.
    if (refreshed) return request(path, options, true);
  }

  let data = null;

  try {
    data = await res.json();
  } catch {
    if (res.ok) {
      throw new Error("Unexpected server response.");
    }
  }

  if (res.status === 401 && token) {
    localStorage.removeItem("prepmate_token");
    localStorage.removeItem("prepmate_user");
    window.dispatchEvent(new Event("prepmate:session-expired"));
  }

  if (!res.ok) {
    const e = new Error(readError(data, res.status));
    e.status = res.status;
    throw e;
  }

  return data;
}

export const postJSON = (path, body) =>
  request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const postForm = (path, formData) =>
  request(path, {
    method: "POST",
    body: formData,
  });


export const sendJSON = (method, path, body) =>
  request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
