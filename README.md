# Parth Aggarwal

The portfolio uses plain HTML, CSS and JavaScript in `public/` and a Node.js function in `api/contact.js`. The fonts, illustrations, project preview and public résumé are included.

## Run and publish

- Use the repository root as the Vercel project directory. Vercel reads the output directory from `vercel.json`.
- Add the destination inbox as a sensitive server environment variable named `CONTACT_RECIPIENT`. Keep the address out of the repository.
- Run `npx vercel dev` for a local preview or deploy the main branch through Vercel.
- Submit the form from the production URL. Complete FormSubmit’s inbox activation if prompted, then verify a second submission reaches the intended inbox with the sender’s name, email, subject and message.

The website displays a failure message and keeps the visitor’s text if the delivery service does not confirm submission.

## GitHub Pages

The `gh-pages` branch contains the contents of `public/`. GitHub Pages serves static files, so visitors can copy their draft and send it on LinkedIn. On Vercel, the form uses the private email function in `api/contact.js`. Import **main** when connecting this repository to Vercel.

## Updating the résumé

Replace `public/parth-aggarwal-resume.pdf` with a public copy after checking both the visible text and the embedded links for personal details.
