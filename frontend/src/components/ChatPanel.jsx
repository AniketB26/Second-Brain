import { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Send, Loader2, Brain, Sparkles, FileText, ChevronDown } from 'lucide-react';
import { queryAPI } from '../services/api';

export default function ChatPanel({ conversationId, setConversationId, onConversationUpdate }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [currentSources, setCurrentSources] = useState([]);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const chatContainerRef = useRef(null);

  // Load conversation when ID changes
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    const load = async () => {
      try {
        const { data } = await queryAPI.getConversation(conversationId);
        const conv = data.data.conversation;
        setMessages(conv.messages.map((m) => ({
          role: m.role,
          content: m.content,
          sources: m.sources || [],
          timestamp: m.timestamp,
        })));
      } catch {
        setMessages([]);
      }
    };
    load();
  }, [conversationId]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  const handleSubmit = useCallback(async (e) => {
    e?.preventDefault();
    const query = input.trim();
    if (!query || isLoading) return;

    setInput('');
    setIsLoading(true);
    setStreamingText('');
    setCurrentSources([]);

    // Add user message
    const userMsg = { role: 'user', content: query, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);

    let fullResponse = '';
    let sources = [];
    let convId = conversationId;

    await queryAPI.askStream(
      { query, conversationId: convId },
      // onChunk
      (chunk) => {
        fullResponse += chunk;
        setStreamingText(fullResponse);
      },
      // onSources
      (s, id) => {
        sources = s;
        setCurrentSources(s);
        if (id) convId = id;
      },
      // onDone
      (id, title) => {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: fullResponse, sources, timestamp: new Date() },
        ]);
        setStreamingText('');
        setIsLoading(false);
        if (id && id !== conversationId) {
          setConversationId(id);
        }
        onConversationUpdate?.();
      },
      // onError
      (errMsg) => {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: errMsg || 'An error occurred. Please try again.',
            sources: [],
            timestamp: new Date(),
            isError: true,
          },
        ]);
        setStreamingText('');
        setIsLoading(false);
      }
    );
  }, [input, isLoading, conversationId, setConversationId, onConversationUpdate]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="chat-panel">
      {/* Messages area */}
      <div className="chat-messages" ref={chatContainerRef}>
        {messages.length === 0 && !isLoading && (
          <div className="chat-empty">
            <div className="chat-empty-icon">
              <Brain size={56} />
            </div>
            <h2>Second Brain</h2>
            <p>Ask anything about your uploaded documents. I'll find the answer from your personal knowledge base.</p>
            <div className="chat-suggestions">
              {['Summarize my recent notes', 'What are the key takeaways?', 'Find information about...'].map((s) => (
                <button key={s} className="suggestion-chip" onClick={() => { setInput(s); inputRef.current?.focus(); }}>
                  <Sparkles size={14} />
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} />
        ))}

        {/* Streaming indicator */}
        {isLoading && streamingText && (
          <div className="message-row assistant">
            <div className="message-avatar assistant-avatar">
              <Brain size={18} />
            </div>
            <div className="message-bubble assistant-bubble">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamingText}</ReactMarkdown>
              <span className="streaming-cursor" />
            </div>
          </div>
        )}

        {isLoading && !streamingText && (
          <div className="message-row assistant">
            <div className="message-avatar assistant-avatar">
              <Brain size={18} />
            </div>
            <div className="message-bubble assistant-bubble thinking">
              <div className="thinking-dots">
                <span /><span /><span />
              </div>
              <span className="thinking-text">Searching your knowledge base...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="chat-input-area">
        <form onSubmit={handleSubmit} className="chat-input-form">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your documents..."
            rows={1}
            className="chat-input"
            disabled={isLoading}
          />
          <button type="submit" className="chat-send-btn" disabled={isLoading || !input.trim()}>
            {isLoading ? <Loader2 size={20} className="spin" /> : <Send size={20} />}
          </button>
        </form>
        <p className="chat-disclaimer">Answers are generated from your uploaded documents only.</p>
      </div>
    </div>
  );
}

function MessageBubble({ message }) {
  const [showSources, setShowSources] = useState(false);
  const isUser = message.role === 'user';

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className={`message-avatar ${isUser ? 'user-avatar' : 'assistant-avatar'}`}>
        {isUser ? (
          <span>{(message.userName || 'U')[0].toUpperCase()}</span>
        ) : (
          <Brain size={18} />
        )}
      </div>
      <div className={`message-bubble ${isUser ? 'user-bubble' : 'assistant-bubble'} ${message.isError ? 'error-bubble' : ''}`}>
        {isUser ? (
          <p>{message.content}</p>
        ) : (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        )}

        {/* Sources */}
        {!isUser && message.sources?.length > 0 && (
          <div className="message-sources">
            <button className="sources-toggle" onClick={() => setShowSources(!showSources)}>
              <FileText size={14} />
              {message.sources.length} source{message.sources.length !== 1 ? 's' : ''} used
              <ChevronDown size={14} className={`chevron ${showSources ? 'open' : ''}`} />
            </button>
            {showSources && (
              <div className="sources-list">
                {message.sources.map((src, i) => (
                  <div key={i} className="source-item">
                    <div className="source-header">
                      <FileText size={12} />
                      <span className="source-name">{src.documentName}</span>
                      <span className="source-score">{(src.relevanceScore * 100).toFixed(0)}% match</span>
                    </div>
                    <p className="source-preview">{src.textPreview}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
