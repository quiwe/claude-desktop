export interface Settings {
  claudeCliPath: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  theme: 'dark' | 'light';
  fontSize: number;
  streamSpeed: 'fast' | 'normal';
  envConfig: string;
  localProvider: {
    id: 'ollama' | 'lmstudio' | 'openai-compatible'
    baseUrl: string
    apiKey: string
    model: string
    enabled: boolean
  }
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface LogEntry {
  id: string;
  level: 'info' | 'warning' | 'error';
  text: string;
  timestamp: number;
}

export interface AppState {
  conversations: Conversation[];
  activeId: string | null;
  isStreaming: boolean;
  logs: LogEntry[];
  logPanelOpen: boolean;
  settings: Settings;
}
