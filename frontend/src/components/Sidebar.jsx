import { useState, useEffect, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  FileText, FileUp, Trash2, Upload, X, CheckCircle2,
  AlertCircle, Loader2, File, Brain, ChevronLeft, ChevronRight,
  MessageSquare, Plus, Clock, Hash
} from 'lucide-react';
import { documentsAPI, queryAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({
  conversationId, setConversationId, onNewChat, refreshTrigger
}) {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState('chat');       // 'chat' | 'docs'
  const [collapsed, setCollapsed] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [stats, setStats] = useState({});
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showUpload, setShowUpload] = useState(false);

  // Load data
  const loadDocuments = useCallback(async () => {
    try {
      const { data } = await documentsAPI.list();
      setDocuments(data.data.documents);
      setStats(data.data.stats);
    } catch { /* ignore */ }
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const { data } = await queryAPI.listConversations();
      setConversations(data.data.conversations);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadDocuments(); loadConversations(); }, [loadDocuments, loadConversations, refreshTrigger]);

  // Polling for processing documents
  useEffect(() => {
    const hasProcessing = documents.some((d) => d.status === 'processing');
    if (!hasProcessing) return;
    const interval = setInterval(loadDocuments, 3000);
    return () => clearInterval(interval);
  }, [documents, loadDocuments]);

  const onDrop = useCallback(async (acceptedFiles) => {
    if (acceptedFiles.length === 0) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      await documentsAPI.upload(acceptedFiles, (e) => {
        setUploadProgress(Math.round((e.loaded * 100) / e.total));
      });
      setShowUpload(false);
      await loadDocuments();
    } catch (err) {
      console.error('Upload failed:', err);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }, [loadDocuments]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'text/plain': ['.txt'],
      'text/markdown': ['.md'],
      'text/csv': ['.csv'],
    },
    maxSize: 20 * 1024 * 1024,
    maxFiles: 5,
    disabled: uploading,
  });

  const handleDeleteDoc = async (id) => {
    if (!confirm('Delete this document and its embeddings?')) return;
    try {
      await documentsAPI.delete(id);
      await loadDocuments();
    } catch { /* ignore */ }
  };

  const handleDeleteConv = async (id, e) => {
    e.stopPropagation();
    try {
      await queryAPI.deleteConversation(id);
      if (id === conversationId) onNewChat();
      await loadConversations();
    } catch { /* ignore */ }
  };

  const statusIcon = (status) => {
    switch (status) {
      case 'ready': return <CheckCircle2 size={14} className="status-ready" />;
      case 'processing': return <Loader2 size={14} className="status-processing spin" />;
      case 'error': return <AlertCircle size={14} className="status-error" />;
      default: return <Clock size={14} />;
    }
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  if (collapsed) {
    return (
      <div className="sidebar collapsed">
        <button className="sidebar-toggle" onClick={() => setCollapsed(false)}>
          <ChevronRight size={18} />
        </button>
        <div className="sidebar-icons-col">
          <button className="icon-btn" onClick={() => { setCollapsed(false); onNewChat(); }} title="New Chat">
            <Plus size={20} />
          </button>
          <button className="icon-btn" onClick={() => { setCollapsed(false); setTab('chat'); }} title="Conversations">
            <MessageSquare size={20} />
          </button>
          <button className="icon-btn" onClick={() => { setCollapsed(false); setTab('docs'); }} title="Documents">
            <FileText size={20} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <Brain size={22} className="brand-icon" />
          <span className="brand-text">Second Brain</span>
        </div>
        <button className="sidebar-toggle" onClick={() => setCollapsed(true)}>
          <ChevronLeft size={18} />
        </button>
      </div>

      {/* New Chat Button */}
      <button className="new-chat-btn" onClick={onNewChat}>
        <Plus size={18} />
        New Chat
      </button>

      {/* Tab Switcher */}
      <div className="sidebar-tabs">
        <button className={`stab ${tab === 'chat' ? 'active' : ''}`} onClick={() => setTab('chat')}>
          <MessageSquare size={14} /> Chats
        </button>
        <button className={`stab ${tab === 'docs' ? 'active' : ''}`} onClick={() => setTab('docs')}>
          <FileText size={14} /> Docs
          {stats.totalDocuments > 0 && <span className="tab-badge">{stats.totalDocuments}</span>}
        </button>
      </div>

      {/* Tab Content */}
      <div className="sidebar-content">
        {tab === 'chat' && (
          <div className="conversations-list">
            {conversations.length === 0 && (
              <p className="empty-text">No conversations yet. Start a chat!</p>
            )}
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={`conversation-item ${conv.id === conversationId ? 'active' : ''}`}
                onClick={() => setConversationId(conv.id)}
              >
                <MessageSquare size={14} />
                <div className="conv-info">
                  <span className="conv-title">{conv.title}</span>
                  <span className="conv-meta">{conv.messageCount} messages</span>
                </div>
                <button className="conv-delete" onClick={(e) => handleDeleteConv(conv.id, e)}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'docs' && (
          <div className="documents-section">
            {/* Stats */}
            {stats.totalDocuments > 0 && (
              <div className="doc-stats">
                <div className="stat-item">
                  <File size={13} />
                  <span>{stats.totalDocuments} docs</span>
                </div>
                <div className="stat-item">
                  <Hash size={13} />
                  <span>{stats.totalChunks} chunks</span>
                </div>
              </div>
            )}

            {/* Upload Area */}
            <button className="upload-trigger" onClick={() => setShowUpload(!showUpload)}>
              <Upload size={16} />
              Upload Documents
            </button>

            {showUpload && (
              <div className="upload-area" {...getRootProps()}>
                <input {...getInputProps()} />
                {uploading ? (
                  <div className="upload-progress">
                    <Loader2 size={24} className="spin" />
                    <p>Uploading... {uploadProgress}%</p>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                ) : isDragActive ? (
                  <div className="upload-active">
                    <FileUp size={28} />
                    <p>Drop files here</p>
                  </div>
                ) : (
                  <div className="upload-idle">
                    <FileUp size={24} />
                    <p>Drag & drop or click to upload</p>
                    <span className="upload-hint">PDF, TXT, MD, CSV (max 20MB)</span>
                  </div>
                )}
              </div>
            )}

            {/* Document List */}
            <div className="documents-list">
              {documents.length === 0 && (
                <p className="empty-text">No documents uploaded yet.</p>
              )}
              {documents.map((doc) => (
                <div key={doc._id} className="doc-item">
                  <div className="doc-icon">
                    {statusIcon(doc.status)}
                  </div>
                  <div className="doc-info">
                    <span className="doc-name" title={doc.originalName}>{doc.originalName}</span>
                    <span className="doc-meta">
                      {formatSize(doc.fileSize)} · {doc.chunkCount} chunks
                      {doc.status === 'processing' && ' · Processing...'}
                      {doc.status === 'error' && ` · Error: ${doc.errorMessage}`}
                    </span>
                  </div>
                  <button className="doc-delete" onClick={() => handleDeleteDoc(doc._id)} title="Delete document">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* User Footer */}
      <div className="sidebar-footer">
        <div className="user-info">
          <div className="user-avatar">
            {user?.avatar ? (
              <img src={user.avatar} alt={user.name} />
            ) : (
              <span>{(user?.name || 'U')[0].toUpperCase()}</span>
            )}
          </div>
          <span className="user-name">{user?.name}</span>
        </div>
        <button className="logout-btn" onClick={logout} title="Logout">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
