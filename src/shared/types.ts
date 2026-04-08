export interface Settings {
  claudeCliPath: string;
  apiKey: string;
  model: string;
  theme: 'dark' | 'light';
  fontSize: number;
  streamSpeed: 'fast' | 'normal';
  envConfig: string; // JSON string for custom env vars, e.g. '{"env":{"ANTHROPIC_BASE_URL":"..."}}'
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}
