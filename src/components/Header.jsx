// Header Component
function Header({ totalRequests, activeConnections, connected }) {
    return (
        <div className="header">
            <h1>🌐 Network Interceptor Dashboard</h1>
            <div className="stats">
                <div className="stat-card">
                    <div className="stat-label">Total Requests</div>
                    <div className="stat-value">{totalRequests.toLocaleString()}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Active Connections</div>
                    <div className="stat-value">{activeConnections}</div>
                </div>
            </div>
            <ConnectionStatus connected={connected} />
        </div>
    );
}

