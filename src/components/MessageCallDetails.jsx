// Helper function to preprocess custom XML-like tags
function preprocessCustomTags(text) {
    if (!text || typeof text !== 'string') return text;
    
    // List of known custom tags to highlight
    const customTags = [
        'example', 'system-requirement', 'system-reminder', 
        'requirement', 'note', 'important', 'warning', 'tip',
        'instruction', 'guideline', 'rule', 'constraint'
    ];
    
    let processed = text;
    
    // Convert custom tags to styled divs
    // Process in reverse order to handle nested tags correctly
    customTags.forEach(tag => {
        // Match opening tags (with optional attributes and whitespace)
        const openTagRegex = new RegExp(`<${tag}(\\s[^>]*)?>`, 'gi');
        // Match closing tags
        const closeTagRegex = new RegExp(`</${tag}>`, 'gi');
        
        // Replace opening tags with styled div
        processed = processed.replace(openTagRegex, (match) => {
            // Extract attributes if any (but don't use them for now)
            return `<div class="llm-custom-tag llm-custom-tag-${tag}"><div class="llm-custom-tag-header">${tag.replace(/-/g, ' ')}</div><div class="llm-custom-tag-content">`;
        });
        
        // Replace closing tags
        processed = processed.replace(closeTagRegex, '</div></div>');
    });
    
    return processed;
}

// Helper function to render markdown safely
function renderMarkdown(text) {
    if (!text || typeof text !== 'string') return text;
    
    try {
        // Check if marked and DOMPurify are available
        if (typeof marked !== 'undefined' && typeof DOMPurify !== 'undefined') {
            // Preprocess custom tags first
            const preprocessed = preprocessCustomTags(text);
            
            // Parse markdown
            const html = marked.parse(preprocessed);
            
            // Configure DOMPurify to allow our custom tag classes
            const sanitized = DOMPurify.sanitize(html, {
                ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'ul', 'ol', 'li', 'code', 'pre', 'blockquote', 'a', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div', 'span'],
                ALLOWED_ATTR: ['href', 'class', 'data-original'],
                ALLOW_DATA_ATTR: true
            });
            
            return <div className="llm-markdown-content" dangerouslySetInnerHTML={{ __html: sanitized }} />;
        }
    } catch (e) {
        console.error('Error rendering markdown:', e);
    }
    
    // Fallback to plain text
    return <pre className="llm-text-content">{text}</pre>;
}

// LLM Request Body Component - Custom rendering for LLM API calls
function LLMRequestBody({ body }) {
    let parsedBody;
    try {
        parsedBody = typeof body === 'string' ? JSON.parse(body) : body;
    } catch (e) {
        // If parsing fails, fall back to regular display
        return (
            <div className="body-content">
                <pre>{formatBody(body)}</pre>
            </div>
        );
    }

    const { model, messages, system, tools } = parsedBody;

    return (
        <div className="llm-request-body">
            {/* Model Name - Highlighted at top */}
            {model && (
                <div className="llm-model-badge">
                    <span className="llm-model-label">Model:</span>
                    <span className="llm-model-name">{model}</span>
                </div>
            )}

            {/* System Messages */}
            {system && Array.isArray(system) && system.length > 0 && (
                <div className="llm-section">
                    <div className="llm-section-title">System Messages</div>
                    <div className="llm-system-messages">
                        {system.map((sysMsg, idx) => (
                            <div key={idx} className="llm-message llm-message-system">
                                <div className="llm-message-role">system</div>
                                <div className="llm-message-content">
                                    {sysMsg.type === 'text' ? (
                                        renderMarkdown(sysMsg.text)
                                    ) : (
                                        <pre>{JSON.stringify(sysMsg, null, 2)}</pre>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Messages */}
            {messages && Array.isArray(messages) && messages.length > 0 && (
                <div className="llm-section">
                    <div className="llm-section-title">Messages</div>
                    <div className="llm-messages-list">
                        {messages.map((msg, idx) => (
                            <div key={idx} className={`llm-message llm-message-${msg.role}`}>
                                <div className="llm-message-role">{msg.role}</div>
                                <div className="llm-message-content">
                                    {Array.isArray(msg.content) ? (
                                        <div className="llm-content-array">
                                            {msg.content.map((contentItem, contentIdx) => (
                                                <div key={contentIdx} className="llm-content-item">
                                                    {contentItem.type === 'text' ? (
                                                        renderMarkdown(contentItem.text)
                                                    ) : (
                                                        <div className="llm-content-other">
                                                            <div className="llm-content-type">{contentItem.type}</div>
                                                            <pre>{JSON.stringify(contentItem, null, 2)}</pre>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : typeof msg.content === 'string' ? (
                                        renderMarkdown(msg.content)
                                    ) : (
                                        <pre>{JSON.stringify(msg.content, null, 2)}</pre>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Tools - Collapsed by default */}
            {tools && Array.isArray(tools) && tools.length > 0 && (
                <CollapsibleSection title={`Tools (${tools.length})`} defaultCollapsed={true}>
                    <div className="llm-tools-list">
                        {tools.map((tool, idx) => (
                            <div key={idx} className="llm-tool-item">
                                <div className="llm-tool-name">{tool.name}</div>
                                {tool.description && (
                                    <div className="llm-tool-description">{tool.description}</div>
                                )}
                                {tool.input_schema && (
                                    <div className="llm-tool-schema">
                                        <pre>{JSON.stringify(tool.input_schema, null, 2)}</pre>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </CollapsibleSection>
            )}

            {/* Other fields - show as JSON if present */}
            {(() => {
                const otherFields = { ...parsedBody };
                delete otherFields.model;
                delete otherFields.messages;
                delete otherFields.system;
                delete otherFields.tools;
                const hasOtherFields = Object.keys(otherFields).length > 0;
                return hasOtherFields ? (
                    <CollapsibleSection title="Other Parameters" defaultCollapsed={true}>
                        <div className="body-content">
                            <pre>{JSON.stringify(otherFields, null, 2)}</pre>
                        </div>
                    </CollapsibleSection>
                ) : null;
            })()}
        </div>
    );
}

// Message Call Details Component (for /v1/messages calls)
function MessageCallDetails({ call }) {
    const responseBodyRef = React.useRef(null);
    const detailViewRef = React.useRef(null);

    // Auto-scroll response body as it streams (for non-SSE responses)
    React.useEffect(() => {
        if (responseBodyRef.current && call?.responseBodyChunks) {
            responseBodyRef.current.scrollTop = responseBodyRef.current.scrollHeight;
        }
    }, [call?.responseBodyChunks?.length, call?.responseBody?.length]);

    // Auto-scroll entire detail view to bottom when SSE data streams in
    React.useEffect(() => {
        if (detailViewRef.current && call?.responseType === 'sse') {
            // Use requestAnimationFrame to ensure DOM has updated
            requestAnimationFrame(() => {
                if (detailViewRef.current) {
                    // Try scrolling the detail-view container
                    const container = detailViewRef.current;
                    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
                    
                    if (isNearBottom) {
                        container.scrollTop = container.scrollHeight;
                    }
                    
                    // Also try scrolling the parent message-call-details container if it exists
                    const parentContainer = container.closest('.message-call-details');
                    if (parentContainer) {
                        const parentIsNearBottom = parentContainer.scrollHeight - parentContainer.scrollTop - parentContainer.clientHeight < 100;
                        if (parentIsNearBottom) {
                            parentContainer.scrollTop = parentContainer.scrollHeight;
                        }
                    }
                }
            });
        }
    }, [call?.sseRawData, call?.sseEvents?.length, call?.responseType]);

    if (!call) {
        return (
            <div className="detail-view-empty">
                Select a request from the list to view details
            </div>
        );
    }

    return (
        <div className="detail-view" ref={detailViewRef}>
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
                    <LLMRequestBody body={call.body} />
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
