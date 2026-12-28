const http = require("http");
const fs = require("fs");
const crypto = require("crypto");

const { PANEL_PASSWORD, EA_KEY, PORT = 3000 } = process.env;
if (!PANEL_PASSWORD || !EA_KEY) throw new Error("Set PANEL_PASSWORD and EA_KEY on Render");

const CHOICES = ["off", "mine", "crt", "scalper", "grid"];
// want starts empty so a server restart never makes the EA close trades
const state = { want: "", running: "off", seen: 0 };

const same = (a, b) => {
  const h = (x) => crypto.createHash("sha256").update(String(x)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};

function send(res, code, body, type = "text/plain", extra = {}) {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", ...extra });
  res.end(body);
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");

  if (url.pathname === "/ea") {           // the EA asks what to run
    if (!same(url.searchParams.get("key"), EA_KEY)) return send(res, 403, "no");
    const running = url.searchParams.get("running");
    if (CHOICES.includes(running)) Object.assign(state, { running, seen: Date.now() });
    return send(res, 200, state.want);
  }

  // Everything else needs the password (any user name)
  const auth = Buffer.from((req.headers.authorization || "").slice(6), "base64").toString();
  if (!same(auth.slice(auth.indexOf(":") + 1), PANEL_PASSWORD))
    return send(res, 401, "Password needed", "text/plain", { "WWW-Authenticate": 'Basic realm="Bot Control"' });

  if (req.method === "GET" && url.pathname === "/")
    return send(res, 200, fs.readFileSync(__dirname + "/index.html"), "text/html; charset=utf-8");
  if (req.method === "GET" && url.pathname === "/state")
    return send(res, 200, JSON.stringify({ ...state, online: Date.now() - state.seen < 15000 }), "application/json");
  if (req.method === "GET" && url.pathname === "/bot.png" && fs.existsSync(__dirname + "/bot.png"))
    return send(res, 200, fs.readFileSync(__dirname + "/bot.png"), "image/png");
  if (req.method === "POST" && url.pathname === "/set") {
    const s = url.searchParams.get("s");
    if (req.headers["x-panel"] !== "1" || !CHOICES.includes(s)) return send(res, 403, "no");
    state.want = s;
    return send(res, 200, "ok");
  }
  send(res, 404, "not found");
}).listen(PORT, "0.0.0.0", () => console.log("Panel running on port " + PORT));
