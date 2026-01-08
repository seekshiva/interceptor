// Main App Component
const { useState, useEffect, useRef, useCallback } = React;

function App() {
    const [calls, setCalls] = useState([]);
    const [filterValue, setFilterValue] = useState('');
    const [selectedCallId, setSelectedCallId] = useState(null);
    const [connected, setConnected] = useState(false);
    const [isLeftPaneExpanded, setIsLeftPaneExpanded] = useState(false);
    const wsRef = useRef(null);
    const listRef = useRef(null);
    const reconnectTimeoutRef = useRef(null);
    const messagesContainerRef = useRef(null);

    const selectedCall = calls.find(c => c.id === selectedCallId);
    
    // Filter calls for /v1/messages path
    const messagesCalls = calls.filter(call => call.pathname === '/v1/messages');

    const connectWebSocket = useCallback(() => {
        if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
            reconnectTimeoutRef.current = null;
        }

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        
        wsRef.current = new WebSocket(wsUrl);

        wsRef.current.onopen = () => {
            console.log('WebSocket connected');
            setConnected(true);
        };

        wsRef.current.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                
                if (data.type === 'initial_data') {
                    setCalls(data.calls || []);
                    setSelectedCallId(prev => {
                        if (!prev && data.calls && data.calls.length > 0) {
                            return data.calls[data.calls.length - 1].id;
                        }
                        return prev;
                    });
                } else if (data.type === 'new_call') {
                    setCalls(prev => {
                        const updated = [...prev, data.call];
                        // Auto-scroll to end if it's a /v1/messages call
                        if (data.call.pathname === '/v1/messages') {
                            setTimeout(() => {
                                if (messagesContainerRef.current) {
                                    messagesContainerRef.current.scrollLeft = messagesContainerRef.current.scrollWidth;
                                }
                            }, 100);
                        }
                        return updated;
                    });
                    setSelectedCallId(prev => {
                        if (!prev) {
                            return data.call.id;
                        }
                        return prev;
                    });
                } else if (data.type === 'call_updated') {
                    setCalls(prev => prev.map(c => c.id === data.call.id ? data.call : c));
                } else if (data.type === 'sse_event') {
                    setCalls(prev => prev.map(c => {
                        if (String(c.id) === String(data.callId)) {
                            const updated = { ...c };
                            if (!updated.sseEvents) updated.sseEvents = [];
                            updated.sseEvents = [...updated.sseEvents, data.event];
                            if (data.event.data) {
                                updated.sseRawData = (updated.sseRawData || '') + data.event.data + '\n';
                            }
                            return updated;
                        }
                        return c;
                    }));
                } else if (data.type === 'response_body_chunk') {
                    setCalls(prev => prev.map(c => {
                        if (String(c.id) === String(data.callId)) {
                            const updated = { ...c };
                            updated.responseBody = (updated.responseBody || '') + data.chunk;
                            if (!updated.responseBodyChunks) updated.responseBodyChunks = [];
                            updated.responseBodyChunks = [...updated.responseBodyChunks, {
                                timestamp: new Date().toISOString(),
                                chunk: data.chunk,
                            }];
                            return updated;
                        }
                        return c;
                    }));
                }
            } catch (e) {
                console.error('Error parsing WebSocket message:', e);
            }
        };

        wsRef.current.onerror = (error) => {
            console.error('WebSocket error:', error);
            setConnected(false);
        };

        wsRef.current.onclose = () => {
            console.log('WebSocket disconnected');
            setConnected(false);
            reconnectTimeoutRef.current = setTimeout(connectWebSocket, 3000);
        };
    }, []);

    useEffect(() => {
        connectWebSocket();

        const pingInterval = setInterval(() => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'ping' }));
            }
        }, 30000);

        return () => {
            clearInterval(pingInterval);
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
            if (wsRef.current) {
                wsRef.current.close();
            }
        };
    }, [connectWebSocket]);

    const handleClearCalls = () => {
        if (window.confirm('Are you sure you want to clear all tracked calls?')) {
            setCalls([]);
            setSelectedCallId(null);
        }
    };

    const handleExportData = () => {
        const dataStr = JSON.stringify(calls, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `network-calls-${new Date().toISOString()}.json`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const filtered = filterValue.trim() 
        ? calls.filter(call => {
            const filter = filterValue.toLowerCase();
            return call.method.toLowerCase().includes(filter) ||
                   call.pathname.toLowerCase().includes(filter) ||
                   call.ip.toLowerCase().includes(filter) ||
                   call.url.toLowerCase().includes(filter);
        })
        : calls;

    // Auto-select if selected call is filtered out
    useEffect(() => {
        if (selectedCallId && filtered.length > 0 && !filtered.find(c => c.id === selectedCallId)) {
            setSelectedCallId(filtered[filtered.length - 1].id);
        }
    }, [filtered, selectedCallId]);

    // Auto-scroll to end when new /v1/messages call is added
    useEffect(() => {
        if (messagesContainerRef.current && messagesCalls.length > 0) {
            messagesContainerRef.current.scrollLeft = messagesContainerRef.current.scrollWidth;
        }
    }, [messagesCalls.length]);

    return (
        <div className="container">
            <div className="dashboard">
                <button 
                    className={`sidebar-toggle ${isLeftPaneExpanded ? 'expanded' : ''}`}
                    onClick={() => setIsLeftPaneExpanded(!isLeftPaneExpanded)}
                    title={isLeftPaneExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
                >
                    <span className="toggle-icon">☰</span>
                </button>
                <div className={`left-pane ${isLeftPaneExpanded ? 'expanded' : 'collapsed'}`}>
                    <div className="pane-header">
                        <h2>Network Requests</h2>
                        <button 
                            className="close-sidebar-btn"
                            onClick={() => setIsLeftPaneExpanded(false)}
                            title="Close sidebar"
                        >
                            ×
                        </button>
                    </div>
                    <div className="controls">
                        <input 
                            type="text" 
                            className="filter-input" 
                            placeholder="Filter by method, path, or IP..."
                            value={filterValue}
                            onChange={(e) => setFilterValue(e.target.value)}
                        />
                        <button className="btn btn-secondary" onClick={handleClearCalls}>
                            Clear All
                        </button>
                        <button className="btn btn-primary" onClick={handleExportData}>
                            Export JSON
                        </button>
                    </div>
                    <div className="pane-content">
                        <CallsList 
                            calls={calls}
                            filterValue={filterValue}
                            selectedCallId={selectedCallId}
                            onSelectCall={setSelectedCallId}
                            listRef={listRef}
                        />
                    </div>
                </div>
                <div className="right-pane">
                    <div className="pane-header">
                        <h2>
                            /v1/messages Requests ({messagesCalls.length})
                        </h2>
                    </div>
                    <div className="pane-content messages-container" ref={messagesContainerRef}>
                        {messagesCalls.length === 0 ? (
                            <div className="detail-view-empty">
                                No /v1/messages requests yet
                            </div>
                        ) : (
                            messagesCalls.map(call => (
                                <div key={call.id} className="message-call-details">
                                    <MessageCallDetails call={call} />
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// Render the app
const rootElement = document.getElementById('root');
const root = ReactDOM.createRoot(rootElement);
root.render(<App />);

