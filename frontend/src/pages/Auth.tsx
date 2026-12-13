import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Card, Input } from "@/components/ui/primitives";

export function Auth() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate("/shop");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="rounded-2xl p-8">
        <div className="flex items-center gap-2.5 text-[#9E6A45]">
          <img
            src="/images/optique-logo.jpg"
            alt="Optique"
            className="h-7 w-auto rounded-[6px] object-contain ring-1 ring-black/15"
          />
          <span className="text-xs font-medium">Account</span>
        </div>
        <h1 className="mt-2 text-3xl font-medium text-[#1F1E1C]">
          {mode === "login" ? "Welcome back" : "Create your profile"}
        </h1>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === "register" && (
            <div>
              <label className="text-xs font-medium text-[#5C5750]">Name</label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1.5"
              />
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-[#5C5750]">Email</label>
            <Input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#5C5750]">Password</label>
            <Input
              required
              minLength={8}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="mt-1.5"
            />
          </div>

          {error && <p className="text-xs text-[#DC2626]">{error}</p>}

          <Button type="submit" disabled={loading} className="w-full" size="lg">
            {loading ? "Signing in" : mode === "login" ? "Sign in" : "Create account"}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => setMode(mode === "login" ? "register" : "login")}
          className="mt-5 block w-full text-center text-xs font-medium text-[#78726A] transition-colors hover:text-[#1F1E1C] cursor-pointer"
        >
          {mode === "login" ? "New to Optique? Create an account" : "Already have an account? Sign in"}
        </button>
      </Card>
    </div>
  );
}
