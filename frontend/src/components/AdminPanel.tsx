import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { AdminUser, User, AISettings } from '../types';
import { 
  ArrowLeft, 
  Users, 
  Shield, 
  ShieldCheck, 
  UserCircle,
  ToggleLeft,
  ToggleRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Key,
  Save,
  Cpu,
  Eye,
  EyeOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AdminPanelProps {
  currentUser: User;
  onBack: () => void;
  onFeaturesUpdated?: () => void;
}

const ROLE_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  admin: { label: 'Admin', color: 'bg-red-50 text-red-700 border-red-200', icon: ShieldCheck },
  staff: { label: 'Staff', color: 'bg-blue-50 text-blue-700 border-blue-200', icon: Shield },
  client: { label: 'Client', color: 'bg-gray-50 text-gray-700 border-gray-200', icon: UserCircle },
};

const OPENAI_MODELS = [
  { value: 'gpt-5.2', label: 'GPT-5.2' },
  { value: 'gpt-5.1', label: 'GPT-5.1' },
  { value: 'gpt-5-2025-08-07', label: 'GPT-5' },
  { value: 'gpt-5-mini-2025-08-07', label: 'GPT-5 Mini' },
  { value: 'gpt-4.1', label: 'GPT-4.1' },
  { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
  { value: 'gpt-4.1-nano', label: 'GPT-4.1 Nano' },
  { value: 'gpt-4o', label: 'GPT-4o' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
];

const ANTHROPIC_MODELS = [
  { value: 'claude-opus-4-7', label: 'Claude Opus 4.7' },
  { value: 'claude-opus-4-6', label: 'Claude Opus 4.6' },
  { value: 'claude-opus-4-5-20251101', label: 'Claude Opus 4.5' },
  { value: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet 4.5' },
  { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
  { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
  { value: 'claude-opus-4-20250514', label: 'Claude Opus 4' },
  { value: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet' },
  { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet (legacy)' },
  { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku (legacy)' },
];

type AdminTab = 'users' | 'ai';

export default function AdminPanel({ currentUser, onBack, onFeaturesUpdated }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');

  // ── User Management State ──
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  // ── AI Settings State ──
  const [aiSettings, setAiSettings] = useState<AISettings | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSuccess, setAiSuccess] = useState('');
  const [aiSaving, setAiSaving] = useState(false);

  // Form fields for AI settings
  const [selectedProvider, setSelectedProvider] = useState<'openai' | 'anthropic'>('openai');
  const [openaiKey, setOpenaiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState('gpt-4.1');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [anthropicModel, setAnthropicModel] = useState('claude-sonnet-4-20250514');
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [showAnthropicKey, setShowAnthropicKey] = useState(false);

  // ── Fetch Users ──
  const fetchUsers = async () => {
    try {
      setError('');
      const data = await api.getUsers();
      setUsers(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Fetch AI Settings ──
  const fetchAISettings = async () => {
    setAiLoading(true);
    try {
      setAiError('');
      const data: AISettings = await api.getAISettings();
      setAiSettings(data);
      setSelectedProvider(data.ai_provider);
      setOpenaiModel(data.openai_model);
      setAnthropicModel(data.anthropic_model);
      // Don't pre-fill keys — show masked version in placeholder
      setOpenaiKey('');
      setAnthropicKey('');
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    if (activeTab === 'ai' && !aiSettings) {
      fetchAISettings();
    }
  }, [activeTab]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const showAiSuccessMsg = (msg: string) => {
    setAiSuccess(msg);
    setTimeout(() => setAiSuccess(''), 4000);
  };

  const handleRoleChange = async (userId: number, newRole: string) => {
    setActionLoading(userId);
    try {
      const result = await api.changeUserRole(userId, newRole);
      showSuccess(result.message);
      await fetchUsers();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleStatus = async (userId: number, currentlyActive: boolean) => {
    setActionLoading(userId);
    try {
      const result = await api.changeUserStatus(userId, !currentlyActive);
      showSuccess(result.message);
      await fetchUsers();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleSaveAISettings = async () => {
    setAiSaving(true);
    setAiError('');
    try {
      const payload: any = {
        ai_provider: selectedProvider,
        openai_model: openaiModel,
        anthropic_model: anthropicModel,
      };
      // Only send keys if user entered a new one (not empty = unchanged)
      if (openaiKey) payload.openai_api_key = openaiKey;
      if (anthropicKey) payload.anthropic_api_key = anthropicKey;

      const result = await api.updateAISettings(payload);
      showAiSuccessMsg(result.message);
      
      // Refresh settings to get updated masked keys
      await fetchAISettings();
      
      // Notify parent to refresh feature flags
      onFeaturesUpdated?.();
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setAiSaving(false);
    }
  };

  const RoleBadge = ({ role }: { role: string }) => {
    const config = ROLE_CONFIG[role] || ROLE_CONFIG.client;
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${config.color}`}>
        <Icon className="w-3 h-3" />
        {config.label}
      </span>
    );
  };

  const stats = {
    total: users.length,
    admins: users.filter(u => u.role === 'admin').length,
    staff: users.filter(u => u.role === 'staff').length,
    clients: users.filter(u => u.role === 'client').length,
    active: users.filter(u => u.is_active).length,
    inactive: users.filter(u => !u.is_active).length,
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-semibold flex items-center gap-2">
              <Users className="w-6 h-6 text-[#0066CC]" />
              Admin Panel
            </h2>
            <p className="text-sm text-gray-500">Manage users and configure AI providers</p>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-xl p-1 w-fit">
        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            activeTab === 'users'
              ? 'bg-white text-[#0066CC] shadow-sm'
              : 'text-gray-600 hover:text-gray-800'
          }`}
        >
          <Users className="w-4 h-4" />
          Users
        </button>
        <button
          onClick={() => setActiveTab('ai')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            activeTab === 'ai'
              ? 'bg-white text-[#0066CC] shadow-sm'
              : 'text-gray-600 hover:text-gray-800'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          AI Configuration
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          USERS TAB
          ══════════════════════════════════════════════════════════════ */}
      {activeTab === 'users' && (
        <>
          {/* Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="glass-card p-4">
              <div className="text-xs text-gray-500 font-medium mb-1">Total Users</div>
              <div className="text-xl font-semibold">{stats.total}</div>
            </div>
            <div className="glass-card p-4">
              <div className="text-xs text-gray-500 font-medium mb-1">Clients</div>
              <div className="text-xl font-semibold text-gray-700">{stats.clients}</div>
            </div>
            <div className="glass-card p-4">
              <div className="text-xs text-gray-500 font-medium mb-1">Staff</div>
              <div className="text-xl font-semibold text-blue-700">{stats.staff}</div>
            </div>
            <div className="glass-card p-4">
              <div className="text-xs text-gray-500 font-medium mb-1">Admins</div>
              <div className="text-xl font-semibold text-red-700">{stats.admins}</div>
            </div>
          </div>

          {/* Messages */}
          <AnimatePresence>
            {successMsg && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 flex items-center gap-2 text-sm text-green-700 bg-green-50 p-3 rounded-lg border border-green-200"
              >
                <CheckCircle2 className="w-4 h-4" />
                {successMsg}
              </motion.div>
            )}
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 flex items-center gap-2 text-sm text-red-700 bg-red-50 p-3 rounded-lg border border-red-200"
              >
                <AlertCircle className="w-4 h-4" />
                {error}
                <button onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-600">×</button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Users Table */}
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/50 border-b border-gray-200">
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">User</th>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Role</th>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Status</th>
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {loading ? (
                    [...Array(3)].map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan={4} className="px-6 py-6">
                          <div className="h-4 bg-gray-100 rounded w-3/4"></div>
                        </td>
                      </tr>
                    ))
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-12 text-center text-gray-500 italic">
                        No users found.
                      </td>
                    </tr>
                  ) : (
                    users.map((user) => {
                      const isSelf = user.id === currentUser.id;
                      const isProcessing = actionLoading === user.id;

                      return (
                        <tr key={user.id} className={`hover:bg-gray-50/50 transition-colors ${!user.is_active ? 'opacity-60' : ''}`}>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 text-sm font-semibold">
                                {user.name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-medium text-sm flex items-center gap-1.5">
                                  {user.name}
                                  {isSelf && (
                                    <span className="text-[10px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-full font-medium">YOU</span>
                                  )}
                                </div>
                                <div className="text-xs text-gray-500">{user.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {isSelf ? (
                              <RoleBadge role={user.role} />
                            ) : (
                              <select
                                value={user.role}
                                onChange={(e) => handleRoleChange(user.id, e.target.value)}
                                disabled={isProcessing}
                                className="text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20 disabled:opacity-50"
                              >
                                <option value="client">Client</option>
                                <option value="staff">Staff</option>
                                <option value="admin">Admin</option>
                              </select>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center gap-1 text-xs font-medium ${user.is_active ? 'text-green-600' : 'text-gray-400'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${user.is_active ? 'bg-green-500' : 'bg-gray-300'}`}></span>
                              {user.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            {isSelf ? (
                              <span className="text-xs text-gray-400">—</span>
                            ) : (
                              <button
                                onClick={() => handleToggleStatus(user.id, user.is_active)}
                                disabled={isProcessing}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all border disabled:opacity-50 ${
                                  user.is_active
                                    ? 'text-red-600 hover:bg-red-50 border-red-200 hover:border-red-300'
                                    : 'text-green-600 hover:bg-green-50 border-green-200 hover:border-green-300'
                                }`}
                                title={user.is_active ? 'Deactivate account' : 'Activate account'}
                              >
                                {isProcessing ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : user.is_active ? (
                                  <ToggleRight className="w-3.5 h-3.5" />
                                ) : (
                                  <ToggleLeft className="w-3.5 h-3.5" />
                                )}
                                {user.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════
          AI CONFIGURATION TAB
          ══════════════════════════════════════════════════════════════ */}
      {activeTab === 'ai' && (
        <div className="space-y-6">
          {/* Messages */}
          <AnimatePresence>
            {aiSuccess && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 text-sm text-green-700 bg-green-50 p-3 rounded-lg border border-green-200"
              >
                <CheckCircle2 className="w-4 h-4" />
                {aiSuccess}
              </motion.div>
            )}
            {aiError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 text-sm text-red-700 bg-red-50 p-3 rounded-lg border border-red-200"
              >
                <AlertCircle className="w-4 h-4" />
                {aiError}
                <button onClick={() => setAiError('')} className="ml-auto text-red-400 hover:text-red-600">×</button>
              </motion.div>
            )}
          </AnimatePresence>

          {aiLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-[#0066CC]" />
            </div>
          ) : (
            <>
              {/* Provider Selection */}
              <div className="glass-card p-6">
                <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#0066CC]" />
                  Active AI Provider
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setSelectedProvider('openai')}
                    className={`relative p-4 rounded-xl border-2 transition-all text-left ${
                      selectedProvider === 'openai'
                        ? 'border-[#0066CC] bg-blue-50/50'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    {selectedProvider === 'openai' && (
                      <div className="absolute top-2 right-2">
                        <CheckCircle2 className="w-5 h-5 text-[#0066CC]" />
                      </div>
                    )}
                    <div className="font-semibold text-sm mb-1">OpenAI</div>
                    <div className="text-xs text-gray-500">GPT-4.1, GPT-4o, and more</div>
                    {aiSettings?.openai_configured && (
                      <span className="inline-flex items-center gap-1 mt-2 text-[10px] font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" /> Key configured
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => setSelectedProvider('anthropic')}
                    className={`relative p-4 rounded-xl border-2 transition-all text-left ${
                      selectedProvider === 'anthropic'
                        ? 'border-[#0066CC] bg-blue-50/50'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    {selectedProvider === 'anthropic' && (
                      <div className="absolute top-2 right-2">
                        <CheckCircle2 className="w-5 h-5 text-[#0066CC]" />
                      </div>
                    )}
                    <div className="font-semibold text-sm mb-1">Anthropic</div>
                    <div className="text-xs text-gray-500">Claude Sonnet, Opus, Haiku</div>
                    {aiSettings?.anthropic_configured && (
                      <span className="inline-flex items-center gap-1 mt-2 text-[10px] font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" /> Key configured
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* OpenAI Configuration */}
              <div className={`glass-card p-6 transition-opacity ${selectedProvider !== 'openai' ? 'opacity-60' : ''}`}>
                <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                  <Key className="w-4 h-4 text-gray-500" />
                  OpenAI Configuration
                  {aiSettings?.openai_configured ? (
                    <span className="text-[10px] font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full">Configured</span>
                  ) : (
                    <span className="text-[10px] font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">Not configured</span>
                  )}
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">API Key</label>
                    <div className="relative">
                      <input
                        type={showOpenaiKey ? 'text' : 'password'}
                        value={openaiKey}
                        onChange={(e) => setOpenaiKey(e.target.value)}
                        placeholder={aiSettings?.openai_key_masked || 'sk-...'}
                        className="w-full px-3 py-2 pr-10 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOpenaiKey(!showOpenaiKey)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                      >
                        {showOpenaiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">Leave blank to keep current key unchanged</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Model</label>
                    <select
                      value={openaiModel}
                      onChange={(e) => setOpenaiModel(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
                    >
                      {OPENAI_MODELS.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Anthropic Configuration */}
              <div className={`glass-card p-6 transition-opacity ${selectedProvider !== 'anthropic' ? 'opacity-60' : ''}`}>
                <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                  <Key className="w-4 h-4 text-gray-500" />
                  Anthropic Configuration
                  {aiSettings?.anthropic_configured ? (
                    <span className="text-[10px] font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full">Configured</span>
                  ) : (
                    <span className="text-[10px] font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">Not configured</span>
                  )}
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">API Key</label>
                    <div className="relative">
                      <input
                        type={showAnthropicKey ? 'text' : 'password'}
                        value={anthropicKey}
                        onChange={(e) => setAnthropicKey(e.target.value)}
                        placeholder={aiSettings?.anthropic_key_masked || 'sk-ant-...'}
                        className="w-full px-3 py-2 pr-10 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAnthropicKey(!showAnthropicKey)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                      >
                        {showAnthropicKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">Leave blank to keep current key unchanged</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Model</label>
                    <select
                      value={anthropicModel}
                      onChange={(e) => setAnthropicModel(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0066CC]/20"
                    >
                      {ANTHROPIC_MODELS.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Embedding Info */}
              <div className="glass-card p-4">
                <div className="flex items-start gap-3">
                  <Cpu className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                  <div className="text-xs text-gray-600">
                    <span className="font-medium">Document embeddings</span> use a local model (
                    <code className="bg-gray-100 px-1 rounded text-[11px]">{aiSettings?.embedding_model || 'all-MiniLM-L6-v2'}</code>
                    ) — no API key needed. Document search and indexing always work regardless of AI provider configuration.
                  </div>
                </div>
              </div>

              {/* Save Button */}
              <div className="flex justify-end">
                <button
                  onClick={handleSaveAISettings}
                  disabled={aiSaving}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50"
                >
                  {aiSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Save AI Settings
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
