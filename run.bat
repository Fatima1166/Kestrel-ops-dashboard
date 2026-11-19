@echo off
pip install -r backend\requirements.txt
call npm install
call npm run build
python backend\app.py
