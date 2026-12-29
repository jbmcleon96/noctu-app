import { useNavigate } from 'react-router-dom';
import NoctuHeader from '../components/NoctuHeader';
import '../styles/noctu-theme.css';

import { PLANS } from '../lib/payments';

export default function MemberTiersPage() {
  const navigate = useNavigate();

  return (
    <div className="noctu-page">
      <div className="noctu-shell">
        <NoctuHeader subtitle="Start free. Each club sets the perks for its own plans." />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          {PLANS.map((plan) => (
            <div key={plan.key} className="noctu-card">
              <h2 className="noctu-heading" style={{ fontSize: '22px' }}>{plan.name}</h2>
              <p className="noctu-badge">{plan.price}</p>
            </div>
          ))}
        </div>
        <button className="noctu-primary-btn" style={{ marginTop: 16, width: '100%' }} onClick={() => navigate('/clubs')}>
          Choose your club
        </button>
      </div>
    </div>
  );
}
