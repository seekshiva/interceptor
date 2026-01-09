# Interceptor

A network interceptor and proxy server that captures, tracks, and displays HTTP requests and responses in real-time. Built with Bun.

## Features

- 🔍 Intercepts and proxies HTTP requests to a configurable backend
- 📊 Real-time dashboard to view all network calls
- 📝 Captures request/response bodies, headers, and metadata
- 🔄 Supports Server-Sent Events (SSE) streaming
- ⚡ WebSocket-based real-time updates
- 💾 Tracks up to 1000 recent network calls

## Getting Started

Install dependencies:
```bash
bun install
```

Run the server:
```bash
bun run dev
```

The server will start on `http://localhost:3000` and the dashboard will be available at `http://localhost:3000/app`.

## Configuration

Set the proxy target domain using one of the following methods (defaults to `https://your-backend.com`):

**Option 1: Using a `.env` file** (recommended)
Create a `.env` file in the project root:
```bash
PROXY_DOMAIN=https://your-backend.com
```

**Option 2: Using environment variable**
```bash
PROXY_DOMAIN=https://your-backend.com bun run dev
```

The `.env` file takes precedence over environment variables, and both take precedence over the default value.

## Usage

1. Start the interceptor server
2. Point your client application to `http://localhost:3000` instead of the actual backend
3. Open `http://localhost:3000/app` to view the dashboard
4. All requests will be proxied to the configured backend and tracked in real-time

