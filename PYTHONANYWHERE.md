# Deploy Kestrel Ops Free on PythonAnywhere

PythonAnywhere's free Beginner tier includes HTTPS (`https://YOUR_USERNAME.pythonanywhere.com`),
512 MiB of persistent storage (your SQLite database `backend/ops.db` stays saved across reloads),
and outbound access to Google OAuth (`accounts.google.com` & `oauth2.googleapis.com`).

---

## 1. Create a Free Account
1. Sign up at https://www.pythonanywhere.com/ (Beginner / Free plan, no card required).
2. Note your username — your live URL will be:
   `https://YOUR_USERNAME.pythonanywhere.com`

---

## 2. Clone Your GitHub Repo & Install Flask
Open **Consoles → Bash** on PythonAnywhere and run:

```bash
git clone https://github.com/Fatima1166/Kestrel-ops-dashboard.git
cd Kestrel-ops-dashboard
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

*(If `python3.11` is not available, use `python3` or the latest Python 3.x shown in your PythonAnywhere Web tab.)*

---

## 3. Build & Upload `dist/` (Frontend)
Building on your PC is faster and saves PythonAnywhere disk/CPU quota:

On your Windows PC (inside `d:\Fatima Projects\ops-dashboard`):
```powershell
npm run build
Compress-Archive -Path dist -DestinationPath dist.zip -Force
```

On PythonAnywhere:
1. Open **Files → `Kestrel-ops-dashboard/`**.
2. Click **Upload a file** and upload `dist.zip`.
3. In **Bash**, unzip and clean up:
```bash
cd ~/Kestrel-ops-dashboard
unzip -o dist.zip
rm dist.zip
```
*(Delete the local `dist.zip` on your PC afterwards so it doesn't clutter the folder.)*

---

## 4. Create `.env` on PythonAnywhere
In **Bash**:

```bash
cat > ~/Kestrel-ops-dashboard/.env << 'EOF'
GOOGLE_CLIENT_ID=YOUR_GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=https://YOUR_USERNAME.pythonanywhere.com/api/auth/google/callback
APP_BASE_URL=https://YOUR_USERNAME.pythonanywhere.com
OPS_SECURE_COOKIE=1
OPS_TRUST_PROXY=1
EOF
chmod 600 ~/Kestrel-ops-dashboard/.env
```

Replace `YOUR_USERNAME`, `YOUR_GOOGLE_CLIENT_ID`, and `YOUR_GOOGLE_CLIENT_SECRET` with your real values.
*(Do NOT commit `.env` to GitHub. Also rotate your Client Secret in Google Cloud Console if it was ever shared publicly.)*

---

## 5. Configure the Web App
1. Open the **Web** tab → **Add a new web app** → **Manual configuration** → pick the same Python version you used for `.venv`.
2. Set **Source code**: `/home/YOUR_USERNAME/Kestrel-ops-dashboard`
3. Set **Virtualenv**: `/home/YOUR_USERNAME/Kestrel-ops-dashboard/.venv`
4. Click your **WSGI configuration file** link, delete everything inside, paste:

```python
import sys

project_home = '/home/YOUR_USERNAME/Kestrel-ops-dashboard'
if project_home not in sys.path:
    sys.path.insert(0, project_home)

from backend.wsgi import application  # noqa: F401
```

5. Save the file, go back to the **Web** tab, and click **Reload YOUR_USERNAME.pythonanywhere.com**.

*(Optional faster static serving: add a Static Files mapping URL `/assets/` → `/home/YOUR_USERNAME/Kestrel-ops-dashboard/dist/assets`.)*

---

## 6. Update Google Cloud Console
Open https://console.cloud.google.com/apis/credentials → your OAuth 2.0 Client ID:

- **Authorized JavaScript origins** (add):
  `https://YOUR_USERNAME.pythonanywhere.com`
- **Authorized redirect URIs** (add):
  `https://YOUR_USERNAME.pythonanywhere.com/api/auth/google/callback`
- In **OAuth consent screen → Audience**: click **Publish app** if you want any Gmail user to sign in (otherwise keep adding users under **Test users**).

Save changes (Google takes ~1–2 minutes to propagate).

---

## 7. Verify Live App
1. Open `https://YOUR_USERNAME.pythonanywhere.com/api/session` — should return `{"googleEnabled":true,"user":null}`.
2. Open `https://YOUR_USERNAME.pythonanywhere.com/` — the 3D Home page loads.
3. Click **Continue with Google** → signs in and opens your isolated dashboard workspace.

---

## Updating Later
- On PC: `git push`, `npm run build`, zip & re-upload `dist.zip`.
- On PythonAnywhere Bash:
```bash
cd ~/Kestrel-ops-dashboard
git pull
unzip -o dist.zip && rm dist.zip
```
- Click **Reload** in the **Web** tab. Your `backend/ops.db` data stays untouched.
- Remember to click **Run until 1 month from today** in the **Web** tab before expiry each month to keep the free app live.

## Troubleshooting
- **500 / Error loading app:** Check the **Error log** link on the **Web** tab.
- **Session not persisting after Google login:** Confirm `OPS_SECURE_COOKIE=1` is only used over `https://` and that you opened `https://YOUR_USERNAME.pythonanywhere.com` (not `http://`).
- **`redirect_uri_mismatch`:** Verify `GOOGLE_REDIRECT_URI` in `.env` matches Google Cloud Console **character for character** (no trailing slash).
- **Check disk space:** Free accounts share 512 MiB across code, `.venv`, logs, and `ops.db`. Monitor it on the **Dashboard** / **Files** tab.
