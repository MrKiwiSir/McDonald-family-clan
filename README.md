# McDonald Clan

A large-print family app for an iPhone home screen: a meeting-place finder weighted by age, one-tap texts and calls, and each person's birthday, directions, Facebook and Instagram.

The family details live in a Google Sheet. Every 6 hours, and whenever this repository changes, a GitHub Action reads the sheet, scrambles it with the family passphrase, and publishes the app to GitHub Pages. This repository never holds readable family details. The app asks for the passphrase once per phone.

## One-time setup

1. **Secrets:** Settings > Secrets and variables > Actions > New repository secret
   - `FAMILY_PASSPHRASE`: four or five random words. Capitals and extra spaces don't matter.
   - `SHEET_ID`: the long code in the Google Sheet's address, between `/d/` and `/edit`.
2. **Pages:** Settings > Pages > Source: **GitHub Actions**.
3. **Run it:** Actions > Publish app > Run workflow. The app's address appears on the finished run.

The Google Sheet's sharing must stay "Anyone with the link" so the Action can read it.

## Changing things

- **Family info and groups:** edit the Google Sheet's Family and Groups tabs. Phones pick up changes within 6 hours, or right away after running the workflow.
- **Changing the passphrase:** update the secret and run the workflow. Each phone will ask for the new one.
- **Don't change `tools/salt.txt`.** Every phone would have to sign in again.

## Putting it on an iPhone

Open the app's address in Safari, tap Share, then Add to Home Screen. Type the passphrase once. Then pick whose phone it is under People > Setup.
