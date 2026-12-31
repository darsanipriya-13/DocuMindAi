import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  History,
  Layers,
  Loader2,
  Menu,
  MessageSquarePlus,
  Moon,
  PanelLeft,
  PanelRight,
  Paperclip,
  Quote,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import "./App.css";

type Theme = "light" | "dark";
type NavView = "Workspace" | "Library" | "History" | "Settings";
type InspectorTab = "sources" | "preview";
type BackendStatus = "checking" | "connected" | "offline";

type SourceCitation = {
  document: string;
  page?: number | null;
  chunk?: number;
  excerpt?: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  citations?: SourceCitation[];
  isError?: boolean;
};

type DocumentItem = {
  name: string;
  size: string;
  chunks?: number;
  status: "Ready" | "Processing";
};

const starterMessages: Message[] = [];

const suggestions = [
  {
    icon: BookOpen,
    title: "Summarize this document",
    subtitle: "Distill the main goals and key takeaways",
  },
  {
    icon: Search,
    title: "Find key dates, figures, and terms",
    subtitle: "Pull exact facts with page citations",
  },
  {
    icon: Layers,
    title: "Explain the most important section",
    subtitle: "Break down complex concepts clearly",
  },
];

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildPdfUrl(documentName: string, page?: number | null) {
  const fragment = page != null ? `#page=${page}` : "";
  return `/files/${encodeURIComponent(documentName)}${fragment}`;
}
const API_BASE = "https://documind-aibackend.onrender.com";
export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem("documind_theme");
      return saved === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [activeNav, setActiveNav] = useState<NavView>("Workspace");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("sources");
  const [previewDoc, setPreviewDoc] = useState<string | null>(null);
  const [previewPage, setPreviewPage] = useState<number | null>(null);
  const [selectedSources, setSelectedSources] = useState<SourceCitation[]>([]);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [docSearch, setDocSearch] = useState("");
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");

  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem("documind_messages");
      if (!saved) return starterMessages;
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return starterMessages;
      // Drop legacy default welcome message so the editorial empty state shines
      if (
        parsed.length === 1 &&
        parsed[0]?.role === "assistant" &&
        typeof parsed[0]?.content === "string" &&
        parsed[0].content.startsWith("Welcome to your document workspace.")
      ) {
        return starterMessages;
      }
      return parsed;
    } catch {
      return starterMessages;
    }
  });

  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const showToast = (text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem("documind_theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem("documind_messages", JSON.stringify(messages));
    } catch (error) {
      console.error("Failed to save messages:", error);
    }
  }, [messages]);

  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMessages(starterMessages);
        setSelectedSources([]);
        setActiveNav("Workspace");
        textareaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  // Auto-grow textarea up to 180px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const latestCitations = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant" && messages[i].citations?.length) {
        return messages[i].citations!;
      }
    }
    return [];
  }, [messages]);

  const activeCitations = selectedSources.length > 0 ? selectedSources : latestCitations;

  const filteredDocuments = useMemo(() => {
    const query = docSearch.trim().toLowerCase();
    if (!query) return documents;
    return documents.filter((d) => d.name.toLowerCase().includes(query));
  }, [documents, docSearch]);

  const loadDocuments = async () => {
    setBackendStatus("checking");
    try {
      const response = await fetch(`${API_BASE}/documents`);
      if (!response.ok) {
        setBackendStatus("offline");
        return;
      }
      const data = await response.json();
      const loaded: DocumentItem[] = (data.documents ?? []).map(
        (doc: {
          name: string;
          size_bytes?: number;
          chunks?: number;
          status?: "Ready" | "Processing";
        }) => ({
          name: doc.name,
          size: doc.size_bytes ? formatSize(doc.size_bytes) : "Indexed",
          chunks: doc.chunks,
          status: doc.status ?? "Ready",
        })
      );
      setDocuments(loaded);
      setBackendStatus("connected");
    } catch (error) {
      console.error("Failed to load documents:", error);
      setBackendStatus("offline");
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const addFiles = async (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (file) =>
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
    );

    if (!pdfs.length) {
      showToast("Please choose a valid PDF file.", "err");
      return;
    }

    setIsUploading(true);
    for (const file of pdfs) {
      const formData = new FormData();
      formData.append("file", file);

      try {
  const response = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.detail || `Upload failed (${response.status})`);
        }

        const uploadedName = data.filename ?? file.name;
        setBackendStatus("connected");
        setDocuments((current) => [
          ...current.filter((doc) => doc.name !== uploadedName),
          {
            name: uploadedName,
            size: formatSize(file.size),
            chunks: data.chunks,
            status: "Ready",
          },
        ]);
        showToast(`Indexed ${uploadedName} (${data.chunks} chunks)`, "ok");
      } catch (error) {
        console.error(error);
        const isNetworkError = error instanceof TypeError;
        if (isNetworkError) {
          setBackendStatus("offline");
          showToast(
            `Backend offline. Start FastAPI on http://127.0.0.1:8000 to index ${file.name}.`,
            "err"
          );
        } else {
          showToast(
            error instanceof Error
              ? error.message
              : `Unable to upload ${file.name}.`,
            "err"
          );
        }
      }
    }
    setIsUploading(false);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files);
    event.target.value = "";
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    if (event.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  };

  const sendMessage = async (text = input) => {
    const clean = text.trim();
    if (!clean || isSending) return;

    setActiveNav("Workspace");
    setMessages((current) => [...current, { role: "user", content: clean }]);
    setInput("");
    setIsSending(true);

    try {
  const response = await fetch(`${API_BASE}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question: clean,
      ...(selectedSource ? { source: selectedSource } : {}),
    }),
  });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || `API Error: ${response.status}`);
      }

      setBackendStatus("connected");

      const rawSources: SourceCitation[] = (data.sources ?? []).filter(
        (s: SourceCitation) => Boolean(s?.document)
      );

      const seen = new Set<string>();
      const citations: SourceCitation[] = [];
      for (const src of rawSources) {
        const key = `${src.document}::${src.page ?? src.chunk ?? ""}`;
        if (!seen.has(key)) {
          seen.add(key);
          citations.push(src);
        }
      }

      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.answer, citations },
      ]);

      if (citations.length > 0) {
        setSelectedSources(citations);
      }
    } catch (error) {
      console.error("Chat API Error:", error);
      const isNetworkError = error instanceof TypeError;
      if (isNetworkError) {
        setBackendStatus("offline");
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          isError: true,
          content: isNetworkError
            ? "Unable to reach the FastAPI backend. Make sure it is running on http://127.0.0.1:8000."
            : error instanceof Error
              ? error.message
              : "Something went wrong while generating an answer.",
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const openCitationInInspector = (
    citation: SourceCitation,
    messageCitations?: SourceCitation[]
  ) => {
    if (messageCitations?.length) {
      setSelectedSources(messageCitations);
    }
    setPreviewDoc(citation.document);
    setPreviewPage(citation.page ?? null);
    setInspectorTab("preview");
    setInspectorOpen(true);
  };

  const previewDocument = (docName: string) => {
    setPreviewDoc(docName);
    setPreviewPage(null);
    setInspectorTab("preview");
    setInspectorOpen(true);
    setMobileMenuOpen(false);
  };

  const startNewChat = () => {
    setMessages(starterMessages);
    setSelectedSources([]);
    setActiveNav("Workspace");
    setMobileMenuOpen(false);
    textareaRef.current?.focus();
  };

  const navItems: { label: NavView; icon: typeof BookOpen }[] = [
    { label: "Workspace", icon: Sparkles },
    { label: "Library", icon: FolderOpen },
    { label: "History", icon: History },
    { label: "Settings", icon: Settings },
  ];

  const statusLabel =
    backendStatus === "connected"
      ? "Connected"
      : backendStatus === "checking"
        ? "Checking…"
        : "Offline";

  return (
    <div
      className={`app-shell ${theme}`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        hidden
        onChange={handleFileChange}
      />

      {/* Global drag & drop overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            className="drag-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <div className="drag-overlay-card">
              <div className="drag-overlay-icon">
                <Upload size={24} />
              </div>
              <h2>Drop PDF to add to your library</h2>
              <p>It will be extracted, chunked, and indexed for instant Q&amp;A.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className={`toast ${toast.tone}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
          >
            {toast.tone === "ok" ? <Check size={14} /> : <X size={14} />}
            <span>{toast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT SIDEBAR: Navigation & Documents */}
      <aside
        className={`sidebar ${sidebarOpen ? "open" : "closed"} ${
          mobileMenuOpen ? "mobile-open" : ""
        }`}
      >
        <div className="sidebar-inner">
          <div className="sidebar-header">
            <button
              className="brand"
              onClick={() => {
                setActiveNav("Workspace");
                setMobileMenuOpen(false);
              }}
            >
              <span className="brand-glyph">
                <BookOpen size={15} />
              </span>
              <span className="brand-wordmark">DocuMind</span>
            </button>
            <button
              className="icon-btn desktop-only"
              onClick={() => setSidebarOpen(false)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeft size={16} />
            </button>
            <button
              className="icon-btn mobile-only"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
            >
              <X size={16} />
            </button>
          </div>

          <button className="new-chat-btn" onClick={startNewChat}>
            <MessageSquarePlus size={15} />
            <span>New conversation</span>
            <kbd>⌘K</kbd>
          </button>

          <nav className="sidebar-nav" aria-label="Workspace navigation">
            {navItems.map(({ label, icon: Icon }) => (
              <button
                key={label}
                className={`nav-link ${activeNav === label ? "active" : ""}`}
                onClick={() => {
                  setActiveNav(label);
                  setMobileMenuOpen(false);
                }}
              >
                <Icon size={15} />
                <span>{label}</span>
                {label === "Library" && documents.length > 0 && (
                  <span className="nav-count">{documents.length}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="sidebar-divider" />

          <div className="sidebar-docs">
            <div className="sidebar-docs-head">
              <span className="section-label">Documents</span>
              <button
                className="upload-mini-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Upload PDF"
              >
                {isUploading ? (
                  <Loader2 size={13} className="spin" />
                ) : (
                  <Upload size={13} />
                )}
                <span>{isUploading ? "Indexing…" : "Upload"}</span>
              </button>
            </div>

            {documents.length >= 3 && (
              <div className="sidebar-search">
                <Search size={13} />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Filter PDFs…"
                />
                {docSearch && (
                  <button
                    className="clear-mini-btn"
                    onClick={() => setDocSearch("")}
                    aria-label="Clear filter"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            <div className="sidebar-doc-list">
              {filteredDocuments.length === 0 ? (
                <button
                  className="sidebar-empty"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileText size={16} />
                  <span>
                    {documents.length === 0
                      ? "Upload a PDF to start asking questions"
                      : "No matching documents"}
                  </span>
                </button>
              ) : (
                filteredDocuments.map((doc) => {
                  const isFocused = selectedSource === doc.name;
                  return (
                    <div
                      key={doc.name}
                      className={`sidebar-doc-item ${isFocused ? "focused" : ""}`}
                    >
                      <button
                        className="sidebar-doc-main"
                        onClick={() => {
                          setSelectedSource(isFocused ? null : doc.name);
                          setActiveNav("Workspace");
                          setMobileMenuOpen(false);
                        }}
                        title={
                          isFocused
                            ? `Clear focus from ${doc.name}`
                            : `Focus chat on ${doc.name}`
                        }
                      >
                        <FileText size={14} className="doc-file-icon" />
                        <span className="doc-text">
                          <span className="doc-name">{doc.name}</span>
                          <span className="doc-meta">
                            {doc.size}
                            {doc.chunks != null ? ` · ${doc.chunks} chunks` : ""}
                          </span>
                        </span>
                      </button>
                      <button
                        className="doc-preview-btn"
                        onClick={() => previewDocument(doc.name)}
                        title={`Preview ${doc.name}`}
                        aria-label={`Preview ${doc.name}`}
                      >
                        <Eye size={13} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="sidebar-footer">
            <button
              className={`status-chip ${backendStatus}`}
              onClick={loadDocuments}
              title="Click to check backend connection"
            >
              <span className="status-indicator" />
              <span>{statusLabel}</span>
            </button>
            <button
              className="icon-btn"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
              aria-label="Toggle color theme"
            >
              {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </div>
      </aside>

      {mobileMenuOpen && (
        <button
          className="scrim mobile-only"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
        />
      )}

      {/* CENTER COLUMN: Chat-first Workspace / Views */}
      <main className="main-stage">
        <header className="stage-header">
          <div className="stage-header-left">
            <button
              className="icon-btn mobile-only"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={17} />
            </button>
            {!sidebarOpen && (
              <button
                className="icon-btn desktop-only"
                onClick={() => setSidebarOpen(true)}
                title="Show sidebar"
                aria-label="Show sidebar"
              >
                <PanelLeft size={16} />
              </button>
            )}
            <span className="stage-title">{activeNav}</span>
            {activeNav === "Workspace" && (
              <div className="scope-wrap">
                {selectedSource ? (
                  <button
                    className="scope-pill active"
                    onClick={() => setSelectedSource(null)}
                    title="Clear document filter"
                  >
                    <FileText size={12} />
                    <span className="scope-text">{selectedSource}</span>
                    <X size={12} />
                  </button>
                ) : (
                  <span className="scope-pill">
                    {documents.length > 0
                      ? `All ${documents.length} document${documents.length === 1 ? "" : "s"}`
                      : "No documents"}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="stage-header-right">
            {activeNav === "Workspace" && messages.length > 0 && (
              <button
                className="ghost-btn"
                onClick={startNewChat}
                title="Start fresh conversation"
              >
                <Trash2 size={14} />
                <span className="hide-sm">Clear</span>
              </button>
            )}
            <button
              className={`inspector-toggle ${inspectorOpen ? "active" : ""}`}
              onClick={() => setInspectorOpen((open) => !open)}
              title="Toggle sources and PDF preview"
            >
              <PanelRight size={15} />
              <span className="hide-sm">Sources</span>
              {activeCitations.length > 0 && (
                <span className="citation-count">{activeCitations.length}</span>
              )}
            </button>
          </div>
        </header>

        {/* WORKSPACE: Chat-first split view */}
        {activeNav === "Workspace" && (
          <div className="workspace-body">
            <div className="chat-scroll">
              <div className="chat-container">
                {messages.length === 0 ? (
                  <motion.section
                    className="empty-state"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35 }}
                  >
                    <div className="empty-kicker">
                      {selectedSource
                        ? `Focused on ${selectedSource}`
                        : "DocuMind Editorial Workspace"}
                    </div>
                    <h1 className="editorial-heading">
                      What would you like to understand?
                    </h1>
                    <p className="empty-subtitle">
                      Ask grounded questions across your indexed PDFs. Every
                      answer links straight back to the page it came from.
                    </p>

                    {documents.length === 0 ? (
                      <button
                        className="empty-upload-cta"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                      >
                        {isUploading ? (
                          <Loader2 size={16} className="spin" />
                        ) : (
                          <Upload size={16} />
                        )}
                        <span>
                          {isUploading ? "Indexing PDF…" : "Upload your first PDF"}
                        </span>
                      </button>
                    ) : (
                      <div className="suggestion-grid">
                        {suggestions.map(({ icon: Icon, title, subtitle }) => (
                          <button
                            key={title}
                            className="suggestion-card"
                            onClick={() => sendMessage(title)}
                            disabled={isSending}
                          >
                            <span className="suggestion-icon">
                              <Icon size={15} />
                            </span>
                            <span className="suggestion-copy">
                              <strong>{title}</strong>
                              <small>{subtitle}</small>
                            </span>
                            <ArrowUpRight size={14} className="suggestion-arrow" />
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.section>
                ) : (
                  <div className="message-stream">
                    <AnimatePresence initial={false}>
                      {messages.map((message, index) => (
                        <motion.article
                          key={index}
                          className={`msg-row ${message.role}`}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          {message.role === "user" ? (
                            <div className="user-bubble">{message.content}</div>
                          ) : (
                            <div className="assistant-block">
                              <div className="assistant-meta">
                                <span className="assistant-mark">
                                  <BookOpen size={12} />
                                </span>
                                <span className="assistant-label">DocuMind</span>
                              </div>
                              <div
                                className={`assistant-prose ${
                                  message.isError ? "error" : ""
                                }`}
                              >
                                {message.content}
                              </div>

                              {message.citations && message.citations.length > 0 && (
                                <div className="inline-citations">
                                  {message.citations.map((citation, cIndex) => (
                                    <button
                                      key={`${citation.document}-${citation.page ?? citation.chunk ?? cIndex}`}
                                      className="citation-pill"
                                      onClick={() =>
                                        openCitationInInspector(
                                          citation,
                                          message.citations
                                        )
                                      }
                                      title={
                                        citation.excerpt ||
                                        `Preview ${citation.document}`
                                      }
                                    >
                                      <FileText size={12} />
                                      <span className="cit-doc">
                                        {citation.document}
                                      </span>
                                      <span className="cit-loc">
                                        {citation.page != null
                                          ? `p. ${citation.page}`
                                          : citation.chunk != null
                                            ? `c. ${citation.chunk}`
                                            : "ref"}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </motion.article>
                      ))}
                    </AnimatePresence>

                    {isSending && (
                      <div className="msg-row assistant">
                        <div className="assistant-block">
                          <div className="assistant-meta">
                            <span className="assistant-mark">
                              <BookOpen size={12} />
                            </span>
                            <span className="assistant-label">DocuMind</span>
                          </div>
                          <div className="thinking-row">
                            <span className="dot" />
                            <span className="dot" />
                            <span className="dot" />
                            <span className="thinking-text">
                              Searching documents &amp; drafting answer…
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                )}
              </div>
            </div>

            <div className="composer-dock">
              <div className="composer-inner">
                <div className="composer-card">
                  {selectedSource && (
                    <div className="composer-context">
                      <FileText size={12} />
                      <span>Asking within {selectedSource}</span>
                      <button
                        onClick={() => setSelectedSource(null)}
                        aria-label="Search all documents"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      selectedSource
                        ? `Ask about ${selectedSource}…`
                        : "Ask anything about your documents…"
                    }
                    rows={1}
                    disabled={isSending}
                  />
                  <div className="composer-actions">
                    <div className="composer-left">
                      <button
                        className="composer-attach"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                        title="Upload PDF"
                      >
                        {isUploading ? (
                          <Loader2 size={15} className="spin" />
                        ) : (
                          <Paperclip size={15} />
                        )}
                        <span>Attach PDF</span>
                      </button>
                      <span className="composer-hint hide-sm">
                        Enter to send · Shift+Enter for newline
                      </span>
                    </div>
                    <button
                      className="send-btn"
                      onClick={() => sendMessage()}
                      disabled={!input.trim() || isSending}
                      aria-label="Send message"
                    >
                      {isSending ? (
                        <Loader2 size={16} className="spin" />
                      ) : (
                        <ArrowUp size={16} />
                      )}
                    </button>
                  </div>
                </div>
                <p className="composer-note">
                  Answers are generated from your indexed PDFs. Verify key details
                  against the cited source pages.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* LIBRARY VIEW */}
        {activeNav === "Library" && (
          <div className="page-scroll">
            <div className="page-container">
              <div className="page-header">
                <div>
                  <span className="empty-kicker">INDEXED COLLECTION</span>
                  <h1 className="page-title">Document library</h1>
                  <p className="page-desc">
                    Browse, preview, or focus conversations on any PDF stored in
                    your ChromaDB workspace.
                  </p>
                </div>
                <div className="page-actions">
                  <button className="secondary-btn" onClick={loadDocuments}>
                    <RefreshCw size={14} />
                    <span>Refresh</span>
                  </button>
                  <button
                    className="primary-btn"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                  >
                    {isUploading ? (
                      <Loader2 size={14} className="spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    <span>{isUploading ? "Indexing…" : "Upload PDF"}</span>
                  </button>
                </div>
              </div>

              <div className="library-toolbar">
                <div className="search-field">
                  <Search size={15} />
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Search documents by filename…"
                  />
                  {docSearch && (
                    <button
                      className="clear-mini-btn"
                      onClick={() => setDocSearch("")}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <span className="library-summary">
                  {filteredDocuments.length} of {documents.length} shown
                </span>
              </div>

              {filteredDocuments.length === 0 ? (
                <div className="panel-empty">
                  <FileText size={22} />
                  <strong>
                    {documents.length === 0
                      ? "Your library is empty"
                      : "No documents match your search"}
                  </strong>
                  <span>
                    {documents.length === 0
                      ? "Drag and drop a PDF anywhere on the page or click Upload PDF."
                      : "Try a different filename query."}
                  </span>
                </div>
              ) : (
                <div className="library-list">
                  {filteredDocuments.map((doc) => (
                    <div className="library-row" key={doc.name}>
                      <div className="library-doc-icon">
                        <FileText size={18} />
                      </div>
                      <div className="library-doc-meta">
                        <strong title={doc.name}>{doc.name}</strong>
                        <span>
                          {doc.size}
                          {doc.chunks != null ? ` · ${doc.chunks} indexed chunks` : ""}
                        </span>
                      </div>
                      <span className="indexed-tag">
                        <Check size={12} />
                        {doc.status}
                      </span>
                      <div className="library-row-actions">
                        <button
                          className="secondary-btn"
                          onClick={() => previewDocument(doc.name)}
                        >
                          <Eye size={14} />
                          <span>Preview</span>
                        </button>
                        <button
                          className="primary-btn subtle"
                          onClick={() => {
                            setSelectedSource(doc.name);
                            setActiveNav("Workspace");
                          }}
                        >
                          <span>Ask</span>
                          <ArrowUpRight size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* HISTORY VIEW */}
        {activeNav === "History" && (
          <div className="page-scroll">
            <div className="page-container">
              <div className="page-header">
                <div>
                  <span className="empty-kicker">TRANSCRIPT</span>
                  <h1 className="page-title">Chat history</h1>
                  <p className="page-desc">
                    Review your saved questions, grounded answers, and source
                    citations stored locally in this browser.
                  </p>
                </div>
                <div className="page-actions">
                  <button className="secondary-btn" onClick={startNewChat}>
                    <Trash2 size={14} />
                    <span>Clear</span>
                  </button>
                  <button
                    className="primary-btn"
                    onClick={() => setActiveNav("Workspace")}
                  >
                    <span>Return to chat</span>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>

              {messages.length === 0 ? (
                <div className="panel-empty">
                  <History size={22} />
                  <strong>No messages yet</strong>
                  <span>Start a conversation in Workspace and it will appear here.</span>
                </div>
              ) : (
                <div className="message-stream history-stream">
                  {messages.map((message, index) => (
                    <article className={`msg-row ${message.role}`} key={index}>
                      {message.role === "user" ? (
                        <div className="user-bubble">{message.content}</div>
                      ) : (
                        <div className="assistant-block">
                          <div className="assistant-meta">
                            <span className="assistant-mark">
                              <BookOpen size={12} />
                            </span>
                            <span className="assistant-label">DocuMind</span>
                          </div>
                          <div
                            className={`assistant-prose ${
                              message.isError ? "error" : ""
                            }`}
                          >
                            {message.content}
                          </div>
                          {message.citations && message.citations.length > 0 && (
                            <div className="inline-citations">
                              {message.citations.map((citation, cIndex) => (
                                <button
                                  key={`${citation.document}-${citation.page ?? citation.chunk ?? cIndex}`}
                                  className="citation-pill"
                                  onClick={() =>
                                    openCitationInInspector(
                                      citation,
                                      message.citations
                                    )
                                  }
                                >
                                  <FileText size={12} />
                                  <span className="cit-doc">
                                    {citation.document}
                                  </span>
                                  <span className="cit-loc">
                                    {citation.page != null
                                      ? `p. ${citation.page}`
                                      : citation.chunk != null
                                        ? `c. ${citation.chunk}`
                                        : "ref"}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SETTINGS VIEW */}
        {activeNav === "Settings" && (
          <div className="page-scroll">
            <div className="page-container narrow">
              <div className="page-header">
                <div>
                  <span className="empty-kicker">PREFERENCES</span>
                  <h1 className="page-title">Settings</h1>
                  <p className="page-desc">
                    Configure appearance, inspect backend status, and manage local
                    workspace history.
                  </p>
                </div>
              </div>

              <div className="settings-card">
                <div className="settings-item">
                  <div>
                    <strong>Appearance</strong>
                    <small>
                      Choose between warm ivory light mode and charcoal dark mode.
                    </small>
                  </div>
                  <button
                    className="secondary-btn"
                    onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                  >
                    {theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
                    <span>{theme === "light" ? "Dark mode" : "Light mode"}</span>
                  </button>
                </div>

                <div className="settings-item">
                  <div>
                    <strong>FastAPI RAG backend</strong>
                    <small>
                      Proxied via Vite at <code>http://127.0.0.1:8000</code> (hybrid
                      BM25 + ChromaDB + Groq).
                    </small>
                  </div>
                  <div className="settings-inline-actions">
                    <span className={`status-chip static ${backendStatus}`}>
                      <span className="status-indicator" />
                      {statusLabel}
                    </span>
                    <button className="icon-btn" onClick={loadDocuments} title="Recheck">
                      <RefreshCw size={14} />
                    </button>
                  </div>
                </div>

                <div className="settings-item">
                  <div>
                    <strong>Conversation storage</strong>
                    <small>
                      {messages.length} saved message{messages.length === 1 ? "" : "s"} in
                      browser localStorage.
                    </small>
                  </div>
                  <button className="secondary-btn danger" onClick={startNewChat}>
                    <Trash2 size={14} />
                    <span>Clear history</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* RIGHT INSPECTOR PANEL: Sources & Inline PDF Preview */}
      <AnimatePresence>
        {inspectorOpen && (
          <motion.aside
            className="inspector"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="inspector-header">
              <div className="inspector-tabs">
                <button
                  className={inspectorTab === "sources" ? "active" : ""}
                  onClick={() => setInspectorTab("sources")}
                >
                  <Quote size={13} />
                  <span>Sources</span>
                  {activeCitations.length > 0 && (
                    <span className="tab-count">{activeCitations.length}</span>
                  )}
                </button>
                <button
                  className={inspectorTab === "preview" ? "active" : ""}
                  onClick={() => setInspectorTab("preview")}
                >
                  <Eye size={13} />
                  <span>PDF</span>
                </button>
              </div>
              <button
                className="icon-btn"
                onClick={() => setInspectorOpen(false)}
                title="Close panel"
                aria-label="Close panel"
              >
                <X size={15} />
              </button>
            </div>

            {inspectorTab === "sources" ? (
              <div className="inspector-body">
                {activeCitations.length === 0 ? (
                  <div className="inspector-empty">
                    <Quote size={20} />
                    <strong>No citations yet</strong>
                    <span>
                      Ask a question in the chat and matched excerpts will appear
                      here for quick verification.
                    </span>
                  </div>
                ) : (
                  <div className="source-list">
                    {activeCitations.map((citation, index) => (
                      <div
                        key={`${citation.document}-${citation.page ?? citation.chunk ?? index}`}
                        className="source-card"
                      >
                        <div className="source-card-head">
                          <span className="source-card-doc" title={citation.document}>
                            <FileText size={13} />
                            <span>{citation.document}</span>
                          </span>
                          <span className="source-card-badge">
                            {citation.page != null
                              ? `Page ${citation.page}`
                              : citation.chunk != null
                                ? `Chunk ${citation.chunk}`
                                : "Source"}
                          </span>
                        </div>
                        {citation.excerpt && (
                          <blockquote className="source-excerpt">
                            {citation.excerpt}
                          </blockquote>
                        )}
                        <div className="source-card-actions">
                          <button
                            onClick={() => openCitationInInspector(citation)}
                          >
                            <Eye size={13} />
                            <span>View inline</span>
                          </button>
                          <a
                            href={buildPdfUrl(citation.document, citation.page)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink size={13} />
                            <span>New tab</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="preview-pane">
                {previewDoc ? (
                  <>
                    <div className="preview-toolbar">
                      <div className="preview-file">
                        <FileText size={13} />
                        <span title={previewDoc}>{previewDoc}</span>
                        {previewPage != null && (
                          <span className="source-card-badge">p. {previewPage}</span>
                        )}
                      </div>
                      <a
                        className="icon-btn"
                        href={buildPdfUrl(previewDoc, previewPage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open PDF in new tab"
                        aria-label="Open PDF in new tab"
                      >
                        <ExternalLink size={14} />
                      </a>
                    </div>
                    <iframe
                      key={`${previewDoc}::${previewPage ?? "top"}`}
                      className="pdf-frame"
                      src={buildPdfUrl(previewDoc, previewPage)}
                      title={`Preview of ${previewDoc}`}
                    />
                  </>
                ) : (
                  <div className="inspector-empty">
                    <FileText size={20} />
                    <strong>Select a PDF to preview</strong>
                    <span>
                      Click a citation chip or the eye icon next to any document.
                    </span>
                    {documents.length > 0 && (
                      <div className="quick-preview-list">
                        {documents.slice(0, 4).map((doc) => (
                          <button
                            key={doc.name}
                            onClick={() => previewDocument(doc.name)}
                          >
                            <FileText size={13} />
                            <span>{doc.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
