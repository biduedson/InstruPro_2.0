export default function WorkspaceLoading() {
  return (
    <div className="dashboard-page" aria-busy="true" aria-live="polite">
      <div className="dashboard-stats">
        {Array.from({ length: 4 }).map((_, index) => (
          <article className="dashboard-stat-card" key={index}>
            <div className="dashboard-stat-label">Carregando</div>
            <p className="dashboard-stat-value">--</p>
            <p className="dashboard-stat-foot">Aguarde...</p>
          </article>
        ))}
      </div>
    </div>
  );
}
