# Vande Digital Academy frontend

Standalone React + Vite homepage concept based on the current Vande Digital Academy website and the requested UX improvements.

## Run locally

```bash
npm install
npm run dev
```

Create a production bundle with:

```bash
npm run build
```

## Brand and content

- Preserves the live academy palette: yellow `#FFCC00`, black `#000000` / `#111111`, white, muted gray, and the current Plus Jakarta Sans / Manrope / Inter font family.
- Reuses current program descriptions, duration/mode details, Jodhpur address, workshop information, and public contact details.
- Uses the dedicated course pages as the source for course links. The Digital Marketing card uses the Jodhpur mode stated on its course page; confirm the current delivery mode before launch because the existing homepage FAQ says something different.
- Images are referenced from the academy's public WordPress media URLs so the ZIP stays small. They need an internet connection and will continue to load only while those public URLs remain available.

## Workshop form

The form is front-end only. Submitting it opens WhatsApp with the visitor's details and a pre-filled request; the visitor reviews and sends the message. It is not connected to a CRM, database, email service, or lead analytics. Connect the approved production destination before publishing.
