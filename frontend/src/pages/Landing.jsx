import React from 'react';

export default function Landing() {
  const handleConnect = () => {
    window.location.href = 'http://localhost:5000/api/auth/strava';
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ textAlign: 'center', maxWidth: '400px', padding: '3rem' }}>
        <h1 style={{ color: 'var(--strava-orange)', fontSize: '2rem', marginBottom: '0.5rem' }}>Activity Calendar</h1>
        <p className="text-muted" style={{ marginBottom: '2rem', lineHeight: '1.5' }}>
          Connect your account to view, manage, and edit your Strava activities in a beautiful dashboard.
        </p>
        <button className="btn btn-primary" onClick={handleConnect} style={{ width: '100%', padding: '0.875rem' }}>
          Connect with Strava
        </button>
      </div>
    </div>
  );
}