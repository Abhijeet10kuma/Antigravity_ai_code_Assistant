import React, { useState, useRef, useEffect } from 'react';
import { Send, Menu, MessageSquare, Plus, Settings, Shield, User as UserIcon, Paperclip, Mic, TerminalSquare, Zap, Bug, Lightbulb, ArrowRightLeft, Download, Trash2, Square } from 'lucide-react';
import { MessageBubble } from './MessageBubble';
import { type Message, streamMessageFromOllama, DEFAULT_MODEL } from '../services/ollama';

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
}

export const ChatInterface: React.FC = () => {
  const [chatHistory, setChatHistory] = useState<ChatSession[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string>(Date.now().toString());
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [currentModel, setCurrentModel] = useState(DEFAULT_MODEL);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Derived state
  const currentSession = chatHistory.find(s => s.id === currentChatId);
  const messages = currentSession?.messages || [];

  // Load from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('devassist_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setChatHistory(parsed);
          setCurrentChatId(parsed[0].id);
        }
      } catch (e) {
        console.error("Failed to parse history");
      }
    }
  }, []);

  // Save to localStorage
  useEffect(() => {
    if (chatHistory.length > 0) {
      localStorage.setItem('devassist_history', JSON.stringify(chatHistory));
    } else {
      localStorage.removeItem('devassist_history');
    }
  }, [chatHistory]);

  const updateCurrentSessionMessages = (newMessages: Message[] | ((prev: Message[]) => Message[])) => {
    setChatHistory(prevHistory => {
      const existingSessionIndex = prevHistory.findIndex(s => s.id === currentChatId);
      
      let updatedMessages: Message[];
      if (existingSessionIndex >= 0) {
        const prevMessages = prevHistory[existingSessionIndex].messages;
        updatedMessages = typeof newMessages === 'function' ? newMessages(prevMessages) : newMessages;
      } else {
        updatedMessages = typeof newMessages === 'function' ? newMessages([]) : newMessages;
      }

      // Generate title
      let title = 'New Chat';
      if (existingSessionIndex >= 0 && prevHistory[existingSessionIndex].title !== 'New Chat') {
         title = prevHistory[existingSessionIndex].title;
      } else if (updatedMessages.length > 0 && updatedMessages[0].role === 'user') {
         title = updatedMessages[0].content.slice(0, 25) + (updatedMessages[0].content.length > 25 ? '...' : '');
      }

      const updatedSession: ChatSession = {
        id: currentChatId,
        title,
        messages: updatedMessages,
        updatedAt: Date.now()
      };

      if (existingSessionIndex >= 0) {
        const newHistory = [...prevHistory];
        newHistory[existingSessionIndex] = updatedSession;
        return newHistory.sort((a, b) => b.updatedAt - a.updatedAt);
      } else {
        return [updatedSession, ...prevHistory].sort((a, b) => b.updatedAt - a.updatedAt);
      }
    });
  };

  const scrollToBottom = (force = false) => {
    const container = document.querySelector('.chat-wrapper');
    if (container) {
      const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 150;
      if (isNearBottom || force) {
        container.scrollTo({ top: container.scrollHeight, behavior: 'auto' });
      }
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, isLoading]);

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg: Message = { role: 'user', content: input };
    updateCurrentSessionMessages(prev => [...prev, userMsg]);
    
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    setIsLoading(true);

    updateCurrentSessionMessages(prev => [...prev, { role: 'assistant', content: '' }]);
    setTimeout(() => scrollToBottom(true), 50);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let accumulatedContent = '';
      let lastUpdateTime = Date.now();

      await streamMessageFromOllama([...messages, userMsg], currentModel, (chunk) => {
        accumulatedContent += chunk;
        const now = Date.now();
        
        if (now - lastUpdateTime > 50) {
          updateCurrentSessionMessages(prev => {
            const newMessages = [...prev];
            const lastIndex = newMessages.length - 1;
            newMessages[lastIndex] = { ...newMessages[lastIndex], content: accumulatedContent };
            return newMessages;
          });
          lastUpdateTime = now;
        }
      }, controller.signal);
      
      updateCurrentSessionMessages(prev => {
        const newMessages = [...prev];
        const lastIndex = newMessages.length - 1;
        newMessages[lastIndex] = { ...newMessages[lastIndex], content: accumulatedContent };
        return newMessages;
      });
    } catch (error: any) {
      if (error.name !== 'AbortError') {
        updateCurrentSessionMessages(prev => [
          ...prev,
          { role: 'assistant', content: `⚠️ **Error:** Failed to communicate with Ollama.\\n\\n\`\`\`text\\n${error.message}\\n\`\`\`` }
        ]);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    } else if (e.key === 'Escape') {
      setInput('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      handleNewChat();
    }
  };

  const handleRegenerate = async () => {
    if (messages.length < 2 || isLoading) return;
    const lastUserMsgIndex = messages.map(m => m.role).lastIndexOf('user');
    if (lastUserMsgIndex === -1) return;
    
    const newMessages = messages.slice(0, lastUserMsgIndex + 1);
    updateCurrentSessionMessages(newMessages);
    setIsLoading(true);
    
    updateCurrentSessionMessages(prev => [...prev, { role: 'assistant', content: '' }]);
    setTimeout(() => scrollToBottom(true), 50);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let accumulatedContent = '';
      let lastUpdateTime = Date.now();

      await streamMessageFromOllama(newMessages, currentModel, (chunk) => {
        accumulatedContent += chunk;
        const now = Date.now();

        if (now - lastUpdateTime > 50) {
          updateCurrentSessionMessages(prev => {
            const updated = [...prev];
            const lastIndex = updated.length - 1;
            updated[lastIndex] = { ...updated[lastIndex], content: accumulatedContent };
            return updated;
          });
          lastUpdateTime = now;
        }
      }, controller.signal);
      
      updateCurrentSessionMessages(prev => {
        const updated = [...prev];
        const lastIndex = updated.length - 1;
        updated[lastIndex] = { ...updated[lastIndex], content: accumulatedContent };
        return updated;
      });
    } catch (error: any) {
      if (error.name !== 'AbortError') {
        // Handle error quietly or add error message
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleNewChat = () => {
    setCurrentChatId(Date.now().toString());
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const deleteChat = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setChatHistory(prev => {
      const updated = prev.filter(s => s.id !== id);
      if (updated.length === 0) {
        setCurrentChatId(Date.now().toString());
      } else if (id === currentChatId) {
        setCurrentChatId(updated[0].id);
      }
      return updated;
    });
  };

  const exportChat = () => {
    const text = messages.map(m => `[${m.role.toUpperCase()}]\n${m.content}\n`).join('\n---\n\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `antigravity-chat-${currentChatId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const quickActions = [
    { icon: <Lightbulb size={20} color="var(--accent-yellow)"/>, title: 'Explain algorithm', desc: 'Break down complex logic step-by-step' },
    { icon: <Bug size={20} color="var(--accent-red)"/>, title: 'Debug code', desc: 'Find and fix hidden errors and exceptions' },
    { icon: <Zap size={20} color="var(--accent-teal)"/>, title: 'Optimize code', desc: 'Improve performance and readability' },
    { icon: <ArrowRightLeft size={20} color="var(--accent-purple)"/>, title: 'Convert language', desc: 'Translate code between frameworks' }
  ];

  return (
    <div className="app-container">
      {/* Sidebar */}
      <aside className={`sidebar ${!sidebarOpen ? 'collapsed' : ''}`}>
        <div className="sidebar-header">
          <div className="brand-icon"></div>
          <span className="brand-text">Antigravity</span>
        </div>
        
        <button className="new-chat-btn" onClick={handleNewChat}>
          <Plus size={18} /> <span>New Chat</span>
        </button>
        
        <div className="history-section">
          <div className="section-label">Recent</div>
          {chatHistory.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '0.5rem' }}>No recent chats.</div>
          ) : (
            chatHistory.map(session => (
              <div 
                key={session.id} 
                className={`history-item ${session.id === currentChatId ? 'active' : ''}`}
                onClick={() => setCurrentChatId(session.id)}
              >
                <MessageSquare size={16} /> 
                <span title={session.title}>{session.title}</span>
                {sidebarOpen && (
                  <button 
                    className="icon-btn delete-chat-btn" 
                    onClick={(e) => deleteChat(e, session.id)}
                    style={{ marginLeft: 'auto', padding: '0.2rem', flexShrink: 0 }}
                    title="Delete Chat"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="sidebar-footer">
          <div className="model-badge">
            <div className="pulse-dot"></div>
            <span>{currentModel} · Local · Ollama</span>
          </div>
          <div className="nav-item"><Settings size={18} /> <span>Settings</span></div>
          <div className="nav-item"><Shield size={18} /> <span>Privacy</span></div>
          <div className="nav-item"><UserIcon size={18} /> <span>Profile</span></div>
        </div>
      </aside>

      {/* Main Area */}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
              <Menu size={20} />
            </button>
            <span className="topbar-title">{currentSession?.title || 'New Chat'}</span>
          </div>
          <div className="topbar-right">
            <button className="icon-btn" title="Shortcuts (⌘K)"><TerminalSquare size={18} /></button>
            <button className="icon-btn" title="Export Chat" onClick={exportChat} disabled={messages.length === 0}><Download size={18} /></button>
            <select className="model-select" value={currentModel} onChange={(e) => setCurrentModel(e.target.value)}>
              <option value="llama3">llama3</option>
              <option value="llama3.1">llama3.1</option>
              <option value="codellama">codellama</option>
              <option value="mistral">mistral</option>
            </select>
          </div>
        </header>

        <div className="chat-wrapper">
          <div className="chat-content">
            {messages.length === 0 ? (
              <div className="welcome-screen">
                <div className="welcome-icon">⚡</div>
                <h1 className="welcome-title">Antigravity</h1>
                <p className="welcome-subtitle">Advanced Agentic Coding Assistant</p>
                
                <div className="quick-actions">
                  {quickActions.map((action, idx) => (
                    <div key={idx} className="action-card" onClick={() => setInput(action.title + ': ')}>
                      <div style={{ marginBottom: '0.5rem' }}>{action.icon}</div>
                      <h3>{action.title}</h3>
                      <p>{action.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <MessageBubble 
                  key={idx} 
                  message={msg} 
                  onRegenerate={idx === messages.length - 1 && msg.role === 'assistant' ? handleRegenerate : undefined}
                />
              ))
            )}
            <div ref={messagesEndRef} style={{ height: '1px' }} />
          </div>
        </div>

        <div className="input-section">
          <div className="input-container">
            <div className="input-box">
              <textarea
                ref={textareaRef}
                className="chat-textarea"
                placeholder="Ask me to explain, debug, optimize, or convert code..."
                value={input}
                onChange={handleInput}
                onKeyDown={handleKeyDown}
                rows={1}
              />
              <div className="input-actions">
                <button className="icon-btn"><Paperclip size={18} /></button>
                <button className="icon-btn"><Mic size={18} /></button>
                {isLoading ? (
                  <button className="send-btn" style={{ background: 'var(--accent-red)' }} onClick={handleStop} title="Stop Generating">
                    <Square size={14} fill="currentColor" />
                  </button>
                ) : (
                  <button className="send-btn" onClick={handleSend} disabled={!input.trim() || isLoading}>
                    <Send size={16} />
                  </button>
                )}
              </div>
            </div>
            <div className="input-footer">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="pulse-dot"></span> Ollama connected · ⌘↵ to send
              </span>
              <span>{input.length} / 4096</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
