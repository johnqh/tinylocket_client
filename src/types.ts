/**
 * Supported LLM providers
 */
export type LlmProvider =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'mistral'
  | 'cohere'
  | 'groq'
  | 'xai'
  | 'deepseek'
  | 'perplexity'
  | 'together'
  | 'lm_studio';

/**
 * Error codes returned by TinyLocket
 */
export type TinylocketErrorCode =
  | 'NOT_INSTALLED'
  | 'CONNECTION_REFUSED'
  | 'LOCKED'
  | 'DOMAIN_NOT_ALLOWED'
  | 'NO_KEY'
  | 'PROVIDER_NOT_FOUND'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'UNKNOWN_ERROR';

/**
 * TinyLocket error with code and message
 */
export class TinylocketError extends Error {
  constructor(
    public code: TinylocketErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'TinylocketError';
  }
}

/**
 * Provider information returned by getProviders
 */
export interface ProviderInfo {
  id: LlmProvider;
  name: string;
  configured: boolean;
}

/**
 * TinyLocket extension status
 */
export interface TinylocketStatus {
  installed: boolean;
  locked: boolean;
  version?: string;
}

/**
 * Request options for API calls
 */
export interface RequestOptions {
  /** The provider to use for this request */
  provider: LlmProvider;
  /** The API endpoint path (e.g., '/v1/chat/completions') */
  endpoint: string;
  /** HTTP method (default: 'POST') */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  /** Request body (will be JSON stringified) */
  body?: Record<string, unknown>;
  /** Additional headers to include */
  headers?: Record<string, string>;
  /** Request timeout in milliseconds (default: 30000) */
  timeout?: number;
}

/**
 * Streaming request options
 */
export interface StreamOptions extends RequestOptions {
  /** Callback for each chunk received */
  onChunk?: (chunk: string) => void;
  /** Callback when stream completes */
  onComplete?: () => void;
  /** Callback for stream errors */
  onError?: (error: TinylocketError) => void;
}

/**
 * Response from a TinyLocket request
 */
export interface TinylocketResponse<T = unknown> {
  ok: boolean;
  status: number;
  statusText: string;
  data: T;
  headers: Record<string, string>;
}

/**
 * Stream controller returned by stream()
 */
export interface StreamController {
  /** Abort the stream */
  abort: () => void;
  /** Promise that resolves when stream completes */
  done: Promise<void>;
}

/**
 * Message types for extension communication
 */
export type MessageType =
  | 'TINYLOCKET_PING'
  | 'TINYLOCKET_PONG'
  | 'TINYLOCKET_GET_STATUS'
  | 'TINYLOCKET_STATUS'
  | 'TINYLOCKET_GET_PROVIDERS'
  | 'TINYLOCKET_PROVIDERS'
  | 'TINYLOCKET_REQUEST'
  | 'TINYLOCKET_RESPONSE'
  | 'TINYLOCKET_STREAM_START'
  | 'TINYLOCKET_STREAM_CHUNK'
  | 'TINYLOCKET_STREAM_END'
  | 'TINYLOCKET_STREAM_ERROR'
  | 'TINYLOCKET_ERROR';

/**
 * Base message structure
 */
export interface TinylocketMessage {
  type: MessageType;
  id: string;
  payload?: unknown;
}

/**
 * Client configuration options
 */
export interface TinylocketClientConfig {
  /** Timeout for extension ping (default: 1000ms) */
  pingTimeout?: number;
  /** Default request timeout (default: 30000ms) */
  requestTimeout?: number;
  /** Enable debug logging (default: false) */
  debug?: boolean;
}
