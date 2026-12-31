# Put Bhero Milano online from your phone

Use your phone's browser at dash.cloudflare.com. Menu names can differ slightly; "Desktop site" helps if one is hidden.

## 1. Update the repo
Commit the changed files to the branch Cloudflare deploys (usually `main`). If the repo is not connected yet:
Workers & Pages > Create > **Pages** > Connect to Git, pick the repo, framework **None**, build command empty,
output directory `/`.

## 2. Make the database
Storage & databases > D1 > Create database, name `bhero-orders`. Nothing else: the site makes its own tables.

## 3. Connect it (in the bhero-milano project > Settings)
- **Bindings** > Add > D1 database. Variable name `DB`, database `bhero-orders`.
- **Variables and Secrets** > Add, type **Secret**:
  - `PAYNOW_ID`: the integration ID
  - `PAYNOW_KEY`: the integration key
  - `PAYNOW_AUTH_EMAIL`: the Paynow merchant login email (test mode only)

## 4. Redeploy
Deployments > latest deployment > Retry deployment. **Settings only take effect after this.**

## 5. Check
Open `https://YOUR-SITE.pages.dev/api/health`. You want `"ready":true`. Anything showing `false` is what to fix.

## 6. Test a payment (Paynow test mode)
| EcoCash number | Result |
|---|---|
| 0771111111 | paid after about 5 s |
| 0772222222 | paid after about 30 s |
| 0773333333 | cancelled after about 30 s |
| 0774444444 | insufficient balance |

## Going live
1. Ask Paynow to set the integration live (they want one successful test first).
2. Delete `PAYNOW_AUTH_EMAIL`.
3. Clear test orders: D1 > bhero-orders > Console, run `DELETE FROM holds;` then `DELETE FROM orders;`
4. Retry the latest deployment.

## Running the shop
- Orders are in D1 > `orders`. `paid` = send it. `conflict` = paid after the pair went to someone else: refund.
- Stock is managed at `/orders`: add, edit, mark sold out, remove. Needs the `ADMIN_PASSWORD` secret (10+ characters).
- Delivery fee: it is in `_worker.js`, `script.js` and the text in `index.html`.
