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
  Copy,
  Menu,
  Square,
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
import { api, analyze, streamAnswer } from "./api";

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
function Files({ data, path, open, range }) {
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
  useEffect(() => {
    if (range && source)
      document
        .querySelector(".files .focusLine")
        ?.scrollIntoView({ block: "center" });
  }, [range, source]);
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
              <div
                key={i}
                className={
                  range && i + 1 >= range.start_line && i + 1 <= range.end_line
                    ? "focusLine"
                    : ""
                }
              >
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
function Chat({ data, home, ai, reindex, progress, error, cancel }) {
  const route = base(data.id);
  const [view, setView] = useState("Chat"),
    [drawer, setDrawer] = useState(false);
  const [path, setPath] = useState(""),
    [range, setRange] = useState(null);
  const [session, setSession] = useState(""),
    [chats, setChats] = useState([]),
    [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState(""),
    [busy, setBusy] = useState(false),
    [stage, setStage] = useState("");
  const [warning, setWarning] = useState(""),
    [retry, setRetry] = useState(""),
    [copied, setCopied] = useState(-1);
  const request = useRef(null),
    box = useRef(null),
    editor = useRef(null),
    pin = useRef(true),
    historyReq = useRef(null);
  const repo = data.repository;
  function browse(p = "", c = null) {
    setPath(p);
    setRange(c);
    setView("Files");
    setDrawer(false);
  }
  function refresh() {
    historyReq.current?.abort();
    const c = new AbortController();
    historyReq.current = c;
    api(route + "/chats", null, c.signal)
      .then((r) => {
        if (!c.signal.aborted) setChats(items(r.items));
      })
      .catch((e) => {
        if (!c.signal.aborted) setWarning(e.message);
      });
  }
  useEffect(() => {
    refresh();
    function escape(e) {
      if (e.key === "Escape") setDrawer(false);
    }
    window.addEventListener("keydown", escape);
    return () => {
      request.current?.abort();
      historyReq.current?.abort();
      window.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => {
    if (box.current && pin.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [messages, stage, view]);
  useEffect(() => {
    if (editor.current) {
      editor.current.style.height = "auto";
      editor.current.style.height =
        Math.min(160, editor.current.scrollHeight) + "px";
    }
  }, [question, view]);
  async function select(id) {
    if (request.current) return;
    setDrawer(false);
    setView("Chat");
    setWarning("");
    setRetry("");
    setCopied(-1);
    const c = new AbortController();
    request.current = c;
    setBusy(true);
    try {
      const result = id
        ? await api(route + "/chats/" + id, null, c.signal)
        : null;
      pin.current = true;
      setMessages(items(result?.messages));
      setSession(id);
      setQuestion("");
    } catch (e) {
      if (!c.signal.aborted) setWarning(e.message);
    } finally {
      request.current = null;
      setBusy(false);
      editor.current?.focus();
    }
  }
  async function remove(id) {
    if (busy || !confirm("Delete this conversation?")) return;
    try {
      await api(route + "/chats/" + id, null, null, "DELETE");
      if (session === id) select("");
      refresh();
    } catch (e) {
      setWarning(e.message);
    }
  }
  async function send(text, again = false) {
    const q = text.trim();
    if (request.current || q.length < 2) return;
    const c = new AbortController();
    request.current = c;
    setBusy(true);
    setStage("Connecting…");
    setWarning("");
    setRetry("");
    setQuestion("");
    setCopied(-1);
    const before = again ? messages.slice(0, -2) : messages;
    const list = [...before, { role: "user", content: q }];
    let answer = "",
      finished = false;
    pin.current = true;
    setMessages([...list, { role: "assistant", content: "" }]);
    try {
      await streamAnswer(
        route + "/chat",
        { question: q, chat_id: session || null },
        c.signal,
        (event) => {
          if (event.chat_id) setSession(event.chat_id);
          if (event.stage) setStage(event.stage);
          if (event.delta) {
            answer += event.delta;
            setStage("");
          }
          if (event.done) finished = true;
          if (event.delta || event.done)
            setMessages([
              ...list,
              {
                role: "assistant",
                content: answer,
                citations: event.citations,
                uncertainty: event.uncertainty,
                mode: event.mode,
              },
            ]);
        },
      );
      if (!finished || !answer.trim())
        throw new Error("No answer came back. Please retry.");
      refresh();
    } catch (e) {
      const note = c.signal.aborted ? "Response stopped." : e.message;
      setMessages([
        ...list,
        { role: "assistant", content: answer, uncertainty: note, failed: true },
      ]);
      setRetry(q);
    } finally {
      request.current = null;
      setStage("");
      setBusy(false);
      if (document.activeElement === document.body) editor.current?.focus();
    }
  }
  const prompts = [
    "What does this project do?",
    "Where does the application start?",
    "Which dependencies are used?",
  ];
  return (
    <div className={"studio " + (drawer ? "opened" : "")}>
      {drawer && (
        <button
          className="shade"
          aria-label="Close sidebar"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside>
        <button className="logo" onClick={home}>
          <span>
            <GitFork />
          </span>
          RepoMind <i>AI</i>
        </button>
        <button
          className="newThread"
          disabled={busy}
          onClick={() => select("")}
        >
          <Plus />
          New chat
        </button>
        <h3>Repository</h3>
        {["Chat", "Overview", "Files"].map((label, i) => (
          <button
            className={view === label ? "chosen" : ""}
            key={label}
            onClick={() => {
              setDrawer(false);
              if (label === "Files") browse();
              else setView(label);
            }}
          >
            {[<MessagesSquare />, <Layers />, <FileCode2 />][i]}
            {label}
          </button>
        ))}
        <h3>Conversations</h3>
        <div className="past">
          {!chats.length && <p>Your chats will appear here.</p>}
          {chats.map((chat) => (
            <div key={chat.id} className={session === chat.id ? "chosen" : ""}>
              <button
                disabled={busy}
                onClick={() => select(chat.id)}
                title={show(chat.title)}
              >
                <span>{show(chat.title)}</span>
              </button>
              <button
                disabled={busy}
                aria-label="Delete conversation"
                onClick={() => remove(chat.id)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
        <button onClick={home}>
          <Github />
          Switch repository
        </button>
      </aside>
      <div className="surface">
        <div className="top">
          <button
            aria-label="Open sidebar"
            className="hamb"
            onClick={() => setDrawer(true)}
          >
            <Menu />
          </button>
          <div className="repoName">
            <span>{show(repo.full_name)}</span>
            <code>
              {show(repo.default_branch)} · {items(data.files).length} indexed
            </code>
          </div>
          <div className="indication">
            {ai ? "AI configured" : "Source mode"}
          </div>
          {view !== "Chat" && (
            <button className="tochat" onClick={() => setView("Chat")}>
              <MessagesSquare />
              Chat
            </button>
          )}
          <button
            aria-label="New chat"
            className="hamb"
            disabled={busy}
            onClick={() => select("")}
          >
            <Plus />
          </button>
        </div>
        {progress && (
          <div role="status">
            {show(progress)}
            <button onClick={cancel}>Stop waiting</button>
          </div>
        )}
        {(error || warning) && <div role="alert">{error || warning}</div>}
        {view === "Chat" ? (
          <>
            <div
              className="transcript"
              ref={box}
              onScroll={(e) => {
                const b = e.currentTarget;
                pin.current =
                  b.scrollHeight - b.scrollTop - b.clientHeight < 100;
              }}
            >
              <div className="measure" role="log" aria-label="Conversation">
                {!messages.length && (
                  <div className="welcome">
                    <div className="mark">
                      <GitFork />
                    </div>
                    <h1>
                      Ask about <strong>{show(repo.name)}</strong>
                    </h1>
                    <p>
                      Explore the code in English or Hinglish. Open a source to
                      check the answer.
                    </p>
                    <div className="starters">
                      {prompts.map((q, i) => (
                        <button key={q} onClick={() => send(q)} disabled={busy}>
                          {[<Layers />, <CodeXml />, <GitBranch />][i]}
                          {q}
                          <ArrowUpRight />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <div className="bubble" key={i}>
                      {show(m.content)}
                    </div>
                  ) : (
                    <div className="reply" key={i}>
                      <div className="author">
                        <GitFork /> RepoMind{" "}
                        {m.mode === "fallback" && <small>Source answer</small>}
                      </div>
                      {m.content && <Text value={m.content} />}
                      {m.uncertainty && (
                        <div className="reason">{show(m.uncertainty)}</div>
                      )}
                      {items(m.citations).length > 0 && (
                        <div className="sources">
                          {items(m.citations).map((c, j) => (
                            <button
                              key={j}
                              className="cite"
                              onClick={() => browse(c.path, c)}
                            >
                              <FileCode2 />
                              {show(c.path)} · L{show(c.start_line)}–
                              {show(c.end_line)}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="actions">
                        {m.content && (
                          <button
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(m.content);
                                setCopied(i);
                              } catch {
                                setWarning(
                                  "Select the answer text to copy it.",
                                );
                              }
                            }}
                          >
                            <Copy />
                            {copied === i ? "Copied" : "Copy"}
                          </button>
                        )}
                        {i === messages.length - 1 &&
                          !busy &&
                          (retry || (ai && m.uncertainty)) && (
                            <button
                              onClick={() =>
                                send(
                                  retry || messages[i - 1]?.content || "",
                                  true,
                                )
                              }
                            >
                              <RefreshCw />
                              Retry
                            </button>
                          )}
                      </div>
                    </div>
                  ),
                )}
                {stage && (
                  <div className="working">
                    <LoaderCircle className="spin" />
                    {stage}
                  </div>
                )}
              </div>
            </div>
            <div className="foot">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(question);
                }}
              >
                <textarea
                  ref={editor}
                  rows="1"
                  maxLength="1500"
                  aria-label="Question"
                  placeholder="Ask about this repository…"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      send(question);
                    }
                  }}
                />
                {busy ? (
                  <button
                    type="button"
                    key="stop"
                    aria-label="Stop response"
                    onClick={() => request.current?.abort()}
                  >
                    <Square />
                  </button>
                ) : (
                  <button
                    key="send"
                    disabled={question.trim().length < 2}
                    aria-label="Send"
                  >
                    <ArrowUp />
                  </button>
                )}
              </form>
              <div className="hint">
                {data.report?.search_mode === "hybrid"
                  ? "Hybrid search"
                  : "Keyword search"}{" "}
                ·{" "}
                {ai
                  ? "Verify important answers against the files."
                  : "Local answers · Add a Groq key for AI chat."}
              </div>
            </div>
          </>
        ) : (
          <div className="inspector">
            <div className="row">
              <button onClick={() => setView("Chat")}>← Back to chat</button>
              <button disabled={busy || !!progress} onClick={reindex}>
                <RefreshCw /> Reindex
              </button>
            </div>
            {view === "Overview" ? (
              <Overview data={data} />
            ) : (
              <Files data={data} path={path} open={browse} range={range} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
export default function App() {
  const [url, setUrl] = useState(""),
    [data, setData] = useState(null),
    [recent, setRecent] = useState([]);
  const [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [ready, setReady] = useState(null);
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
  const home = () => {
    cancel();
    setData(null);
    setError("");
    setUrl("");
  };
  if (data)
    return (
      <Chat
        key={data.id}
        data={data}
        home={home}
        ai={ready?.llm_configured}
        progress={progress}
        error={error}
        cancel={cancel}
        reindex={() => load(null, true)}
      />
    );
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
      </header>
      <main>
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
            {["octocat/Hello-World", "pallets/click", "expressjs/express"].map(
              (x) => (
                <button
                  key={x}
                  disabled={!!progress}
                  onClick={() => setUrl("https://github.com/" + x)}
                >
                  {x}
                </button>
              ),
            )}
          </div>
          {ready?.llm_configured && (
            <p className="privacy">
              Selected public source excerpts and questions go to your
              configured AI provider.
            </p>
          )}
        </div>
        {progress && (
          <div role="status">
            <LoaderCircle className="spin" />
            {show(progress)}
            <button onClick={cancel}>Stop waiting</button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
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
                [Layers, "Stack overview", "Languages, frameworks and modules"],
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
      </main>
    </>
  );
}
