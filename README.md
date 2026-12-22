# McDonald Clan

A large-print family app for an iPhone home screen: a meeting-place finder weighted by age, one-tap texts and calls, and each person's birthday, directions, Facebook and Instagram.

The family details live in the private repository `my-private-data`, in the `McDonald-family-clan` folder. When you run the workflow, it reads them, scrambles them with the family passphrase, and publishes the app to GitHub Pages. This repository never holds readable family details. The app asks for the passphrase once per phone.

## One-time setup

1. **Token to read the private data:** GitHub > your picture > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
   - Repository access: Only select repositories > `my-private-data`
   - Permissions: Contents > Read-only
2. **Secrets in this repository:** Settings > Secrets and variables > Actions > New repository secret
   - `DATA_TOKEN`: the token from step 1
   - `FAMILY_PASSPHRASE`: four or five random words. Capitals and extra spaces don't matter.
3. **Pages:** Settings > Pages > Source: **GitHub Actions**.
4. **Run it:** Actions > Publish app > Run workflow. The app's address appears on the finished run.

## Changing things

- **Family info and groups:** edit `family-contacts.csv` and `groups.csv` in `my-private-data/McDonald-family-clan`, then run the workflow. Nothing updates until you run it, and that includes changes to the app itself.
- **Changing the passphrase:** update the secret and run the workflow. Each phone will ask for the new one.
- **Token expiry:** fine-grained tokens expire. If a run fails to read the data, make a new token and replace `DATA_TOKEN`.
- **Don't change `tools/salt.txt`.** Every phone would have to sign in again.

## Putting it on an iPhone

Open the app's address in Safari, tap Share, then Add to Home Screen. Type the passphrase once. Then pick whose phone it is under People > Setup.
