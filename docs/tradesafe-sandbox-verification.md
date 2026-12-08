# TradeSafe sandbox verification (PR 82)

Configure Preview-only secrets TRADESAFE_CLIENT_ID, TRADESAFE_CLIENT_SECRET and FOUNDER_ACCESS_KEY (random, at least 32 characters), plus TRADESAFE_MODE=sandbox. Never copy production credentials into preview. Redeploy after changing settings.

From a trusted local terminal, POST to https://pr-82.thegearsh-com.pages.dev/tradesafe/verify with the x-founder-key header. Enter the key locally using a masked prompt; never place it in source, shell history, CI logs or chat. Expected HTTP 200 JSON: {"environment":"sandbox","oauth":"passed","graphql":"passed"}. A 403 means founder authorisation failed; 404 indicates wrong host/mode or missing route; 502/503 indicates upstream or configuration failure. Do not treat a mocked test or successful CI as proof of live authentication.

The probe performs read-only authentication, creates no transactions and does not return credentials or tokens. Remove the temporary diagnostic and its dedicated preview key after acceptance if the key is not used elsewhere. Keep production payments disabled until reconciliation and lifecycle acceptance are complete.
