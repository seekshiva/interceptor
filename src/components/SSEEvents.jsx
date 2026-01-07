// SSE Events Component
function SSEEvents({ call }) {
    const containerRef = React.useRef(null);

    React.useEffect(() => {
        if (containerRef.current && call.sseEvents) {
            containerRef.current.scrollTop = containerRef.current.scrollHeight;
        }
    }, [call.sseEvents?.length]);

    if (!call.sseEvents || call.sseEvents.length === 0) {
        return (
            <div className="no-body" style={{color: '#6b7280'}}>
                Waiting for SSE events...
            </div>
        );
    }

    return (
        <>
            <div className="body-content">
                <div style={{color: '#059669', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                    <span>📡 Server-Sent Events (Streaming)</span>
                    <span style={{fontSize: '12px', color: '#6b7280'}}>
                        {call.sseEvents.length} event{call.sseEvents.length !== 1 ? 's' : ''} captured
                    </span>
                </div>
                <div ref={containerRef} className="sse-events-container">
                    {call.sseEvents.map((event, idx) => {
                        const time = new Date(event.timestamp).toLocaleTimeString();
                        let dataDisplay = event.data;
                        try {
                            const parsed = JSON.parse(event.data);
                            dataDisplay = JSON.stringify(parsed, null, 2);
                        } catch (e) {
                            // Not JSON, use as-is
                        }
                        return (
                            <div key={idx} className="sse-event">
                                <div className="sse-event-header">
                                    <span className="sse-event-number">#{idx + 1}</span>
                                    <span className="sse-event-time">{time}</span>
                                    {event.event && <span className="sse-event-type">{event.event}</span>}
                                    {event.id && <span className="sse-event-id">ID: {event.id}</span>}
                                </div>
                                <div className="sse-event-data">
                                    <pre>{dataDisplay}</pre>
                                </div>
                            </div>
                        );
                    })}
                </div>
                {call.sseRawData && (
                    <div style={{marginTop: '16px'}}>
                        <div className="detail-label" style={{marginBottom: '8px'}}>Raw SSE Data</div>
                        <div className="body-content" style={{maxHeight: '300px'}}>
                            <pre style={{whiteSpace: 'pre-wrap', wordWrap: 'break-word', fontSize: '12px'}}>{call.sseRawData}</pre>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}

