\# Activity Calendar



A full-stack web application that integrates with the Strava API using OAuth 2.0 to synchronize an athlete's activities, display them in an interactive calendar, and update activity details directly from the application.



\## Features



\- Strava OAuth 2.0 authentication

\- Authenticated athlete profile

\- Activity synchronization from Strava

\- Monthly, weekly, and daily calendar views

\- Calendar navigation and Today control

\- Manual activity synchronization

\- Activity count and last-synced indicator

\- Activity details modal

\- Activity date, sport, distance, and duration

\- Activity name editing

\- Updates synchronized back to Strava

\- Loading, validation, success, and error states

\- Responsive and polished UI



\## Architecture



```text

┌─────────────────────┐

│     React + Vite    │

│                     │

│ Landing Page        │

│ Calendar Dashboard  │

│ Activity Modal      │

└──────────┬──────────┘

&#x20;          │ HTTP / JSON

&#x20;          ▼

┌─────────────────────┐

│   Node.js + Express │

│                     │

│ OAuth Routes        │

│ Activity Routes     │

│ Token Management    │

└──────────┬──────────┘

&#x20;          │

&#x20;          │ OAuth 2.0 / REST API

&#x20;          ▼

┌─────────────────────┐

│     Strava API      │

│                     │

│ Authentication      │

│ Athlete Activities  │

│ Activity Updates    │

└─────────────────────┘

