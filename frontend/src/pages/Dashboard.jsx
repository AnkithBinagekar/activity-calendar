import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import format from 'date-fns/format';
import parse from 'date-fns/parse';
import startOfWeek from 'date-fns/startOfWeek';
import getDay from 'date-fns/getDay';
import enUS from 'date-fns/locale/en-US';

const locales = { 'en-US': enUS };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

export default function Dashboard() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [athlete, setAthlete] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // UI States
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [editName, setEditName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null); 

  // Sync State (ENHANCEMENT 2)
  const [lastSynced, setLastSynced] = useState(null);

  // Calendar Navigation States
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [calendarView, setCalendarView] = useState('month');
  
  const navigate = useNavigate();

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const showToast = (message, type = 'success') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback(null), 3500);
  };

  const checkAuthStatus = async () => {
    try {
      const res = await axios.get('http://localhost:5000/api/auth/status');
      if (res.data.isAuthenticated) {
        setIsAuthenticated(true);
        setAthlete(res.data.athlete);
        fetchActivities();
      } else {
        navigate('/');
      }
    } catch (error) {
      navigate('/');
    }
  };

  const fetchActivities = async () => {
    setLoading(true);
    try {
      const res = await axios.get('http://localhost:5000/api/activities');
      setActivities(res.data);
      // ENHANCEMENT 2: Update last synced time only on success
      setLastSynced(new Date()); 
    } catch (error) {
      console.error('Error fetching activities:', error);
      showToast('Failed to sync activities.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const calendarEvents = activities.map(act => {
    const localDateString = act.start_date_local.replace('Z', '');
    const startDate = new Date(localDateString);
    const endDate = new Date(startDate.getTime() + act.elapsed_time * 1000);
    
    return {
      title: act.name,
      start: startDate,
      end: endDate,
      resource: act 
    };
  });

  const handleSelectEvent = (event) => {
    setSelectedActivity(event.resource);
    setEditName(event.resource.name);
  };

  const closeEditModal = () => {
    if (isSaving) return;
    setSelectedActivity(null);
    setEditName('');
  };

  const handleSaveActivity = async () => {
    const trimmedName = editName.trim();
    
    if (!trimmedName) {
      showToast('Activity name cannot be empty.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const res = await axios.put(`http://localhost:5000/api/activities/${selectedActivity.id}`, {
        name: trimmedName 
      });
      
      const updatedActivityFromStrava = res.data;

      setActivities(prevActivities => 
        prevActivities.map(act => 
          act.id === updatedActivityFromStrava.id ? { ...act, name: updatedActivityFromStrava.name } : act
        )
      );

      showToast('Activity updated successfully on Strava!');
      setIsSaving(false);
      setSelectedActivity(null);
      setEditName('');
    } catch (error) {
      console.error('Error saving activity:', error);
      showToast('Failed to save changes. Verify write permissions.', 'error');
      setIsSaving(false); 
    } 
  };

  if (!isAuthenticated) return (
    <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p className="text-muted">Authenticating with Strava...</p>
    </div>
  );

  return (
    <div className="container">
      {feedback && (
        <div className={`toast ${feedback.type}`}>
          {feedback.message}
        </div>
      )}

      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.25rem' }}>Welcome, {athlete?.firstname}</h2>
          <p className="text-muted" style={{ margin: 0 }}>
            Manage your recent activities below. {!loading && `(${activities.length} activit${activities.length === 1 ? 'y' : 'ies'})`}
          </p>
        </div>
        
        {/* ENHANCEMENT 2: Added Last Synced text next to button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {lastSynced && (
            <span className="text-muted" style={{ fontSize: '0.875rem' }}>
              Last synced: {format(lastSynced, "h:mm a")}
            </span>
          )}
          <button className="btn btn-secondary" onClick={fetchActivities} disabled={loading}>
            {loading ? 'Syncing Data...' : 'Manual Sync'}
          </button>
        </div>
      </header>

      {activities.length === 0 && !loading ? (
        <div className="card" style={{ textAlign: 'center', padding: '4rem 2rem', borderStyle: 'dashed', borderWidth: '2px' }}>
          <h3 style={{ color: 'var(--text-main)' }}>No activities found</h3>
          <p className="text-muted">Record a run or ride on Strava, then click Manual Sync to see it here.</p>
        </div>
      ) : (
        <div className="card calendar-container">
          <Calendar
            localizer={localizer}
            events={calendarEvents}
            startAccessor="start"
            endAccessor="end"
            onSelectEvent={handleSelectEvent}
            date={calendarDate}
            view={calendarView}
            onNavigate={(newDate) => setCalendarDate(newDate)}
            onView={(newView) => setCalendarView(newView)}
            style={{ height: '100%' }}
            views={['month', 'week', 'day']}
          />
        </div>
      )}

      {selectedActivity && (
        <div className="modal-overlay" onClick={closeEditModal}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: '1.5rem', color: 'var(--strava-orange)' }}>Activity Details</h3>
            
            <div style={{ marginBottom: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', background: '#f3f4f6', padding: '1rem', borderRadius: '0.5rem' }}>
              {/* ENHANCEMENT 1: Date/Time block added using existing date-fns library */}
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.75rem', textTransform: 'uppercase' }}>Date</span>
                <strong>{format(new Date(selectedActivity.start_date_local.replace('Z', '')), "d MMM yyyy · h:mm a")}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.75rem', textTransform: 'uppercase' }}>Sport</span>
                <strong>{selectedActivity.sport_type}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.75rem', textTransform: 'uppercase' }}>Distance</span>
                <strong>{(selectedActivity.distance / 1000).toFixed(2)} km</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.75rem', textTransform: 'uppercase' }}>Duration</span>
                <strong>{Math.floor(selectedActivity.moving_time / 60)} min</strong>
              </div>
            </div>
            
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>
              Edit Activity Name
            </label>
            <input 
              className="form-input"
              type="text" 
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              disabled={isSaving}
              autoFocus
            />
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={closeEditModal} disabled={isSaving}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveActivity} disabled={isSaving}>
                {isSaving ? 'Saving to Strava...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}