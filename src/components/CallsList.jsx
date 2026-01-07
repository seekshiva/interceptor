// Calls List Component
function CallsList({ calls, filterValue, selectedCallId, onSelectCall, listRef }) {
    const filtered = filterValue.trim() 
        ? calls.filter(call => {
            const filter = filterValue.toLowerCase();
            return call.method.toLowerCase().includes(filter) ||
                   call.pathname.toLowerCase().includes(filter) ||
                   call.ip.toLowerCase().includes(filter) ||
                   call.url.toLowerCase().includes(filter);
        })
        : calls;

    React.useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
    }, [calls.length, listRef]);

    if (filtered.length === 0) {
        return (
            <ul className="calls-list" ref={listRef}>
                <li className="empty-state-list">
                    <div className="empty-state-icon">🔍</div>
                    <div>No requests match your filter</div>
                </li>
            </ul>
        );
    }

    return (
        <ul className="calls-list" ref={listRef}>
            {filtered.map(call => (
                <CallListItem
                    key={call.id}
                    call={call}
                    isSelected={selectedCallId === call.id}
                    onSelect={onSelectCall}
                />
            ))}
        </ul>
    );
}

