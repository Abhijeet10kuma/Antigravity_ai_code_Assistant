import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Copy, Save, RefreshCw, Play, Check } from 'lucide-react';
import clsx from 'clsx';
import type { Message } from '../services/ollama';

interface MessageBubbleProps {
  message: Message;
  onRegenerate?: () => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = React.memo(({ message, onRegenerate }) => {
  const isUser = message.role === 'user';
  
  // Format the current time for the timestamp
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={clsx('message-row', isUser ? 'user' : 'ai')}>
      <div className="message-content">
        <div className="message-header">
          <span className="role-name">{isUser ? 'USER' : 'AI'}</span>
          <span className="timestamp">{timestamp}</span>
        </div>
        
        <div className="message-bubble">
          <div className="markdown-body">
            {message.content ? (
              <ReactMarkdown
                components={{
                  code({ node, inline, className, children, ...props }: any) {
                    const match = /language-(\w+)/.exec(className || '');
                    const codeString = String(children).replace(/\\n$/, '');
                    
                    if (!inline && match) {
                      return <CodeBlock language={match[1]} code={codeString} />;
                    }
                    
                    return (
                      <code {...props} className={className}>
                        {children}
                      </code>
                    );
                  }
                }}
              >
                {message.content}
              </ReactMarkdown>
            ) : (
              <div className="loading-dots">
                <span></span><span></span><span></span>
                <span style={{ marginLeft: '0.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Analyzing your request…</span>
              </div>
            )}
          </div>
          
          {!isUser && message.content && (
            <div className="message-actions">
              <button className="action-btn" onClick={() => navigator.clipboard.writeText(message.content)}>
                <Copy size={12} /> Copy
              </button>
              <button className="action-btn">
                <Save size={12} /> Save
              </button>
              {onRegenerate && (
                <button className="action-btn" onClick={onRegenerate}>
                  <RefreshCw size={12} /> Regenerate
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

// Extracted CodeBlock component for local state handling
const CodeBlock = ({ language, code }: { language: string, code: string }) => {
  const [copied, setCopied] = useState(false);
  const [ran, setRan] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRun = () => {
    try {
      // Basic eval for JS code blocks
      if (language.toLowerCase() === 'javascript' || language.toLowerCase() === 'js') {
        const result = eval(code);
        alert(`Result:\\n${result}`);
      } else {
        alert("Run is only supported for JavaScript code blocks in this demo.");
      }
    } catch (e: any) {
      alert(`Error:\\n${e.message}`);
    }
    setRan(true);
    setTimeout(() => setRan(false), 2000);
  };

  return (
    <div className="code-block-wrapper">
      <div className="code-header">
        <span className="code-lang">{language}</span>
        <div className="code-actions">
          <button className="action-btn" onClick={handleCopy}>
            {copied ? <Check size={12} /> : <Copy size={12} />} 
            {copied ? 'Copied!' : 'Copy'}
          </button>
          <button className="action-btn" onClick={handleRun}>
            {ran ? <Check size={12} /> : <Play size={12} />} Run
          </button>
        </div>
      </div>
      <SyntaxHighlighter
        style={vscDarkPlus as any}
        language={language}
        PreTag="div"
        customStyle={{
          margin: 0,
          background: 'transparent',
          padding: '1rem',
          fontSize: '0.85rem'
        }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
};
