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
  },
  dataSources: {},
  triggers: {},
  hooks: { error: (e) => e },
};
