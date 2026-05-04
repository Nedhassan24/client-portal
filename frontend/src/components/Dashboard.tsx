import { useState, useEffect, Fragment } from 'react';
import { api } from '../lib/api';
import { User, Document, AppFeatures, isStaffOrAdmin, isAdmin } from '../types';
import { 
  FileText, 
  Upload, 
  Download, 
  Search, 
  LogOut,
  Clock,
  CheckCircle2,
  Filter,
  MessageCircle,
  Sparkles,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  X,
  Shield,
  Tag,
  Settings,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import ChatPanel from './ChatPanel';
import UploadModal from './UploadModal';
import AuditLog from './AuditLog';
import AdminPanel from './AdminPanel';

interface DashboardProps {
  user: User;
  onLogout: () => void;
  features: AppFeatures;
  onRefreshFeatures?: () => void;
}

const statusConfig: Record<string, { label: string; color: string; icon: any }> = {
  uploaded: { label: 'Uploaded', color: 'bg-gray-100 text-gray-600', icon: null },
  indexed: { label: 'Ready', color: 'bg-green-50 text-green-700', icon: CheckCircle2 },
  processing: { label: 'Processing', color: 'bg-blue-50 text-blue-700', icon: Loader2 },
  summarized: { label: 'Summarized', color: 'bg-purple-50 text-purple-700', icon: Sparkles },
  error: { label: 'Error', color: 'bg-red-50 text-red-700', icon: AlertCircle },
};

type ViewMode = 'documents' | 'audit' | 'admin';

export default function Dashboard({ user, onLogout, features, onRefreshFeatures }: DashboardProps) {
  const [docs, setDocs] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [chatDoc, setChatDoc] = useState<Document | null>(null);
  const [summarizingId, setSummarizingId] = useState<number | null>(null);
  const [expandedSummary, setExpandedSummary] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('documents');

  const privileged = isStaffOrAdmin(user);
  const adminUser = isAdmin(user);
  const aiAvailable = features.ai_summarization && features.rag_chat;

  const fetchDocs = async () => {
    try {
      const data = await api.getDocuments();
      setDocs(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const handleUploadSuccess = () => {
    fetchDocs();
  };

  const handleSummarize = async (doc: Document) => {
    setSummarizingId(doc.id);
    try {
      await api.summarizeDocument(doc.id);
      await fetchDocs();
    } catch (err: any) {
      console.error('Summarization failed:', err);
    } finally {
      setSummarizingId(null);
    }
  };

  // Get unique categories from documents for filter
  const availableCategories = [...new Set(docs.map(d => d.category).filter(Boolean))] as string[];

  const filteredDocs = docs.filter(doc => {
    const matchesSearch = 
      doc.original_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.client_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.tax_year?.includes(searchTerm);
    
    const matchesCategory = categoryFilter === 'all' || doc.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  const StatusBadge = ({ status }: { status: string }) => {
    const config = statusConfig[status] || statusConfig.uploaded;
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${config.color}`}>
        {Icon && <Icon className={`w-3 h-3 ${status === 'processing' ? 'animate-spin' : ''}`} />}
        {config.label}
      </span>
    );
  };

  // Shared nav bar
  const NavBar = () => (
    <nav className="sticky top-0 z-40 bg-white/70 backdrop-blur-md border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-[#0066CC] rounded-lg flex items-center justify-center">
            <FileText className="text-white w-5 h-5" />
          </div>
          <h1 className="font-semibold text-lg tracking-tight">Portal</h1>
        </div>
        
        <div className="flex items-center gap-4">
          {/* Admin Panel button — admin only */}
          {adminUser && (
            <button
              onClick={() => setViewMode(viewMode === 'admin' ? 'documents' : 'admin')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                viewMode === 'admin' 
                  ? 'text-[#0066CC] bg-blue-50' 
                  : 'text-gray-600 hover:text-[#0066CC] hover:bg-blue-50'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span className="hidden md:inline">Admin</span>
            </button>
          )}
          {/* Audit Trail button — staff/admin only */}
          {privileged && (
            <button
              onClick={() => setViewMode(viewMode === 'audit' ? 'documents' : 'audit')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                viewMode === 'audit' 
                  ? 'text-[#0066CC] bg-blue-50' 
                  : 'text-gray-600 hover:text-[#0066CC] hover:bg-blue-50'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span className="hidden md:inline">Audit Trail</span>
            </button>
          )}
          <div className="hidden md:flex flex-col items-end mr-2">
            <span className="text-sm font-medium">{user.name}</span>
            <span className="text-xs text-gray-500 capitalize">{user.role}</span>
          </div>
          <button 
            onClick={onLogout}
            className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </nav>
  );

  // Show audit log view
  if (viewMode === 'audit') {
    return (
      <div className="min-h-screen bg-[#FBFBFA]">
        <NavBar />
        <main className="max-w-7xl mx-auto px-4 py-8">
          <AuditLog onBack={() => setViewMode('documents')} />
        </main>
      </div>
    );
  }

  // Show admin panel
  if (viewMode === 'admin') {
    return (
      <div className="min-h-screen bg-[#FBFBFA]">
        <NavBar />
        <main className="max-w-7xl mx-auto px-4 py-8">
          <AdminPanel currentUser={user} onBack={() => setViewMode('documents')} onFeaturesUpdated={onRefreshFeatures} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBFBFA]">
      {/* Header */}
      <NavBar />

      <main className="max-w-7xl mx-auto px-4 py-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold mb-1">
              {privileged ? 'Client Documents' : 'My Documents'}
            </h2>
            <p className="text-gray-500">
              Manage and track secure document submissions
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input 
                type="text" 
                placeholder="Search documents..."
                className="pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm w-64 focus:outline-none focus:ring-2 focus:ring-[#0066CC]/10"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            
            <button
              onClick={() => setShowUploadModal(true)}
              className="btn-primary flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>Upload</span>
            </button>
          </div>
        </header>

        {/* Stats Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 font-medium text-sm">Total Files</span>
              <FileText className="w-4 h-4 text-gray-400" />
            </div>
            <div className="text-2xl font-semibold">{docs.length}</div>
          </div>
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 font-medium text-sm">Last Upload</span>
              <Clock className="w-4 h-4 text-gray-400" />
            </div>
            <div className="text-2xl font-semibold">
              {docs.length > 0
                ? format(new Date([...docs].sort((a, b) => new Date(b.upload_date).getTime() - new Date(a.upload_date).getTime())[0].upload_date), 'MMM d')
                : '--'}
            </div>
          </div>
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-500 font-medium text-sm">Storage Used</span>
              <Filter className="w-4 h-4 text-gray-400" />
            </div>
            <div className="text-2xl font-semibold">
              {(docs.reduce((acc, doc) => acc + doc.size, 0) / (1024 * 1024)).toFixed(1)} MB
            </div>
          </div>
        </div>

        {/* AI Unavailable Warning */}
        {!aiAvailable && (
          <div className="flex items-center gap-3 mb-6 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              <strong>AI features unavailable</strong> — No AI provider API key configured. 
              Upload, download, and document management still work.
              {adminUser ? (
                <button
                  onClick={() => setViewMode('admin')}
                  className="ml-1 text-[#0066CC] hover:underline font-medium"
                >
                  Configure in Admin Panel → AI Configuration
                </button>
              ) : (
                <span> Contact an administrator to enable summarization, chat, and AI features.</span>
              )}
            </span>
          </div>
        )}

        {/* Category Filter Pills */}
        {availableCategories.length > 0 && (
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <Tag className="w-4 h-4 text-gray-400" />
            <button
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                categoryFilter === 'all' ? 'bg-[#0066CC] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              All
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  categoryFilter === cat ? 'bg-[#0066CC] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Main Table */}
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-200">
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Document Name</th>
                  {privileged && (
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Client</th>
                  )}
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Category</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Status</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500 border-l border-gray-200/50">Date</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500">Size</th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {loading ? (
                  [...Array(3)].map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={privileged ? 7 : 6} className="px-6 py-8">
                        <div className="h-4 bg-gray-100 rounded w-3/4"></div>
                      </td>
                    </tr>
                  ))
                ) : filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={privileged ? 7 : 6} className="px-6 py-16 text-center">
                      {docs.length === 0 ? (
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-14 h-14 bg-blue-50 rounded-2xl flex items-center justify-center">
                            <Upload className="w-7 h-7 text-[#0066CC]" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-700 mb-1">
                              {privileged ? 'No client documents yet' : 'No documents uploaded yet'}
                            </p>
                            <p className="text-sm text-gray-400 max-w-sm mx-auto">
                              {privileged
                                ? 'Documents submitted by clients will appear here. You can also upload documents on behalf of a client.'
                                : 'Upload your tax returns, financial statements, and other documents to get started with your CPA engagement.'}
                            </p>
                          </div>
                          <button
                            onClick={() => setShowUploadModal(true)}
                            className="btn-primary flex items-center gap-2 mt-2"
                          >
                            <Upload className="w-4 h-4" />
                            Upload First Document
                          </button>
                        </div>
                      ) : (
                        <span className="text-gray-500 italic">No documents found matching your search.</span>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((doc) => (
                    <Fragment key={doc.id}>
                      <tr className="hover:bg-gray-50/50 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <FileText className="w-5 h-5 text-blue-500" />
                            <div>
                              <div className="font-medium text-sm">{doc.original_name}</div>
                              <div className="text-xs text-gray-400">
                                {doc.tax_year && <span className="font-mono">TY {doc.tax_year}</span>}
                                {doc.tax_year && doc.notes && <span className="mx-1">·</span>}
                                {doc.notes && <span className="italic truncate max-w-[150px] inline-block align-bottom">{doc.notes}</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        {privileged && (
                          <td className="px-6 py-4">
                            <div className="text-sm font-medium">{doc.client_name}</div>
                            <div className="text-xs text-gray-500">{doc.client_email}</div>
                          </td>
                        )}
                        <td className="px-6 py-4">
                          {doc.category ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                              {doc.category}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-300">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <StatusBadge status={doc.status} />
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600 border-l border-gray-200/20">
                          {format(new Date(doc.upload_date), 'MMM d, yyyy h:mm a')}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          {(doc.size / 1024).toFixed(0)} KB
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* Chat button — disabled when AI unavailable */}
                            <button
                              onClick={() => setChatDoc(doc)}
                              disabled={!aiAvailable}
                              className={`p-2 border border-transparent rounded-lg transition-all inline-flex items-center gap-1 text-sm font-medium ${
                                aiAvailable
                                  ? 'hover:bg-blue-50 hover:text-[#0066CC] text-gray-500'
                                  : 'text-gray-300 cursor-not-allowed'
                              }`}
                              title={aiAvailable ? 'Chat with this document' : 'AI unavailable — set OPENAI_API_KEY'}
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span className="hidden lg:inline">Chat</span>
                            </button>

                            {/* Summarize button — staff/admin only for generation; all roles can view existing summaries */}
                            {(privileged || doc.summary) && (
                              <button
                                onClick={() => doc.summary ? setExpandedSummary(expandedSummary === doc.id ? null : doc.id) : handleSummarize(doc)}
                                disabled={summarizingId === doc.id || (!privileged && !doc.summary) || (!doc.summary && !aiAvailable)}
                                className={`p-2 border border-transparent rounded-lg transition-all inline-flex items-center gap-1 text-sm font-medium disabled:opacity-50 ${
                                  !doc.summary && !aiAvailable
                                    ? 'text-gray-300 cursor-not-allowed'
                                    : 'hover:bg-purple-50 hover:text-purple-600 text-gray-500'
                                }`}
                                title={doc.summary ? 'View summary' : (aiAvailable ? 'Generate summary' : 'AI unavailable — set OPENAI_API_KEY')}
                              >
                                {summarizingId === doc.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Sparkles className="w-4 h-4" />
                                )}
                                <span className="hidden lg:inline">
                                  {doc.summary ? 'Summary' : 'Summarize'}
                                </span>
                                {doc.summary && (
                                  expandedSummary === doc.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            )}

                            {/* Download button */}
                            <button 
                              onClick={() => api.downloadDocument(doc.filename, doc.original_name)}
                              className="p-2 hover:bg-white hover:shadow-sm hover:border-gray-200 border border-transparent rounded-lg text-gray-600 transition-all inline-flex items-center gap-1 text-sm font-medium"
                            >
                              <Download className="w-4 h-4" />
                              <span className="hidden lg:inline">Download</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Summary Row */}
                      {expandedSummary === doc.id && doc.summary && (
                        <tr>
                          <td colSpan={privileged ? 7 : 6} className="px-6 py-0">
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="py-4"
                            >
                              <div className="bg-purple-50/50 border border-purple-100 rounded-xl p-5">
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-purple-500" />
                                    <span className="text-sm font-semibold text-purple-700">
                                      AI Summary — {doc.summary.document_type}
                                    </span>
                                  </div>
                                  <button onClick={() => setExpandedSummary(null)} className="p-1 hover:bg-purple-100 rounded">
                                    <X className="w-3.5 h-3.5 text-purple-400" />
                                  </button>
                                </div>
                                
                                <p className="text-sm text-gray-700 mb-4 leading-relaxed">{doc.summary.summary}</p>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {doc.summary.key_information && doc.summary.key_information.length > 0 && (
                                    <div>
                                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Key Information</h4>
                                      <div className="space-y-1">
                                        {doc.summary.key_information.map((item, i) => (
                                          <div key={i} className="flex text-sm">
                                            <span className="text-gray-500 min-w-[120px]">{item.label}:</span>
                                            <span className="font-medium text-gray-700">{item.value}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  <div className="space-y-3">
                                    {doc.summary.financial_figures && doc.summary.financial_figures.length > 0 && (
                                      <div>
                                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Financial Figures</h4>
                                        <div className="flex flex-wrap gap-1.5">
                                          {doc.summary.financial_figures.map((fig, i) => (
                                            <span key={i} className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full border border-green-100">{fig}</span>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                    
                                    {doc.summary.important_dates && doc.summary.important_dates.length > 0 && (
                                      <div>
                                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Important Dates</h4>
                                        <div className="flex flex-wrap gap-1.5">
                                          {doc.summary.important_dates.map((d, i) => (
                                            <span key={i} className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-100">{d}</span>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {doc.summary.entities_mentioned && doc.summary.entities_mentioned.length > 0 && (
                                      <div>
                                        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Entities</h4>
                                        <div className="flex flex-wrap gap-1.5">
                                          {doc.summary.entities_mentioned.map((e, i) => (
                                            <span key={i} className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">{e}</span>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {doc.summary.action_items && doc.summary.action_items.length > 0 && (
                                  <div className="mt-4 pt-3 border-t border-purple-100">
                                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Action Items</h4>
                                    <ul className="space-y-1">
                                      {doc.summary.action_items.map((item, i) => (
                                        <li key={i} className="text-sm text-gray-700 flex items-start gap-2">
                                          <span className="text-purple-400 mt-0.5">•</span>
                                          {item}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {doc.summary.confidence_notes && (
                                  <div className="mt-3 text-xs text-gray-400 italic">
                                    Note: {doc.summary.confidence_notes}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Upload Modal */}
      <AnimatePresence>
        {showUploadModal && (
          <UploadModal
            onClose={() => setShowUploadModal(false)}
            onSuccess={handleUploadSuccess}
          />
        )}
      </AnimatePresence>

      {/* Chat Panel */}
      <AnimatePresence>
        {chatDoc && (
          <ChatPanel
            key={chatDoc.id}
            document={chatDoc}
            onClose={() => setChatDoc(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
