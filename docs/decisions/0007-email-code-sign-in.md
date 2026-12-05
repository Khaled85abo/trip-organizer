# ADR-0007 · Members sign in with a code sent by email

- **Status:** Accepted
- **Date:** 2026-12-05
- **Amends:** [ADR-0002](0002-parse-keycloak.md) (Keycloak stays, but is no longer the way in)

## Context
The product owner found the Keycloak sign-in too much for members: most join one trip, from an invitation, and should be in the app within a minute. The app is also meant to be installed on the home screen, and on iOS an installed PWA does not share cookies with the mail app's browser, so a magic link would sign people in to the wrong place.

## Decision
- Members sign in with a **6-digit code** sent to their email: `requestSignInCode` emails it, `signInWithCode` checks it and returns a Parse session for the account with that address (created on first sign-in). The session is minted with Parse's master-key-only `/loginAs` route from Cloud Code.
- The browser calls both functions directly, so Parse's per-network rate limits see the member's own address. The Next.js server then checks the Parse session (`/users/me`) before keeping it in the Auth.js cookie (`parse-session` credentials provider).
- **Keycloak stays** for later (an organization's own accounts, passkeys, social login): the realm, login theme, Parse auth adapter and Auth.js provider are kept, and the provider is enabled with `AUTH_KEYCLOAK=on`.
- An invitation's Join button sends the code straight to the invited address; a new account gives its name in the same card before the trip is joined.

## Consequences
- ➕ One field, one code, no password and no second site. Works the same in the browser and the installed app.
- ➕ No new service: Parse, the mailer and MongoDB do it.
- ➖ The code's security is ours to keep: 10-minute codes, 5 guesses each, only the latest works, single use, 5 codes an hour and 10 a day per address, keyed hashes at rest, answers that never reveal who has an account (see [08 · Privacy & security](../08-privacy-and-security.md#authentication--sessions)).
- ➖ An inbox is the account: whoever reads a member's email can sign in as them, as with any email-based reset.
- ➖ No passkeys or MFA for organizers while Keycloak is off.

## Alternatives considered
- **Keycloak with a magic-link extension:** still a second site with its own pages, and links break inside an installed iOS app.
- **Keycloak's email OTP:** the same second site, plus a community extension to maintain.
- **Invitation link signs in directly:** fastest, but a forwarded invitation would sign the wrong person in to an account that may hold health data.

[← Index](../README.md)
