import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Camera,
  Glasses,
  Heart,
  Loader2,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Trash2,
} from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedState } from "@/contexts/PageStateContext";
import { useCompare } from "@/store/CompareContext";
import type { ConversationSummary, SearchHit } from "@/types";
import { Button, Card, Input } from "@/components/ui/primitives";
import { ProductCard } from "@/components/products/ProductCard";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  meta?: string;
  action?: Record<string, unknown> | null;
}

const INITIAL_PROMPTS = [
  "I need lightweight black rectangular glasses for office under ₹2000",
  "Suggest round tortoise frames for daily wear",
  "Recommend aviator frames suited to an oval face",
  "Find minimalist matte black frames under ₹3000",
];

const FOLLOWUP_PROMPTS = [
  "Compare the first and second options",
  "Try the first one on my photo",
  "Show cheaper alternatives",
];

function renderInlineBold(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={idx} className="font-semibold text-[#232220]">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        return <p key={i}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export function AIStylist() {
  const { user } = useAuth();
  const { setCompareProducts } = useCompare();
  const navigate = useNavigate();

  const [conversations, setConversations] = useCachedState<ConversationSummary[]>("stylist.conversations", []);
  const [activeConvId, setActiveConvId] = useCachedState<string | undefined>("stylist.activeConvId", undefined);
  const [messages, setMessages] = useCachedState<ChatTurn[]>("stylist.messages", []);
  const [recommended, setRecommended] = useCachedState<SearchHit[]>("stylist.recommended", []);
  const [input, setInput] = useCachedState("stylist.input", "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSessions, setShowSessions] = useCachedState("stylist.showSessions", true);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    if (!user) return;
    const list = await api.listConversations().catch(() => []);
    setConversations(list);
  };

  useEffect(() => {
    if (user && conversations.length === 0) {
      void loadConversations();
    }
  }, [user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const openConversation = async (id: string) => {
    setError(null);
    const detail = await api.getConversation(id);
    setActiveConvId(detail.id);
    setMessages(detail.messages.map((m) => ({ role: m.role, content: m.content })));

    const lastWithProducts = [...detail.messages]
      .reverse()
      .find((m) => m.role === "assistant" && Array.isArray(m.product_ids) && m.product_ids.length > 0);
    if (lastWithProducts?.product_ids?.length) {
      const products = await Promise.all(
        lastWithProducts.product_ids.slice(0, 6).map((pid) => api.getProduct(pid).catch(() => null))
      );
      setRecommended(
        products
          .filter((p): p is NonNullable<typeof p> => p !== null)
          .map((product) => ({
            product,
            score: 1,
            explanation: `${product.specifications.color} ${product.specifications.material.replace("_", " ")} ${product.specifications.shape} frame`,
            score_breakdown: {},
          }))
      );
    } else {
      setRecommended([]);
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || !user || sending) return;
    setError(null);
    setSending(true);
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    try {
      const res = await api.chatStylist(text, activeConvId);
      setActiveConvId(res.conversation_id);
      const modelLabel =
        res.model_used && res.model_used !== "grounded-local-fallback"
          ? `${res.intent} · ${res.model_used}`
          : `${res.intent} · local fallback`;
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          meta: modelLabel,
          action: res.suggested_action,
        },
      ]);
      if (res.intent !== "greeting" || res.products.length > 0) {
        setRecommended(res.products);
      }
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach AI Stylist");
    } finally {
      setSending(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="rounded-2xl p-8">
          <Glasses className="mx-auto h-6 w-6 text-[#9E6A45]" strokeWidth={1.5} />
          <h1 className="mt-4 text-2xl font-medium text-[#1F1E1C]">Optique Eyewear Stylist</h1>
          <p className="mt-2 text-sm text-[#5C5750]">
            Sign in to save fitting conversations, apply face-shape heuristics, and explore grounded frame matches.
          </p>
          <div className="mt-6">
            <Link to="/auth">
              <Button size="lg">Sign in to Chat</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Conversation History */}
        {showSessions && (
          <Card className="flex h-[calc(100vh-9.5rem)] min-h-[540px] flex-col rounded-2xl p-4 lg:col-span-3">
            <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
              <h2 className="text-base font-medium text-[#1F1E1C]">Sessions</h2>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setActiveConvId(undefined);
                    setMessages([]);
                    setRecommended([]);
                  }}
                >
                  <MessageSquarePlus className="h-4 w-4" strokeWidth={1.5} /> New
                </Button>
                <button
                  type="button"
                  onClick={() => setShowSessions(false)}
                  title="Hide sessions"
                  aria-label="Hide sessions sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E1DA] bg-white text-[#78726A] transition-colors duration-150 hover:bg-[#F3EFE9] hover:text-[#1F1E1C] cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
            <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto">
              {conversations.map((c) => {
                const isActive = activeConvId === c.id;
                return (
                  <div
                    key={c.id}
                    className={
                      isActive
                        ? "flex h-9 items-center justify-between rounded-lg border border-[#C98E63]/60 bg-[#F3EFE9] px-3 text-xs"
                        : "flex h-9 items-center justify-between rounded-lg border border-transparent bg-[#FAF8F6] px-3 text-xs transition-colors hover:border-[#E6E1DA]"
                    }
                  >
                    <button
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      className="flex flex-1 items-center gap-2 truncate text-left font-medium text-[#1F1E1C] cursor-pointer"
                    >
                      {isActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C98E63]" />}
                      <span className="truncate">{c.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void api.deleteConversation(c.id).then(() => {
                          if (activeConvId === c.id) {
                            setActiveConvId(undefined);
                            setMessages([]);
                            setRecommended([]);
                          }
                          return loadConversations();
                        });
                      }}
                      className="ml-2 text-[#78726A] transition-colors hover:text-[#DC2626] cursor-pointer"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                );
              })}
              {conversations.length === 0 && (
                <p className="pt-4 text-center text-xs text-[#78726A]">No saved chats yet</p>
              )}
            </div>
          </Card>
        )}

        {/* Center: Chat Stream */}
        <Card className={`flex h-[calc(100vh-9.5rem)] min-h-[540px] flex-col rounded-2xl p-5 ${showSessions ? "lg:col-span-5" : "lg:col-span-7"}`}>
          <div className="flex items-center justify-between gap-3 border-b border-[#E6E1DA] pb-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowSessions((prev) => !prev)}
                title={showSessions ? "Hide sessions" : "Show sessions"}
                aria-label={showSessions ? "Hide sessions sidebar" : "Show sessions sidebar"}
                className="flex h-8 items-center gap-2 rounded-md border border-[#E6E1DA] bg-[#F3EFE9]/70 px-3 text-xs font-medium text-[#1F1E1C] transition-colors duration-150 hover:bg-[#F3EFE9] cursor-pointer"
              >
                {showSessions ? (
                  <PanelLeftClose className="h-4 w-4 text-[#5C5750]" strokeWidth={1.5} />
                ) : (
                  <PanelLeftOpen className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} />
                )}
                <span className="hidden sm:inline">{showSessions ? "Hide Sessions" : "Sessions"}</span>
              </button>
              <div>
                <h1 className="text-lg font-medium text-[#1F1E1C]">Optique AI Stylist</h1>
                <p className="text-xs text-[#78726A]">From conversation to curation</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {!showSessions && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setActiveConvId(undefined);
                    setMessages([]);
                    setRecommended([]);
                  }}
                >
                  <MessageSquarePlus className="h-4 w-4" strokeWidth={1.5} /> New
                </Button>
              )}
              <span className="inline-flex items-center gap-1.5 text-xs text-[#5C5750]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                Catalog grounded
              </span>
            </div>
          </div>

          <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 && (
              <div className="space-y-3 pt-4">
                <p className="text-xs font-medium text-[#5C5750]">Suggested fitting prompts</p>
                <div className="flex flex-wrap gap-2">
                  {INITIAL_PROMPTS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      className="rounded-lg border border-[#E6E1DA] bg-[#FAF8F6] px-3 py-2 text-left text-xs text-[#1F1E1C] transition-colors duration-150 hover:border-[#C9C1B6] hover:bg-[#F3EFE9] cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={
                  m.role === "user"
                    ? "ml-auto max-w-[85%] rounded-xl bg-[#1F1E1C] px-4 py-2.5 text-sm text-white"
                    : "mr-auto max-w-[90%] rounded-xl border border-[#E6E1DA] bg-[#FAF8F6] px-4 py-3 text-sm text-[#1F1E1C]"
                }
              >
                {m.role === "user" ? (
                  <p className="whitespace-pre-line">{m.content}</p>
                ) : (
                  <FormattedMessage content={m.content} />
                )}
                {m.action?.type === "open_virtual_tryon" && typeof m.action.route === "string" && (
                  <div className="mt-3">
                    <Button
                      size="sm"
                      type="button"
                      onClick={() => navigate(String(m.action?.route))}
                    >
                      <Camera className="h-4 w-4" strokeWidth={1.5} />
                      Open Virtual Try-On
                      <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  </div>
                )}
                {m.action?.type === "wishlist_added" && (
                  <div className="mt-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => navigate("/wishlist")}
                    >
                      <Heart className="h-4 w-4" strokeWidth={1.5} />
                      View Wishlist
                    </Button>
                  </div>
                )}
                {m.meta && <p className="mt-2 font-mono text-[11px] text-[#78726A]">{m.meta}</p>}
              </div>
            ))}

            {sending && (
              <div className="mr-auto inline-flex items-center gap-2 rounded-xl border border-[#E6E1DA] bg-[#FAF8F6] px-4 py-2.5 text-xs text-[#5C5750]">
                <Loader2 className="h-4 w-4 animate-spin text-[#9E6A45]" strokeWidth={1.5} />
                Reviewing frames...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {messages.length > 0 && recommended.length > 0 && !sending && (
            <div className="mb-3 flex flex-wrap gap-2">
              {FOLLOWUP_PROMPTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendMessage(s)}
                  className="rounded-md border border-[#E6E1DA] bg-[#FAF8F6] px-3 py-1.5 text-xs text-[#5C5750] transition-colors hover:border-[#C9C1B6] hover:bg-[#F3EFE9] hover:text-[#1F1E1C] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {error && <p className="mb-2 text-xs text-[#DC2626]">{error}</p>}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about frame shapes, budget, or try-on"
              disabled={sending}
            />
            <Button type="submit" size="md" disabled={sending || !input.trim()} aria-label="Send message">
              <Send className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </form>
        </Card>

        {/* Right: Matched Frames Fitting Tray */}
        <div className={`${showSessions ? "lg:col-span-4" : "lg:col-span-5"} flex h-[calc(100vh-9.5rem)] min-h-[540px] flex-col rounded-2xl border border-[#E6E1DA] bg-[#F3EFE9]/55 p-4`}>
          <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
            <div className="flex items-baseline gap-2">
              <h2 className="text-base font-medium text-[#1F1E1C]">Matched Frames</h2>
              {recommended.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#78726A]">
                  {recommended.length}
                </span>
              )}
            </div>
            {recommended.length >= 2 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCompareProducts(recommended.slice(0, 4).map((hit) => hit.product.id));
                  navigate("/compare");
                }}
              >
                Compare Selected
              </Button>
            )}
          </div>
          <div className="mt-4 flex-1 overflow-y-auto pr-1">
            {recommended.length === 0 ? (
              <Card className="p-6 text-center text-xs leading-relaxed text-[#78726A]">
                Matched frames referenced during styling will appear on this tray with optical specs and Try-On shortcuts.
              </Card>
            ) : (
              <div className={showSessions ? "space-y-4" : "grid gap-4 xl:grid-cols-2"}>
                {recommended.map((hit) => (
                  <ProductCard
                    key={hit.product.id}
                    product={hit.product}
                    explanation={hit.explanation}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
