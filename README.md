# Personal Portfolio — Full-stack Assignment

A responsive personal portfolio built with **Node.js, Express, SQLite, HTML, CSS and vanilla JavaScript**. It includes public portfolio sections, dynamic database-backed projects/articles/skills, a protected admin dashboard, contact inbox, basic analytics, Markdown article rendering with syntax-highlighted code blocks, image uploads, theme switching and GitHub repository integration.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
```bash
npm install
cp .env.example .env
```
Edit `.env` and set a strong `SESSION_SECRET`, a private admin username/password, and your GitHub username. Then:
```bash
npm start
```
Open `http://localhost:3000`. Admin: `http://localhost:3000/admin`.

Default local credentials on first run (change them in `.env` before first start):
- Username: `admin`
- Password: `ChangeMe123!`

The admin account is created once on first startup. If you change credentials after the database has already been created, the existing user record is not automatically overwritten. For a fresh local setup, stop the app and remove `data/portfolio.db` and `data/sessions.sqlite`, then restart. **Never commit `.env`, the `data/` folder, or uploaded private content.**

## Features mapped to assignment
- Sticky responsive navigation and mobile menu; animated role text; downloadable/printable resume.
- Responsive education/experience timeline.
- Projects loaded from SQLite, search, multi-tag filters and detail modal with architecture, challenges, demo and GitHub links.
- Markdown articles, estimated reading time, category and view count.
- Session-based admin authentication with bcrypt password hashing.
- Admin CRUD for projects, posts and skills; project image upload.
- Contact form, message inbox, read/unread and delete actions.
- Dashboard metrics: page views, article views, unread messages and most-viewed project.
- Light/dark theme with OS preference detection.
- GitHub REST API integration for recent public repositories.
- Mobile-first responsive styling.

## Personalize before submission
The initial profile is configured with display name Arif122 Tv, contact email arifulislamarifcse@gmail.com, and GitHub username arifulislamarifcse-ai. Review the education timeline, skills, project records and resume before publishing. Replace sample project content and links with your own verified work. Add your own project images through Admin. Do not publish invented experience or links.

## Deployment note (important)
This project uses SQLite and local disk uploads for easy local demonstration. **Vercel serverless functions do not provide durable local SQLite or upload storage.** For a reliable public deployment, migrate the database to a managed persistent database (for example PostgreSQL/Supabase) and uploads to object storage, then deploy the adapted app to Vercel. The included project is runnable locally; it is not represented as already deployed or production-hardened. Set HTTPS, strong secrets, backups, rate limiting, CSRF protection and secure storage before public production use. Markdown preview and syntax highlighting load their browser libraries from public CDNs, so an internet connection is needed for those enhanced previews.

## GitHub submission
1. Create a new GitHub repository.
2. Upload all project files (do not upload `.env`, `node_modules`, `data/`, or private uploads).
3. Commit the README and source code.
4. Include screenshots and a deployed URL in your repository README after you complete deployment.
