import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { AuditLogEntry, AuditLogResponse } from '../types';
import {
  Shield,
  ChevronLeft,
  ChevronRight,
  LogIn,
  Upload,
  Download,
  MessageCircle,
  Sparkles,
  Eye,
  UserPlus,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import { format } from 'date-fns';

const ACTION_CONFIG: Record<string, { label: string; icon: any; color: string }> = {
  login: { label: 'Login', icon: LogIn, color: 'text-green-600 bg-green-50' },
  login_failed: { label: 'Failed Login', icon: AlertTriangle, color: 'text-red-600 bg-red-50' },
  register: { label: 'Register', icon: UserPlus, color: 'text-blue-600 bg-blue-50' },
  upload: { label: 'Upload', icon: Upload, color: 'text-purple-600 bg-purple-50' },
  download: { label: 'Download', icon: Download, color: 'text-indigo-600 bg-indigo-50' },
  summarize: { label: 'Summarize', icon: Sparkles, color: 'text-amber-600 bg-amber-50' },
  chat: { label: 'Chat', icon: MessageCircle, color: 'text-cyan-600 bg-cyan-50' },
  view_documents: { label: 'View Docs', icon: Eye, color: 'text-gray-500 bg-gray-50' },
};

const ACTION_FILTERS = ['all', 'login', 'login_failed', 'register', 'upload', 'download', 'summarize', 'chat'];

interface AuditLogProps {
  onBack: () => void;
}

export default function AuditLog({ onBack }: AuditLogProps) {
  const [data, setData] = useState<AuditLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('all');
  const perPage = 30;

  const fetchLog = async () => {
    setLoading(true);
    try {
      const result = await api.getAuditLog(
        page,
        perPage,
        actionFilter === 'all' ? undefined : actionFilter
      );
      setData(result);
    } catch (err: any) {
      console.error('Failed to load audit log:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLog();
  }, [page, actionFilter]);

  const totalPages = data ? Math.ceil(data.total / perPage) : 0;

  const ActionBadge = ({ action }: { action: string }) => {
    const config = ACTION_CONFIG[action] || { label: action, icon: Shield, color: 'text-gray-500 bg-gray-50' };
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${config.color}`}>
        <Icon className="w-3 h-3" />
        {config.label}
      </span>
    );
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
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-semibold flex items-center gap-2">
              <Shield className="w-6 h-6 text-[#0066CC]" />
              Audit Trail
            </h2>
            <p className="text-sm text-gray-500">
              Complete activity log for compliance tracking — {data?.total || 0} events
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <Filter className="w-4 h-4 text-gray-400" />
        {ACTION_FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => { setActionFilter(f); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              actionFilter === f
                ? 'bg-[#0066CC] text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {f === 'all' ? 'All Events' : (ACTION_CONFIG[f]?.label || f)}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-200">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Time</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Action</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">User</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Resource</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">IP Address</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="px-4 py-4">
                      <div className="h-4 bg-gray-100 rounded w-full"></div>
                    </td>
                  </tr>
                ))
              ) : data?.entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-500 italic">
                    No audit events found.
                  </td>
                </tr>
              ) : (
                data?.entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap font-mono">
                      {format(new Date(entry.timestamp), 'MMM d, HH:mm:ss')}
                    </td>
                    <td className="px-4 py-3">
                      <ActionBadge action={entry.action} />
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {entry.user_email || <span className="text-gray-400 italic">anonymous</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {entry.resource_type ? (
                        <span className="font-mono text-xs">
                          {entry.resource_type}
                          {entry.resource_id ? ` #${entry.resource_id}` : ''}
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400 font-mono">
                      {entry.ip_address || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 max-w-[200px] truncate">
                      {entry.details ? (
                        <span title={JSON.stringify(entry.details, null, 2)}>
                          {Object.entries(entry.details).map(([k, v]) => `${k}: ${v}`).join(', ')}
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
            <span className="text-xs text-gray-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="p-1.5 hover:bg-gray-100 rounded disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage(Math.min(totalPages, page + 1))}
                disabled={page >= totalPages}
                className="p-1.5 hover:bg-gray-100 rounded disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
