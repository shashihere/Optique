import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Database, Glasses, RefreshCw } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import type { AILogEntry, AdminAnalytics, Product } from "@/types";
import { formatINR } from "@/utils/cn";
import { Button, Card } from "@/components/ui/primitives";

export function AdminDashboard() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [logs, setLogs] = useState<AILogEntry[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAll = async () => {
    const [a, p, l] = await Promise.all([
      api.adminAnalytics(),
      api.adminListProducts(),
      api.adminAiLogs(),
    ]);
    setAnalytics(a);
    setProducts(p.items);
    setLogs(l);
  };

  useEffect(() => {
    if (user?.role === "admin") {
      void loadAll().catch(() => {});
    }
  }, [user]);

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="rounded-2xl p-8">
          <h1 className="text-2xl font-medium text-[#1F1E1C]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#5C5750]">
            Sign in with an administrator account to manage catalog sync and telemetry.
          </p>
          <div className="mt-6"><Link to="/auth"><Button>Sign in</Button></Link></div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium text-[#1F1E1C] sm:text-4xl">Admin Console</h1>
          <p className="mt-1 text-xs text-[#78726A]">
            Catalog synchronization, Qdrant vector index, and inference telemetry.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void api.adminSyncLenskart().then((res) => {
                setStatusMsg(`Synced ${res.synced} Lenskart products (live api.sh: ${res.live_apish_used})`);
                void loadAll();
              })
            }
          >
            <Database className="h-4 w-4" strokeWidth={1.5} /> Sync api.sh Lenskart
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void api.adminReindex().then((res) => {
                setStatusMsg(`Reindexed ${res.indexed} vectors in Qdrant`);
              })
            }
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.5} /> Reindex Qdrant
          </Button>
        </div>
      </div>

      {statusMsg && (
        <div className="border-l-2 border-[#C98E63] bg-white px-4 py-3 text-xs font-medium text-[#1F1E1C]">
          {statusMsg}
        </div>
      )}

      {analytics && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            [
              "Active Products",
              analytics.products_active,
              `of ${analytics.products_total} total`,
            ],
            [
              "Registered Users",
              analytics.users_total,
              `${analytics.conversations_total} stylist sessions`,
            ],
            [
              "AI Avg Latency",
              `${analytics.ai_avg_latency_ms} ms`,
              `${analytics.ai_failures_recent} failures of ${analytics.ai_requests_recent} recent`,
            ],
            [
              "AI Estimated Cost",
              `$${analytics.ai_estimated_cost_usd.toFixed(4)}`,
              `${analytics.tryon_sessions_total} try-on renders`,
            ],
          ].map(([label, val, sub]) => (
            <Card key={String(label)} className="p-4">
              <p className="text-xs text-[#78726A]">{label}</p>
              <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-[#1F1E1C]">{val}</p>
              <p className="mt-1 font-mono text-xs tabular-nums text-[#78726A]">{sub}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="overflow-hidden rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
            <h2 className="flex items-center gap-2 text-base font-medium text-[#1F1E1C]">
              <Glasses className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} />
              Catalogue
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#78726A]">
              {products.length} frames
            </span>
          </div>
          <div className="mt-3 max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E1DA] text-[#78726A]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Frame</th>
                  <th className="py-2 px-3 font-medium">Shape</th>
                  <th className="py-2 px-3 text-right font-medium">Price</th>
                  <th className="py-2 pl-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1DA]">
                {products.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-[#FAF8F6]">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[#1F1E1C]">{p.name}</p>
                      <p className="text-[#78726A]">{p.brand}</p>
                    </td>
                    <td className="px-3 py-2.5 capitalize text-[#5C5750]">{p.specifications.shape}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#1F1E1C]">
                      {formatINR(p.price)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => void api.adminDeleteProduct(p.id).then(loadAll)}
                        className="font-medium text-[#DC2626] hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="rounded-2xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E6E1DA] pb-3">
            <h2 className="flex items-center gap-2 text-base font-medium text-[#1F1E1C]">
              <Activity className="h-4 w-4 text-[#9E6A45]" strokeWidth={1.5} />
              AI Request Logs
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#78726A]">
              {logs.length} entries
            </span>
          </div>
          <div className="mt-3 max-h-96 space-y-2 overflow-y-auto text-xs">
            {logs.map((log) => {
              const isError = log.status !== "ok" && log.status !== "success";
              return (
                <div key={log.id} className="rounded-lg border border-[#E6E1DA] bg-[#FAF8F6] px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 truncate font-medium text-[#1F1E1C]">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isError ? "bg-[#DC2626]" : "bg-[#16A34A]"
                        }`}
                      />
                      <span className="truncate">{log.feature} · {log.model}</span>
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-[#5C5750]">
                      {log.status} · {log.latency_ms} ms
                    </span>
                  </div>
                  {log.error && <p className="mt-1 truncate text-[#DC2626]">{log.error}</p>}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
