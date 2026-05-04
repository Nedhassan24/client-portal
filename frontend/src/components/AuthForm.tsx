import { useState, FormEvent } from 'react';
import { api } from '../lib/api';
import { User } from '../types';
import { LogIn, UserPlus, ShieldCheck, Lock, Eye } from 'lucide-react';
import { motion } from 'motion/react';

interface AuthFormProps {
  onSuccess: (user: User, token: string) => void;
}

export default function AuthForm({ onSuccess }: AuthFormProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (isLogin) {
        const data = await api.login(email, password);
        onSuccess(data.user, data.token);
      } else {
        await api.register(email, password, name);
        // Auto login after register
        const data = await api.login(email, password);
        onSuccess(data.user, data.token);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F5F5F7]">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card w-full max-w-md p-8 bg-white border border-gray-100 shadow-xl"
      >
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 bg-[#0066CC]/10 rounded-2xl flex items-center justify-center">
            <ShieldCheck className="w-10 h-10 text-[#0066CC]" />
          </div>
        </div>
        
        <h2 className="text-2xl font-semibold text-center mb-2">
          {isLogin ? 'Welcome Back' : 'Create Portal Access'}
        </h2>
        <p className="text-center text-gray-500 mb-8 text-sm">
          Secure Document Portal
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                className="input-field"
                placeholder="John Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              className="input-field"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              className="input-field"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {!isLogin && (
              <p className="text-xs text-gray-400 mt-1">
                Min 8 characters, 1 uppercase, 1 digit, 1 special character
              </p>
            )}
          </div>

          {!isLogin && (
            <p className="text-xs text-gray-400 bg-gray-50 p-2 rounded-lg">
              All new accounts are created as <span className="font-medium text-gray-600">Client</span> accounts. 
              Contact your administrator to request Staff or Admin access.
            </p>
          )}

          {error && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="text-red-500 text-sm bg-red-50 p-3 rounded-lg border border-red-100"
            >
              {error}
            </motion.div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
            ) : isLogin ? (
              <>
                <LogIn className="w-4 h-4" /> Sign In
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" /> Create Account
              </>
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
            className="text-sm text-[#0066CC] hover:underline font-medium"
          >
            {isLogin ? "Haven't signed up yet? Sign Up!" : 'Already have access? Sign in'}
          </button>
        </div>

        {/* Trust footer */}
        <div className="mt-6 pt-5 border-t border-gray-100 flex items-center justify-center gap-4 text-[11px] text-gray-400">
          <span className="flex items-center gap-1">
            <Lock className="w-3 h-3" />
            256-bit Encryption
          </span>
          <span className="w-px h-3 bg-gray-200" />
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            SOC 2 Ready
          </span>
          <span className="w-px h-3 bg-gray-200" />
          <span className="flex items-center gap-1">
            <Eye className="w-3 h-3" />
            §7216 Compliant
          </span>
        </div>
      </motion.div>
    </div>
  );
}
