# Cloudflare login

Rakazo can use Cloudflare Access as its OpenID Connect (OIDC) provider through the existing
SSO settings. No Google OAuth project, custom authentication handler, tunnel, or public
deployment is needed for a local sign-in integration. Use the generic OIDC settings rather
than adding Cloudflare-specific environment variables.

## Configure Access

Review the Zero Trust plan checkout before activating it. A Free plan can still require a
payment method and authorization for recurring charges above its included usage. A zero
base price does not mean billing is disabled. If the operator requires no billing exposure,
stop at that authorization step and choose another authentication provider. Never accept
payment authorization or terms on the operator's behalf without their approval.

In Cloudflare One, configure Cloudflare as an identity provider under **Integrations →
Identity providers**. Keep **Restrict to account members** enabled. An email one-time PIN is
another supported Access login method.

Under **Access controls → Applications**, add a custom **SaaS application** with **OIDC**.
Request the `openid`, `email`, and `profile` scopes and enable PKCE. Add an Allow policy
limited to the intended account members or exact email addresses; never use an Everyone rule
for a personal installation.

Register the callback at the origin used to open Rakazo. For local development:

```text
http://127.0.0.1:5173/api/auth/callback/oidc
```

Use the dashboard's redirect URL validation. If the provider requires HTTPS, configure a
private HTTPS origin before continuing; do not disable its checks. For a deployed instance,
use `https://app.example.com/api/auth/callback/oidc` and set Rakazo's auth origin to match.

Copy the issuer, client ID, and client secret directly into ignored local configuration or
a secret manager. Do not put actual values in this guide, `.env.example`, commits, screenshots,
issues, or workflow logs. Cloudflare reveals the client secret when the application is created.

## Configure Rakazo

Edit the existing ignored `.env` in place, preserving its database and encryption secrets.
The following example contains placeholders only and is not a deployable configuration:

```dotenv
OIDC_ISSUER=https://replace-with-team.cloudflareaccess.com/cdn-cgi/access/sso/oidc/replace-with-client-id
OIDC_CLIENT_ID=replace-with-client-id
OIDC_CLIENT_SECRET=replace-with-client-secret
OIDC_NAME=Cloudflare
OIDC_SCOPES=openid email profile
AUTH_PASSWORD_ENABLED=true
OIDC_ALLOW_SIGNUP_BYPASS=false
```

Use the issuer exactly as Cloudflare reports it, without adding
`/.well-known/openid-configuration`. Rakazo discovers that endpoint itself and verifies the
issuer, signatures, audience, nonce, and PKCE flow.

Restart the API and open the sign-in page. Confirm the Cloudflare button appears, discovery
succeeds, and sign-in returns to Rakazo with the correct account. Verify the provider sends a
truthful `email_verified` claim. Do not force that claim to true or bypass verification to
make registration work.

Registration and account linking still follow [the account policy](self-host-accounts.md#openid-connect-sso).
A fresh installation in private first-account setup mode shows its setup form instead of
SSO. For SSO registration, turn off `RAKAZO_FIRST_ACCOUNT_SETUP`, enable `SIGNUPS_ENABLED`, and
set `SIGNUP_ALLOWLIST` to the intended verified addresses in local configuration. Otherwise,
bootstrap the ordinary account privately and link SSO in its account settings. Close registration
after admission if no more accounts should be created. Keep the same issuer and subject when
signing in again.

Keep password login available until SSO has been tested. Once the intended account can sign
in, `AUTH_PASSWORD_ENABLED=false` enables SSO-only operation; it requires complete OIDC
credentials. Preserve a private recovery procedure before changing authentication settings.

## Keep credentials out of a public fork

Install the local guards once per clone, after checking that an existing hook configuration
does not need to be preserved:

```sh
git config core.hooksPath .githooks
node scripts/check-private-config.mjs
```

The commit guard rejects private environment files, `.cloudflared/`, and `.secrets/` in the
index. It also searches staged text for configured secret values and private OIDC settings
from the root `.env` without printing them. The push guard checks those values in local
unpushed history as well. CI runs the indexed-file check through `pnpm checks`.

These guards are an additional check, not a guarantee: Git hooks can be bypassed, CI runs
after upload, and a value absent from the local `.env` or shorter than 12 characters is not
matched by the value check. Use a general secret scanner and enable GitHub secret scanning
and push protection where available. Never force-add ignored credentials. Review the staged
file list and diff before every public commit. If a credential reaches a public commit,
revoke or rotate it immediately; deleting the file does not remove it from history.

The public fork contains only code, this guide, and placeholder examples. Account-specific
configuration and generated artifacts stay local. Never upload the data directory or a
diagnostic archive containing `.env`, account setup links, cookies, or tokens.

## References

- [Cloudflare OIDC application setup](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/saas-apps/generic-oidc-saas/)
- [Cloudflare account identity provider](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/cloudflare/)
- [Cloudflare email one-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)
