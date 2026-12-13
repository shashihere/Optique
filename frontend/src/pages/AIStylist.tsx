import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Camera,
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
import { Button, Input } from "@/components/ui/primitives";
import { StudioAuthGate } from "@/components/ui/StudioAuthGate";
import { ProductCard } from "@/components/products/ProductCard";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  meta?: string;
  action?: Record<string, unknown> | null;
  picks?: SearchHit[];
}

const SCENARIO_STARTERS = [
  {
    tag: "Office & Desk",
    asset: "/frames/rectangular-black.svg",
    prompt: "I need lightweight black rectangular glasses for office under ₹2000",
  },
  {
    tag: "Everyday Acetate",
    asset: "/frames/round-black.svg",
    prompt: "Suggest round tortoise frames for daily wear",
  },
  {
    tag: "Face Balance",
    asset: "/frames/aviator-gold.svg",
    prompt: "Recommend aviator frames suited to an oval face",
  },
  {
    tag: "Minimalist Wire",
    asset: "/frames/square-tortoise.svg",
    prompt: "Find minimalist matte black frames under ₹3000",
  },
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
      <strong key={idx} className="font-semibold text-[#0F172A]">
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
          picks: res.products.slice(0, 3),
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
      <StudioAuthGate
        eyebrow="Conversational Stylist"
        heading="Optique Eyewear Stylist"
        accentWord="personalized in seconds"
        description="Describe occasion, budget, frame weight, or colour in plain language and receive grounded Lenskart catalog picks with direct Try-On handoffs."
        highlights={[
          "Hybrid catalog matching anchored to real specs & millimeter sizing",
          "Multi-turn refinements, side-by-side comparison & wishlist sync",
          "Saved styling threads resumed seamlessly across visits",
        ]}
        previewImage="/images/conversational-matching.jpg"
        previewAlt="Optique AI Stylist conversation recommending eyewear frames"
        ctaLabel="Sign in to Chat"
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white lg:h-[calc(100vh-8.5rem)] lg:min-h-[580px] lg:grid-cols-12 lg:divide-x lg:divide-[#E2E8F0]">
        {/* Left: Conversation History */}
        {showSessions && (
          <aside className="flex flex-col border-b border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:col-span-3 lg:border-b-0 lg:overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
                Sessions
              </h2>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => {
                    setActiveConvId(undefined);
                    setMessages([]);
                    setRecommended([]);
                  }}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#132D56]" strokeWidth={1.5} /> New
                </Button>
                <button
                  type="button"
                  onClick={() => setShowSessions(false)}
                  title="Hide sessions"
                  aria-label="Hide sessions sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#64748B] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
            <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {conversations.map((c) => {
                const isActive = activeConvId === c.id;
                return (
                  <div
                    key={c.id}
                    className={
                      isActive
                        ? "flex h-9 items-center justify-between rounded-xl border border-[#132D56]/60 bg-white px-3 text-xs shadow-2xs"
                        : "flex h-9 items-center justify-between rounded-xl border border-transparent px-3 text-xs transition-colors hover:bg-white/80"
                    }
                  >
                    <button
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      className="flex flex-1 items-center gap-2 truncate text-left font-medium text-[#0F172A] cursor-pointer"
                    >
                      {isActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#132D56]" />}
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
                      className="ml-2 text-[#64748B] transition-colors hover:text-[#DC2626] cursor-pointer"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                );
              })}
              {conversations.length === 0 && (
                <p className="pt-6 text-center text-xs text-[#64748B]">No saved chats yet</p>
              )}
            </div>
          </aside>
        )}

        {/* Center: Chat Stream */}
        <div className={`flex min-h-[540px] flex-col p-5 lg:min-h-0 lg:overflow-hidden ${showSessions ? "lg:col-span-5" : "lg:col-span-7"}`}>
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowSessions((prev) => !prev)}
                title={showSessions ? "Hide sessions" : "Show sessions"}
                aria-label={showSessions ? "Hide sessions sidebar" : "Show sessions sidebar"}
                className="flex h-8 items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] cursor-pointer"
              >
                {showSessions ? (
                  <PanelLeftClose className="h-3.5 w-3.5 text-[#475569]" strokeWidth={1.5} />
                ) : (
                  <PanelLeftOpen className="h-3.5 w-3.5 text-[#132D56]" strokeWidth={1.5} />
                )}
                <span className="hidden sm:inline">{showSessions ? "Hide" : "Sessions"}</span>
              </button>
              <div>
                <h1 className="text-lg font-medium text-[#0F172A]">
                  Optique AI Stylist
                </h1>
                <p className="text-[11px] text-[#64748B]">Catalog-grounded styling assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {!showSessions && (
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => {
                    setActiveConvId(undefined);
                    setMessages([]);
                    setRecommended([]);
                  }}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#132D56]" strokeWidth={1.5} /> New
                </Button>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                Live catalog
              </span>
            </div>
          </div>

          <div className="my-4 flex-1 space-y-3.5 overflow-y-auto pr-1">
            {messages.length === 0 && (
              <div className="space-y-4 pt-3">
                <div>
                  <p className="text-xl font-medium text-[#0F172A]">
                    What feel are you{" "}
                    <span className="font-cursive text-[1.18em] text-[#132D56]">curating today?</span>
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Pick a styling brief below or ask in plain words.
                  </p>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {SCENARIO_STARTERS.map((s) => (
                    <button
                      key={s.tag}
                      type="button"
                      onClick={() => void sendMessage(s.prompt)}
                      className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition-all duration-150 hover:border-[#132D56] hover:bg-white cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#132D56]">
                          {s.tag}
                        </span>
                        <img src={s.asset} alt="" aria-hidden="true" className="h-4 w-8 object-contain opacity-75 group-hover:opacity-100" />
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#0F172A]">{s.prompt}</p>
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
                    ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#0F172A] px-4 py-2.5 text-sm text-white"
                    : "mr-auto max-w-[94%] rounded-2xl rounded-bl-sm border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#0F172A]"
                }
              >
                {m.role === "user" ? (
                  <p className="whitespace-pre-line">{m.content}</p>
                ) : (
                  <FormattedMessage content={m.content} />
                )}
                {m.picks && m.picks.length > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {m.picks.map((hit) => (
                      <Link
                        key={hit.product.id}
                        to={`/try-on?productId=${hit.product.id}`}
                        className="flex flex-col rounded-lg border border-[#E2E8F0] bg-white p-2 transition-colors hover:border-[#132D56]"
                      >
                        <div className="flex h-11 items-center justify-center rounded bg-[#F1F5F9] p-1">
                          <img
                            src={`/cutouts/${encodeURIComponent(hit.product.id)}.png`}
                            onError={(e) => {
                              e.currentTarget.src = hit.product.images.primary;
                            }}
                            alt={hit.product.name}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <p className="mt-1.5 truncate text-[11px] font-medium text-[#0F172A]">
                          {hit.product.name}
                        </p>
                        <span className="mt-0.5 text-[10px] font-medium text-[#132D56]">
                          Try On →
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
                {m.action?.type === "open_virtual_tryon" && typeof m.action.route === "string" && (
                  <div className="mt-3">
                    <Button
                      size="sm"
                      type="button"
                      className="rounded-full"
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
                      className="rounded-full"
                      onClick={() => navigate("/wishlist")}
                    >
                      <Heart className="h-4 w-4" strokeWidth={1.5} />
                      View Wishlist
                    </Button>
                  </div>
                )}
                {m.meta && <p className="mt-2 font-mono text-[11px] text-[#64748B]">{m.meta}</p>}
              </div>
            ))}

            {sending && (
              <div className="mr-auto inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs text-[#475569]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#132D56]" strokeWidth={1.5} />
                Curating matches...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {messages.length > 0 && recommended.length > 0 && !sending && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {FOLLOWUP_PROMPTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void sendMessage(s)}
                  className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs text-[#475569] transition-colors hover:border-[#132D56] hover:text-[#0F172A] cursor-pointer"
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
              placeholder="Ask about frame shapes, budget, or try-on..."
              disabled={sending}
              className="rounded-full bg-[#F8FAFC] px-4 focus:bg-white"
            />
            <Button type="submit" size="md" className="rounded-full px-4" disabled={sending || !input.trim()} aria-label="Send message">
              <Send className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </form>
        </div>

        {/* Right: Matched Frames Fitting Tray */}
        <aside className={`${showSessions ? "lg:col-span-4" : "lg:col-span-5"} flex min-h-[320px] flex-col border-t border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:border-t-0 lg:overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
            <div className="flex items-baseline gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-[0.08em] text-[#0F172A]">
                Curated Tray
              </h2>
              {recommended.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#132D56]">
                  {recommended.length}
                </span>
              )}
            </div>
            {recommended.length >= 2 && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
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
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white/70 p-6 text-center text-xs leading-relaxed text-[#64748B]">
                Frames recommended during conversation will populate this moodboard with specs and 1-click Try-On.
              </div>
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
        </aside>
      </div>
    </div>
  );
}
