// Collapsible Section Component
function CollapsibleSection({ title, children, defaultCollapsed = true }) {
    const [collapsed, setCollapsed] = React.useState(defaultCollapsed);
    
    return (
        <div className="detail-section">
            <div 
                className={`collapsible-section-title ${collapsed ? 'collapsed' : ''}`}
                onClick={() => setCollapsed(!collapsed)}
            >
                {title}
            </div>
            <div className={`collapsible-section-content ${collapsed ? 'collapsed' : ''}`}>
                {children}
            </div>
        </div>
    );
}

