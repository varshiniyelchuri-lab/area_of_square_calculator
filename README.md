# Area of Square Calculator Using Client–Server Architecture

A responsive full-stack web application that demonstrates Client–Server Architecture using **HTML/CSS/JavaScript**, a **Python Flask REST API**, and **SQLite** (`square_area.db`).

## Architecture Workflow

1. User enters a positive side length in the browser (client).
2. JavaScript sends the input via `POST /api/calculate` using the Fetch API.
3. Flask validates the input and calculates the area on the server (`A = s × s`).
4. The calculation is stored in the `square_calculations` SQLite table.
5. Flask returns the result as JSON, and the frontend updates the result card, SVG square illustration, and history table.

## Project Structure

```text
├── app.py              # Flask backend, validation, and REST API
├── database.py         # SQLite setup and CRUD operations
├── requirements.txt    # Python dependencies (Flask, Gunicorn)
├── Procfile            # Render/Gunicorn start command
├── templates/
│   └── index.html      # Frontend UI template
└── static/
    ├── style.css       # Modern responsive styling
    └── script.js       # Fetch API communication & UI updates
```

## Run Locally

```bash
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000` in your browser.

## Deploy on Render

1. Push this repository to GitHub.
2. Create a new **Web Service** on [Render](https://render.com) connected to your GitHub repo.
3. Use these settings:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
4. Click **Deploy Web Service**.

> **Note:** `square_area.db` is created automatically on startup. On Render's free tier, the local filesystem resets after sleep/redeploy; attach a Render Persistent Disk if you need history to survive restarts permanently.
