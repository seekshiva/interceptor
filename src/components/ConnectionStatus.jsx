// Connection Status Component
function ConnectionStatus({ connected }) {
    return (
        <div className={`status ${connected ? '' : 'disconnected'}`}>
            <span className="status-dot"></span>
            <span>{connected ? 'Connected' : 'Disconnected'}</span>
        </div>
    );
}

