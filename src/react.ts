import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
  createElement,
} from 'react';
import { TinylocketClient } from './client';
import type {
  TinylocketStatus,
  ProviderInfo,
  RequestOptions,
  StreamOptions,
  TinylocketResponse,
  StreamController,
  TinylocketClientConfig,
} from './types';
import { TinylocketError } from './types';

// Re-export types for convenience
export type {
  LlmProvider,
  TinylocketErrorCode,
  ProviderInfo,
  TinylocketStatus,
  RequestOptions,
  StreamOptions,
  TinylocketResponse,
  StreamController,
  TinylocketClientConfig,
} from './types';
export { TinylocketError } from './types';

/**
 * TinyLocket context value
 */
interface TinylocketContextValue {
  client: TinylocketClient;
  status: TinylocketStatus;
  providers: ProviderInfo[];
  isLoading: boolean;
  error: TinylocketError | null;
  refresh: () => Promise<void>;
  request: <T = unknown>(options: RequestOptions) => Promise<TinylocketResponse<T>>;
  stream: (options: StreamOptions) => StreamController;
}

const TinylocketContext = createContext<TinylocketContextValue | null>(null);

/**
 * TinyLocket provider props
 */
interface TinylocketProviderProps {
  children: ReactNode;
  config?: TinylocketClientConfig;
  /** Automatically refresh status on window focus (default: true) */
  refreshOnFocus?: boolean;
  /** Polling interval in ms (default: 0 = disabled) */
  pollingInterval?: number;
}

/**
 * TinyLocket context provider
 */
export function TinylocketProvider({
  children,
  config,
  refreshOnFocus = true,
  pollingInterval = 0,
}: TinylocketProviderProps) {
  const client = useMemo(() => new TinylocketClient(config), []);
  const [status, setStatus] = useState<TinylocketStatus>({
    installed: false,
    locked: true,
  });
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<TinylocketError | null>(null);

  const refresh = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const newStatus = await client.getStatus();
      setStatus(newStatus);

      if (newStatus.installed && !newStatus.locked) {
        const newProviders = await client.getProviders();
        setProviders(newProviders);
      } else {
        setProviders([]);
      }
    } catch (err) {
      if (err instanceof TinylocketError) {
        setError(err);
      } else {
        setError(new TinylocketError('UNKNOWN_ERROR', String(err)));
      }
    } finally {
      setIsLoading(false);
    }
  }, [client]);

  // Initial load
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      client.destroy();
    };
  }, [client]);

  // Refresh on window focus
  useEffect(() => {
    if (!refreshOnFocus) return;

    const handleFocus = () => {
      refresh();
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [refresh, refreshOnFocus]);

  // Polling
  useEffect(() => {
    if (pollingInterval <= 0) return;

    const interval = setInterval(refresh, pollingInterval);
    return () => {
      clearInterval(interval);
    };
  }, [refresh, pollingInterval]);

  const request = useCallback(
    <T = unknown>(options: RequestOptions) => client.request<T>(options),
    [client]
  );

  const stream = useCallback(
    (options: StreamOptions) => client.stream(options),
    [client]
  );

  const value: TinylocketContextValue = {
    client,
    status,
    providers,
    isLoading,
    error,
    refresh,
    request,
    stream,
  };

  return createElement(TinylocketContext.Provider, { value }, children);
}

/**
 * Hook to access TinyLocket context
 */
export function useTinylocket(): TinylocketContextValue {
  const context = useContext(TinylocketContext);
  if (!context) {
    throw new Error('useTinylocket must be used within a TinylocketProvider');
  }
  return context;
}

/**
 * Hook to get TinyLocket status
 */
export function useTinylocketStatus() {
  const { status, isLoading, error, refresh } = useTinylocket();
  return { status, isLoading, error, refresh };
}

/**
 * Hook to get available providers
 */
export function useTinylocketProviders() {
  const { providers, isLoading, error, refresh } = useTinylocket();
  return { providers, isLoading, error, refresh };
}

/**
 * Hook for making TinyLocket requests with state management
 */
export function useTinylocketRequest<T = unknown>() {
  const { request } = useTinylocket();
  const [data, setData] = useState<TinylocketResponse<T> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<TinylocketError | null>(null);

  const execute = useCallback(
    async (options: RequestOptions) => {
      try {
        setIsLoading(true);
        setError(null);
        const response = await request<T>(options);
        setData(response);
        return response;
      } catch (err) {
        const tinylocketError =
          err instanceof TinylocketError
            ? err
            : new TinylocketError('UNKNOWN_ERROR', String(err));
        setError(tinylocketError);
        throw tinylocketError;
      } finally {
        setIsLoading(false);
      }
    },
    [request]
  );

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setIsLoading(false);
  }, []);

  return { data, isLoading, error, execute, reset };
}

/**
 * Hook for streaming TinyLocket requests
 */
export function useTinylocketStream() {
  const { stream } = useTinylocket();
  const [chunks, setChunks] = useState<string[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<TinylocketError | null>(null);
  const [controller, setController] = useState<StreamController | null>(null);

  const start = useCallback(
    (options: Omit<StreamOptions, 'onChunk' | 'onComplete' | 'onError'>) => {
      setChunks([]);
      setError(null);
      setIsStreaming(true);

      const ctrl = stream({
        ...options,
        onChunk: (chunk) => {
          setChunks((prev: string[]) => [...prev, chunk]);
        },
        onComplete: () => {
          setIsStreaming(false);
        },
        onError: (err) => {
          setError(err);
          setIsStreaming(false);
        },
      });

      setController(ctrl);
      return ctrl;
    },
    [stream]
  );

  const abort = useCallback(() => {
    controller?.abort();
    setIsStreaming(false);
  }, [controller]);

  const reset = useCallback(() => {
    abort();
    setChunks([]);
    setError(null);
  }, [abort]);

  // Derived state: full response text
  const text = useMemo(() => chunks.join(''), [chunks]);

  return {
    chunks,
    text,
    isStreaming,
    error,
    start,
    abort,
    reset,
  };
}
