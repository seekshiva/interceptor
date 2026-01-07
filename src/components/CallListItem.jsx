// Call List Item Component
function CallListItem({ call, isSelected, onSelect }) {
    const statusBadge = call.responseStatus !== undefined ? (
        <span className={`status-badge status-${getStatusClass(call.responseStatus)}`} style={{fontSize: '11px', padding: '3px 8px'}}>
            {call.responseStatus}
        </span>
    ) : null;

    return (
        <li 
            className={`calls-list-item ${isSelected ? 'selected' : ''}`}
            onClick={() => onSelect(call.id)}
        >
            <div className="calls-list-item-content">
                <span className={`method-badge ${getMethodClass(call.method)}`}>
                    {call.method}
                </span>
                <div className="calls-list-item-main">
                    <div className="calls-list-item-header">
                        <span className="calls-list-item-path">{call.pathname}</span>
                        {statusBadge}
                    </div>
                    <div className="calls-list-item-meta">
                        <span>{call.ip}</span>
                        <span className="timestamp">{formatTimestamp(call.timestamp)}</span>
                    </div>
                </div>
            </div>
        </li>
    );
}

