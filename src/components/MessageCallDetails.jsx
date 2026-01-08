// Message Call Details Component (for /v1/messages calls)
function MessageCallDetails({ call }) {
    const responseBodyRef = React.useRef(null);

    // Auto-scroll response body as it streams
    React.useEffect(() => {
        if (responseBodyRef.current && call?.responseBodyChunks) {
            responseBodyRef.current.scrollTop = responseBodyRef.current.scrollHeight;
        }
    }, [call?.responseBodyChunks?.length, call?.responseBody?.length]);

    if (!call) {
        return (
            <div className="detail-view-empty">
                Select a request from the list to view details
            </div>
        );
    }

    return (
        <div className="detail-view">
            <div className="detail-section">
                <div className="detail-section-title">Request Information</div>
                <div className="detail-item">
                    <div className="detail-label">Full URL</div>
                    <div className="detail-value">{call.url}</div>
                </div>
                <div className="detail-item">
                    <div className="detail-label">Timestamp</div>
                    <div className="detail-value">{formatTimestamp(call.timestamp)}</div>
                </div>
            </div>

            <CollapsibleSection title="Headers">
                <table className="headers-table">
                    <thead>
                        <tr>
                            <th>Header Name</th>
                            <th>Value</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Object.entries(call.headers || {}).map(([key, value]) => (
                            <tr key={key}>
                                <td>{key}</td>
                                <td>{String(value)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </CollapsibleSection>

            <div className="detail-section">
                <div className="detail-section-title">Request Body</div>
                {call.body !== null && call.body !== undefined ? (
                    <div className="body-content">
                        <pre>{formatBody(call.body)}</pre>
                    </div>
                ) : (
                    <div className="no-body">No body content for this request</div>
                )}
            </div>

            <div className="detail-section">
                <div className="detail-section-title">Response Information</div>
                {call.responseStatus !== undefined || call.responseHeaders || call.responseBody !== undefined ? (
                    <>
                        {call.responseStatus !== undefined && (
                            <div className="detail-item">
                                <div className="detail-label">Status Code</div>
                                <div className="detail-value">
                                    <span className={`status-badge status-${getStatusClass(call.responseStatus)}`}>
                                        {call.responseStatus} {getStatusText(call.responseStatus)}
                                    </span>
                                </div>
                            </div>
                        )}
                        {call.responseType && (
                            <div className="detail-item">
                                <div className="detail-label">Response Type</div>
                                <div className="detail-value">{call.responseType.toUpperCase()}</div>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="no-body">Waiting for response...</div>
                )}
            </div>

            {call.responseHeaders && Object.keys(call.responseHeaders).length > 0 && (
                <CollapsibleSection title="Response Headers">
                    <table className="headers-table">
                        <thead>
                            <tr>
                                <th>Header Name</th>
                                <th>Value</th>
                            </tr>
                        </thead>
                        <tbody>
                            {Object.entries(call.responseHeaders).map(([key, value]) => (
                                <tr key={key}>
                                    <td>{key}</td>
                                    <td>{String(value)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </CollapsibleSection>
            )}

            <div className="detail-section">
                <div className="detail-section-title">Response Body</div>
                {call.responseType === 'sse' ? (
                    <SSEEvents call={call} />
                ) : call.responseBodyChunks !== undefined ? (
                    // Streaming response (chunks array exists, even if empty)
                    call.responseBody && call.responseBody !== '' ? (
                        <div className="body-content">
                            <div style={{color: '#059669', fontWeight: 600, marginBottom: '8px', fontSize: '12px'}}>
                                {call.responseBodyChunks.length > 0 ? (
                                    <span>📡 Streaming ({call.responseBodyChunks.length} chunks, {call.responseBody.length} chars)</span>
                                ) : (
                                    <span>✅ Complete</span>
                                )}
                            </div>
                            <div ref={responseBodyRef} style={{maxHeight: '500px', overflow: 'auto'}}>
                                <pre>{formatBody(call.responseBodyParsed || call.responseBody)}</pre>
                            </div>
                        </div>
                    ) : (
                        <div className="no-body" style={{color: '#059669'}}>📡 Waiting for response stream...</div>
                    )
                ) : call.responseBody !== undefined && call.responseBody !== null && call.responseBody !== '' ? (
                    <div className="body-content">
                        <div style={{color: '#059669', fontWeight: 600, marginBottom: '8px', fontSize: '12px'}}>
                            <span>✅ Complete</span>
                        </div>
                        <div ref={responseBodyRef} style={{maxHeight: '500px', overflow: 'auto'}}>
                            <pre>{formatBody(call.responseBodyParsed || call.responseBody)}</pre>
                        </div>
                    </div>
                ) : call.responseStatus !== undefined ? (
                    <div className="no-body">No response body available</div>
                ) : (
                    <div className="no-body">Response not yet received</div>
                )}
            </div>
        </div>
    );
}
