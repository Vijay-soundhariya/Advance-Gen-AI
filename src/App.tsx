import React, { useState, useEffect } from 'react';
import { Terminal, Send, Key, Bot, User, Wrench, CheckCircle, Copy, ExternalLink, RefreshCw, AlertCircle } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant' | 'tool';
  content: string;
}

export default function App() {
  const [apiKey, setApiKey] = useState('');
  const [savedKey, setSavedKey] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<Message[]>([]);
  const [activeTab, setActiveTab] = useState<'chat' | 'docs'>('chat');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('openai_api_key');
    if (stored) {
      setApiKey(stored);
      setSavedKey(true);
    }
  }, []);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (apiKey.trim()) {
      localStorage.setItem('openai_api_key', apiKey.trim());
      setSavedKey(true);
      setError('');
    }
  };

  const handleClearKey = () => {
    localStorage.removeItem('openai_api_key');
    setApiKey('');
    setSavedKey(false);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    if (!apiKey.trim()) {
      setError('Please provide your OpenAI API key first.');
      return;
    }

    const userMsg = query.trim();
    setQuery('');
    setError('');
    setLoading(true);

    const newHistory: Message[] = [...chatHistory, { role: 'user', content: userMsg }];
    setChatHistory(newHistory);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_message: userMsg,
          chat_history: chatHistory.map(m => ({ role: m.role, content: m.content })),
          api_key: apiKey.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to get response from API');
      }

      setChatHistory([
        ...newHistory,
        { role: 'assistant', content: data.response }
      ]);
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const copyEndpointUrl = () => {
    const url = window.location.origin + '/api/chat';
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const curlExample = `curl -X POST ${window.location.origin}/api/chat \\
  -H "Content-Type: application/json" \\
  -d '{"user_message": "What is quantum computing?", "api_key": "YOUR_OPENAI_API_KEY"}'`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-emerald-600 p-2 rounded-xl text-white shadow-lg shadow-emerald-900/30">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-emerald-400 to-teal-200 bg-clip-text text-transparent">
              LangChain Tool Loop Agent API
            </h1>
            <p className="text-xs text-slate-400">OpenAI gpt-5-mini agent with DuckDuckGo, Wikipedia, Arxiv & PubMed tools</p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="flex bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'chat' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              API Chat & Tester
            </button>
            <button
              onClick={() => setActiveTab('docs')}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === 'docs' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              API Docs & cURL
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col">
        {/* API Key Banner */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6 shadow-xl">
          <form onSubmit={handleSaveKey} className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-200">OpenRouter API Key (openrouter/free)</h3>
                <p className="text-xs text-slate-400">
                  {savedKey ? 'API key is configured and saved securely in your browser.' : 'Enter your OpenAI API key to power the agentic tool loop.'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-3 w-full md:w-auto">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 flex-1 md:w-72"
              />
              {!savedKey ? (
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-5 py-2 rounded-xl text-sm transition-colors shadow-lg shadow-emerald-900/20"
                >
                  Save Key
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium px-4 py-2 rounded-xl text-sm transition-colors"
                >
                  Reset Key
                </button>
              )}
            </div>
          </form>
          {error && (
            <div className="mt-3 flex items-center space-x-2 text-red-400 text-xs bg-red-950/30 p-2.5 rounded-lg border border-red-900/50">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {activeTab === 'chat' ? (
          <div className="flex-1 flex flex-col bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            {/* Chat Header */}
            <div className="px-6 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
              <div className="flex items-center space-x-2 text-sm text-slate-300 font-medium">
                <Wrench className="w-4 h-4 text-emerald-400" />
                <span>Tools Enabled: DuckDuckGo, Wikipedia, arXiv, PubMed</span>
              </div>
              <span className="text-xs bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full border border-emerald-500/20 font-medium">
                Model: openrouter/free
              </span>
            </div>

            {/* Messages Container */}
            <div className="flex-1 p-6 overflow-y-auto space-y-4 max-h-[500px]">
              {chatHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 py-16">
                  <div className="w-16 h-16 bg-slate-800/60 rounded-2xl flex items-center justify-center mb-4 text-slate-400">
                    <Bot className="w-8 h-8" />
                  </div>
                  <h3 className="text-base font-medium text-slate-300 mb-1">Start a query with the Agent API</h3>
                  <p className="text-xs text-slate-500 max-w-md">
                    Ask any question requiring web searches, scientific papers, or encyclopedic knowledge. The agent will automatically invoke up to 3 tool calls.
                  </p>
                </div>
              ) : (
                chatHistory.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start space-x-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white flex-shrink-0 shadow-md">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-emerald-600 text-white shadow-md'
                          : 'bg-slate-800 text-slate-200 border border-slate-700/50 shadow-inner'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-8 h-8 rounded-xl bg-slate-700 flex items-center justify-center text-slate-300 flex-shrink-0 shadow-md">
                        <User className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-start space-x-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white flex-shrink-0 animate-pulse">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="bg-slate-800 border border-slate-700/50 rounded-2xl px-4 py-3 text-sm text-slate-400 flex items-center space-x-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                    <span>Agent is searching tools and reasoning with gpt-5-mini...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Input Form */}
            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800 bg-slate-900/90 flex items-center space-x-3">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a question (e.g., 'Latest breakthroughs in quantum computing arxiv')..."
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 shadow-inner"
              />
              <button
                type="submit"
                disabled={loading || !query.trim()}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium px-6 py-3 rounded-xl text-sm transition-colors flex items-center space-x-2 shadow-lg shadow-emerald-900/20"
              >
                <span>Send Query</span>
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-200 mb-2">API Endpoint Link & Documentation</h2>
              <p className="text-sm text-slate-400">
                You can send programmatic POST requests to your hosted API chat endpoint from any client application or backend script.
              </p>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center space-x-3 font-mono text-sm text-emerald-400 overflow-x-auto">
                <Terminal className="w-5 h-5 flex-shrink-0 text-slate-500" />
                <span>{window.location.origin}/api/chat</span>
              </div>
              <button
                onClick={copyEndpointUrl}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-lg text-xs font-medium flex items-center space-x-1.5 transition-colors"
              >
                {copied ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy Link'}</span>
              </button>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-300 mb-2">cURL Example Request</h3>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-300 overflow-x-auto relative">
                <pre>{curlExample}</pre>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-300 mb-2">Request Payload Schema</h3>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-300">
                <pre>{`{
  "user_message": "string (required)",
  "chat_history": [{"role": "user"|"assistant", "content": "string"}],
  "api_key": "string (optional if OPENAI_API_KEY is set in server env)"
}`}</pre>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
