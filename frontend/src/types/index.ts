export interface UserPreferences {
  budget_min: number;
  budget_max: number;
  preferred_shapes: string[];
  preferred_colors: string[];
  usage: string[];
  consent_face_analysis: boolean;
  consent_image_retention: boolean;
  consent_openai_tryon: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "customer" | "admin";
  preferences: UserPreferences;
  recently_viewed: string[];
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface ProductSpecifications {
  shape: string;
  material: string;
  color: string;
  frame_type: string;
  frame_size: string;
  frame_width_mm: number;
  lens_width_mm: number;
  bridge_width_mm: number;
  temple_length_mm: number;
}

export interface ProductImages {
  primary: string;
  gallery: string[];
  tryon_asset: string;
}

export interface Product {
  id: string;
  external_id?: string | null;
  source: string;
  source_url?: string | null;
  name: string;
  brand: string;
  category: "eyeglasses" | "sunglasses" | "computer_glasses" | "reading_glasses" | string;
  price: number;
  mrp?: number | null;
  currency: string;
  rating: number;
  ratings_count: number;
  description: string;
  specifications: ProductSpecifications;
  images: ProductImages;
  tags: string[];
  stock: number;
  is_active: boolean;
  is_featured: boolean;
}

export interface SearchHit {
  product: Product;
  score: number;
  explanation?: string | null;
  score_breakdown?: Record<string, number>;
}

export interface FaceMeasurements {
  face_length_ratio: number;
  forehead_width_ratio: number;
  cheekbone_width_ratio: number;
  jaw_width_ratio: number;
  eye_distance_ratio: number;
  eye_line_angle_deg: number;
  nose_bridge_x: number;
  nose_bridge_y: number;
  left_eye_x: number;
  left_eye_y: number;
  right_eye_x: number;
  right_eye_y: number;
}

export interface FaceAnalysisResult {
  id?: string | null;
  user_id: string;
  face_shape: string;
  confidence: number;
  suggested_shapes: string[];
  measurements: FaceMeasurements;
  styling_notes: string;
  disclaimer: string;
  detector_backend: string;
  saved: boolean;
  created_at: string;
}

export interface StylistChatResponse {
  conversation_id: string;
  intent: string;
  reply: string;
  products: SearchHit[];
  extracted_preferences: Record<string, unknown>;
  tool_trace: string[];
  suggested_action?: Record<string, unknown> | null;
  model_used: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  message_count: number;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  user_id: string;
  title: string;
  messages: Array<{ role: "user" | "assistant"; content: string; product_ids?: string[] }>;
  created_at: string;
  updated_at: string;
}

export interface TryOnAlignment {
  center_x: number;
  eye_y: number;
  eye_distance: number;
  frame_width_ratio: number;
  angle_deg: number;
}

export interface TryOnSession {
  id: string;
  user_id: string;
  product_id: string;
  selfie_id: string;
  status: "queued" | "processing" | "completed" | "failed";
  original_image_url: string;
  generated_image_url?: string | null;
  model: string;
  error?: string | null;
  disclaimer: string;
  created_at: string;
  updated_at: string;
}

export interface ComparisonResponse {
  products: Product[];
  highlights: string[];
  ai_summary: string;
}

export interface AdminAnalytics {
  products_total: number;
  products_active: number;
  users_total: number;
  conversations_total: number;
  face_analyses_total: number;
  tryon_sessions_total: number;
  ai_requests_recent: number;
  ai_failures_recent: number;
  ai_avg_latency_ms: number;
  ai_estimated_cost_usd: number;
  embedding_backends: { text: string; image: string };
}

export interface AILogEntry {
  id: string;
  feature: string;
  user_id?: string | null;
  model: string;
  status: string;
  latency_ms: number;
  estimated_cost_usd: number;
  request_id?: string | null;
  error?: string | null;
  created_at: string;
}
