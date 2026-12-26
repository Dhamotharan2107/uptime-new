import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Bell,
  Bot,
  Check,
  ChevronRight,
  Copy,
  KeyRound,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  User,
  X,
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../context/ThemeContext';
import { fetchMe } from '../lib/me';

type BotInfo = {
  enabled?: boolean;
  username?: string | null;
};

type McpScope = { id: string; label: string; description: string };
type McpInfo = {
  endpoint: string;
  issuer: string;
  scopes: McpScope[];
  tools: { name: string; title: string; description: string; scope: string }[];
};
type McpToken = {
  id: number;
  name: string;
  prefix: string;
  scopes: string[];
  created_at?: string;
  last_used_at?: string;
  revoked: boolean;
};
type McpConnection = {
  id: string;
  client_id: string;
  client_name: string;
  scopes: string[];
  created_at?: string;
  last_used_at?: string;
  revoked: boolean;
};

const ALL_MCP_SCOPES = ['files:read', 'files:write', 'tasks:read', 'tasks:write'];

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

export default function Settings() {
  const navigate = useNavigate();
  const { theme, nextTheme } = useTheme();
  const [showTelegramModal, setShowTelegramModal] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramStatus, setTelegramStatus] = useState('');
  const [botInfo, setBotInfo] = useState<BotInfo>({ enabled: false, username: null });
  const [mcpInfo, setMcpInfo] = useState<McpInfo | null>(null);
  const [mcpTokens, setMcpTokens] = useState<McpToken[]>([]);
  const [mcpConnections, setMcpConnections] = useState<McpConnection[]>([]);
  const [mcpClient, setMcpClient] = useState<'opencode' | 'claude-code' | 'cursor' | 'vscode' | 'claude-desktop'>('opencode');
  const [newTokenName, setNewTokenName] = useState('');
  const [newTokenScopes, setNewTokenScopes] = useState<string[]>(ALL_MCP_SCOPES);
  const [createdToken, setCreatedToken] = useState('');
  const [mcpStatus, setMcpStatus] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [userName, setUserName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setError('');
      setSaving(true);
      const [settingsRes, botRes, me] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/bot-info'),
        fetchMe(),
      ]);
      if (!settingsRes.ok || !botRes.ok) {
        throw new Error('Unable to load settings');
      }
      const settingsJson = await settingsRes.json();
      const botJson = await botRes.json();
      if (me?.username) {
        setUserName(me.username || '');
      }
      setTelegramChatId(settingsJson.telegram_chat_id || '');
      setBotInfo(botJson || { enabled: false, username: null });
      const [infoRes, tokensRes, connsRes] = await Promise.all([
        fetch('/api/mcp/info').catch(() => null),
        fetch('/api/mcp/tokens').catch(() => null),
        fetch('/api/mcp/connections').catch(() => null),
      ]);
      if (infoRes?.ok) setMcpInfo(await infoRes.json());
      if (tokensRes?.ok) setMcpTokens((await tokensRes.json()).tokens || []);
      if (connsRes?.ok) setMcpConnections((await connsRes.json()).connections || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleTestTelegram = async () => {
    try {
      setTelegramStatus('');
      const response = await fetch('/api/telegram/test', { method: 'POST' });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(json.detail || json.error || 'Unable to send test');
      }
      setTelegramStatus('Test message delivered to your bot');
    } catch (err) {
      setTelegramStatus(err instanceof Error ? err.message : 'Unable to send test');
    }
  };

  const copyValue = async (key: string, value: string) => {
    await copyText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(''), 1600);
  };

  const createMcpToken = async () => {
    try {
      setMcpStatus('');
      const res = await fetch('/api/mcp/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newTokenName.trim() || 'MCP token', scopes: newTokenScopes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not create token');
      setCreatedToken(data.token || '');
      setNewTokenName('');
      setMcpTokens((prev) => [data.record, ...prev]);
      setMcpStatus('Token created — copy it now, it won’t be shown again.');
    } catch (err) {
      setMcpStatus(err instanceof Error ? err.message : 'Could not create token');
    }
  };

  const revokeMcpToken = async (token: McpToken) => {
    await fetch(`/api/mcp/tokens/${token.id}`, { method: 'DELETE' }).catch(() => {});
    setMcpTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, revoked: true } : t)));
    setMcpStatus(`Revoked “${token.name}”.`);
  };

  const revokeConnection = async (conn: McpConnection) => {
    await fetch(`/api/mcp/connections/${encodeURIComponent(conn.id)}`, { method: 'DELETE' }).catch(() => {});
    setMcpConnections((prev) => prev.map((c) => (c.id === conn.id ? { ...c, revoked: true } : c)));
    setMcpStatus(`Disconnected “${conn.client_name || conn.client_id}”.`);
  };

  const mcpEndpoint = mcpInfo?.endpoint || `${typeof window !== 'undefined' ? window.location.origin : ''}/api/mcp`;
  const snippetToken = createdToken || '<YOUR_TOKEN>';
  const mcpSnippet = (() => {
    switch (mcpClient) {
      case 'claude-code':
        return `claude mcp add --transport http opentrack ${mcpEndpoint} \\\n  --header "Authorization: Bearer ${snippetToken}"`;
      case 'cursor':
        return JSON.stringify({ mcpServers: { opentrack: { url: mcpEndpoint, headers: { Authorization: `Bearer ${snippetToken}` } } } }, null, 2);
      case 'vscode':
        return JSON.stringify({ servers: { opentrack: { type: 'http', url: mcpEndpoint, headers: { Authorization: `Bearer ${snippetToken}` } } } }, null, 2);
      case 'claude-desktop':
        return JSON.stringify({ mcpServers: { opentrack: { command: 'npx', args: ['-y', 'mcp-remote', mcpEndpoint] } } }, null, 2);
      default:
        return JSON.stringify({ $schema: 'https://opencode.ai/config.json', mcp: { opentrack: { type: 'remote', url: mcpEndpoint, oauth: false, enabled: true, headers: { Authorization: `Bearer ${snippetToken}` } } } }, null, 2);
    }
  })();

  const initial = (userName || 'U')[0].toUpperCase();
  const themeLabel = theme === 'dark' ? 'Dark mode' : theme === 'amoled' ? 'AMOLED mode' : 'Light mode';
  const ThemeIcon = theme === 'light' ? Sun : theme === 'amoled' ? Monitor : Moon;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-background pb-[calc(7.5rem+env(safe-area-inset-bottom))] text-foreground lg:ml-72 lg:pb-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/15 blur-[110px]" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-indigo-500/10 blur-[110px]" />
      </div>

      <div className="relative mx-auto w-full max-w-3xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-10">
        {/* Header */}
        <div className="mb-7 flex items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <Sparkles size={11} className="text-primary" />
              Workspace preferences
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Settings</h1>
            <p className="mt-1 text-sm text-muted-foreground">Customize your workspace and notification channels.</p>
          </div>
          <button
            onClick={() => load()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-sm transition-all hover:text-foreground"
            title="Refresh"
          >
            <RefreshCw size={16} className={saving ? 'animate-spin' : ''} />
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-destructive/25 bg-destructive/10 p-4 text-sm font-medium text-destructive">
            {error}
          </div>
        )}

        <div className="space-y-6">
          {/* Profile card */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Account</h2>
            <button
              onClick={() => navigate('/profile')}
              className="group relative w-full overflow-hidden rounded-[24px] border border-border bg-card p-5 text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/30"
            >
              <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/15 blur-3xl transition-opacity group-hover:opacity-100" />
              <div className="relative flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl gradient-brand text-xl font-black text-white shadow-glow">
                  {initial}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-bold">{userName || 'Your account'}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck size={13} className="text-success" />
                    Self-hosted profile · encrypted vault
                  </div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                  <ChevronRight size={17} />
                </span>
              </div>
            </button>
          </section>

          {/* Appearance */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Appearance</h2>
            <div className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[var(--shadow-card)]">
              <button
                onClick={nextTheme}
                className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-secondary/50"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                  <Palette size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">Theme</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">Tap to cycle dark, light and AMOLED</span>
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1.5 text-[11px] font-bold text-foreground">
                  <ThemeIcon size={13} className="text-primary" />
                  {themeLabel}
                </span>
              </button>
            </div>
          </section>

          {/* Notifications */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Notifications</h2>
            <div className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[var(--shadow-card)]">
              <div className="flex items-start gap-4 p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500">
                  <MessageCircle size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">Telegram alerts</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      telegramChatId ? 'bg-success/15 text-success' : 'bg-secondary text-muted-foreground'
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${telegramChatId ? 'bg-success' : 'bg-muted-foreground'}`} />
                      {telegramChatId ? 'Connected' : (botInfo.enabled ? 'Not linked' : 'Disabled')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Get downtime, recovery and security alerts straight to your Telegram chat.
                  </p>
                  {telegramChatId && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-2 py-1 font-mono text-[10px] font-semibold text-cyan-500">
                      Chat ID: {telegramChatId}
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {botInfo.enabled && !telegramChatId && (
                      <a
                        href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-[#229ED9] px-3.5 py-2 text-xs font-bold text-white transition-all hover:bg-[#1b86b5]"
                      >
                        Open Bot
                      </a>
                    )}
                    <button
                      onClick={() => setShowTelegramModal(true)}
                      className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:bg-secondary/70"
                    >
                      Connection info
                    </button>
                    <button
                      onClick={handleTestTelegram}
                      disabled={!telegramChatId}
                      className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:bg-secondary/70 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Send test
                    </button>
                  </div>
                  {telegramStatus && (
                    <div className="mt-3 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">
                      {telegramStatus}
                    </div>
                  )}
                </div>
              </div>
              <div className="border-t border-border/70 bg-secondary/30 px-5 py-3 text-[11px] leading-relaxed text-muted-foreground">
                <Bell size={12} className="mr-1.5 inline -mt-0.5 text-primary" />
                Alerts fire automatically when a monitor changes state.
              </div>
            </div>
          </section>

          {/* MCP & AI integrations */}
          <section>
            <h2 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">MCP &amp; AI integrations</h2>
            <div className="overflow-hidden rounded-[24px] border border-border bg-card shadow-[var(--shadow-card)]">
              <div className="p-5">
                <div className="flex items-start gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-500">
                    <Bot size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">OpenHTML MCP server</span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                        <span className="h-1.5 w-1.5 rounded-full bg-success" />
                        {mcpInfo ? `${mcpInfo.tools.length} tools` : 'Live'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Let Opencode, Claude, Cursor or VS Code manage this workspace’s files, websites and tasks
                      through MCP — scoped to your bucket root only. Connect with OAuth (browser sign-in) or a personal token.
                    </p>
                  </div>
                </div>

                {/* Endpoint */}
                <div className="mt-4 flex items-center gap-2 rounded-2xl border border-border bg-secondary/50 px-3.5 py-2.5">
                  <Terminal size={14} className="shrink-0 text-primary" />
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] font-semibold sm:text-xs">{mcpEndpoint}</code>
                  <button onClick={() => copyValue('endpoint', mcpEndpoint)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground" title="Copy endpoint">
                    {copiedKey === 'endpoint' ? <Check size={13} className="text-success" /> : <Copy size={13} />}
                  </button>
                </div>

                {/* Client setup */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {([['opencode', 'Opencode'], ['claude-code', 'Claude Code'], ['cursor', 'Cursor'], ['vscode', 'VS Code'], ['claude-desktop', 'Claude Desktop']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setMcpClient(key)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-all ${mcpClient === key ? 'gradient-brand text-white shadow-glow' : 'border border-border bg-secondary/60 text-muted-foreground hover:text-foreground'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative mt-2.5">
                  <pre className="overflow-x-auto rounded-2xl border border-border bg-[#0b0d12] p-4 font-mono text-[11px] leading-relaxed text-emerald-300/90">{mcpSnippet}</pre>
                  <button onClick={() => copyValue('snippet', mcpSnippet)} className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white" title="Copy setup">
                    {copiedKey === 'snippet' ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  OAuth works without a token: MCP clients discover <code className="rounded bg-secondary px-1 font-mono text-[10px]">/.well-known/oauth-protected-resource</code> and sign you in here.
                </p>

                {/* New token */}
                <div className="mt-5 border-t border-border/70 pt-4">
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <KeyRound size={13} className="text-primary" /> Personal access token
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      value={newTokenName}
                      onChange={(e) => setNewTokenName(e.target.value)}
                      placeholder="Token name — e.g. Opencode on my laptop"
                      className="min-w-0 flex-1 rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary/40"
                    />
                    <button onClick={createMcpToken} className="rounded-xl gradient-brand px-4 py-2.5 text-xs font-bold text-white shadow-glow transition-all hover:-translate-y-0.5">
                      Create token
                    </button>
                  </div>
                  <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                    {(mcpInfo?.scopes?.length ? mcpInfo.scopes : ALL_MCP_SCOPES.map((id) => ({ id, label: id, description: '' }))).map((scope) => {
                      const active = newTokenScopes.includes(scope.id);
                      return (
                        <button
                          key={scope.id}
                          onClick={() => setNewTokenScopes((prev) => (active ? prev.filter((s) => s !== scope.id) : [...prev, scope.id]))}
                          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${active ? 'border-primary/40 bg-primary/10' : 'border-border bg-secondary/40 hover:border-primary/25'}`}
                        >
                          <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded ${active ? 'gradient-brand text-white' : 'border border-border bg-card text-transparent'}`}>
                            <Check size={11} />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[11px] font-bold">{scope.label}</span>
                            <span className="block truncate font-mono text-[10px] text-muted-foreground">{scope.id}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {createdToken && (
                    <div className="mt-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-500">Your new token — shown once</span>
                        <button onClick={() => copyValue('token', createdToken)} className="flex h-7 w-7 items-center justify-center rounded-lg text-emerald-500 transition-colors hover:bg-emerald-500/15" title="Copy token">
                          {copiedKey === 'token' ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                      </div>
                      <code className="mt-1.5 block break-all font-mono text-xs font-semibold">{createdToken}</code>
                    </div>
                  )}
                  {mcpStatus && <p className="mt-2.5 text-xs font-semibold text-primary">{mcpStatus}</p>}

                  {mcpTokens.length > 0 && (
                    <div className="mt-4 space-y-1.5">
                      {mcpTokens.map((token) => (
                        <div key={token.id} className="flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5">
                          <KeyRound size={14} className={token.revoked ? 'text-muted-foreground/50' : 'text-primary'} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-xs font-bold">{token.name}</span>
                              <code className="font-mono text-[10px] text-muted-foreground">{token.prefix}…</code>
                              {token.revoked && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[9px] font-extrabold text-destructive">REVOKED</span>}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
                              {token.scopes.join(' · ') || 'no scopes'}
                              {token.last_used_at ? ` · used ${token.last_used_at}` : ' · never used'}
                            </div>
                          </div>
                          {!token.revoked && (
                            <button onClick={() => revokeMcpToken(token)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive" title="Revoke token">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {mcpConnections.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-foreground">Connected apps (OAuth)</div>
                      <div className="space-y-1.5">
                        {mcpConnections.map((conn) => (
                          <div key={conn.id} className="flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5">
                            <Bot size={14} className={conn.revoked ? 'text-muted-foreground/50' : 'text-violet-500'} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-bold">{conn.client_name || conn.client_id}</span>
                                {conn.revoked && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[9px] font-extrabold text-destructive">REVOKED</span>}
                              </div>
                              <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
                                {conn.scopes.join(' · ') || 'no scopes'}
                                {conn.last_used_at ? ` · used ${conn.last_used_at}` : ''}
                              </div>
                            </div>
                            {!conn.revoked && (
                              <button onClick={() => revokeConnection(conn)} className="shrink-0 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[10px] font-bold text-muted-foreground transition-colors hover:border-destructive/30 hover:text-destructive">
                                Disconnect
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Sign Out */}
          <section className="pt-1">
            <button
              onClick={() => {
                localStorage.removeItem('isLoggedIn');
                localStorage.removeItem('userEmail');
                localStorage.removeItem('userName');
                window.location.href = '/logout';
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 py-3.5 text-sm font-bold text-destructive transition-all hover:bg-destructive/15"
            >
              <LogOut size={15} />
              Sign out
            </button>
            <div className="mt-4 text-center text-[11px] text-muted-foreground">
              OpenTrack Manager ·{' '}
              <a href="https://opendrap.website" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                OpenDrap
              </a>
            </div>
          </section>
        </div>
      </div>

      {/* Telegram Modal */}
      {showTelegramModal && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowTelegramModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[28px] border border-border bg-card p-6 shadow-2xl animate-[scaleIn_0.15s_cubic-bezier(0.16,1,0.3,1)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500">
                  <MessageCircle size={19} />
                </span>
                <div>
                  <h3 className="text-lg font-black">Telegram</h3>
                  <p className="text-xs text-muted-foreground">Link your bot for alerts</p>
                </div>
              </div>
              <button
                onClick={() => setShowTelegramModal(false)}
                className="rounded-xl bg-secondary p-2 text-muted-foreground transition-all hover:text-foreground"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-4 space-y-2 rounded-2xl border border-border bg-secondary/50 px-4 py-3.5 text-sm">
              {botInfo.enabled ? (
                <>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Bot</span>
                    <span className="font-semibold text-foreground">@gspnew_bot</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Status</span>
                    <span className="font-semibold text-success">Online</span>
                  </div>
                  {telegramChatId && (
                    <div className="flex justify-between gap-4">
                      <span className="text-muted-foreground">Linked chat</span>
                      <span className="font-mono text-xs font-semibold text-foreground">{telegramChatId}</span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm font-medium text-destructive">Bot is not enabled on the server</p>
              )}
            </div>

            {botInfo.enabled && !telegramChatId && (
              <a
                href={`https://t.me/gspnew_bot${userName ? `?start=${encodeURIComponent(userName)}` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 flex items-center justify-center rounded-xl bg-[#229ED9] py-3 text-sm font-bold text-white transition-colors hover:bg-[#1b86b5]"
              >
                Open @gspnew_bot
              </a>
            )}

            <button
              onClick={() => setShowTelegramModal(false)}
              className="w-full rounded-xl gradient-brand py-3 text-sm font-bold text-white shadow-glow"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
