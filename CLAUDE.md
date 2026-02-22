# TinyLocket Client

Client library for TinyLocket -- secure API key management for AI providers.

**npm**: `tinylocket` (public, MIT)

## Tech Stack

- **Language**: TypeScript
- **Build**: tsup (dual CJS + ESM)
- **Runtime Dependencies**: zero
- **Peer Dependency**: react >=17 (optional -- core works without React)

## Project Structure

```
src/
├── index.ts          # Core entry point (TinylocketClient, getTinylocket, types)
├── react.ts          # React entry point (Provider, hooks, re-exported types)
├── client.ts         # TinylocketClient class + getTinylocket singleton
└── types.ts          # All type definitions
tsup.config.ts        # Dual build config (index + react entry points)
```

## Entry Points

| Import | Description |
|--------|-------------|
| `tinylocket` | Core client (no React dependency) |
| `tinylocket/react` | React hooks and provider |

## Commands

```bash
bun run build        # Build with tsup
bun run dev          # Watch mode
bun run typecheck    # TypeScript check
```

## Core API -- TinylocketClient

Communicates with the TinyLocket extension via `window.postMessage`. Browser-only.

| Method | Description |
|--------|-------------|
| `isAvailable()` | Check if extension is installed |
| `getStatus()` | Get extension lock/version status |
| `getProviders()` | List configured AI providers |
| `request(options)` | Send API request through extension |
| `stream(options)` | Stream API response through extension |
| `destroy()` | Clean up event listeners |

### Singleton

`getTinylocket()` returns a lazily-created shared instance.

## React API -- `tinylocket/react`

| Export | Description |
|--------|-------------|
| `TinylocketProvider` | Context provider (wraps TinylocketClient) |
| `useTinylocket()` | Full context value (client, status, providers) |
| `useTinylocketStatus()` | Extension status only |
| `useTinylocketProviders()` | Provider list only |
| `useTinylocketRequest()` | Request helper |
| `useTinylocketStream()` | Streaming helper |

## Types

### LlmProvider (11 providers)

`openai` | `anthropic` | `gemini` | `mistral` | `cohere` | `groq` | `xai` | `deepseek` | `perplexity` | `together` | `lm_studio`

### TinylocketErrorCode (9 codes)

`NOT_INSTALLED` | `CONNECTION_REFUSED` | `LOCKED` | `DOMAIN_NOT_ALLOWED` | `NO_KEY` | `PROVIDER_NOT_FOUND` | `TIMEOUT` | `NETWORK_ERROR` | `UNKNOWN_ERROR`

### Key Interfaces

- `TinylocketStatus` -- installed, locked, version
- `ProviderInfo` -- id, name, configured
- `RequestOptions` -- provider, endpoint, method, body, headers, timeout
- `StreamOptions` -- extends RequestOptions with onChunk, onComplete, onError
- `TinylocketResponse<T>` -- ok, status, statusText, data, headers
- `StreamController` -- abort(), done
- `TinylocketClientConfig` -- pingTimeout, requestTimeout, debug

## Related Projects

- **tinylocket_app** (`../tinylocket_app`) -- Marketing website and docs; linked via `file:../tinylocket_client` in its package.json
- **tinylocket_extension** (`../tinylocket_extension`) -- Chrome extension that this client communicates with via `window.postMessage`

## Coding Patterns

- Two entry points: `index.ts` for core functionality, `react.ts` for React hooks -- keep them separate
- `getTinylocket()` is a singleton factory -- do not instantiate `TinylocketClient` directly in consuming code
- All communication is via `window.postMessage` -- this is browser-only, no Node.js support
- Zero runtime dependencies -- do not add any; React is a peer dependency only for the `react.ts` entry point
- `TinylocketClient` lifecycle: ping (check extension) -> request (single response) -> stream (chunked response)
- Types are centralized in `types.ts` and re-exported from both entry points

## Gotchas

- **Browser-only** -- no SSR, no Node.js, no test environments that lack `window`. Guard with `typeof window !== 'undefined'` if needed
- Relies on the TinyLocket extension being installed -- always check `isAvailable()` before making requests
- `getTinylocket()` creates a shared instance -- calling it multiple times returns the same client
- `stream()` uses window message events for receiving chunks; aborting a stream requires using the returned `StreamController`
- 11 LLM providers are supported -- the `LlmProvider` type is the union, keep it in sync with the extension
- `destroy()` must be called to clean up event listeners when done

## Testing

- No test suite is configured
- Use `bun run typecheck` for TypeScript validation
- Manual testing requires the TinyLocket extension to be installed in the browser
