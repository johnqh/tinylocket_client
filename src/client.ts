import type {
  TinylocketClientConfig,
  TinylocketStatus,
  ProviderInfo,
  RequestOptions,
  StreamOptions,
  TinylocketResponse,
  StreamController,
  TinylocketMessage,
  TinylocketErrorCode,
} from './types';
import { TinylocketError } from './types';

const DEFAULT_CONFIG: Required<TinylocketClientConfig> = {
  pingTimeout: 1000,
  requestTimeout: 30000,
  debug: false,
};

/**
 * TinyLocket client for communicating with the browser extension
 */
export class TinylocketClient {
  private config: Required<TinylocketClientConfig>;
  private pendingRequests = new Map<
    string,
    {
      resolve: (value: unknown) => void;
      reject: (error: TinylocketError) => void;
      timeout: ReturnType<typeof setTimeout>;
    }
  >();
  private streamHandlers = new Map<
    string,
    {
      onChunk?: (chunk: string) => void;
      onComplete?: () => void;
      onError?: (error: TinylocketError) => void;
      resolve: () => void;
      reject: (error: TinylocketError) => void;
    }
  >();
  private messageHandler: ((event: MessageEvent) => void) | null = null;

  constructor(config: TinylocketClientConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.setupMessageListener();
  }

  private log(...args: unknown[]) {
    if (this.config.debug) {
      console.log('[TinyLocket]', ...args);
    }
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  }

  private setupMessageListener() {
    if (typeof window === 'undefined') return;

    this.messageHandler = (event: MessageEvent) => {
      if (event.source !== window) return;
      if (!event.data?.type?.startsWith('TINYLOCKET_')) return;

      const message = event.data as TinylocketMessage;
      this.log('Received message:', message.type, message.id);

      this.handleMessage(message);
    };

    window.addEventListener('message', this.messageHandler);
  }

  private handleMessage(message: TinylocketMessage) {
    const { type, id, payload } = message;

    // Handle response messages
    if (
      type === 'TINYLOCKET_PONG' ||
      type === 'TINYLOCKET_STATUS' ||
      type === 'TINYLOCKET_PROVIDERS' ||
      type === 'TINYLOCKET_RESPONSE'
    ) {
      const pending = this.pendingRequests.get(id);
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(id);
        pending.resolve(payload);
      }
      return;
    }

    // Handle error messages
    if (type === 'TINYLOCKET_ERROR') {
      const pending = this.pendingRequests.get(id);
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(id);
        const errorPayload = payload as { code: TinylocketErrorCode; message: string };
        pending.reject(new TinylocketError(errorPayload.code, errorPayload.message));
      }

      const streamHandler = this.streamHandlers.get(id);
      if (streamHandler) {
        const errorPayload = payload as { code: TinylocketErrorCode; message: string };
        const error = new TinylocketError(errorPayload.code, errorPayload.message);
        streamHandler.onError?.(error);
        streamHandler.reject(error);
        this.streamHandlers.delete(id);
      }
      return;
    }

    // Handle stream messages
    if (type === 'TINYLOCKET_STREAM_CHUNK') {
      const handler = this.streamHandlers.get(id);
      if (handler) {
        handler.onChunk?.(payload as string);
      }
      return;
    }

    if (type === 'TINYLOCKET_STREAM_END') {
      const handler = this.streamHandlers.get(id);
      if (handler) {
        handler.onComplete?.();
        handler.resolve();
        this.streamHandlers.delete(id);
      }
      return;
    }

    if (type === 'TINYLOCKET_STREAM_ERROR') {
      const handler = this.streamHandlers.get(id);
      if (handler) {
        const errorPayload = payload as { code: TinylocketErrorCode; message: string };
        const error = new TinylocketError(errorPayload.code, errorPayload.message);
        handler.onError?.(error);
        handler.reject(error);
        this.streamHandlers.delete(id);
      }
      return;
    }
  }

  private postMessage(message: TinylocketMessage) {
    if (typeof window === 'undefined') {
      throw new TinylocketError('NOT_INSTALLED', 'TinyLocket requires a browser environment');
    }
    this.log('Sending message:', message.type, message.id);
    window.postMessage(message, '*');
  }

  private async sendRequest<T>(
    type: TinylocketMessage['type'],
    payload?: unknown,
    timeout?: number
  ): Promise<T> {
    const id = this.generateId();
    const actualTimeout = timeout ?? this.config.requestTimeout;

    return new Promise<T>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new TinylocketError('TIMEOUT', `Request timed out after ${actualTimeout}ms`));
      }, actualTimeout);

      this.pendingRequests.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeout: timeoutId,
      });

      this.postMessage({ type, id, payload });
    });
  }

  /**
   * Check if the TinyLocket extension is installed and responding
   */
  async isAvailable(): Promise<boolean> {
    try {
      await this.sendRequest('TINYLOCKET_PING', undefined, this.config.pingTimeout);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get the current status of TinyLocket
   */
  async getStatus(): Promise<TinylocketStatus> {
    const isAvailable = await this.isAvailable();
    if (!isAvailable) {
      return { installed: false, locked: true };
    }

    try {
      const status = await this.sendRequest<TinylocketStatus>(
        'TINYLOCKET_GET_STATUS',
        undefined,
        this.config.pingTimeout
      );
      return { ...status, installed: true };
    } catch {
      return { installed: true, locked: true };
    }
  }

  /**
   * Check if TinyLocket is unlocked
   */
  async isUnlocked(): Promise<boolean> {
    const status = await this.getStatus();
    return status.installed && !status.locked;
  }

  /**
   * Get list of available providers and their configuration status
   */
  async getProviders(): Promise<ProviderInfo[]> {
    const isAvailable = await this.isAvailable();
    if (!isAvailable) {
      throw new TinylocketError('NOT_INSTALLED', 'TinyLocket extension is not installed');
    }

    return this.sendRequest<ProviderInfo[]>('TINYLOCKET_GET_PROVIDERS');
  }

  /**
   * Make an API request through TinyLocket
   */
  async request<T = unknown>(options: RequestOptions): Promise<TinylocketResponse<T>> {
    const isAvailable = await this.isAvailable();
    if (!isAvailable) {
      throw new TinylocketError('NOT_INSTALLED', 'TinyLocket extension is not installed');
    }

    const response = await this.sendRequest<TinylocketResponse<T>>(
      'TINYLOCKET_REQUEST',
      {
        ...options,
        method: options.method ?? 'POST',
        stream: false,
      },
      options.timeout ?? this.config.requestTimeout
    );

    return response;
  }

  /**
   * Make a streaming API request through TinyLocket
   */
  stream(options: StreamOptions): StreamController {
    const id = this.generateId();
    let aborted = false;

    const done = new Promise<void>((resolve, reject) => {
      // Check availability first
      this.isAvailable().then((isAvailable) => {
        if (!isAvailable) {
          reject(new TinylocketError('NOT_INSTALLED', 'TinyLocket extension is not installed'));
          return;
        }

        if (aborted) {
          resolve();
          return;
        }

        this.streamHandlers.set(id, {
          onChunk: options.onChunk,
          onComplete: options.onComplete,
          onError: options.onError,
          resolve,
          reject,
        });

        this.postMessage({
          type: 'TINYLOCKET_REQUEST',
          id,
          payload: {
            ...options,
            method: options.method ?? 'POST',
            stream: true,
          },
        });
      });
    });

    return {
      abort: () => {
        aborted = true;
        const handler = this.streamHandlers.get(id);
        if (handler) {
          this.streamHandlers.delete(id);
          handler.resolve();
        }
        // Send abort message to extension
        this.postMessage({
          type: 'TINYLOCKET_STREAM_END',
          id,
          payload: { aborted: true },
        });
      },
      done,
    };
  }

  /**
   * Clean up the client (remove message listeners)
   */
  destroy() {
    if (this.messageHandler && typeof window !== 'undefined') {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
    }

    // Clear all pending requests
    for (const pending of this.pendingRequests.values()) {
      clearTimeout(pending.timeout);
      pending.reject(new TinylocketError('UNKNOWN_ERROR', 'Client destroyed'));
    }
    this.pendingRequests.clear();

    // Clear all stream handlers
    for (const handler of this.streamHandlers.values()) {
      handler.reject(new TinylocketError('UNKNOWN_ERROR', 'Client destroyed'));
    }
    this.streamHandlers.clear();
  }
}

// Singleton instance for convenience
let defaultClient: TinylocketClient | null = null;

/**
 * Get the default TinyLocket client instance
 */
export function getTinylocket(config?: TinylocketClientConfig): TinylocketClient {
  if (!defaultClient) {
    defaultClient = new TinylocketClient(config);
  }
  return defaultClient;
}
