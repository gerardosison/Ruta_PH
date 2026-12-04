const API = import.meta.env.VITE_API_URL;

export async function api(path, options = {}) {
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(json.error || "Something went wrong");
    error.code = json.code;
    if (typeof window !== "undefined" && ["EMAIL_NOT_VERIFIED", "GMAIL_ONLY"].includes(json.code)) {
      window.dispatchEvent(new window.CustomEvent("ruta-auth-policy-error", { detail: { code: json.code } }));
    }
    throw error;
  }
  return json;
}

export async function apiUpload(path, formData) {
  const { supabase } = await import("./supabase");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData, // the browser sets the multipart header itself
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Upload failed");
  return json;
}
