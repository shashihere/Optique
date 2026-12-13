import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import type { Product, UserPreferences } from "@/types";
import { Button, Card, Input } from "@/components/ui/primitives";
import { ProductCard } from "@/components/products/ProductCard";

export function Profile() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState("");
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPrefs(user.preferences);
    void api.getUserHistory().then((res) => setRecentlyViewed(res.recently_viewed)).catch(() => {});
  }, [user]);

  if (!user || !prefs) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Card className="rounded-2xl p-8">
          <h1 className="text-2xl font-medium text-[#1F1E1C]">Profile & Preferences</h1>
          <div className="mt-6"><Link to="/auth"><Button>Sign in</Button></Link></div>
        </Card>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateProfile({ name, preferences: prefs });
    await refreshUser();
    setSavedMsg("Preferences saved");
    window.setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Card className="rounded-2xl p-6">
        <h1 className="text-3xl font-medium text-[#1F1E1C]">Profile & Style Preferences</h1>
        <p className="mt-1 text-xs text-[#78726A]">{user.email} · Role: {user.role}</p>

        <form onSubmit={handleSave} className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-[#5C5750]">Full Name</label>
            <Input className="mt-1.5" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[#5C5750]">Min Budget (₹)</label>
              <Input
                className="mt-1.5 font-mono tabular-nums"
                type="number"
                value={prefs.budget_min}
                onChange={(e) => setPrefs({ ...prefs, budget_min: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#5C5750]">Max Budget (₹)</label>
              <Input
                className="mt-1.5 font-mono tabular-nums"
                type="number"
                value={prefs.budget_max}
                onChange={(e) => setPrefs({ ...prefs, budget_max: Number(e.target.value) })}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[#5C5750]">Preferred Shapes (comma-separated)</label>
            <Input
              className="mt-1.5"
              value={prefs.preferred_shapes.join(", ")}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  preferred_shapes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#5C5750]">Preferred Colors (comma-separated)</label>
            <Input
              className="mt-1.5"
              value={prefs.preferred_colors.join(", ")}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  preferred_colors: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:col-span-2 pt-2">
            <Button type="submit">Save Preferences</Button>
            {savedMsg && <span className="text-xs font-medium text-[#16A34A]">{savedMsg}</span>}
          </div>
        </form>
      </Card>

      {recentlyViewed.length > 0 && (
        <section>
          <h2 className="text-2xl font-medium text-[#1F1E1C]">Recently Viewed Frames</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyViewed.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
