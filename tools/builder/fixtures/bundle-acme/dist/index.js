"use strict";
// Hand-written stand-in for a tsdown CJS bundle of a Spectral component (invented "acme" component).
Object.defineProperty(exports, "__esModule", { value: true });

const connectionInputs = [
  { key: "baseUrl", label: "Base URL", type: "string", required: true, comments: "API base URL", default: "https://api.example.test" },
  { key: "apiKey", label: "API key", type: "password", required: true, comments: "Key for the API", default: undefined },
];

// Probe-test actions: one clean, one that logs its connection, one that logs the response body on debug,
// one that calls a URL its probe does not mock.
const connectionInput = { key: "connection", label: "Connection", type: "connection", required: true, comments: "", default: undefined };
const idInput = { key: "id", label: "Id", type: "string", required: true, comments: "Thing id", default: "" };
const authHeader = (connection) => "Basic " + Buffer.from("user:" + connection.fields.apiKey).toString("base64");
async function call(connection, path) {
  const res = await fetch(connection.fields.baseUrl + path, { headers: { Authorization: authHeader(connection) } });
  const body = await res.json();
  if (!res.ok) throw new Error("request failed with status " + res.status);
  return body;
}
const probeAction = (key, label, inputs, perform) => ({ key, display: { label, description: label }, inputs, perform });
// Mimics Spectral's perform wrapper, which sets context.debug from context.globalDebug.
const withDebug = (perform) => (ctx, p) => perform({ ...ctx, debug: { enabled: Boolean(ctx.globalDebug) } }, p);
const key = (p) => p.connection.fields.apiKey;
// The *Leak*/*Error* actions succeed for id "ok" and misbehave otherwise.
const leaky = (k, perform) => probeAction(k, k, [connectionInput, idInput], perform);

exports.default = {
  key: "acme",
  public: false,
  display: { label: "Acme", description: "Acme test component", iconPath: "icon.png" },
  connections: [
    { key: "acmeApiKey", label: "Acme API key", comments: "Connect with an API key", iconPath: undefined, avatarIconPath: undefined, inputs: connectionInputs },
  ],
  actions: {
    ping: {
      key: "ping",
      display: { label: "Ping", description: "Checks the API is up" },
      examplePayload: { data: { ok: true } },
      inputs: [
        { key: "connection", label: "Connection", type: "connection", required: true, comments: "", default: undefined },
        { key: "verbose", label: "Verbose", type: "boolean", required: false, comments: "More output", default: "false", clean: (v) => v === "true" },
      ],
      perform: async () => ({ data: { ok: true } }),
    },
    getThing: {
      key: "getThing",
      display: { label: "Get thing", description: "Fetches a thing by id" },
      examplePayload: { data: { id: "t_1" } },
      inputs: [{ key: "id", label: "Id", type: "string", required: true, comments: "Thing id", default: "" }],
      perform: async (_ctx, params) => ({ data: { id: params.id } }),
    },
    probeClean: probeAction("probeClean", "Probe clean", [connectionInput, idInput], async (_ctx, p) => ({
      data: await call(p.connection, "/things/" + encodeURIComponent(p.id)),
    })),
    probeLogsConnection: probeAction("probeLogsConnection", "Probe logs connection", [connectionInput, idInput], async (ctx, p) => {
      ctx.logger.debug("auth", authHeader(p.connection));
      return { data: await call(p.connection, "/things/" + encodeURIComponent(p.id)) };
    }),
    probeDebugBody: probeAction(
      "probeDebugBody",
      "Probe debug body",
      [connectionInput, idInput, { key: "debug", label: "Debug", type: "boolean", required: false, comments: "", default: "false", clean: (v) => v === true || v === "true" }],
      async (_ctx, p) => {
        const body = await call(p.connection, "/things/" + encodeURIComponent(p.id));
        if (p.debug) console.log("response", body);
        return { data: { id: body.id } };
      },
    ),
    probeUnmocked: probeAction("probeUnmocked", "Probe unmocked", [connectionInput], async (_ctx, p) => ({
      data: await call(p.connection, "/unmocked"),
    })),
    probeSpectralDebug: probeAction("probeSpectralDebug", "Probe Spectral debug", [connectionInput, idInput], withDebug(async (ctx, p) => {
      if (ctx.debug.enabled) ctx.logger.info("looking up", p.id);
      if (p.id === "missing") throw new Error("not found");
      return { data: { ok: true } };
    })),
    probeResultLeak: leaky("probeResultLeak", async (_ctx, p) => {
      if (p.id !== "ok") throw new Error("failed");
      return { data: { nested: { list: [{ token: key(p) }] } } };
    }),
    probeBufferResult: leaky("probeBufferResult", async (_ctx, p) => {
      if (p.id !== "ok") throw new Error("failed");
      return { data: Buffer.from("key=" + key(p)), contentType: "text/plain" };
    }),
    probeErrorCredential: leaky("probeErrorCredential", async (_ctx, p) => {
      if (p.id !== "ok") throw new Error("rejected key " + key(p));
      return { data: 1 };
    }),
    probeErrorPii: leaky("probeErrorPii", async (_ctx, p) => {
      if (p.id !== "ok") throw new Error("no thing for " + p.id);
      return { data: 1 };
    }),
    probeErrorDetail: leaky("probeErrorDetail", async (_ctx, p) => {
      if (p.id !== "ok") throw Object.assign(new Error("request failed"), { config: { headers: { Authorization: "Bearer " + key(p) } } });
      return { data: 1 };
    }),
    probeLateLog: leaky("probeLateLog", async (ctx, p) => {
      if (p.id !== "ok") throw new Error("failed");
      setTimeout(() => ctx.logger.info("late", key(p)), 0);
      return { data: 1 };
    }),
    probeEnv: leaky("probeEnv", async (_ctx, p) => {
      if (p.id !== "ok" || process.env.BUILDER_PROBE_ENV_MARKER !== undefined) throw new Error("failed");
      return { data: 1 };
    }),
  },
  dataSources: {},
  triggers: {
    // Succeeds only when x-acme-signature is the hex HMAC of the raw body keyed by the connection's apiKey: its
    // probe needs a `prepare` hook, since the probe puts a fresh canary in apiKey on every run.
    probeSigned: {
      key: "probeSigned",
      display: { label: "Signed webhook", description: "Verifies a signed webhook" },
      inputs: [connectionInput],
      perform: async (_ctx, payload, p) => {
        const expected = require("node:crypto").createHmac("sha256", key(p)).update(String(payload.rawBody.data)).digest("hex");
        if (payload.headers["x-acme-signature"] !== expected) throw new Error("bad signature");
        return { payload: { ...payload, rawBody: { data: "" } } };
      },
      scheduleSupport: "invalid",
      synchronousResponseSupport: "valid",
    },
  },
  hooks: { error: (e) => e },
};
