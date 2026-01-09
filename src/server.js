import { serve } from "bun";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

// Load environment variables from .env file
function loadEnv() {
  const envPath = join(import.meta.dir, "..", ".env");
  if (existsSync(envPath)) {
    const envContent = readFileSync(envPath, "utf-8");
    const envVars = {};
    envContent.split("\n").forEach((line) => {
      const trimmedLine = line.trim();
      if (trimmedLine && !trimmedLine.startsWith("#")) {
        const [key, ...valueParts] = trimmedLine.split("=");
        if (key && valueParts.length > 0) {
          envVars[key.trim()] = valueParts.join("=").trim().replace(/^["']|["']$/g, "");
        }
      }
    });
    return envVars;
  }
  return {};
}

const env = loadEnv();

// Configuration
const PROXY_DOMAIN = env.PROXY_DOMAIN || process.env.PROXY_DOMAIN || "https://your-backend.com";

// Store for tracking network calls
const networkCalls = [];
const wsClients = new Set();

// Function to broadcast updates to all WebSocket clients
function broadcastUpdate(data) {
  const message = JSON.stringify(data);
  wsClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Function to track a network call
async function trackCall(req) {
  try {
    // Parse URL safely
    let pathname = "/";
    try {
      const host = req.headers.get("host") || "localhost";
      const url = new URL(req.url, `http://${host}`);
      pathname = url.pathname;
    } catch (e) {
      // If URL parsing fails, use the raw URL
      pathname = req.url.split("?")[0];
    }

    // Convert Headers object to plain object
    const headersObj = {};
    req.headers.forEach((value, key) => {
      headersObj[key] = value;
    });

    // Create call object first (without body) to ensure it's tracked even if body reading fails
    const call = {
      id: Date.now() + Math.random(),
      method: req.method,
      url: req.url,
      pathname: pathname,
      headers: headersObj,
      body: null,
      bodyText: null,
      timestamp: new Date().toISOString(),
      ip: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown",
    };

    // Try to capture request body for methods that typically have bodies
    if (["POST", "PUT", "PATCH"].includes(req.method)) {
      try {
        const contentType = req.headers.get("content-type") || "";
        call.bodyText = await req.text();
        
        // Try to parse as JSON if content-type suggests it
        if (call.bodyText && call.bodyText.length > 0) {
          if (contentType.includes("application/json")) {
            try {
              call.body = JSON.parse(call.bodyText);
            } catch (e) {
              // Keep as text if JSON parsing fails
              call.body = call.bodyText;
            }
          } else {
            call.body = call.bodyText;
          }
        }
      } catch (e) {
        // If body reading fails, continue without body (call is already created)
        call.body = null;
        call.bodyText = null;
      }
    }

    networkCalls.push(call);
    
    // Keep only last 1000 calls to prevent memory issues
    if (networkCalls.length > 1000) {
      networkCalls.shift();
    }

    // Broadcast to all WebSocket clients
    broadcastUpdate({
      type: "new_call",
      call: call,
      total: networkCalls.length,
    });

    console.log(`📝 Tracked ${call.method} ${call.pathname}`);
  } catch (error) {
    console.error("Error in trackCall:", error);
    // Still try to track basic info even if something fails
    try {
      const basicCall = {
        id: Date.now() + Math.random(),
        method: req.method || "UNKNOWN",
        url: req.url || "unknown",
        pathname: req.url?.split("?")[0] || "/",
        headers: {},
        body: null,
        bodyText: null,
        timestamp: new Date().toISOString(),
        ip: "unknown",
      };
      networkCalls.push(basicCall);
      broadcastUpdate({
        type: "new_call",
        call: basicCall,
        total: networkCalls.length,
      });
    } catch (e) {
      console.error("Failed to track call even with fallback:", e);
    }
  }
}

const server = serve({
  port: 3000,
  async fetch(req, server) {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    
    console.log(`🔍 Request: ${req.method} ${url.pathname}`);
    
    // Handle WebSocket upgrade for real-time updates
    if (url.pathname === "/ws" && server.upgrade(req)) {
      return;
    }

    // Serve static JavaScript/JSX files
    if (url.pathname.startsWith("/") && (url.pathname.endsWith(".js") || url.pathname.endsWith(".jsx"))) {
      const filePath = url.pathname.startsWith("/components/")
        ? join(import.meta.dir, "components", url.pathname.replace("/components/", ""))
        : join(import.meta.dir, url.pathname.substring(1));
      
      try {
        const content = readFileSync(filePath, "utf-8");
        const contentType = url.pathname.endsWith(".jsx") ? "text/babel" : "application/javascript";
        return new Response(content, {
          headers: {
            "Content-Type": contentType,
          },
        });
      } catch (error) {
        console.error(`Error reading file ${filePath}:`, error);
        return new Response("File not found", { status: 404 });
      }
    }

    // Serve the dashboard app - ONLY for exact /app path
    if (url.pathname === "/app" || url.pathname === "/app/") {
      console.log("📄 Serving HTML dashboard for", url.pathname);
      try {
        const html = readFileSync(join(import.meta.dir, "app.html"), "utf-8");
        return new Response(html, {
          headers: {
            "Content-Type": "text/html",
          },
        });
      } catch (error) {
        console.error("Error reading app.html:", error);
        return new Response("Dashboard not found", { status: 404 });
      }
    }

    // Track and proxy all other requests (ignore /app requests)
    // Only track if pathname doesn't start with /app
    let requestBodyBytes = null;
    let call = null;
    
    if (!url.pathname.startsWith("/app")) {
      // Clone request IMMEDIATELY for body reading (before response is returned)
      let bodyReq = null;
      if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        try {
          bodyReq = req.clone();
          console.log("✅ Request cloned for body reading");
        } catch (e) {
          console.warn("⚠️ Failed to clone request:", e.message);
        }
      }

      // Track immediately with basic info
      const callId = Date.now() + Math.random();
      const host = req.headers.get("host") || "localhost";
      let pathname = url.pathname;
      
      // Convert Headers object to plain object
      const headersObj = {};
      req.headers.forEach((value, key) => {
        headersObj[key] = value;
      });
      
      call = {
        id: callId,
        method: req.method,
        url: req.url,
        pathname: pathname,
        headers: headersObj,
        body: null,
        bodyText: null,
        timestamp: new Date().toISOString(),
        ip: req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown",
      };

      // Read body BEFORE returning response (for POST/PUT/PATCH/DELETE)
      if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && bodyReq) {
        const contentType = req.headers.get("content-type") || "";
        const contentLength = req.headers.get("content-length");
        console.log(`📏 Content-Length header: ${contentLength || "not set"}`);
        console.log("🔍 Reading body BEFORE response...");
        
        try {
          // Read body as ArrayBuffer first (preserves binary data)
          const buffer = await bodyReq.arrayBuffer();
          requestBodyBytes = buffer;
          
          if (buffer.byteLength > 0) {
            // Decode for tracking purposes
            const decoder = new TextDecoder();
            const bodyText = decoder.decode(buffer);
            call.bodyText = bodyText;
            
            if (contentType.includes("application/json")) {
              try {
                call.body = JSON.parse(bodyText);
                console.log("✅ Parsed JSON body successfully");
              } catch (e) {
                call.body = bodyText;
                console.log("⚠️ JSON parse failed, storing as text");
              }
            } else {
              call.body = bodyText;
            }
            console.log(`✅ Body captured: ${bodyText.substring(0, 50)}...`);
          }
        } catch (e) {
          console.error("❌ Error reading body:", e.message);
        }
      }

      // Add to tracking (with body if available)
      networkCalls.push(call);
      if (networkCalls.length > 1000) {
        networkCalls.shift();
      }

      // Broadcast with body already included
      broadcastUpdate({
        type: "new_call",
        call: call,
        total: networkCalls.length,
      });

      console.log(`📝 Tracked ${call.method} ${call.pathname}`, {
        headersCount: Object.keys(headersObj).length,
        hasBody: call.body !== null
      });
    }

    // Proxy all other requests to the configured domain (skip /app and /ws)
    if (url.pathname.startsWith("/app") || url.pathname === "/ws") {
      // These are handled above, should not reach here
      return new Response("Not found", { status: 404 });
    }

    try {
      // Build proxy URL
      const proxyUrl = `${PROXY_DOMAIN}${url.pathname}${url.search}`;
      console.log(`🔄 Proxying ${req.method} ${url.pathname} to ${proxyUrl}`);

      // Prepare headers for proxy request (remove host and connection headers)
      const proxyHeaders = new Headers();
      req.headers.forEach((value, key) => {
        const lowerKey = key.toLowerCase();
        // Skip headers that shouldn't be forwarded
        if (!["host", "connection", "content-length"].includes(lowerKey)) {
          proxyHeaders.set(key, value);
        }
      });

      // Use the body bytes we already read for tracking
      const body = requestBodyBytes;

      // Make proxy request
      const proxyRequest = new Request(proxyUrl, {
        method: req.method,
        headers: proxyHeaders,
        body: body && body.byteLength > 0 ? body : null,
      });

      const proxyResponse = await fetch(proxyRequest);

      // Check if response is SSE (text/event-stream)
      const contentType = proxyResponse.headers.get("content-type") || "";
      const isSSE = contentType.includes("text/event-stream");

      // Track the response
      if (call) {
        call.responseStatus = proxyResponse.status;
        call.responseHeaders = {};
        proxyResponse.headers.forEach((value, key) => {
          call.responseHeaders[key] = value;
        });
        // For SSE, we'll track it as streaming
        if (isSSE) {
          call.responseType = "sse";
        }
      }

      // Handle SSE responses by streaming and capturing
      if (isSSE) {
        console.log(`📡 Streaming SSE response for ${url.pathname}`);
        
        // Initialize SSE capture in call object
        if (call) {
          call.sseEvents = [];
          call.sseRawData = "";
          
          // Broadcast immediately that response has started (status/headers available)
          broadcastUpdate({
            type: "call_updated",
            call: call,
          });
        }

        // Tee the stream: one for client, one for capture
        const [clientStream, captureStream] = proxyResponse.body.tee();

        // Capture SSE events in the background
        (async () => {
          try {
            const reader = captureStream.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              // Decode chunk
              const chunk = decoder.decode(value, { stream: true });
              buffer += chunk;

              // Parse SSE events (SSE format: "data: ...\n\n")
              const lines = buffer.split("\n");
              buffer = lines.pop() || ""; // Keep incomplete line in buffer

              let currentEvent = { data: [], event: null, id: null };

              for (const line of lines) {
                if (line === "") {
                  // Empty line indicates end of event
                  if (currentEvent.data.length > 0 || currentEvent.event || currentEvent.id) {
                    const eventData = currentEvent.data.join("\n");
                    if (call) {
                      call.sseEvents.push({
                        timestamp: new Date().toISOString(),
                        event: currentEvent.event || "message",
                        id: currentEvent.id,
                        data: eventData,
                      });
                      call.sseRawData += eventData + "\n";
                      
                      // Limit stored events to prevent memory issues (keep last 1000 events)
                      if (call.sseEvents.length > 1000) {
                        call.sseEvents.shift();
                      }
                      
                      // Limit raw data size (keep last 1MB)
                      if (call.sseRawData.length > 1024 * 1024) {
                        call.sseRawData = call.sseRawData.slice(-1024 * 1024);
                      }
                    }
                    
                    // Broadcast update with new event
                    if (call) {
                      broadcastUpdate({
                        type: "sse_event",
                        callId: call.id,
                        event: {
                          timestamp: new Date().toISOString(),
                          event: currentEvent.event || "message",
                          id: currentEvent.id,
                          data: eventData,
                        },
                        totalEvents: call.sseEvents.length,
                      });
                    }
                  }
                  currentEvent = { data: [], event: null, id: null };
                } else if (line.startsWith("data:")) {
                  currentEvent.data.push(line.substring(5).trimStart());
                } else if (line.startsWith("event:")) {
                  currentEvent.event = line.substring(6).trim();
                } else if (line.startsWith("id:")) {
                  currentEvent.id = line.substring(3).trim();
                } else if (line.startsWith("retry:")) {
                  // Ignore retry field
                }
              }
            }

            // Handle any remaining buffer
            if (buffer.trim()) {
              if (call) {
                call.sseRawData += buffer;
              }
            }

            // Broadcast final update when SSE stream completes
            if (call) {
              broadcastUpdate({
                type: "call_updated",
                call: call,
              });
            }

            console.log(`✅ SSE stream completed. Captured ${call?.sseEvents?.length || 0} events`);
          } catch (error) {
            console.error("❌ Error capturing SSE stream:", error);
            if (call) {
              call.sseError = error.message;
              // Broadcast error update
              broadcastUpdate({
                type: "call_updated",
                call: call,
              });
            }
          }
        })();

        // Return the client stream
        return new Response(clientStream, {
          status: proxyResponse.status,
          statusText: proxyResponse.statusText,
          headers: proxyResponse.headers,
        });
      }

      // For regular responses, stream and track chunks
      // Check if response is likely to be streaming (text-based content types)
      const isTextResponse = contentType.includes("text/") || 
                            contentType.includes("application/json") ||
                            contentType.includes("application/x-ndjson") ||
                            contentType.includes("application/x-json-stream");

      // For text-based responses, stream and track chunks
      if (isTextResponse && call && proxyResponse.body) {
        // Initialize response body tracking for streaming
        call.responseBody = "";
        call.responseBodyChunks = [];
        console.log(`📡 Streaming response body for ${url.pathname}`);
        
        // Broadcast immediately that response has started (status/headers available, streaming initialized)
        broadcastUpdate({
          type: "call_updated",
          call: call,
        });
        
        // Tee the stream: one for client, one for capture
        const [clientStream, captureStream] = proxyResponse.body.tee();

        // Capture response body chunks in the background
        (async () => {
          try {
            const reader = captureStream.getReader();
            const decoder = new TextDecoder();
            let totalSize = 0;
            const maxSize = 10 * 1024 * 1024; // 10MB limit

            let streamStarted = false;
            let sseDetectionBuffer = ""; // Buffer for early SSE detection
            let detectedAsSSE = false;
            let sseParseBuffer = ""; // Buffer for parsing SSE events across chunks
            
            while (true) {
              const { done, value } = await reader.read();
              if (done) {
                // Final check for SSE format if we haven't detected it yet and have data
                const dataToCheck = (call?.responseBody && call.responseBody.length > 0) ? call.responseBody : sseDetectionBuffer;
                if (!detectedAsSSE && call && dataToCheck && dataToCheck.length > 0) {
                  // Check for SSE format (look for "data:" prefix)
                  const hasSSEFormat = dataToCheck.includes('data:');
                  
                  if (hasSSEFormat) {
                    detectedAsSSE = true;
                    call.responseType = "sse";
                    call.sseEvents = [];
                    call.sseRawData = "";
                    // Clear regular response tracking
                    call.responseBody = "";
                    call.responseBodyChunks = [];
                    // Parse the data we found
                    sseParseBuffer = dataToCheck;
                    
                    // Parse SSE events from the buffer
                    const lines = sseParseBuffer.split("\n");
                    let currentEvent = { data: [], event: null, id: null };
                    
                    for (const line of lines) {
                      if (line === "") {
                        // Empty line indicates end of event
                        if (currentEvent.data.length > 0 || currentEvent.event || currentEvent.id) {
                          const eventData = currentEvent.data.join("\n");
                          call.sseEvents.push({
                            timestamp: new Date().toISOString(),
                            event: currentEvent.event || "message",
                            id: currentEvent.id,
                            data: eventData,
                          });
                          call.sseRawData += eventData + "\n";
                          
                          // Broadcast SSE event
                          broadcastUpdate({
                            type: "sse_event",
                            callId: call.id,
                            event: {
                              timestamp: new Date().toISOString(),
                              event: currentEvent.event || "message",
                              id: currentEvent.id,
                              data: eventData,
                            },
                            totalEvents: call.sseEvents.length,
                          });
                        }
                        currentEvent = { data: [], event: null, id: null };
                      } else if (line.startsWith("data:")) {
                        currentEvent.data.push(line.substring(5).trimStart());
                      } else if (line.startsWith("event:")) {
                        currentEvent.event = line.substring(6).trim();
                      } else if (line.startsWith("id:")) {
                        currentEvent.id = line.substring(3).trim();
                      } else if (line.startsWith("retry:")) {
                        // Ignore retry field
                      }
                    }
                    
                    // Handle any remaining event
                    if (currentEvent.data.length > 0 || currentEvent.event || currentEvent.id) {
                      const eventData = currentEvent.data.join("\n");
                      call.sseEvents.push({
                        timestamp: new Date().toISOString(),
                        event: currentEvent.event || "message",
                        id: currentEvent.id,
                        data: eventData,
                      });
                      call.sseRawData += eventData + "\n";
                      
                      broadcastUpdate({
                        type: "sse_event",
                        callId: call.id,
                        event: {
                          timestamp: new Date().toISOString(),
                          event: currentEvent.event || "message",
                          id: currentEvent.id,
                          data: eventData,
                        },
                        totalEvents: call.sseEvents.length,
                      });
                    }
                    
                    sseParseBuffer = ""; // Clear since we've parsed it
                  }
                }
                
                // Handle any remaining SSE buffer
                if (detectedAsSSE && call && sseParseBuffer.trim()) {
                  call.sseRawData += sseParseBuffer;
                }
                // Ensure final update is sent even if stream was empty
                if (!streamStarted && call) {
                  broadcastUpdate({
                    type: "call_updated",
                    call: call,
                  });
                }
                break;
              }

              streamStarted = true;
              totalSize += value.byteLength;
              
              // Stop tracking if response is too large
              if (totalSize > maxSize) {
                console.warn(`⚠️ Response body too large (${totalSize} bytes), stopping tracking`);
                if (call) {
                  if (detectedAsSSE) {
                    call.sseRawData = (call.sseRawData || "") + "\n[Response too large, truncated...]";
                  } else {
                    call.responseBody = call.responseBody + "\n[Response too large, truncated...]";
                  }
                }
                break;
              }

              // Decode chunk
              const chunk = decoder.decode(value, { stream: true });
              
              // Early SSE detection: check first few chunks for SSE format
              if (!detectedAsSSE && call && chunk) {
                sseDetectionBuffer += chunk;
                // Check if we have enough data to detect SSE format (look for "data:" prefix)
                if (sseDetectionBuffer.length > 50 && sseDetectionBuffer.includes('data:')) {
                  detectedAsSSE = true;
                  call.responseType = "sse";
                  call.sseEvents = [];
                  call.sseRawData = "";
                  // Clear regular response tracking
                  call.responseBody = "";
                  call.responseBodyChunks = [];
                  // Start with the detection buffer
                  sseParseBuffer = sseDetectionBuffer;
                }
              }
              
              if (call && chunk) {
                if (detectedAsSSE) {
                  // Handle as SSE - add chunk to parse buffer
                  sseParseBuffer += chunk;
                  call.sseRawData = (call.sseRawData || "") + chunk;
                  
                  // Parse SSE events from the buffer (events can span chunks)
                  const lines = sseParseBuffer.split("\n");
                  sseParseBuffer = lines.pop() || ""; // Keep incomplete line in buffer
                  
                  let currentEvent = { data: [], event: null, id: null };
                  
                  for (const line of lines) {
                    if (line === "") {
                      // Empty line indicates end of event
                      if (currentEvent.data.length > 0 || currentEvent.event || currentEvent.id) {
                        const eventData = currentEvent.data.join("\n");
                        call.sseEvents = call.sseEvents || [];
                        call.sseEvents.push({
                          timestamp: new Date().toISOString(),
                          event: currentEvent.event || "message",
                          id: currentEvent.id,
                          data: eventData,
                        });
                        
                        // Broadcast SSE event
                        broadcastUpdate({
                          type: "sse_event",
                          callId: call.id,
                          event: {
                            timestamp: new Date().toISOString(),
                            event: currentEvent.event || "message",
                            id: currentEvent.id,
                            data: eventData,
                          },
                          totalEvents: call.sseEvents.length,
                        });
                      }
                      currentEvent = { data: [], event: null, id: null };
                    } else if (line.startsWith("data:")) {
                      currentEvent.data.push(line.substring(5).trimStart());
                    } else if (line.startsWith("event:")) {
                      currentEvent.event = line.substring(6).trim();
                    } else if (line.startsWith("id:")) {
                      currentEvent.id = line.substring(3).trim();
                    } else if (line.startsWith("retry:")) {
                      // Ignore retry field
                    }
                  }
                } else {
                  // Handle as regular streaming response
                  call.responseBody = (call.responseBody || "") + chunk;
                  call.responseBodyChunks = call.responseBodyChunks || [];
                  call.responseBodyChunks.push({
                    timestamp: new Date().toISOString(),
                    chunk: chunk,
                  });

                  // Broadcast incremental update
                  broadcastUpdate({
                    type: "response_body_chunk",
                    callId: call.id,
                    chunk: chunk,
                    totalLength: call.responseBody.length,
                  });
                }
              }
            }

            // If we didn't detect SSE during streaming, check if response body is SSE format
            // (fallback for cases where SSE format appears later in the stream or arrives as single chunk)
            if (call && call.responseBody && call.responseType !== "sse") {
              // Check if response contains SSE format (look for "data:" prefix)
              const hasSSEFormat = call.responseBody.includes('data:');
              
              if (hasSSEFormat) {
                // Convert to SSE format
                call.responseType = "sse";
                call.sseEvents = [];
                call.sseRawData = "";
                
                // Parse SSE events from the response body
                let buffer = call.responseBody;
                const lines = buffer.split("\n");
                let currentEvent = { data: [], event: null, id: null };

                for (const line of lines) {
                  if (line === "") {
                    // Empty line indicates end of event
                    if (currentEvent.data.length > 0 || currentEvent.event || currentEvent.id) {
                      const eventData = currentEvent.data.join("\n");
                      call.sseEvents.push({
                        timestamp: new Date().toISOString(),
                        event: currentEvent.event || "message",
                        id: currentEvent.id,
                        data: eventData,
                      });
                      call.sseRawData += eventData + "\n";
                      
                      // Broadcast SSE event
                      broadcastUpdate({
                        type: "sse_event",
                        callId: call.id,
                        event: {
                          timestamp: new Date().toISOString(),
                          event: currentEvent.event || "message",
                          id: currentEvent.id,
                          data: eventData,
                        },
                        totalEvents: call.sseEvents.length,
                      });
                    }
                    currentEvent = { data: [], event: null, id: null };
                  } else if (line.startsWith("data:")) {
                    currentEvent.data.push(line.substring(5).trimStart());
                  } else if (line.startsWith("event:")) {
                    currentEvent.event = line.substring(6).trim();
                  } else if (line.startsWith("id:")) {
                    currentEvent.id = line.substring(3).trim();
                  } else if (line.startsWith("retry:")) {
                    // Ignore retry field
                  }
                }
                
                // Handle any remaining event in buffer
                if (currentEvent.data.length > 0 || currentEvent.event || currentEvent.id) {
                  const eventData = currentEvent.data.join("\n");
                  call.sseEvents.push({
                    timestamp: new Date().toISOString(),
                    event: currentEvent.event || "message",
                    id: currentEvent.id,
                    data: eventData,
                  });
                  call.sseRawData += eventData + "\n";
                  
                  broadcastUpdate({
                    type: "sse_event",
                    callId: call.id,
                    event: {
                      timestamp: new Date().toISOString(),
                      event: currentEvent.event || "message",
                      id: currentEvent.id,
                      data: eventData,
                    },
                    totalEvents: call.sseEvents.length,
                  });
                }
                
                // Clear responseBody since we're treating it as SSE
                delete call.responseBody;
                delete call.responseBodyChunks;
              } else if (contentType.includes("application/json")) {
                // Try to parse as JSON if content-type suggests it (only at the end)
                try {
                  call.responseBodyParsed = JSON.parse(call.responseBody);
                } catch (e) {
                  // Not valid JSON, might be streaming JSON or incomplete
                  // Try to parse as NDJSON (newline-delimited JSON)
                  try {
                    const lines = call.responseBody.trim().split('\n').filter(line => line.trim());
                    if (lines.length > 1) {
                      call.responseBodyParsed = lines.map(line => {
                        try {
                          return JSON.parse(line);
                        } catch {
                          return line;
                        }
                      });
                    }
                  } catch (e2) {
                    // Not NDJSON either, keep as text
                  }
                }
              }
            }

            // Broadcast final update
            if (call) {
              broadcastUpdate({
                type: "call_updated",
                call: call,
              });
            }

            console.log(`✅ Response stream completed. Captured ${call?.responseBody?.length || call?.sseEvents?.length || 0} items`);
          } catch (error) {
            console.error("❌ Error capturing response stream:", error);
            if (call) {
              call.responseError = error.message;
              broadcastUpdate({
                type: "call_updated",
                call: call,
              });
            }
          }
        })();

        // Return the client stream
        return new Response(clientStream, {
          status: proxyResponse.status,
          statusText: proxyResponse.statusText,
          headers: proxyResponse.headers,
        });
      }

      // For non-text responses or if streaming is not applicable, read and forward
      const responseBody = await proxyResponse.arrayBuffer();
      console.log(`✅ Proxied response: ${proxyResponse.status} ${responseBody.byteLength} bytes`);

      // Track response body for non-streaming responses (limit size to prevent memory issues)
      if (call && responseBody.byteLength < 1024 * 1024) { // Only track if < 1MB
        try {
          const decoder = new TextDecoder();
          const responseText = decoder.decode(responseBody);
          call.responseBody = responseText;
          if (contentType.includes("application/json")) {
            try {
              call.responseBodyParsed = JSON.parse(responseText);
            } catch (e) {
              // Not valid JSON, keep as text
            }
          }
        } catch (e) {
          console.warn("⚠️ Could not decode response body:", e.message);
        }
      }

      // Broadcast updated call with response
      if (call) {
        broadcastUpdate({
          type: "call_updated",
          call: call,
        });
      }

      return new Response(responseBody, {
        status: proxyResponse.status,
        statusText: proxyResponse.statusText,
        headers: proxyResponse.headers,
      });
    } catch (error) {
      console.error(`❌ Proxy error for ${url.pathname}:`, error);
      
      // Track error in call
      const call = networkCalls[networkCalls.length - 1];
      if (call) {
        call.error = error.message;
        call.responseStatus = 502;
        broadcastUpdate({
          type: "call_updated",
          call: call,
        });
      }

      return new Response(
        JSON.stringify({ 
          error: "Proxy error", 
          message: error.message 
        }),
        {
          status: 502,
          headers: {
            "Content-Type": "application/json",
          },
        }
      );
    }
  },
  websocket: {
    open(ws) {
      wsClients.add(ws);
      // Send current list of calls when client connects
      ws.send(
        JSON.stringify({
          type: "initial_data",
          calls: networkCalls,
          total: networkCalls.length,
        })
      );
    },
    message(ws, message) {
      // Handle any messages from client if needed
      try {
        const data = JSON.parse(message);
        if (data.type === "ping") {
          ws.send(JSON.stringify({ type: "pong" }));
        }
      } catch (e) {
        // Ignore invalid messages
      }
    },
    close(ws) {
      wsClients.delete(ws);
    },
  },
});

console.log(`🚀 Interceptor server running on http://localhost:${server.port}`);
console.log(`📊 Dashboard available at http://localhost:${server.port}/app`);

