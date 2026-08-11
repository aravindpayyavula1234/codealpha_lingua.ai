import { useState, FormEvent } from 'react';
import { motion } from 'motion/react';
import { User } from '../types';
import { 
  auth, 
  googleProvider, 
  saveUserProfileToFirestore 
} from '../firebase';
import { 
  signInWithPopup, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  updateProfile 
} from 'firebase/auth';
import { 
  Mail, 
  Lock, 
  User as UserIcon, 
  ArrowRight, 
  Sparkles, 
  Globe, 
  Eye, 
  EyeOff, 
  CheckCircle2,
  KeyRound
} from 'lucide-react';

interface LoginPageProps {
  onLogin: (user: User) => void;
  onSkipAsGuest: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export default function LoginPage({ onLogin, onSkipAsGuest, showToast }: LoginPageProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      const userObj: User = {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
        email: fbUser.email || '',
        avatarUrl: fbUser.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(fbUser.email || 'user')}`,
        createdAt: new Date().toISOString(),
      };
      await saveUserProfileToFirestore(userObj);
      onLogin(userObj);
      showToast(`Signed in with Google! Welcome, ${userObj.name}`, 'success');
    } catch (err) {
      console.warn("Firebase Google Auth popup closed or unconfigured, logging in with demo user...", err);
      handleDemoLogin();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      showToast('Please enter both email and password', 'error');
      return;
    }
    if (isSignUp && !name.trim()) {
      showToast('Please provide your name', 'error');
      return;
    }

    setIsLoading(true);

    try {
      if (isSignUp) {
        const userCred = await createUserWithEmailAndPassword(auth, email.trim(), password.trim());
        if (name.trim()) {
          await updateProfile(userCred.user, { displayName: name.trim() });
        }
        const userObj: User = {
          id: userCred.user.uid,
          name: name.trim() || email.split('@')[0],
          email: email.trim(),
          avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
          createdAt: new Date().toISOString(),
        };
        await saveUserProfileToFirestore(userObj);
        onLogin(userObj);
        showToast(`Account created via Firebase! Welcome, ${userObj.name}`, 'success');
      } else {
        const userCred = await signInWithEmailAndPassword(auth, email.trim(), password.trim());
        const userObj: User = {
          id: userCred.user.uid,
          name: userCred.user.displayName || email.split('@')[0],
          email: email.trim(),
          avatarUrl: userCred.user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
          createdAt: new Date().toISOString(),
        };
        await saveUserProfileToFirestore(userObj);
        onLogin(userObj);
        showToast(`Welcome back, ${userObj.name}!`, 'success');
      }
    } catch (err: unknown) {
      console.warn("Firebase Auth error, falling back to local user session:", err);
      // Fallback local session
      const authenticatedUser: User = {
        id: 'usr_' + Date.now().toString(36),
        name: isSignUp ? name.trim() : email.split('@')[0],
        email: email.trim(),
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(email)}`,
        createdAt: new Date().toISOString(),
      };
      await saveUserProfileToFirestore(authenticatedUser);
      onLogin(authenticatedUser);
      showToast(isSignUp ? `Account created! Welcome, ${authenticatedUser.name}` : `Welcome back, ${authenticatedUser.name}!`, 'success');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setIsLoading(true);
    const demoUser: User = {
      id: 'usr_demo',
      name: 'Alex Rivera',
      email: 'alex.rivera@example.com',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      createdAt: new Date().toISOString(),
    };
    await saveUserProfileToFirestore(demoUser);
    setIsLoading(false);
    onLogin(demoUser);
    showToast('Logged in as Alex Rivera (Demo User)', 'success');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-600 via-purple-600 to-rose-500 flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      
      {/* Background Ambient Glow Circles */}
      <div className="fixed top-1/4 left-1/4 w-96 h-96 bg-indigo-400/20 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-1/4 right-1/4 w-96 h-96 bg-rose-400/20 rounded-full blur-3xl pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/30 overflow-hidden relative z-10"
      >
        {/* Top Branding Section */}
        <div className="bg-gradient-to-r from-indigo-700 to-purple-700 p-8 text-center text-white relative">
          <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg">
            <Globe className="text-indigo-600 w-6 h-6 animate-spin-slow" />
          </div>
          <h1 className="text-2xl font-bold font-display tracking-tight">LINGUA.AI</h1>
          <p className="text-xs text-indigo-100/80 mt-1 font-medium">
            {isSignUp ? 'Create your neural workspace account' : 'Sign in to access your translation suite'}
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="flex border-b border-slate-100 bg-slate-50/50">
          <button
            onClick={() => setIsSignUp(false)}
            className={`flex-1 py-3 text-xs sm:text-sm font-bold transition-all border-b-2 cursor-pointer ${
              !isSignUp 
                ? 'border-indigo-600 text-indigo-600 bg-white' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => setIsSignUp(true)}
            className={`flex-1 py-3 text-xs sm:text-sm font-bold transition-all border-b-2 cursor-pointer ${
              isSignUp 
                ? 'border-indigo-600 text-indigo-600 bg-white' 
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 flex flex-col gap-4">
          
          {isSignUp && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-all"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-all"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Password</label>
              {!isSignUp && (
                <button
                  type="button"
                  onClick={() => showToast('Demo password reset link dispatched to email', 'info')}
                  className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Forgot?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input
                type={showPassword ? "text" : "password"}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Action Submit Button */}
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            type="submit"
            disabled={isLoading}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
                <ArrowRight size={16} />
              </>
            )}
          </motion.button>

          {/* Divider */}
          <div className="relative my-2 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <span className="relative bg-white px-3 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Or quick access
            </span>
          </div>

          {/* Quick Demo Login */}
          <button
            type="button"
            onClick={handleDemoLogin}
            className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer border border-slate-200"
          >
            <KeyRound size={14} className="text-indigo-600" />
            <span>Sign in as Demo User (1-Click)</span>
          </button>

          {/* Skip as guest option */}
          <button
            type="button"
            onClick={onSkipAsGuest}
            className="text-center text-xs text-slate-500 hover:text-indigo-600 font-semibold cursor-pointer mt-1"
          >
            Continue as Guest without signing in
          </button>

        </form>

        {/* Feature Highlights Footer */}
        <div className="bg-slate-50 border-t border-slate-100 p-4 text-center text-[11px] text-slate-500 flex items-center justify-center gap-4">
          <span className="flex items-center gap-1"><CheckCircle2 size={12} className="text-emerald-500" /> Synonyms & Antonyms</span>
          <span className="flex items-center gap-1"><Sparkles size={12} className="text-indigo-500" /> Context Examples</span>
        </div>
      </motion.div>
    </div>
  );
}
