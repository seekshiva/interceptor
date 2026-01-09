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

// Tool Accordion Component - Individual tool with collapsible content
function ToolAccordion({ tool }) {
    const [collapsed, setCollapsed] = React.useState(true);
    
    const hasContent = tool.description || tool.input_schema;
    
    return (
        <div className="llm-tool-item">
            <div 
                className={`llm-tool-header ${collapsed ? 'collapsed' : ''}`}
                onClick={() => hasContent && setCollapsed(!collapsed)}
                style={{ cursor: hasContent ? 'pointer' : 'default' }}
            >
                <span className="llm-tool-name">{tool.name}</span>
                {hasContent && (
                    <span className="llm-tool-toggle">{collapsed ? '▶' : '▼'}</span>
                )}
            </div>
            {!collapsed && (
                <div className="llm-tool-content">
                    {tool.description && (
                        <div className="llm-tool-description">{tool.description}</div>
                    )}
                    {tool.input_schema && (
                        <div className="llm-tool-schema">
                            <pre>{JSON.stringify(tool.input_schema, null, 2)}</pre>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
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
                            <ToolAccordion key={idx} tool={tool} />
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

// JSON Response Segments Component - Display regular JSON responses with content arrays in segmented way
function JSONResponseSegments({ call }) {
    const [selectedSegmentIndex, setSelectedSegmentIndex] = React.useState(null);
    const jsonContainerRef = React.useRef(null);
    
    // Parse the JSON response and extract segments
    // This handles single SSE events sent as JSON (instead of SSE format)
    const parsedData = React.useMemo(() => {
        if (!call.responseBody) return null;
        
        try {
            const parsed = call.responseBodyParsed || JSON.parse(call.responseBody);
            
            // Check if this looks like an SSE event (has type, id, or other SSE event fields)
            // This is a single event sent as JSON instead of SSE format
            const isSSEEvent = parsed && typeof parsed === 'object' && (
                parsed.type || // SSE events have a type field
                parsed.id || // SSE events often have an id
                (parsed.content && Array.isArray(parsed.content)) // Or has content array
            );
            
            if (isSSEEvent) {
                const segments = [];
                let fullText = '';
                
                // Extract segments from content array if it exists
                if (Array.isArray(parsed.content) && parsed.content.length > 0) {
                    parsed.content.forEach((item, idx) => {
                        if (item.type === 'text' && item.text) {
                            segments.push({
                                index: idx,
                                type: 'text',
                                text: item.text,
                                startPos: fullText.length,
                                endPos: fullText.length + item.text.length
                            });
                            fullText += item.text;
                        } else if (item.type === 'tool_use') {
                            segments.push({
                                index: idx,
                                type: 'tool_use',
                                text: `🔧 Tool: ${item.name || 'Unknown'}`,
                                data: item
                            });
                        } else {
                            // Other content types
                            segments.push({
                                index: idx,
                                type: item.type || 'unknown',
                                text: JSON.stringify(item, null, 2),
                                data: item
                            });
                        }
                    });
                } else if (parsed.text) {
                    // If there's a direct text field (some event formats)
                    segments.push({
                        index: 0,
                        type: 'text',
                        text: parsed.text,
                        startPos: 0,
                        endPos: parsed.text.length
                    });
                    fullText = parsed.text;
                }
                
                // If we have segments or this is clearly an SSE event structure, return it
                if (segments.length > 0 || isSSEEvent) {
                    return {
                        event: parsed,
                        segments: segments,
                        fullText: fullText,
                        usage: parsed.usage || null,
                        eventType: parsed.type || 'unknown'
                    };
                }
            }
        } catch (e) {
            console.error('Error parsing JSON response:', e);
        }
        
        return null;
    }, [call.responseBody, call.responseBodyParsed]);
    
    if (!parsedData) {
        // Fallback to regular JSON display
        return (
            <div className="body-content">
                <div style={{color: '#059669', fontWeight: 600, marginBottom: '8px', fontSize: '12px'}}>
                    <span>✅ Complete</span>
                </div>
                <div style={{maxHeight: '500px', overflow: 'auto'}}>
                    <pre>{formatBody(call.responseBodyParsed || call.responseBody)}</pre>
                </div>
            </div>
        );
    }
    
    // Scroll to highlighted JSON when segment is selected
    React.useEffect(() => {
        if (selectedSegmentIndex !== null && jsonContainerRef.current) {
            const highlightedElement = jsonContainerRef.current.querySelector(`[data-content-index="${selectedSegmentIndex}"]`);
            if (highlightedElement) {
                highlightedElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    }, [selectedSegmentIndex]);

    const handleSegmentClick = (index) => {
        setSelectedSegmentIndex(index === selectedSegmentIndex ? null : index);
    };
    
    const handleContentItemClick = (index) => {
        // Check if this content item corresponds to any segment
        const hasSegment = parsedData.segments.some(seg => seg.index === index);
        if (hasSegment) {
            setSelectedSegmentIndex(index === selectedSegmentIndex ? null : index);
        }
    };
    
    return (
        <>
            <div style={{color: '#059669', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                <span>📄 JSON Response (Segmented)</span>
                <span style={{fontSize: '12px', color: '#6b7280'}}>
                    {parsedData.segments.length} segment{parsedData.segments.length !== 1 ? 's' : ''}
                </span>
            </div>

            {/* Event Metadata */}
            <div style={{marginBottom: '16px', padding: '12px', background: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb'}}>
                <div style={{fontSize: '12px', color: '#6b7280', marginBottom: '8px'}}>Event Info</div>
                <div style={{display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px'}}>
                    {parsedData.event.id && (
                        <div>
                            <span style={{color: '#6b7280'}}>ID: </span>
                            <span style={{fontFamily: 'Monaco, Menlo, monospace'}}>{parsedData.event.id}</span>
                        </div>
                    )}
                    {parsedData.eventType && (
                        <div>
                            <span style={{color: '#6b7280'}}>Type: </span>
                            <span style={{fontFamily: 'Monaco, Menlo, monospace'}}>{parsedData.eventType}</span>
                        </div>
                    )}
                    {parsedData.event.model && (
                        <div>
                            <span style={{color: '#6b7280'}}>Model: </span>
                            <span style={{fontFamily: 'Monaco, Menlo, monospace'}}>{parsedData.event.model}</span>
                        </div>
                    )}
                    {parsedData.event.stop_reason && (
                        <div>
                            <span style={{color: '#6b7280'}}>Stop Reason: </span>
                            <span style={{fontFamily: 'Monaco, Menlo, monospace'}}>{parsedData.event.stop_reason}</span>
                        </div>
                    )}
                    {parsedData.event.role && (
                        <div>
                            <span style={{color: '#6b7280'}}>Role: </span>
                            <span style={{fontFamily: 'Monaco, Menlo, monospace'}}>{parsedData.event.role}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Rendered Text Segments */}
            <div style={{marginBottom: '24px'}}>
                <div className="detail-label" style={{marginBottom: '12px', fontSize: '14px', fontWeight: 600}}>
                    Response Content
                </div>
                {parsedData.segments.length > 0 ? (
                    <div 
                        className="sse-text-segments"
                        style={{
                            background: '#ffffff',
                            border: '1px solid #e5e7eb',
                            borderRadius: '8px',
                            padding: '16px',
                            lineHeight: '1.6',
                            fontSize: '14px',
                            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
                        }}
                    >
                        {parsedData.segments.map((segment, idx) => {
                            const isSelected = selectedSegmentIndex === segment.index;
                            const segmentType = segment.type || 'text';
                            
                            // Different styling based on segment type
                            let segmentStyle = {
                                display: 'inline',
                                borderRadius: '4px',
                                padding: '2px 4px',
                                margin: '0 2px',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                                lineHeight: '1.5'
                            };

                            if (segmentType === 'tool_use') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'block',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #8b5cf6',
                                    backgroundColor: isSelected ? '#eef2ff' : '#ede9fe',
                                    color: '#6b21a8',
                                    fontWeight: 600,
                                    fontSize: '13px',
                                    margin: '4px 0',
                                    padding: '8px 12px',
                                    lineHeight: '1.5'
                                };
                            } else {
                                // Regular text segment
                                segmentStyle = {
                                    ...segmentStyle,
                                    border: isSelected ? '2px solid #667eea' : '1px solid #d1d5db',
                                    backgroundColor: isSelected ? '#eef2ff' : '#f9fafb'
                                };
                            }

                            return (
                                <span
                                    key={idx}
                                    className={`sse-text-segment ${isSelected ? 'selected' : ''}`}
                                    onClick={() => handleSegmentClick(segment.index)}
                                    style={segmentStyle}
                                    onMouseEnter={(e) => {
                                        if (!isSelected) {
                                            if (segmentType === 'tool_use') {
                                                e.target.style.borderColor = '#7c3aed';
                                                e.target.style.backgroundColor = '#ddd6fe';
                                            } else {
                                                e.target.style.borderColor = '#9ca3af';
                                                e.target.style.backgroundColor = '#f3f4f6';
                                            }
                                        }
                                    }}
                                    onMouseLeave={(e) => {
                                        if (!isSelected) {
                                            if (segmentType === 'tool_use') {
                                                e.target.style.borderColor = '#8b5cf6';
                                                e.target.style.backgroundColor = '#ede9fe';
                                            } else {
                                                e.target.style.borderColor = '#d1d5db';
                                                e.target.style.backgroundColor = '#f9fafb';
                                            }
                                        }
                                    }}
                                >
                                    {segmentType === 'text' ? (
                                        renderMarkdown(segment.text)
                                    ) : segmentType === 'tool_use' ? (
                                        segment.text
                                    ) : (
                                        <pre style={{margin: 0, fontSize: '12px', fontFamily: 'Monaco, Menlo, monospace'}}>
                                            {segment.text}
                                        </pre>
                                    )}
                                </span>
                            );
                        })}
                    </div>
                ) : (
                    <div style={{
                        background: '#ffffff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        padding: '16px',
                        color: '#6b7280',
                        fontStyle: 'italic',
                        textAlign: 'center'
                    }}>
                        No content segments found
                    </div>
                )}
            </div>

            {/* Raw JSON Event Data - Show content items separately for better interaction */}
            <div style={{marginTop: '16px'}}>
                <div className="detail-label" style={{marginBottom: '8px', fontSize: '14px', fontWeight: 600}}>
                    Raw JSON Event Data
                </div>
                <div 
                    ref={jsonContainerRef}
                    style={{
                        maxHeight: '400px',
                        overflowY: 'auto',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        background: '#f9fafb',
                        padding: '12px'
                    }}
                >
                    {/* Show event metadata first */}
                    <div style={{
                        padding: '12px',
                        margin: '4px',
                        borderRadius: '4px',
                        backgroundColor: 'white',
                        border: '1px solid #e5e7eb',
                        marginBottom: '8px'
                    }}>
                        <div style={{
                            fontSize: '11px',
                            color: '#6b7280',
                            marginBottom: '4px',
                            fontWeight: 600
                        }}>
                            Event Metadata
                        </div>
                        <pre style={{
                            whiteSpace: 'pre-wrap',
                            wordWrap: 'break-word',
                            fontSize: '12px',
                            margin: 0,
                            fontFamily: 'Monaco, Menlo, monospace',
                            color: '#1f2937'
                        }}>
                            {JSON.stringify({
                                id: parsedData.event.id,
                                type: parsedData.event.type,
                                role: parsedData.event.role,
                                model: parsedData.event.model,
                                stop_reason: parsedData.event.stop_reason,
                                usage: parsedData.event.usage
                            }, null, 2)}
                        </pre>
                    </div>
                    
                    {/* Show content items separately */}
                    {Array.isArray(parsedData.event.content) && parsedData.event.content.length > 0 ? (
                        parsedData.event.content.map((item, idx) => {
                            const isSelected = selectedSegmentIndex === idx;
                            const hasSegment = parsedData.segments.some(seg => seg.index === idx);
                            const itemType = item.type || 'unknown';
                            
                            // Determine background and border colors based on type
                            let bgColor = 'white';
                            let borderColor = '#e5e7eb';
                            
                            if (isSelected) {
                                bgColor = '#eef2ff';
                                borderColor = '#667eea';
                            } else if (itemType === 'tool_use') {
                                bgColor = '#faf5ff';
                                borderColor = '#8b5cf6';
                            } else if (itemType === 'text') {
                                bgColor = '#f0fdf4';
                                borderColor = '#10b981';
                            }
                            
                            return (
                                <div
                                    key={idx}
                                    data-content-index={idx}
                                    className={isSelected ? 'highlighted' : ''}
                                    onClick={() => handleContentItemClick(idx)}
                                    style={{
                                        padding: '12px',
                                        margin: '4px',
                                        borderRadius: '4px',
                                        backgroundColor: bgColor,
                                        border: isSelected ? '2px solid #667eea' : `1px solid ${borderColor}`,
                                        transition: 'all 0.2s ease',
                                        cursor: hasSegment ? 'pointer' : 'default'
                                    }}
                                >
                                    <div style={{
                                        fontSize: '11px',
                                        color: '#6b7280',
                                        marginBottom: '4px',
                                        fontWeight: 600
                                    }}>
                                        Content #{idx + 1} - Type: {itemType}
                                        {hasSegment && <span style={{marginLeft: '8px', color: '#667eea', fontSize: '10px'}}>(clickable)</span>}
                                    </div>
                                    <pre style={{
                                        whiteSpace: 'pre-wrap',
                                        wordWrap: 'break-word',
                                        fontSize: '12px',
                                        margin: 0,
                                        fontFamily: 'Monaco, Menlo, monospace',
                                        color: '#1f2937'
                                    }}>
                                        {JSON.stringify(item, null, 2)}
                                    </pre>
                                </div>
                            );
                        })
                    ) : (
                        <div style={{
                            padding: '12px',
                            margin: '4px',
                            borderRadius: '4px',
                            backgroundColor: 'white',
                            border: '1px solid #e5e7eb'
                        }}>
                            <pre style={{
                                whiteSpace: 'pre-wrap',
                                wordWrap: 'break-word',
                                fontSize: '12px',
                                margin: 0,
                                fontFamily: 'Monaco, Menlo, monospace',
                                color: '#1f2937'
                            }}>
                                {JSON.stringify(parsedData.event, null, 2)}
                            </pre>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}

// Message Call Details Component (for /v1/messages calls)
function MessageCallDetails({ call }) {
    const responseBodyRef = React.useRef(null);
    const detailViewRef = React.useRef(null);

    // Extract model name from request body
    const modelName = React.useMemo(() => {
        if (!call?.body) return null;
        try {
            const parsedBody = typeof call.body === 'string' ? JSON.parse(call.body) : call.body;
            return parsedBody?.model || null;
        } catch (e) {
            return null;
        }
    }, [call?.body]);

    // Extract usage information from response
    const usageInfo = React.useMemo(() => {
        // Try to extract from SSE data
        if (call?.sseRawData) {
            const lines = call.sseRawData.trim().split('\n').filter(line => line.trim());
            for (let i = lines.length - 1; i >= 0; i--) {
                try {
                    const parsed = JSON.parse(lines[i]);
                    if ((parsed.type === 'message_delta' || parsed.type === 'message_stop') && parsed.usage) {
                        return {
                            input_tokens: parsed.usage.input_tokens || 0,
                            output_tokens: parsed.usage.output_tokens || 0,
                            total_tokens: (parsed.usage.input_tokens || 0) + (parsed.usage.output_tokens || 0)
                        };
                    }
                } catch (e) {
                    continue;
                }
            }
        }
        
        // Try to extract from response body (JSON response)
        if (call?.responseBody) {
            try {
                const parsed = call.responseBodyParsed || JSON.parse(call.responseBody);
                if (parsed?.usage) {
                    return {
                        input_tokens: parsed.usage.input_tokens || 0,
                        output_tokens: parsed.usage.output_tokens || 0,
                        total_tokens: (parsed.usage.input_tokens || 0) + (parsed.usage.output_tokens || 0)
                    };
                }
            } catch (e) {
                // Not JSON or no usage field
            }
        }
        
        return null;
    }, [call?.sseRawData, call?.responseBody, call?.responseBodyParsed]);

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

    // Detect SSE with fallback
    const contentType = call?.responseHeaders?.['content-type'] || call?.responseHeaders?.['Content-Type'] || '';
    const hasSSEContentType = contentType.includes('text/event-stream');
    const hasSSEData = !!call?.sseRawData || !!call?.sseEvents;
    const isSSE = call?.responseType === 'sse' || (hasSSEContentType && hasSSEData) || (hasSSEData && call?.responseBodyChunks === undefined);

    return (
        <div className="detail-view" ref={detailViewRef}>
            {/* Fixed Header with Model Name and Token Usage */}
            {(modelName || usageInfo) && (
                <div className="message-call-header">
                    {modelName && (
                        <div className="header-model-info">
                            <span className="header-label">Model:</span>
                            <span className="header-model-name">{modelName}</span>
                        </div>
                    )}
                    {usageInfo && (
                        <div className="header-usage-info">
                            <span className="header-label">Tokens:</span>
                            <span className="header-token-value">
                                {usageInfo.input_tokens?.toLocaleString() || 0} / {usageInfo.output_tokens?.toLocaleString() || 0} / {usageInfo.total_tokens?.toLocaleString() || 0}
                            </span>
                            <span className="header-token-labels">(in / out / total)</span>
                        </div>
                    )}
                </div>
            )}
            <CollapsibleSection title="Request Info">
                <div className="detail-item">
                    <div className="detail-label">Full URL</div>
                    <div className="detail-value">{call.url}</div>
                </div>
                <div className="detail-item">
                    <div className="detail-label">Timestamp</div>
                    <div className="detail-value">{formatTimestamp(call.timestamp)}</div>
                </div>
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
                {(() => {
                    // Fallback: Detect SSE by checking for SSE data or content-type header
                    const contentType = call.responseHeaders?.['content-type'] || call.responseHeaders?.['Content-Type'] || '';
                    const hasSSEContentType = contentType.includes('text/event-stream');
                    const hasSSEData = !!call.sseRawData || !!call.sseEvents;
                    const isSSE = call.responseType === 'sse' || (hasSSEContentType && hasSSEData) || (hasSSEData && call.responseBodyChunks === undefined);
                    
                    if (isSSE) {
                        return <SSEEvents call={call} />;
                    } else if (call.responseBodyChunks !== undefined) {
                        // Streaming response (chunks array exists, even if empty)
                        if (call.responseBody && call.responseBody !== '') {
                            // Check if this is a single SSE event sent as JSON (instead of SSE format)
                            let shouldUseSegments = false;
                            try {
                                const parsed = call.responseBodyParsed || JSON.parse(call.responseBody);
                                // Check if it looks like an SSE event structure
                                if (parsed && typeof parsed === 'object' && (
                                    parsed.type || // Has type field (common in SSE events)
                                    parsed.id || // Has id field
                                    (parsed.content && Array.isArray(parsed.content)) || // Has content array
                                    parsed.text // Has text field
                                )) {
                                    shouldUseSegments = true;
                                }
                            } catch (e) {
                                // Not JSON or parsing failed, use regular display
                            }
                            
                            if (shouldUseSegments) {
                                return <JSONResponseSegments call={call} />;
                            }
                            
                            return (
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
                            );
                        } else {
                            return (
                                <div className="no-body" style={{color: '#059669'}}>📡 Waiting for response stream...</div>
                            );
                        }
                    } else if (call.responseBody !== undefined && call.responseBody !== null && call.responseBody !== '') {
                        // Check if this is a single SSE event sent as JSON (instead of SSE format)
                        // This happens when the server sends a single event as JSON instead of SSE
                        let shouldUseSegments = false;
                        try {
                            const parsed = call.responseBodyParsed || JSON.parse(call.responseBody);
                            // Check if it looks like an SSE event structure
                            if (parsed && typeof parsed === 'object' && (
                                parsed.type || // Has type field (common in SSE events)
                                parsed.id || // Has id field
                                (parsed.content && Array.isArray(parsed.content)) || // Has content array
                                parsed.text // Has text field
                            )) {
                                shouldUseSegments = true;
                            }
                        } catch (e) {
                            // Not JSON or parsing failed, use regular display
                        }
                        
                        if (shouldUseSegments) {
                            return <JSONResponseSegments call={call} />;
                        }
                        
                        return (
                            <div className="body-content">
                                <div style={{color: '#059669', fontWeight: 600, marginBottom: '8px', fontSize: '12px'}}>
                                    <span>✅ Complete</span>
                                </div>
                                <div ref={responseBodyRef} style={{maxHeight: '500px', overflow: 'auto'}}>
                                    <pre>{formatBody(call.responseBodyParsed || call.responseBody)}</pre>
                                </div>
                            </div>
                        );
                    } else if (call.responseStatus !== undefined) {
                        return <div className="no-body">No response body available</div>;
                    } else {
                        return <div className="no-body">Response not yet received</div>;
                    }
                })()}
            </div>
        </div>
    );
}
