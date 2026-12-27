export type Assistant = {
  id: string;
  name: string;
  icon: string;
  where: string;
  steps: string[];
  /** Opens the app with Twiggy filled in. */
  button?: { label: string; href: (url: string) => string };
  /** Something to paste in a terminal. */
  command?: (url: string) => string;
  /** Show the link to copy. */
  link?: boolean;
  note?: string;
};

export const ASSISTANTS: Assistant[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    icon: "💬",
    where: "In a browser",
    link: true,
    steps: ["In ChatGPT's settings, find Apps & Connectors and turn on Developer mode (under Advanced)", "Create a new connector and paste your Twiggy link", "Choose OAuth if asked, then tap Allow when Twiggy opens"],
    note: "Developer mode isn't available on every ChatGPT plan, and some plans only let connectors search, not order.",
  },
  {
    id: "claude",
    name: "Claude",
    icon: "✳️",
    where: "Web or desktop",
    link: true,
    steps: ["In Claude, open Settings → Connectors", "Choose Add custom connector and paste your Twiggy link", "Click Connect, then tap Allow when Twiggy opens"],
  },
  {
    id: "cursor",
    name: "Cursor",
    icon: "🖱️",
    where: "One click",
    steps: ["Click the button and confirm in Cursor", "If Cursor shows “Needs login”, click it", "Tap Allow when Twiggy opens"],
    button: { label: "Add to Cursor", href: (url) => `cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config=${encodeURIComponent(btoa(JSON.stringify({ url })))}` },
  },
  {
    id: "vscode",
    name: "VS Code",
    icon: "🧩",
    where: "One click",
    steps: ["Click the button, then Install in VS Code", "Start the server if it asks", "Tap Allow when Twiggy opens, then ask Copilot in Agent mode"],
    button: { label: "Add to VS Code", href: (url) => `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "twiggy", type: "http", url }))}` },
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    icon: "✨",
    where: "Terminal",
    command: (url) => `gemini mcp add --transport http twiggy ${url}`,
    steps: ["Run the command below", "Open Gemini CLI and type /mcp auth twiggy", "Tap Allow when Twiggy opens"],
  },
  {
    id: "claude-code",
    name: "Claude Code",
    icon: "⌨️",
    where: "Terminal",
    command: (url) => `claude mcp add --transport http twiggy ${url}`,
    steps: ["Run the command below", "Open Claude Code, type /mcp and pick twiggy", "Tap Allow when Twiggy opens"],
  },
  {
    id: "other",
    name: "Something else",
    icon: "🔌",
    where: "Any MCP app",
    link: true,
    steps: ["Look for “MCP”, “Connectors” or “Integrations” in the app's settings", "Add a remote (HTTP) server and paste your Twiggy link", "Tap Allow when Twiggy opens. If it asks for a token instead, use a connection key from below"],
  },
];
