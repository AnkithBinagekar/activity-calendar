require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const crypto = require('crypto');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL }));
app.use(express.json());

// In-memory storage for the 1-3 hour assessment
let APP_STATE = {
    oauth_state: null,
    access_token: null,
    refresh_token: null,
    expires_at: null,
    scope: null,
    athlete: null
};

// --- HELPER: Token Refresh ---
async function getValidToken() {
    if (!APP_STATE.access_token) return null;

    // Check if token expires within the next 5 minutes (300 seconds)
    const currentTime = Math.floor(Date.now() / 1000);
    if (currentTime >= (APP_STATE.expires_at - 300)) {
        console.log('Token expired or expiring soon. Refreshing...');
        try {
            const params = new URLSearchParams({
                client_id: process.env.STRAVA_CLIENT_ID,
                client_secret: process.env.STRAVA_CLIENT_SECRET,
                grant_type: 'refresh_token',
                refresh_token: APP_STATE.refresh_token
            });

            const response = await axios.post('https://www.strava.com/oauth/token', params.toString(), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });

            APP_STATE.access_token = response.data.access_token;
            APP_STATE.refresh_token = response.data.refresh_token; // Can rotate
            APP_STATE.expires_at = response.data.expires_at;
            
            console.log('Token successfully refreshed.');
        } catch (error) {
            console.error('Failed to refresh token:', error.response?.data || error.message);
            throw new Error('Token refresh failed');
        }
    }
    return APP_STATE.access_token;
}

// --- ROUTE 1: Initiate OAuth Flow ---
app.get('/api/auth/strava', (req, res) => {
    // Generate secure random state
    APP_STATE.oauth_state = crypto.randomBytes(16).toString('hex');
    
    const clientId = process.env.STRAVA_CLIENT_ID;
    const redirectUri = process.env.STRAVA_REDIRECT_URI;
    const scopes = 'activity:read_all,activity:write';
    
    const stravaAuthUrl = `https://www.strava.com/oauth/authorize?client_id=${clientId}&response_type=code&redirect_uri=${redirectUri}&approval_prompt=force&scope=${scopes}&state=${APP_STATE.oauth_state}`;
    
    res.redirect(stravaAuthUrl);
});

// --- ROUTE 2: Handle OAuth Callback ---
app.get('/api/auth/callback', async (req, res) => {
    const { code, state, scope, error } = req.query;

    // 1. Check for user denial
    if (error) {
        console.error('Strava authorization failed:', error);
        return res.redirect(`${process.env.FRONTEND_URL}?error=auth_denied`);
    }

    // 2. Verify State (CSRF Protection)
    if (!state || state !== APP_STATE.oauth_state) {
        console.error('Invalid OAuth state parameter.');
        return res.status(403).send('Security Error: Invalid state parameter.');
    }

    // 3. Verify Granted Scopes
    const grantedScopes = scope ? scope.split(',') : [];
    if (!grantedScopes.includes('activity:read_all') || !grantedScopes.includes('activity:write')) {
        console.error(`Insufficient scopes granted. Requested: activity:read_all,activity:write. Granted: ${scope}`);
        return res.status(403).send('Authorization Error: You must grant both read and write permissions for activities.');
    }

    // 4. Exchange Code for Tokens (Form-Encoded per Strava Docs)
    try {
        const params = new URLSearchParams({
            client_id: process.env.STRAVA_CLIENT_ID,
            client_secret: process.env.STRAVA_CLIENT_SECRET,
            code: code,
            grant_type: 'authorization_code'
        });

        const response = await axios.post('https://www.strava.com/oauth/token', params.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });

        // Store completely in memory
        APP_STATE.access_token = response.data.access_token;
        APP_STATE.refresh_token = response.data.refresh_token;
        APP_STATE.expires_at = response.data.expires_at;
        APP_STATE.scope = grantedScopes;
        APP_STATE.athlete = response.data.athlete;

        console.log(`Successfully authenticated athlete: ${APP_STATE.athlete.firstname} ${APP_STATE.athlete.lastname}`);
        
        // Redirect to frontend (will fail to load since React isn't built yet, which is fine)
        res.redirect(`${process.env.FRONTEND_URL}/dashboard`);
    } catch (err) {
        console.error('Token exchange error:', err.response?.data || err.message);
        res.status(500).send('Failed to exchange authorization code for tokens.');
    }
});

// --- ROUTE: Check Status ---
app.get('/api/auth/status', async (req, res) => {
    try {
        const token = await getValidToken();
        res.json({ 
            isAuthenticated: !!token, 
            athlete: APP_STATE.athlete 
        });
    } catch (err) {
        res.status(401).json({ isAuthenticated: false, error: 'Token invalid or expired' });
    }
});

const PORT = process.env.PORT || 5000;
// --- ROUTE: Update Activity ---
app.put('/api/activities/:id', async (req, res) => {
    try {
        const token = await getValidToken();
        if (!token) {
            return res.status(401).json({ error: 'Unauthorized. Please connect to Strava.' });
        }

        const { id } = req.params;
        const { name } = req.body;

        // Call Strava's API to update the activity
        // Because we already requested the 'activity:write' scope during OAuth, this will succeed.
        const response = await axios.put(`https://www.strava.com/api/v3/activities/${id}`, {
            name: name
        }, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        // Return the updated activity back to the frontend
        res.json(response.data);

    } catch (error) {
        console.error('Error updating activity:', error.response?.data || error.message);
        const status = error.response?.status || 500;
        res.status(status).json({ 
            error: 'Failed to update activity on Strava',
            details: error.response?.data || error.message
        });
    }
});

// --- ROUTE: Get Athlete Activities ---
app.get('/api/activities', async (req, res) => {
    try {
        const token = await getValidToken();

        if (!token) {
            return res.status(401).json({
                error: 'Unauthorized. Please connect to Strava.'
            });
        }

        const allActivities = [];
        let page = 1;
        const perPage = 200;

        while (true) {
            const response = await axios.get(
                'https://www.strava.com/api/v3/athlete/activities',
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    },
                    params: {
                        page,
                        per_page: perPage
                    }
                }
            );

            const activities = response.data;

            allActivities.push(...activities);

            if (activities.length < perPage) {
                break;
            }

            page++;
        }

        res.json(allActivities);

    } catch (error) {
        console.error(
            'Error fetching activities:',
            error.response?.data || error.message
        );

        const status = error.response?.status || 500;

        res.status(status).json({
            error: 'Failed to fetch activities from Strava',
            details: error.response?.data || error.message
        });
    }
});
app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});