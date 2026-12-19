export const API = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export async function api(path, body, signal, method = body ? "POST" : "GET") {
  const timeout = AbortSignal.timeout(90000);
  const response = await fetch(API + "/api/v1" + path, {
    method,
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch((error) => {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach " + API + ". Check the server, network and CORS settings.",
    );
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const detail = data?.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : detail?.[0]?.msg ||
            "Unexpected API response (" + response.status + ")",
    );
  }
  return data;
}

export async function analyze(url, force, progress, signal) {
  const { job_id } = await api(
    "/analyze",
    { repository_url: url, force },
    signal,
  );
  if (!job_id) throw new Error("The server did not return a job ID.");
  let failures = 0;
  for (let i = 0; i < 400; i++) {
    let job;
    try {
      job = await api("/jobs/" + job_id, null, signal);
      failures = 0;
    } catch (error) {
      if (signal.aborted || ++failures > 3) throw error;
      job = { progress: "Reconnecting to the analysis server…" };
    }
    if (job.status === "failed")
      throw new Error(job.error || "Analysis failed.");
    if (job.state === "completed" || job.status === "succeeded")
      return job.repository_id;
    progress(job.progress);
    await new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", stop);
        resolve();
      }, 1500);
      function stop() {
        clearTimeout(timer);
        reject(signal.reason);
      }
      signal.addEventListener("abort", stop, { once: true });
    });
  }
  throw new Error(
    "Analysis is still running. Check recent repositories in a few minutes.",
  );
}

export async function streamAnswer(path, body, signal, receive) {
  const timer = new AbortController();
  const deadline = setTimeout(() => timer.abort(), 75000);
  try {
    const result = await fetch(API + "/api/v1" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      signal: AbortSignal.any([signal, timer.signal]),
      body: JSON.stringify({ ...body, stream: true }),
    });
    if (!result.ok) {
      const payload = await result.json().catch(() => ({}));
      const detail = payload.detail;
      throw new Error(
        typeof detail === "string"
          ? detail
          : detail?.[0]?.msg ||
              "Server error (" + result.status + "). Please retry.",
      );
    }
    if (!result.headers.get("content-type")?.includes("text/event-stream")) {
      const item = await result.json();
      if (!item.answer)
        throw new Error("The server returned an empty response.");
      receive({ ...item, delta: item.answer, done: true });
      return;
    }
    const reader = result.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += value || "";
        const lines = buffer.split(/\r?\n/);
        buffer = done ? "" : lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5));
          if (event.error) throw new Error(event.error);
          receive(event);
          if (event.done) return;
        }
        if (done)
          throw new Error(
            "Connection ended early. Retry to get the complete answer.",
          );
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  } catch (e) {
    if (timer.signal.aborted)
      throw new Error(
        "No complete response in 75 seconds. Retry or check the API server.",
      );
    if (e instanceof TypeError && !signal.aborted)
      throw new Error(
        "Cannot reach the API. Check your backend and network, then retry.",
      );
    throw e;
  } finally {
    clearTimeout(deadline);
  }
}
