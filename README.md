# TinyLocket

Client library for TinyLocket - secure API key management for AI providers.

TinyLocket is an open-source browser extension that securely stores your AI API keys and allows authorized web applications to make API calls without exposing the keys.

## Installation

```bash
npm install tinylocket
```

## Quick Start

```typescript
import { getTinylocket } from 'tinylocket';

const tinylocket = getTinylocket();

// Check if extension is available
const isAvailable = await tinylocket.isAvailable();

// Make an API request
const response = await tinylocket.request({
  provider: 'openai',
  endpoint: '/v1/chat/completions',
  body: {
    model: 'gpt-4',
    messages: [{ role: 'user', content: 'Hello!' }],
  },
});

console.log(response.data);
```

## Features

- Zero runtime dependencies (uses native `fetch` and `window.postMessage`)
- Full TypeScript support
- Streaming support for real-time responses
- React hooks included
- Works with 11+ AI providers

## Supported Providers

- OpenAI
- Anthropic (Claude)
- Google Gemini
- Mistral
- Cohere
- Groq
- xAI (Grok)
- DeepSeek
- Perplexity
- Together AI
- LM Studio / Custom endpoints

## API Reference

### TinylocketClient

```typescript
import { TinylocketClient } from 'tinylocket';

const client = new TinylocketClient({
  pingTimeout: 1000,    // Extension ping timeout (ms)
  requestTimeout: 30000, // Default request timeout (ms)
  debug: false,          // Enable debug logging
});
```

#### Methods

##### `isAvailable(): Promise<boolean>`

Check if the TinyLocket extension is installed and responding.

##### `getStatus(): Promise<TinylocketStatus>`

Get the current status of TinyLocket.

```typescript
const status = await client.getStatus();
// { installed: true, locked: false, version: '1.0.0' }
```

##### `isUnlocked(): Promise<boolean>`

Check if TinyLocket is unlocked and ready to use.

##### `getProviders(): Promise<ProviderInfo[]>`

Get list of available providers and their configuration status.

```typescript
const providers = await client.getProviders();
// [{ id: 'openai', name: 'OpenAI', configured: true }, ...]
```

##### `request<T>(options: RequestOptions): Promise<TinylocketResponse<T>>`

Make an API request through TinyLocket.

```typescript
const response = await client.request({
  provider: 'anthropic',
  endpoint: '/v1/messages',
  body: {
    model: 'claude-3-opus-20240229',
    max_tokens: 1024,
    messages: [{ role: 'user', content: 'Hello!' }],
  },
});
```

##### `stream(options: StreamOptions): StreamController`

Make a streaming API request.

```typescript
const controller = client.stream({
  provider: 'openai',
  endpoint: '/v1/chat/completions',
  body: {
    model: 'gpt-4',
    messages: [{ role: 'user', content: 'Write a poem' }],
    stream: true,
  },
  onChunk: (chunk) => console.log(chunk),
  onComplete: () => console.log('Done!'),
  onError: (error) => console.error(error),
});

// Abort if needed
controller.abort();

// Wait for completion
await controller.done;
```

##### `destroy()`

Clean up the client and remove message listeners.

## React Integration

```typescript
import { TinylocketProvider, useTinylocket } from 'tinylocket/react';

function App() {
  return (
    <TinylocketProvider>
      <ChatComponent />
    </TinylocketProvider>
  );
}

function ChatComponent() {
  const { status, providers, request, stream } = useTinylocket();

  if (!status.installed) {
    return <p>Please install TinyLocket extension</p>;
  }

  if (status.locked) {
    return <p>Please unlock TinyLocket</p>;
  }

  // Use request() or stream() to make API calls
}
```

### React Hooks

#### `useTinylocket()`

Access the full TinyLocket context including client, status, providers, and methods.

#### `useTinylocketStatus()`

Get TinyLocket status with loading and error states.

#### `useTinylocketProviders()`

Get available providers with loading and error states.

#### `useTinylocketRequest<T>()`

Hook for making requests with state management.

```typescript
const { data, isLoading, error, execute, reset } = useTinylocketRequest();

await execute({
  provider: 'openai',
  endpoint: '/v1/chat/completions',
  body: { /* ... */ },
});
```

#### `useTinylocketStream()`

Hook for streaming requests with state management.

```typescript
const { text, isStreaming, error, start, abort, reset } = useTinylocketStream();

start({
  provider: 'openai',
  endpoint: '/v1/chat/completions',
  body: { model: 'gpt-4', stream: true, /* ... */ },
});
```

## Error Handling

TinyLocket throws `TinylocketError` with specific error codes:

```typescript
import { TinylocketError } from 'tinylocket';

try {
  await client.request({ /* ... */ });
} catch (error) {
  if (error instanceof TinylocketError) {
    switch (error.code) {
      case 'NOT_INSTALLED':
        // Extension not installed
        break;
      case 'LOCKED':
        // Extension is locked
        break;
      case 'DOMAIN_NOT_ALLOWED':
        // Current domain not whitelisted
        break;
      case 'NO_KEY':
        // No API key for requested provider
        break;
      case 'TIMEOUT':
        // Request timed out
        break;
      case 'NETWORK_ERROR':
        // Network error
        break;
    }
  }
}
```

## License

MIT
