import React, { useEffect, useState, useRef } from "react";
import {
  GitFork,
  Github,
  ArrowRight,
  ArrowUpRight,
  ArrowUp,
  CodeXml,
  Layers,
  FileCode2,
  MessagesSquare,
  LoaderCircle,
  History,
  RefreshCw,
  X,
  Trash2,
  Plus,
  Search,
  GitBranch,
  Star,
  ChevronRight,
} from "lucide-react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { api, analyze } from "./api";

const items = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
function show(x) {
  if (x == null) return "";
  if (Array.isArray(x)) return x.map(show).filter(Boolean).join(", ");
  if (typeof x !== "object") return String(x);
  return show(
    x.name ??
      x.title ??
      x.label ??
      x.path ??
      x.file ??
      x.message ??
      JSON.stringify(x),
  );
}
const base = (id) => "/repositories/" + encodeURIComponent(id);
function Tags({ values }) {
  return (
    <div className="tags">
      {items(values).map((v, i) => (
        <span key={i} title={show(v?.evidence)}>
          {show(v)}
        </span>
      ))}
    </div>
  );
}
function Text({ value }) {
  return (
    <div className="md">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          img: () => null,
          a: ({ children, href }) =>
            /^https?:\/\//.test(href) ? (
              <a target="_blank" rel="noopener noreferrer" href={href}>
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {show(value)}
      </Markdown>
    </div>
  );
}
function Overview({ data }) {
  const r = data.report || {};
  return (
    <section className="card">
      <div className="row">
        <h2>Overview</h2>
        <small>{r.ai_enabled ? "AI summary" : "Source analysis"}</small>
      </div>
      <Text value={r.summary} />
      {[
        ["Languages", data.languages],
        ["Technologies", r.technologies],
        ["Entry points", r.entry_points],
        ["Modules", r.modules],
        ["Features", r.features],
        ["Setup notes", r.setup?.notes],
      ].map(
        ([label, values]) =>
          items(values).length > 0 && (
            <div key={label}>
              <h3>{label}</h3>
              <Tags values={values} />
            </div>
          ),
      )}
      {items(r.limitations).map((v, i) => (
        <p className="note" key={i}>
          {show(v)}
        </p>
      ))}
    </section>
  );
}
function Files({ data, path, open }) {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  useEffect(() => {
    if (!path) return;
    const c = new AbortController();
    setSource("Opening…");
    api(
      base(data.id) + "/files?path=" + encodeURIComponent(path),
      null,
      c.signal,
    )
      .then((x) => setSource(show(x.content)))
      .catch((e) => {
        if (!c.signal.aborted) setSource(e.message);
      });
    return () => c.abort();
  }, [data.id, path]);
  const filtered = items(data.files).filter((x) =>
    show(x).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section className="card files">
      {path ? (
        <>
          <div className="row">
            <code>{show(path)}</code>
            <button onClick={() => open("")} aria-label="Close file">
              <X />
            </button>
          </div>
          <pre>
            {source.split("\n").map((line, i) => (
              <div key={i}>
                <em>{i + 1}</em>
                {line}
              </div>
            ))}
          </pre>
        </>
      ) : (
        <>
          <div className="filter">
            <Search />
            <input
              placeholder="Filter indexed files"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {!filtered.length && <p>No matching files.</p>}
          {filtered.map((f, i) => (
            <button className="file" key={i} onClick={() => open(show(f))}>
              <FileCode2 />
              {show(f)}
              <ChevronRight />
            </button>
          ))}
        </>
      )}
    </section>
  );
}
function Chat({ id, open, mode }) {
  const [question, setQuestion] = useState(""),
    [messages, setMessages] = useState([]),
    [chats, setChats] = useState([]);
  const [session, setSession] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const box = useRef(),
    controller = useRef();
  const route = base(id) + "/chats";
  const refresh = (signal) =>
    api(route, null, signal).then((r) => setChats(items(r.items)));
  useEffect(() => {
    const c = new AbortController();
    controller.current = c;
    refresh(c.signal).catch((e) => {
      if (!c.signal.aborted) setError(e.message);
    });
    return () => c.abort();
  }, [id]);
  useEffect(() => {
    box.current.scrollTop = box.current.scrollHeight;
  }, [messages, busy]);
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError("");
    const signal = controller.current.signal;
    try {
      await fn(signal);
    } catch (e) {
      if (!signal.aborted) setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function select(value) {
    run(async (signal) => {
      const m = value ? await api(route + "/" + value, null, signal) : null;
      setMessages(items(m?.messages));
      setSession(value);
      setQuestion("");
    });
  }
  function ask(e) {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 2 || busy) return;
    run(async (signal) => {
      const result = await api(
        base(id) + "/chat",
        { question: q, chat_id: session || null, stream: false },
        signal,
      );
      setMessages([
        ...messages,
        { role: "user", content: q },
        {
          role: "assistant",
          content: result.answer,
          citations: result.citations,
        },
      ]);
      setQuestion("");
      setSession(result.chat_id);
      await refresh(signal);
    });
  }
  return (
    <section className="card chat">
      <div className="row">
        <h2>Ask RepoMind</h2>
        <small>{mode === "hybrid" ? "Hybrid search" : "Keyword search"}</small>
      </div>
      <div className="toolbar">
        <History />
        <select
          aria-label="Conversation"
          disabled={busy}
          value={session}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">New conversation</option>
          {chats.map((c) => (
            <option key={c.id} value={c.id}>
              {show(c.title)}
            </option>
          ))}
        </select>
        <button
          disabled={busy}
          aria-label="New chat"
          onClick={() => select("")}
        >
          <Plus />
        </button>
        {session && (
          <button
            disabled={busy}
            aria-label="Delete chat"
            onClick={() =>
              confirm("Delete this conversation?") &&
              run(async (signal) => {
                await api(route + "/" + session, null, signal, "DELETE");
                setMessages([]);
                setSession("");
                await refresh(signal);
              })
            }
          >
            <Trash2 />
          </button>
        )}
      </div>
      <div className="thread" ref={box}>
        {!messages.length && !busy && (
          <div className="empty">
            <MessagesSquare />
            <h2>Explore the code</h2>
            <p>Ask a question or pick a starting point.</p>
            {[
              "What does the README say?",
              "Where does the application start?",
              "Which dependencies are used?",
            ].map((q) => (
              <button
                className="suggestion"
                key={q}
                onClick={() => setQuestion(q)}
              >
                {q}
                <ArrowUpRight />
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <article key={i} className={m.role === "user" ? "user" : ""}>
            <b>{m.role === "user" ? "You" : "RepoMind"}</b>
            <Text value={m.content} />
            {items(m.citations).map((c, j) => (
              <button className="cite" key={j} onClick={() => open(c.path)}>
                {show(c.path)} · L{show(c.start_line)}–{show(c.end_line)}
              </button>
            ))}
          </article>
        ))}
        {busy && <LoaderCircle className="spin" />}
      </div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={ask} className="compose">
        <input
          aria-label="Question"
          placeholder="Ask about this repository…"
          value={question}
          maxLength={1500}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={busy}
        />
        <button
          className="primary"
          aria-label="Send"
          disabled={busy || question.trim().length < 2}
        >
          <ArrowUp />
        </button>
      </form>
    </section>
  );
}
export default function App() {
  const [url, setUrl] = useState(""),
    [data, setData] = useState(null),
    [recent, setRecent] = useState([]);
  const [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [ready, setReady] = useState(null);
  const [tab, setTab] = useState("Overview"),
    [path, setPath] = useState("");
  const active = useRef(null);
  function cancel() {
    active.current?.abort();
    active.current = null;
    setProgress("");
  }
  useEffect(() => {
    const c = new AbortController();
    api("/ready", null, c.signal)
      .then(setReady)
      .catch(() => {
        if (!c.signal.aborted) setReady(false);
      });
    api("/repositories", null, c.signal)
      .then((r) => setRecent(items(r.items)))
      .catch(() => {});
    return () => {
      c.abort();
      active.current?.abort();
    };
  }, []);
  async function load(id, force = false) {
    if (active.current) return;
    const value = url.trim();
    setError("");
    if (
      !id &&
      !/^https:\/\/(www\.)?github\.com\/[\w-]+\/[\w.-]+\/?$/i.test(value)
    ) {
      setError("Enter a public URL like https://github.com/owner/repository");
      return;
    }
    const c = new AbortController();
    active.current = c;
    setProgress(id ? "Opening repository" : "Starting analysis");
    try {
      const key = id || (await analyze(value, force, setProgress, c.signal));
      const d = await api(base(key), null, c.signal);
      if (c.signal.aborted) return;
      setData(d);
      setUrl(d.repository.html_url);
      setPath("");
      setTab("Overview");
      setRecent((prev) => [d.repository, ...prev.filter((x) => x.id !== d.id)]);
    } catch (e) {
      if (!c.signal.aborted) setError(e.message);
    } finally {
      if (active.current === c) {
        active.current = null;
        setProgress("");
      }
    }
  }
  const repo = data?.repository;
  const home = () => {
    cancel();
    setData(null);
    setError("");
    setUrl("");
  };
  return (
    <>
      <header>
        <button className="logo" onClick={home}>
          <span>
            <GitFork />
          </span>
          RepoMind <i>AI</i>
        </button>
        <div className="status">
          <span className={ready ? "live" : ""} />
          {ready === null
            ? "Connecting"
            : ready === false
              ? "API offline"
              : ready.llm_configured
                ? "AI configured"
                : "Source mode"}
        </div>
        {data && (
          <button className="secondary" onClick={home}>
            <Plus />
            New analysis
          </button>
        )}
      </header>
      <main>
        {!data ? (
          <div className="landing">
            <div className="eyebrow">
              <GitBranch /> GitHub repository explorer
            </div>
            <h1>
              Understand a repo
              <br />
              <strong>from the inside.</strong>
            </h1>
            <p>
              Map the stack, read the source and ask questions with file
              citations.
            </p>
            <form
              className="bar"
              onSubmit={(e) => {
                e.preventDefault();
                load();
              }}
            >
              <Github />
              <input
                aria-label="Repository URL"
                placeholder="https://github.com/owner/repository"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={!!progress}
              />
              <button className="primary" disabled={!!progress}>
                Analyze <ArrowRight />
              </button>
            </form>
            <div className="samples">
              Try{" "}
              {[
                "octocat/Hello-World",
                "pallets/click",
                "expressjs/express",
              ].map((x) => (
                <button
                  key={x}
                  disabled={!!progress}
                  onClick={() => setUrl("https://github.com/" + x)}
                >
                  {x}
                </button>
              ))}
            </div>
            {ready?.llm_configured && (
              <p className="privacy">
                Selected public source excerpts and questions go to your
                configured AI provider.
              </p>
            )}
          </div>
        ) : (
          <div className="title">
            <div>
              <h2>
                <Github />
                {show(repo.full_name)}
              </h2>
              <div className="meta">
                <GitBranch />
                {show(repo.default_branch)} ·{" "}
                {show(repo.commit_sha).slice(0, 7)} <Star />
                {show(repo.stars)} · {items(data.files).length} files indexed
              </div>
            </div>
            <button
              className="secondary"
              disabled={!!progress}
              onClick={() => load(null, true)}
            >
              <RefreshCw />
              Reindex
            </button>
          </div>
        )}
        {progress && (
          <div role="status">
            <LoaderCircle className="spin" />
            {show(progress)}
            <button onClick={cancel}>Stop waiting</button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {data ? (
          <div className="workspace">
            <div className="left">
              <nav>
                {["Overview", "Files"].map((t) => (
                  <button
                    key={t}
                    className={tab === t ? "selected" : ""}
                    onClick={() => {
                      setTab(t);
                      setPath("");
                    }}
                  >
                    {t === "Overview" ? <Layers /> : <CodeXml />}
                    {t}
                  </button>
                ))}
              </nav>
              {tab === "Overview" ? (
                <Overview data={data} />
              ) : (
                <Files data={data} path={path} open={setPath} />
              )}
            </div>
            <Chat
              key={data.id}
              id={data.id}
              mode={data.report?.search_mode}
              open={(p) => {
                setPath(p);
                setTab("Files");
                if (innerWidth < 820) scrollTo(0, 0);
              }}
            />
          </div>
        ) : (
          <div className="bottom">
            {recent.length ? (
              <>
                <h3>Recent repositories</h3>
                {recent.slice(0, 5).map((r) => (
                  <button
                    key={r.id}
                    disabled={!!progress}
                    className="file"
                    onClick={() => load(r.id)}
                  >
                    <Github />
                    {show(r.full_name)}{" "}
                    <code>{show(r.commit_sha).slice(0, 7)}</code>
                    <ChevronRight />
                  </button>
                ))}
              </>
            ) : (
              <div className="features">
                {[
                  [
                    Layers,
                    "Stack overview",
                    "Languages, frameworks and modules",
                  ],
                  [
                    FileCode2,
                    "Source explorer",
                    "Search indexed files with line numbers",
                  ],
                  [
                    MessagesSquare,
                    "Repository chat",
                    "Trace answers back to the code",
                  ],
                ].map(([Icon, title, desc]) => (
                  <div key={title}>
                    <Icon />
                    <h2>{title}</h2>
                    <p>{desc}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}
