const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const uploadDocument = async (file: File) => {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API}/api/upload`, { method: "POST", body: form });
  return res.json();
};

export const getDocuments = async () => {
  const res = await fetch(`${API}/api/documents`);
  return res.json();
};

export const deleteDocument = async (id: string) => {
  const res = await fetch(`${API}/api/documents/${id}`, { method: "DELETE" });
  return res.json();
};

export const getProviders = async () => {
  const res = await fetch(`${API}/api/providers`);
  return res.json();
};

export const setProvider = async (provider: string) => {
  const res = await fetch(`${API}/api/provider`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider }),
  });
  return res.json();
};

export const getStats = async () => {
  const res = await fetch(`${API}/api/stats`);
  return res.json();
};

export const queryStream = (question: string) =>
  fetch(`${API}/api/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
