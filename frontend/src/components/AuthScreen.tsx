import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Dna,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Radio,
  ShieldCheck,
  Train,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api, ApiError, setStoredToken } from "../services/api";
import type { AuthResponse, UserPublic } from "../types";

type AuthMode = "login" | "signup" | "forgot";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const CORRIDOR_NODES = ["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"];

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const INDIAN_MOBILE_RE = /^(?:\+91)?[6-9]\d{9}$/;

function checkPasswordRules(password: string) {
  return {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
  };
}

function isPasswordStrong(password: string): boolean {
  const rules = checkPasswordRules(password);
  return rules.length && rules.upper && rules.lower && rules.digit;
}

function cleanMobile(raw: string): string {
  return raw.trim().replace(/[\s-]/g, "");
}

interface Props {
  backendOnline: boolean;
  initialBanner?: { type: "info" | "success" | "error"; message: string } | null;
  onAuthSuccess: (user: UserPublic) => void;
}

export default function AuthScreen({ backendOnline, initialBanner = null, onAuthSuccess }: Props) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [banner, setBanner] = useState<{ type: "info" | "success" | "error"; message: string } | null>(
    initialBanner
  );
  const [submitting, setSubmitting] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);

  // Signup state
  const [fullName, setFullName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupMobile, setSignupMobile] = useState("");
  const [signupState, setSignupState] = useState("Andhra Pradesh");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirm, setShowSignupConfirm] = useState(false);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMobile, setForgotMobile] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [showForgotNew, setShowForgotNew] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);

  const switchMode = (next: AuthMode, keepBanner = false) => {
    setMode(next);
    if (!keepBanner) setBanner(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const email = loginEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      setBanner({ type: "error", message: "Please enter a valid email address." });
      return;
    }
    if (!loginPassword) {
      setBanner({ type: "error", message: "Please enter your password." });
      return;
    }

    setSubmitting(true);
    try {
      const res: AuthResponse = await api.auth.login({ email, password: loginPassword });
      setStoredToken(res.access_token, rememberSession);
      setLoginPassword("");
      onAuthSuccess(res.user);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Unable to reach the authentication server. Ensure FastAPI is running.";
      setBanner({ type: "error", message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const name = fullName.trim();
    const email = signupEmail.trim().toLowerCase();
    const cleanedMobile = cleanMobile(signupMobile);

    if (name.length < 2) {
      setBanner({ type: "error", message: "Full name must be at least 2 characters long." });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setBanner({ type: "error", message: "Please enter a valid email address." });
      return;
    }
    if (!INDIAN_MOBILE_RE.test(cleanedMobile)) {
      setBanner({
        type: "error",
        message: "Please enter a valid 10-digit Indian mobile number (starts with 6–9, optional +91).",
      });
      return;
    }
    if (!signupState) {
      setBanner({ type: "error", message: "Please select your state." });
      return;
    }
    if (!isPasswordStrong(signupPassword)) {
      setBanner({
        type: "error",
        message: "Password must be at least 8 characters and include uppercase, lowercase, and a digit.",
      });
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setBanner({ type: "error", message: "Confirm Password must match Password." });
      return;
    }

    setSubmitting(true);
    const enteredPassword = signupPassword;
    try {
      await api.auth.signup({
        full_name: name,
        email,
        mobile_number: cleanedMobile,
        state: signupState,
        password: enteredPassword,
        confirm_password: signupConfirmPassword,
      });

      // Automatically establish a session using the existing login endpoint (credentials kept in memory only)
      try {
        const loginRes = await api.auth.login({ email, password: enteredPassword });
        setStoredToken(loginRes.access_token, true);
        setSignupPassword("");
        setSignupConfirmPassword("");
        onAuthSuccess(loginRes.user);
      } catch {
        setSignupPassword("");
        setSignupConfirmPassword("");
        setLoginEmail(email);
        setBanner({
          type: "success",
          message: "Account created successfully! Please sign in with your new credentials.",
        });
        switchMode("login", true);
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Unable to complete signup. Ensure the FastAPI backend is running.";
      setBanner({ type: "error", message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const email = forgotEmail.trim().toLowerCase();
    const cleanedMobile = cleanMobile(forgotMobile);

    if (!EMAIL_RE.test(email)) {
      setBanner({ type: "error", message: "Please enter a valid registered email address." });
      return;
    }
    if (!INDIAN_MOBILE_RE.test(cleanedMobile)) {
      setBanner({
        type: "error",
        message: "Please enter your valid registered 10-digit Indian mobile number.",
      });
      return;
    }
    if (!isPasswordStrong(forgotNewPassword)) {
      setBanner({
        type: "error",
        message: "New password must be at least 8 characters and include uppercase, lowercase, and a digit.",
      });
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setBanner({ type: "error", message: "Confirm Password must match New Password." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.forgotPassword({
        email,
        mobile_number: cleanedMobile,
        new_password: forgotNewPassword,
        confirm_password: forgotConfirmPassword,
      });
      setForgotNewPassword("");
      setForgotConfirmPassword("");
      setLoginEmail(email);
      setBanner({
        type: "success",
        message: res.message || "Password reset successful. Please log in with your new password.",
      });
      switchMode("login", true);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Unable to reset password. Ensure the FastAPI backend is running.";
      setBanner({ type: "error", message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const signupRules = checkPasswordRules(signupPassword);
  const forgotRules = checkPasswordRules(forgotNewPassword);

  const renderBanner = () => {
    if (!banner) return null;
    const classes =
      banner.type === "error"
        ? "bg-rose-500/12 border-rose-500/40 text-rose-200"
        : banner.type === "success"
        ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-200"
        : "bg-cyan-500/12 border-cyan-500/40 text-cyan-200";

    return (
      <div
        role="alert"
        className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs leading-relaxed ${classes}`}
      >
        {banner.type === "error" && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />}
        {banner.type === "success" && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />}
        {banner.type === "info" && <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />}
        <span>{banner.message}</span>
      </div>
    );
  };

  const renderPasswordChecklist = (rules: ReturnType<typeof checkPasswordRules>) => (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] pt-1">
      {[
        { ok: rules.length, label: "8+ characters" },
        { ok: rules.upper, label: "Uppercase (A–Z)" },
        { ok: rules.lower, label: "Lowercase (a–z)" },
        { ok: rules.digit, label: "Number (0–9)" },
      ].map((r) => (
        <div
          key={r.label}
          className={`flex items-center gap-1.5 ${r.ok ? "text-emerald-300" : "text-slate-500"}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${r.ok ? "bg-emerald-400" : "bg-slate-600"}`} />
          <span>{r.label}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 relative overflow-hidden flex flex-col">
      {/* Subtle Animated Backdrop */}
      <div className="pointer-events-none fixed inset-0 auth-grid-bg" aria-hidden="true" />
      <div
        className="pointer-events-none fixed -top-32 -left-32 w-[480px] h-[480px] rounded-full bg-cyan-500/20 blur-[120px] auth-glow-cyan"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -bottom-40 -right-24 w-[520px] h-[520px] rounded-full bg-blue-600/20 blur-[130px] auth-glow-blue"
        aria-hidden="true"
      />

      {/* Top Status Bar */}
      <header className="relative z-10 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/60 bg-[#050914]/70 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.22)]">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 15h16M6 19l2-4m10 4-2-4M7 15V7a5 5 0 0 1 10 0v8" />
              <circle cx="9.5" cy="10.5" r="1" fill="currentColor" />
              <circle cx="14.5" cy="10.5" r="1" fill="currentColor" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-bold tracking-wider text-white">RAILGUARD AI</div>
            <div className="text-[10px] font-semibold tracking-widest text-cyan-400 uppercase">
              IGNITE 2026 • Command Access
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
            <Radio className="w-3 h-3 animate-pulse" />
            SIMULATION MODE — NOT LIVE RAILWAY DATA
          </span>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
              backendOnline
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : "bg-rose-500/10 text-rose-300 border-rose-500/30"
            }`}
          >
            {backendOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {backendOnline ? "API Online" : "API Offline"}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-8 lg:py-12">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Branding Column */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Protected Controller Command Centre
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl xl:text-5xl font-bold tracking-tight text-white leading-tight">
                Intelligent Railway{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500">
                  Delay Recovery
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto lg:mx-0">
                Predict the delay. Explain the cause. Trace the ripple. Recover the journey across the
                8-station <strong className="text-slate-200">Visakhapatnam → Rajahmundry</strong> simulation
                corridor.
              </p>
            </div>

            {/* Feature Grid */}
            <div className="grid grid-cols-2 gap-3 max-w-lg mx-auto lg:mx-0 text-left">
              {[
                { icon: Train, title: "Digital Twin", desc: "8-station corridor schematic" },
                { icon: Brain, title: "Explainable AI", desc: "RF model + local sensitivity" },
                { icon: Dna, title: "Delay DNA", desc: "Unique ripple signatures" },
                { icon: Activity, title: "Recovery Arena", desc: "5 scored strategies" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-3 rounded-xl bg-[#080F20]/70 border border-slate-800/90 backdrop-blur-sm"
                  >
                    <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
                      <Icon className="w-3.5 h-3.5" />
                      {item.title}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            {/* Mini Corridor Preview */}
            <div className="hidden sm:block max-w-lg mx-auto lg:mx-0 p-4 rounded-2xl bg-[#080F20]/65 border border-slate-800/80 backdrop-blur-sm">
              <div className="flex items-center justify-between text-[10px] text-slate-400 mb-3 uppercase tracking-wider font-semibold">
                <span>Corridor Simulation Link</span>
                <span className="text-cyan-400">201 km • 2 Trains</span>
              </div>
              <div className="flex items-center justify-between">
                {CORRIDOR_NODES.map((code, idx) => (
                  <React.Fragment key={code}>
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          idx === 1
                            ? "bg-amber-400 shadow-[0_0_8px_#f59e0b]"
                            : idx === 4 || idx === 6
                            ? "bg-emerald-400 shadow-[0_0_8px_#10b981]"
                            : "bg-cyan-400 shadow-[0_0_8px_#06b6d4]"
                        }`}
                      />
                      <span className="text-[9px] font-bold text-slate-300">{code}</span>
                    </div>
                    {idx < CORRIDOR_NODES.length - 1 && (
                      <div className="flex-1 h-0.5 mx-1 rounded-full rail-flow-line" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </motion.section>

          {/* Right Glass Auth Card */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-6 w-full max-w-md mx-auto"
          >
            <div className="rounded-2xl bg-[#0B1222]/80 backdrop-blur-xl border border-cyan-500/25 shadow-[0_12px_48px_rgba(0,0,0,0.55),0_0_40px_rgba(6,182,212,0.08)] p-6 sm:p-7 space-y-5">
              {/* Mode Switcher */}
              {mode !== "forgot" ? (
                <div className="grid grid-cols-2 p-1 rounded-xl bg-[#060B18] border border-slate-800/90 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`py-2 rounded-lg transition ${
                      mode === "login"
                        ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className={`py-2 rounded-lg transition ${
                      mode === "signup"
                        ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Sign In
                </button>
              )}

              {renderBanner()}

              <AnimatePresence mode="wait">
                {mode === "login" && (
                  <motion.form
                    key="login"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleLoginSubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <div>
                      <h2 className="text-lg font-bold text-white">Operator Sign In</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Authenticate to access the RailGuard AI Digital Twin &amp; ML engine.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="login-email" className="block text-[11px] font-medium text-slate-300">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="controller@railguard.in"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 rounded-xl pl-10 pr-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="login-password" className="block text-[11px] font-medium text-slate-300">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-password"
                          type={showLoginPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/40 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberSession}
                          onChange={(e) => setRememberSession(e.target.checked)}
                          className="rounded border-slate-600 bg-[#060B18] accent-cyan-500"
                        />
                        Remember session
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(loginEmail);
                          switchMode("forgot");
                        }}
                        className="text-cyan-400 hover:text-cyan-300 font-medium transition"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || !backendOnline}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-[0_0_24px_rgba(6,182,212,0.28)] transition"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {submitting ? "Authenticating..." : "Sign In to Command Centre"}
                    </button>

                    <p className="text-[11px] text-center text-slate-500">
                      Only an encrypted session token is stored—never your password.
                    </p>
                  </motion.form>
                )}

                {mode === "signup" && (
                  <motion.form
                    key="signup"
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSignupSubmit}
                    className="space-y-3"
                    noValidate
                  >
                    <div>
                      <h2 className="text-lg font-bold text-white">Create Controller Account</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Register to run simulations, inspect Delay DNA, and manage incidents.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="signup-name" className="block text-[11px] font-medium text-slate-300">
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-name"
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g., Asha Kiran"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="signup-email" className="block text-[11px] font-medium text-slate-300">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-email"
                          type="email"
                          autoComplete="email"
                          value={signupEmail}
                          onChange={(e) => setSignupEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="signup-mobile" className="block text-[11px] font-medium text-slate-300">
                          Indian Mobile Number
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="signup-mobile"
                            type="tel"
                            autoComplete="tel"
                            value={signupMobile}
                            onChange={(e) => setSignupMobile(e.target.value)}
                            placeholder="9876543210"
                            className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="signup-state" className="block text-[11px] font-medium text-slate-300">
                          State
                        </label>
                        <div className="relative">
                          <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <select
                            id="signup-state"
                            value={signupState}
                            onChange={(e) => setSignupState(e.target.value)}
                            className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-9 pr-2 py-2 text-xs text-white outline-none transition"
                          >
                            {INDIAN_STATES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="signup-password" className="block text-[11px] font-medium text-slate-300">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-password"
                          type={showSignupPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="Create a strong password"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-10 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((prev) => !prev)}
                          aria-label={showSignupPassword ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        >
                          {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {renderPasswordChecklist(signupRules)}
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="signup-confirm" className="block text-[11px] font-medium text-slate-300">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="signup-confirm"
                          type={showSignupConfirm ? "text" : "password"}
                          autoComplete="new-password"
                          value={signupConfirmPassword}
                          onChange={(e) => setSignupConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-10 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupConfirm((prev) => !prev)}
                          aria-label={showSignupConfirm ? "Hide confirm password" : "Show confirm password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        >
                          {showSignupConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {signupConfirmPassword.length > 0 && signupPassword !== signupConfirmPassword && (
                        <p className="text-[10px] text-rose-400">Passwords do not match.</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || !backendOnline}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-[0_0_24px_rgba(6,182,212,0.28)] transition mt-1"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {submitting ? "Creating Account..." : "Create Account & Enter"}
                    </button>
                  </motion.form>
                )}

                {mode === "forgot" && (
                  <motion.form
                    key="forgot"
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleForgotSubmit}
                    className="space-y-3.5"
                    noValidate
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 shrink-0">
                        <KeyRound className="w-4 h-4 text-cyan-400" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-white">Reset Password</h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Verify your registered email and Indian mobile number to set a new password.
                        </p>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
                      <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        No email or SMS is sent. The backend verifies your email + registered mobile number
                        directly, updates your password hash, and signs out existing sessions.
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="forgot-email" className="block text-[11px] font-medium text-slate-300">
                        Registered Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="forgot-email"
                          type="email"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="controller@railguard.in"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="forgot-mobile" className="block text-[11px] font-medium text-slate-300">
                        Registered Indian Mobile Number
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="forgot-mobile"
                          type="tel"
                          value={forgotMobile}
                          onChange={(e) => setForgotMobile(e.target.value)}
                          placeholder="9876543210"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="forgot-new" className="block text-[11px] font-medium text-slate-300">
                        New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="forgot-new"
                          type={showForgotNew ? "text" : "password"}
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder="Create new strong password"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-10 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotNew((prev) => !prev)}
                          aria-label={showForgotNew ? "Hide new password" : "Show new password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        >
                          {showForgotNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {renderPasswordChecklist(forgotRules)}
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="forgot-confirm" className="block text-[11px] font-medium text-slate-300">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="forgot-confirm"
                          type={showForgotConfirm ? "text" : "password"}
                          value={forgotConfirmPassword}
                          onChange={(e) => setForgotConfirmPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          className="w-full bg-[#060B18] border border-slate-700/90 focus:border-cyan-500 rounded-xl pl-10 pr-10 py-2 text-xs text-white placeholder-slate-500 outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotConfirm((prev) => !prev)}
                          aria-label={showForgotConfirm ? "Hide confirm new password" : "Show confirm new password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                        >
                          {showForgotConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || !backendOnline}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-[0_0_24px_rgba(6,182,212,0.28)] transition"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {submitting ? "Updating Password..." : "Reset Password"}
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
}
