"use strict";
// Hand-written stand-in for a tsdown CJS bundle of a Spectral component (invented "acme" component).
Object.defineProperty(exports, "__esModule", { value: true });

const connectionInputs = [
  { key: "baseUrl", label: "Base URL", type: "string", required: true, comments: "API base URL", default: "https://api.example.test" },
  { key: "apiKey", label: "API key", type: "password", required: true, comments: "Key for the API", default: undefined },
];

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
  },
  dataSources: {},
  triggers: {},
  hooks: { error: (e) => e },
};
