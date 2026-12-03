# Job Hunter

Real-time tech job discovery & AI ATS resume keyword analyzer built with React, Vite, Express, MongoDB Atlas, Google OAuth, Gmail OTP verification, and Gemini AI.

## Features
- **Real-Time Job Discovery**: Filter live roles by technical skill, role category, location, job type, experience level, minimum package, and application deadline, plus on-demand sync from live external feeds (Remotive & Arbeitnow).
- **Resume Upload & Instant ATS Score**: Upload PDF, DOCX, or TXT resumes (or paste text) to get an instant ATS score (0–100), matched keywords, missing keywords to add, and tailored resume bullet points for any opened job role.
- **Authentication**:
  - **Google Sign-In & Sign-Up** via Google Identity Services (`@react-oauth/google` + `google-auth-library`).
  - **Manual Sign-Up with Email OTP** via Gmail SMTP (Nodemailer) with Resend fallback, stored securely in MongoDB Atlas.

## Running Locally

1. **Start the Backend (`http://localhost:5000`)**
   ```powershell
   cd backend
   npm run dev
   ```

2. **Start the Frontend (`http://localhost:5173`)**
   ```powershell
   cd frontend
   npm run dev
   ```
