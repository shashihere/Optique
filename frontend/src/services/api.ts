import type {
  AILogEntry,
  AdminAnalytics,
  ComparisonResponse,
  ConversationDetail,
  ConversationSummary,
  FaceAnalysisResult,
  Product,
  SearchHit,
  StylistChatResponse,
  TokenResponse,
  TryOnAlignment,
  TryOnSession,
  User,
  UserPreferences,
} from "@/types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export function resolveApiUrl(url: string | null | undefined, base = API_BASE): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/api/") && /^https?:\/\//i.test(base)) {
    try {
      return `${new URL(base).origin}${url}`;
    } catch {
      return url;
    }
  }
  return url;
}

function hydrateTryOnSession(session: TryOnSession): TryOnSession {
  return {
    ...session,
    original_image_url: resolveApiUrl(session.original_image_url) || session.original_image_url,
    generated_image_url: resolveApiUrl(session.generated_image_url),
  };
}

const ACCESS_KEY = "lensly_access_token";
const REFRESH_KEY = "lensly_refresh_token";

export function getAccessToken(): string | null {
  try {
    return typeof window !== "undefined" && typeof window.localStorage?.getItem === "function"
      ? window.localStorage.getItem(ACCESS_KEY)
      : null;
  } catch {
    return null;
  }
}

export function setTokens(tokens: TokenResponse | null): void {
  if (typeof window === "undefined" || typeof window.localStorage?.setItem !== "function") return;
  if (!tokens) {
    window.localStorage.removeItem(ACCESS_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
    return;
  }
  window.localStorage.setItem(ACCESS_KEY, tokens.access_token);
  window.localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
}

async function request<T>(path: string, init: RequestInit = {}, retryRefresh = true): Promise<T> {
  const headers = new Headers(init.headers || {});
  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const resp = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (resp.status === 401 && retryRefresh) {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (refreshToken) {
      const refResp = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (refResp.ok) {
        const nextTokens = (await refResp.json()) as TokenResponse;
        setTokens(nextTokens);
        return request<T>(path, init, false);
      }
      setTokens(null);
    }
  }

  if (!resp.ok) {
    const errPayload = await resp.json().catch(() => ({ detail: resp.statusText }));
    throw new Error(errPayload.detail || `Request failed (${resp.status})`);
  }

  return (await resp.json()) as T;
}

export const api = {
  // Auth & User
  register: (name: string, email: string, password: string) =>
    request<TokenResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),
  login: (email: string, password: string) =>
    request<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<User>("/auth/me"),
  updateProfile: (data: { name?: string; preferences?: UserPreferences }) =>
    request<User>("/users/profile", { method: "PUT", body: JSON.stringify(data) }),
  updatePreferences: (prefs: UserPreferences) =>
    request<User>("/users/preferences", { method: "PUT", body: JSON.stringify(prefs) }),
  getUserHistory: () => request<{ recently_viewed: Product[]; feedback: unknown[] }>("/users/history"),
  submitFeedback: (product_id: string, rating: number, action: string) =>
    request("/users/feedback", {
      method: "POST",
      body: JSON.stringify({ product_id, type: "recommendation", rating, action }),
    }),

  // Products
  listProducts: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
    return request<{ items: Product[]; total: number; page: number; page_size: number }>(
      `/products?${qs.toString()}`
    );
  },
  featuredProducts: () => request<Product[]>("/products/featured"),
  getProduct: (id: string) => request<Product>(`/products/${id}`),
  similarProducts: (id: string) => request<SearchHit[]>(`/products/${id}/similar`),
  searchProducts: (q: string, params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams({ q });
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
    return request<{ query: string; results: SearchHit[]; extracted_filters: Record<string, unknown> }>(
      `/products/search?${qs.toString()}`
    );
  },
  imageSearch: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ query: string; results: SearchHit[] }>("/products/image-search", {
      method: "POST",
      body: fd,
    });
  },

  // Stylist
  chatStylist: (message: string, conversation_id?: string) =>
    request<StylistChatResponse>("/stylist/chat", {
      method: "POST",
      body: JSON.stringify({ message, conversation_id }),
    }),
  listConversations: () => request<ConversationSummary[]>("/stylist/conversations"),
  getConversation: (id: string) => request<ConversationDetail>(`/stylist/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<{ deleted: boolean }>(`/stylist/conversations/${id}`, { method: "DELETE" }),
  recommendStylist: (body: { query?: string; budget_max?: number; shape?: string; category?: string; limit?: number }) =>
    request<{ results: SearchHit[]; face_shape?: string | null }>("/stylist/recommend", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  // Face analysis
  uploadFaceSelfie: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ selfie_id: string; preview_url: string; width: number; height: number }>(
      "/face-analysis/upload",
      { method: "POST", body: fd }
    );
  },
  analyzeFace: (opts: { file?: File; selfie_id?: string; save_result?: boolean; consent_granted?: boolean }) => {
    const fd = new FormData();
    if (opts.file) fd.append("file", opts.file);
    if (opts.selfie_id) fd.append("selfie_id", opts.selfie_id);
    fd.append("save_result", String(Boolean(opts.save_result)));
    fd.append("consent_granted", String(Boolean(opts.consent_granted)));
    return request<FaceAnalysisResult>("/face-analysis/analyze", { method: "POST", body: fd });
  },
  getFaceHistory: () => request<FaceAnalysisResult[]>("/face-analysis/history"),
  correctFaceShape: (analysisId: string, face_shape: string) =>
    request<FaceAnalysisResult>(`/face-analysis/${analysisId}`, {
      method: "PATCH",
      body: JSON.stringify({ face_shape }),
    }),
  deleteFaceAnalysis: (analysisId: string) =>
    request<{ deleted: boolean }>(`/face-analysis/${analysisId}`, { method: "DELETE" }),

  // Try-On
  tryOnCutoutUrl: (productId: string) => `${API_BASE}/tryon/frame-cutout/${encodeURIComponent(productId)}`,
  uploadTryOnSelfie: async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await request<{
      selfie_id: string;
      preview_url: string;
      alignment: TryOnAlignment;
      detector_backend: string;
    }>("/tryon/upload", { method: "POST", body: fd });
    return {
      ...res,
      preview_url: resolveApiUrl(res.preview_url) || res.preview_url,
    };
  },
  previewTryOn: (body: {
    selfie_id: string;
    product_id: string;
    scale: number;
    offset_x: number;
    offset_y: number;
    rotation_deg: number;
  }) =>
    request<{ tryon_asset: string; alignment: TryOnAlignment }>("/tryon/preview", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  generateTryOn: (product_id: string, selfie_id: string, consent_external_ai: boolean) =>
    request<{ session_id: string; status: string; message: string }>("/tryon/generate", {
      method: "POST",
      body: JSON.stringify({ product_id, selfie_id, consent_external_ai }),
    }),
  getTryOnSession: async (sessionId: string) => hydrateTryOnSession(await request<TryOnSession>(`/tryon/${sessionId}`)),
  getTryOnHistory: async () => (await request<TryOnSession[]>("/tryon/history")).map(hydrateTryOnSession),
  deleteTryOnSession: (sessionId: string) =>
    request<{ deleted: boolean }>(`/tryon/${sessionId}`, { method: "DELETE" }),

  // Wishlist & Comparison
  getWishlist: () => request<{ product_ids: string[]; products: Product[] }>("/wishlist"),
  addToWishlist: (productId: string) =>
    request<{ product_ids: string[]; products: Product[] }>(`/wishlist/${productId}`, { method: "POST" }),
  removeFromWishlist: (productId: string) =>
    request<{ product_ids: string[]; products: Product[] }>(`/wishlist/${productId}`, { method: "DELETE" }),
  compareProducts: (product_ids: string[]) =>
    request<ComparisonResponse>("/compare", { method: "POST", body: JSON.stringify({ product_ids }) }),

  // Admin
  adminListProducts: () => request<{ items: Product[]; total: number }>("/admin/products"),
  adminCreateProduct: (payload: Record<string, unknown>) =>
    request<Product>("/admin/products", { method: "POST", body: JSON.stringify(payload) }),
  adminDeleteProduct: (id: string) =>
    request<{ deleted: boolean }>(`/admin/products/${id}`, { method: "DELETE" }),
  adminSyncLenskart: (queries: string[] = ["eyeglasses", "sunglasses"]) =>
    request<{ synced: number; live_apish_used: boolean; indexed: number }>("/admin/products/sync-lenskart", {
      method: "POST",
      body: JSON.stringify({ queries, use_live_api: true, limit_per_query: 15 }),
    }),
  adminReindex: () => request<{ indexed: number }>("/admin/products/reindex", { method: "POST" }),
  adminAnalytics: () => request<AdminAnalytics>("/admin/analytics"),
  adminAiLogs: () => request<AILogEntry[]>("/admin/ai-logs"),
};
