import { serve } from "bun";
import { readFileSync } from "fs";
import { join } from "path";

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

    // Track all other requests (ignore /app requests)
    // Only track if pathname doesn't start with /app
    if (!url.pathname.startsWith("/app")) {
      // Clone request IMMEDIATELY for body reading (before response is returned)
      let bodyReq = null;
      let bodyStream = null;
      if (["POST", "PUT", "PATCH"].includes(req.method)) {
        try {
          bodyReq = req.clone();
          // Also try to get the body stream directly
          if (req.body) {
            bodyStream = req.body;
          }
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
      
      const call = {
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

      // Read body BEFORE returning response (for POST/PUT/PATCH)
      if (["POST", "PUT", "PATCH"].includes(req.method) && bodyReq) {
        const contentType = req.headers.get("content-type") || "";
        const contentLength = req.headers.get("content-length");
        console.log(`📏 Content-Length header: ${contentLength || "not set"}`);
        console.log("🔍 Reading body BEFORE response...");
        
        try {
          // Read body immediately from cloned request
          let bodyText = "";
          
          try {
            bodyText = await bodyReq.text();
            console.log(`📄 Body read successfully: ${bodyText.length} bytes`);
          } catch (textError) {
            console.warn("⚠️ text() failed, trying arrayBuffer():", textError.message);
            try {
              const buffer = await bodyReq.arrayBuffer();
              if (buffer.byteLength > 0) {
                bodyText = new TextDecoder().decode(buffer);
                console.log(`📄 arrayBuffer() succeeded: ${bodyText.length} bytes`);
              }
            } catch (bufferError) {
              console.error("❌ arrayBuffer() also failed:", bufferError.message);
            }
          }
          
          if (bodyText && bodyText.length > 0) {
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

    // Default response for intercepted requests (all non-/app paths)
    console.log(`✅ Returning plain text response for ${url.pathname}`);
    const response = new Response("Request intercepted", {
      status: 200,
      headers: {
        "Content-Type": "text/plain",
        "Cache-Control": "no-cache",
      },
    });
    return response;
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

