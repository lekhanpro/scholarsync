import { useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AuthPage() {
  const { signIn, signUp } = useAuth();
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (isSignup) {
        const signedIn = await signUp(email, password);
        if (!signedIn) {
          setNotice("Almost done: open the confirmation link we sent to your email, then sign in.");
          setIsSignup(false);
          return;
        }
      } else {
        await signIn(email, password);
      }
      navigate("/dashboard");
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 pt-20">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card rounded-3xl p-10 w-full max-w-md border border-white/10"
      >
        <h1 className="text-2xl font-bold text-white mb-2">
          {isSignup ? "Create your account" : "Welcome back"}
        </h1>
        <p className="text-white/40 text-sm mb-6">
          {isSignup
            ? "Start building your private study library."
            : "Sign in to your ScholarSync workspace."}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="text-xs text-white/60">Email</label>
            <input
              className="w-full mt-1 rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white text-sm outline-none focus:border-violet-500/40"
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="text-xs text-white/60">Password</label>
            <input
              className="w-full mt-1 rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white text-sm outline-none focus:border-violet-500/40"
              id="password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
          {notice && <p role="status" className="text-xs text-emerald-300">{notice}</p>}
          <button
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-sm font-semibold py-3 hover:from-violet-500 hover:to-indigo-500 transition-all disabled:opacity-50"
          >
            {loading ? "Please wait..." : isSignup ? "Create account" : "Sign in"}
          </button>
        </form>
        <button
          onClick={() => { setIsSignup((v) => !v); setError(null); setNotice(null); }}
          className="mt-4 text-xs text-white/60 hover:text-white/80"
        >
          {isSignup ? "Already have an account? Sign in" : "New here? Create an account"}
        </button>
      </motion.div>
    </div>
  );
}
