# Free Hosting Guide (Vercel & Render — All Features Working)

Aap **Vercel** ya **Render** dono par **100% FREE** me deploy kar sakte hain:

---

## Option 1: Vercel (Fast, Instant Wake-up, Free)

1. **[github.com](https://github.com)** par free account banakar ek **New Repository** banayein (e.g. `marksheet-generator`).
2. **uploading an existing file** par click karke `e:\Marksheet_Generator` ki saari files aur folders (`api/`, `templates/`, `static/`, `app.py`, `parsers.py`, `pdf_generator.py`, `sample_generator.py`, `school_schema.py`, `requirements.txt`, `vercel.json`, `.vercelignore`) drag-drop karke **Commit changes** karein.
3. **[vercel.com](https://vercel.com)** par **Continue with GitHub** karein -> **Add New -> Project** -> `marksheet-generator` repo **Import** karein -> **Deploy** par click karein.
4. 1–2 minute me live URL mil jayega!
   - Multi-sheet Excel, Word, PDF, CSV, B&W PDF Export sab server par chalenge.
   - Paper Photo upload karne par app automatically **Browser OCR (`Tesseract.js`)** use karegi.
   - *(Note: Vercel serverless par max file upload size 4.5 MB hota hai — normal Excel/Word/PDF files ke liye kaafi hai.)*

---

## Option 2: Render.com (Free Docker — 25 MB Tak Uploads)

1. Same GitHub repo ko **[render.com](https://render.com)** par **New + -> Blueprint** se connect karein.
2. Render `render.yaml` aur `Dockerfile` (`tesseract-ocr` + `gunicorn`) use karke **Free** tier par deploy kar dega.
