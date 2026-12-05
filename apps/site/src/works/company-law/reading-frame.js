// Each trusted srcdoc gets a new token. A replacement document can keep the
// same WindowProxy, so it cannot obtain state merely by sending a ready event.
function connectCompanyReadingFrame(frame, childScript, { onReturn, timeout = 3500 } = {}) {
  const channel = "3dsl-company-reading-frame";
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
  const unavailable = () => new Error("詳細画面に接続できません。読み込み後にもう一度お試しください。");
  let port = null;
  let pending = null;
  let closed = false;
  let sequence = 0;

  function receiveReady(event) {
    const data = event.data;
    if (event.source !== frame.contentWindow || data?.channel !== channel || data?.action !== "ready") return;
    if (closed || port || data.token !== token || event.ports.length !== 1) {
      for (const incoming of event.ports) incoming.close();
      return;
    }
    port = event.ports[0];
    window.removeEventListener("message", receiveReady);
    port.onmessage = ({data: reply}) => {
      if (closed || reply?.channel !== channel) return;
      if (reply.action === "return") {
        onReturn?.(reply.route);
        return;
      }
      if (!pending || reply.id !== pending.id || reply.action !== pending.action) return;
      const task = pending;
      pending = null;
      clearTimeout(task.timer);
      if (reply.ok === true) task.resolve(reply.value);
      else task.reject(new Error(typeof reply.error === "string" ? reply.error.slice(0, 200) : unavailable().message));
    };
    sendPending();
  }

  function sendPending() {
    if (!port || !pending || pending.sent) return;
    const {id, action, value} = pending;
    pending.sent = true;
    try {
      port.postMessage({channel, id, action, value});
    } catch (error) {
      const task = pending;
      pending = null;
      clearTimeout(task.timer);
      task.reject(error);
    }
  }

  function request(action, value) {
    if (closed || pending) return Promise.reject(unavailable());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending = null;
        reject(unavailable());
      }, timeout);
      pending = {id: ++sequence, action, value, resolve, reject, timer, sent: false};
      sendPending();
    });
  }

  window.addEventListener("message", receiveReady);
  return {
    append(html) {
      const script = "<script>(()=>{const readingFrameToken=" + JSON.stringify(token) +
        ";const serveCompanyReadingFrame=" + serveCompanyReadingFrame.toString() + ";\n" +
        childScript + "\n})();<" + "/script>";
      // The parent does not send the token in a message to a navigated child.
      return html.replace(/<\/html>\s*$/i, () => script + "</html>");
    },
    capture: () => request("capture"),
    restore: value => request("restore", value),
    close() {
      closed = true;
      window.removeEventListener("message", receiveReady);
      port?.close();
      port = null;
      if (pending) {
        clearTimeout(pending.timer);
        pending.reject(unavailable());
        pending = null;
      }
    },
  };
}

function serveCompanyReadingFrame(token, state) {
  const channel = "3dsl-company-reading-frame";
  const connection = new MessageChannel();
  const port = connection.port1;
  port.onmessage = async ({data: request}) => {
    if (request?.channel !== channel || !Number.isSafeInteger(request.id)) return;
    const {id, action} = request;
    if (action !== "capture" && action !== "restore") return;
    try {
      const value = action === "capture" ? await state.capture() : await state.restore(request.value);
      port.postMessage({channel, id, action, ok: true, value});
    } catch (error) {
      port.postMessage({channel, id, action, ok: false,
        error: error instanceof Error ? error.message : "保存した詳細画面を読み込めません。"});
    }
  };
  window.addEventListener("pagehide", event => { if (!event.persisted) port.close(); });
  parent.postMessage({channel, action: "ready", token}, "*", [connection.port2]);
  return route => port.postMessage({channel, action: "return", route});
}
