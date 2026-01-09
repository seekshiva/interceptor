// SSE Events Component
function SSEEvents({ call }) {
    const jsonContainerRef = React.useRef(null);
    const [selectedSegmentIndex, setSelectedSegmentIndex] = React.useState(null);

    // Scroll to highlighted JSON when segment is selected
    React.useEffect(() => {
        if (selectedSegmentIndex !== null && jsonContainerRef.current) {
            const highlightedElement = jsonContainerRef.current.querySelector(`[data-sse-index="${selectedSegmentIndex}"]`);
            if (highlightedElement) {
                highlightedElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    }, [selectedSegmentIndex]);

    // Parse SSE raw data into JSON objects and extract text segments
    const parseSSEData = React.useMemo(() => {
        if (!call.sseRawData) {
            return { segments: [], parsedMessages: [] };
        }

        const lines = call.sseRawData.trim().split('\n').filter(line => line.trim());
        
        const parsedMessages = [];
        const segments = [];
        let currentText = '';
        let emptyTextCount = 0;
        let lastEmptyIndex = null;

        lines.forEach((line, idx) => {
            try {
                const parsed = JSON.parse(line);
                parsedMessages.push({ index: idx, data: parsed, raw: line });

                const msgType = parsed.type;

                // Handle special events: message_start, content_block_start, content_block_stop, message_stop
                if (msgType === 'message_start' || msgType === 'message_stop') {
                    // Flush any accumulated empty text segments
                    if (emptyTextCount > 0 && lastEmptyIndex !== null) {
                        segments.push({
                            index: lastEmptyIndex,
                            type: 'empty_group',
                            text: `"" x ${emptyTextCount}`,
                            count: emptyTextCount
                        });
                        emptyTextCount = 0;
                        lastEmptyIndex = null;
                    }
                    
                    // Add special event segment
                    segments.push({
                        index: idx,
                        type: msgType,
                        text: msgType === 'message_start' ? '📨 Message Start' : '🛑 Message Stop',
                        data: parsed
                    });
                }
                // Handle content_block_start with tool_use
                else if (msgType === 'content_block_start' && parsed.content_block && parsed.content_block.type === 'tool_use') {
                    // Flush any accumulated empty text segments
                    if (emptyTextCount > 0 && lastEmptyIndex !== null) {
                        segments.push({
                            index: lastEmptyIndex,
                            type: 'empty_group',
                            text: `"" x ${emptyTextCount}`,
                            count: emptyTextCount
                        });
                        emptyTextCount = 0;
                        lastEmptyIndex = null;
                    }
                    
                    // Add tool_use segment
                    segments.push({
                        index: idx,
                        type: 'tool_use_start',
                        text: `🔧 Tool: ${parsed.content_block.name || 'Unknown'}`,
                        data: parsed
                    });
                }
                // Handle content_block_start (generic)
                else if (msgType === 'content_block_start') {
                    // Flush any accumulated empty text segments
                    if (emptyTextCount > 0 && lastEmptyIndex !== null) {
                        segments.push({
                            index: lastEmptyIndex,
                            type: 'empty_group',
                            text: `"" x ${emptyTextCount}`,
                            count: emptyTextCount
                        });
                        emptyTextCount = 0;
                        lastEmptyIndex = null;
                    }
                    
                    // Add compact content block start segment
                    segments.push({
                        index: idx,
                        type: 'content_block_start',
                        text: '▶️ Block Start',
                        data: parsed
                    });
                }
                // Handle content_block_stop
                else if (msgType === 'content_block_stop') {
                    // Flush any accumulated empty text segments
                    if (emptyTextCount > 0 && lastEmptyIndex !== null) {
                        segments.push({
                            index: lastEmptyIndex,
                            type: 'empty_group',
                            text: `"" x ${emptyTextCount}`,
                            count: emptyTextCount
                        });
                        emptyTextCount = 0;
                        lastEmptyIndex = null;
                    }
                    
                    // Add compact content block stop segment
                    segments.push({
                        index: idx,
                        type: 'content_block_stop',
                        text: '⏹️ Block Stop',
                        data: parsed
                    });
                }
                // Handle content_block_delta with input_json_delta
                else if (msgType === 'content_block_delta' && 
                    parsed.delta && 
                    parsed.delta.type === 'input_json_delta') {
                    // Flush any accumulated empty text segments
                    if (emptyTextCount > 0 && lastEmptyIndex !== null) {
                        segments.push({
                            index: lastEmptyIndex,
                            type: 'empty_group',
                            text: `"" x ${emptyTextCount}`,
                            count: emptyTextCount
                        });
                        emptyTextCount = 0;
                        lastEmptyIndex = null;
                    }
                    
                    // Add input_json_delta segment
                    const partialJson = parsed.delta.partial_json || '';
                    segments.push({
                        index: idx,
                        type: 'input_json_delta',
                        text: `📄 JSON: ${partialJson}`,
                        data: parsed
                    });
                }
                // Extract text from content_block_delta events
                else if (msgType === 'content_block_delta' && 
                    parsed.delta && 
                    parsed.delta.type === 'text_delta') {
                    const text = parsed.delta.text || '';
                    
                    if (text === '') {
                        // Track empty text segments
                        if (emptyTextCount === 0) {
                            lastEmptyIndex = idx;
                        }
                        emptyTextCount++;
                    } else {
                        // Flush any accumulated empty text segments before adding real text
                        if (emptyTextCount > 0 && lastEmptyIndex !== null) {
                            segments.push({
                                index: lastEmptyIndex,
                                type: 'empty_group',
                                text: `"" x ${emptyTextCount}`,
                                count: emptyTextCount
                            });
                            emptyTextCount = 0;
                            lastEmptyIndex = null;
                        }
                        
                        // Add real text segment
                        segments.push({
                            index: idx,
                            type: 'text',
                            text: text,
                            startPos: currentText.length,
                            endPos: currentText.length + text.length
                        });
                        currentText += text;
                    }
                }
            } catch (e) {
                // Skip invalid JSON lines
            }
        });

        // Flush any remaining empty text segments at the end
        if (emptyTextCount > 0 && lastEmptyIndex !== null) {
            segments.push({
                index: lastEmptyIndex,
                type: 'empty_group',
                text: `"" x ${emptyTextCount}`,
                count: emptyTextCount
            });
        }

        // Extract usage information from message_delta or message_stop events
        let usageInfo = null;
        for (let i = parsedMessages.length - 1; i >= 0; i--) {
            const msg = parsedMessages[i].data;
            if ((msg.type === 'message_delta' || msg.type === 'message_stop') && msg.usage) {
                usageInfo = {
                    input_tokens: msg.usage.input_tokens || 0,
                    output_tokens: msg.usage.output_tokens || 0,
                    total_tokens: (msg.usage.input_tokens || 0) + (msg.usage.output_tokens || 0)
                };
                break;
            }
        }

        return { segments, parsedMessages, fullText: currentText, usage: usageInfo };
    }, [call.sseRawData]);

    if (!call.sseRawData || parseSSEData.parsedMessages.length === 0) {
        return (
            <div className="no-body" style={{color: '#6b7280'}}>
                Waiting for SSE events...
            </div>
        );
    }

    const handleSegmentClick = (index) => {
        setSelectedSegmentIndex(index === selectedSegmentIndex ? null : index);
    };

    const handleJsonMessageClick = (index) => {
        // Check if this message corresponds to any segment (text or special event)
        const hasSegment = parseSSEData.segments.some(seg => seg.index === index);
        if (hasSegment) {
            setSelectedSegmentIndex(index === selectedSegmentIndex ? null : index);
        }
    };

    return (
        <>
                <div style={{color: '#059669', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                    <span>📡 Server-Sent Events (Streaming)</span>
                    <span style={{fontSize: '12px', color: '#6b7280'}}>
                    {parseSSEData.parsedMessages.length} message{parseSSEData.parsedMessages.length !== 1 ? 's' : ''} parsed
                    </span>
            </div>

            {/* Usage Information - Display prominently */}
            {parseSSEData.usage && (
                <div style={{
                    marginBottom: '16px',
                    padding: '12px 16px',
                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                    borderRadius: '8px',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '24px',
                    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '16px' }}>📊</span>
                        <span style={{ fontWeight: 600, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.9 }}>Usage</span>
                    </div>
                    <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '11px', opacity: 0.9 }}>Input Tokens</span>
                            <span style={{ fontSize: '18px', fontWeight: 700, fontFamily: 'Monaco, Menlo, monospace' }}>
                                {parseSSEData.usage.input_tokens.toLocaleString()}
                            </span>
                        </div>
                        <div style={{ width: '1px', height: '24px', background: 'rgba(255, 255, 255, 0.3)' }}></div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '11px', opacity: 0.9 }}>Output Tokens</span>
                            <span style={{ fontSize: '18px', fontWeight: 700, fontFamily: 'Monaco, Menlo, monospace' }}>
                                {parseSSEData.usage.output_tokens.toLocaleString()}
                            </span>
                        </div>
                        <div style={{ width: '1px', height: '24px', background: 'rgba(255, 255, 255, 0.3)' }}></div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '11px', opacity: 0.9 }}>Total Tokens</span>
                            <span style={{ fontSize: '18px', fontWeight: 700, fontFamily: 'Monaco, Menlo, monospace' }}>
                                {parseSSEData.usage.total_tokens.toLocaleString()}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Rendered Text Segments - No scroll container */}
            <div style={{marginBottom: '24px'}}>
                <div className="detail-label" style={{marginBottom: '12px', fontSize: '14px', fontWeight: 600}}>
                    LLM Response Text
                </div>
                {parseSSEData.segments.length > 0 ? (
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
                        {parseSSEData.segments.map((segment, idx) => {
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

                            if (segmentType === 'message_start') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'block',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #10b981',
                                    backgroundColor: isSelected ? '#eef2ff' : '#d1fae5',
                                    color: '#065f46',
                                    fontWeight: 600,
                                    margin: '4px 0',
                                    padding: '8px 12px'
                                };
                            } else if (segmentType === 'content_block_start') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'inline',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #3b82f6',
                                    backgroundColor: isSelected ? '#eef2ff' : '#dbeafe',
                                    color: '#1e40af',
                                    fontWeight: 600,
                                    fontSize: '12px',
                                    margin: '0 2px',
                                    padding: '2px 4px',
                                    lineHeight: '1.5'
                                };
                            } else if (segmentType === 'content_block_stop') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'inline',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #f59e0b',
                                    backgroundColor: isSelected ? '#eef2ff' : '#fef3c7',
                                    color: '#92400e',
                                    fontWeight: 600,
                                    fontSize: '12px',
                                    margin: '0 2px',
                                    padding: '2px 4px',
                                    lineHeight: '1.5'
                                };
                            } else if (segmentType === 'tool_use_start') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'inline',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #8b5cf6',
                                    backgroundColor: isSelected ? '#eef2ff' : '#ede9fe',
                                    color: '#6b21a8',
                                    fontWeight: 600,
                                    fontSize: '13px',
                                    margin: '0 2px',
                                    padding: '2px 6px',
                                    lineHeight: '1.5'
                                };
                            } else if (segmentType === 'input_json_delta') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'inline',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #06b6d4',
                                    backgroundColor: isSelected ? '#eef2ff' : '#cffafe',
                                    color: '#164e63',
                                    fontWeight: 500,
                                    fontSize: '13px',
                                    margin: '0 2px',
                                    padding: '2px 6px',
                                    fontFamily: 'Monaco, Menlo, monospace',
                                    lineHeight: '1.5'
                                };
                            } else if (segmentType === 'message_stop') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    display: 'block',
                                    border: isSelected ? '2px solid #667eea' : '1px solid #ef4444',
                                    backgroundColor: isSelected ? '#eef2ff' : '#fee2e2',
                                    color: '#991b1b',
                                    fontWeight: 600,
                                    margin: '4px 0',
                                    padding: '8px 12px'
                                };
                            } else if (segmentType === 'empty_group') {
                                segmentStyle = {
                                    ...segmentStyle,
                                    border: isSelected ? '2px solid #667eea' : '1px solid #d1d5db',
                                    backgroundColor: isSelected ? '#eef2ff' : '#f3f4f6',
                                    color: '#6b7280',
                                    fontStyle: 'italic',
                                    fontSize: '12px'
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
                                            if (segmentType === 'message_start') {
                                                e.target.style.borderColor = '#059669';
                                                e.target.style.backgroundColor = '#a7f3d0';
                                            } else if (segmentType === 'content_block_start') {
                                                e.target.style.borderColor = '#2563eb';
                                                e.target.style.backgroundColor = '#bfdbfe';
                                            } else if (segmentType === 'content_block_stop') {
                                                e.target.style.borderColor = '#d97706';
                                                e.target.style.backgroundColor = '#fde68a';
                                            } else if (segmentType === 'tool_use_start') {
                                                e.target.style.borderColor = '#7c3aed';
                                                e.target.style.backgroundColor = '#ddd6fe';
                                            } else if (segmentType === 'input_json_delta') {
                                                e.target.style.borderColor = '#0891b2';
                                                e.target.style.backgroundColor = '#a5f3fc';
                                            } else if (segmentType === 'message_stop') {
                                                e.target.style.borderColor = '#dc2626';
                                                e.target.style.backgroundColor = '#fecaca';
                                            } else {
                                                e.target.style.borderColor = '#9ca3af';
                                                e.target.style.backgroundColor = '#f3f4f6';
                                            }
                                        }
                                    }}
                                    onMouseLeave={(e) => {
                                        if (!isSelected) {
                                            if (segmentType === 'message_start') {
                                                e.target.style.borderColor = '#10b981';
                                                e.target.style.backgroundColor = '#d1fae5';
                                            } else if (segmentType === 'content_block_start') {
                                                e.target.style.borderColor = '#3b82f6';
                                                e.target.style.backgroundColor = '#dbeafe';
                                            } else if (segmentType === 'content_block_stop') {
                                                e.target.style.borderColor = '#f59e0b';
                                                e.target.style.backgroundColor = '#fef3c7';
                                            } else if (segmentType === 'tool_use_start') {
                                                e.target.style.borderColor = '#8b5cf6';
                                                e.target.style.backgroundColor = '#ede9fe';
                                            } else if (segmentType === 'input_json_delta') {
                                                e.target.style.borderColor = '#06b6d4';
                                                e.target.style.backgroundColor = '#cffafe';
                                            } else if (segmentType === 'message_stop') {
                                                e.target.style.borderColor = '#ef4444';
                                                e.target.style.backgroundColor = '#fee2e2';
                                            } else {
                                                e.target.style.borderColor = '#d1d5db';
                                                e.target.style.backgroundColor = segmentType === 'empty_group' ? '#f3f4f6' : '#f9fafb';
                                            }
                                        }
                                    }}
                                >
                                    {segment.text}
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
                        No text content yet. Waiting for content_block_delta events...
                    </div>
                )}
            </div>

            {/* Raw SSE Messages - Only this section has scroll container */}
            <div style={{marginTop: '16px'}}>
                <div className="detail-label" style={{marginBottom: '8px', fontSize: '14px', fontWeight: 600}}>
                    Raw SSE Messages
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
                    {parseSSEData.parsedMessages.map((msg, idx) => {
                        const hasSegment = parseSSEData.segments.some(seg => seg.index === idx);
                        const msgType = msg.data.type;
                        const isToolUse = msgType === 'content_block_start' && msg.data.content_block && msg.data.content_block.type === 'tool_use';
                        const isInputJsonDelta = msgType === 'content_block_delta' && msg.data.delta && msg.data.delta.type === 'input_json_delta';
                        const isSpecialEvent = msgType === 'message_start' || msgType === 'content_block_start' || msgType === 'content_block_stop' || msgType === 'message_stop' || isToolUse || isInputJsonDelta;
                        
                        // Determine background and border colors
                        let bgColor = 'transparent';
                        let borderColor = 'transparent';
                        if (selectedSegmentIndex === idx) {
                            bgColor = '#eef2ff';
                            borderColor = '#667eea';
                        } else if (isSpecialEvent) {
                            if (msgType === 'message_start') {
                                bgColor = '#f0fdf4';
                                borderColor = '#10b981';
                            } else if (isToolUse) {
                                bgColor = '#faf5ff';
                                borderColor = '#8b5cf6';
                            } else if (isInputJsonDelta) {
                                bgColor = '#ecfeff';
                                borderColor = '#06b6d4';
                            } else if (msgType === 'content_block_start') {
                                bgColor = '#eff6ff';
                                borderColor = '#3b82f6';
                            } else if (msgType === 'content_block_stop') {
                                bgColor = '#fffbeb';
                                borderColor = '#f59e0b';
                            } else if (msgType === 'message_stop') {
                                bgColor = '#fef2f2';
                                borderColor = '#ef4444';
                            }
                        }
                        
                        return (
                            <div
                                key={idx}
                                data-sse-index={idx}
                                className={`sse-json-message ${selectedSegmentIndex === idx ? 'highlighted' : ''}`}
                                onClick={() => handleJsonMessageClick(idx)}
                                style={{
                                    padding: '12px',
                                    margin: '4px',
                                    borderRadius: '4px',
                                    backgroundColor: bgColor,
                                    border: selectedSegmentIndex === idx ? '2px solid #667eea' : `1px solid ${borderColor}`,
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
                                    Message #{idx + 1} - Type: {msg.data.type || 'unknown'}
                                </div>
                                <pre style={{
                                    whiteSpace: 'pre-wrap',
                                    wordWrap: 'break-word',
                                    fontSize: '12px',
                                    margin: 0,
                                    fontFamily: 'Monaco, Menlo, monospace',
                                    color: '#1f2937'
                                }}>
                                    {JSON.stringify(msg.data, null, 2)}
                                </pre>
                            </div>
                        );
                    })}
                </div>
            </div>
        </>
    );
}

