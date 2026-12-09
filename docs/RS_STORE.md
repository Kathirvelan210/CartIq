# RS Store on CartIQ

RS Store sells its own stock through CartIQ. Blinkit, Zepto and Swiggy Instamart remain sources of comparison prices. The first-party catalogue starts empty. Staff publish a product for each delivery PIN with its brand, full variant name, pack, INR price and available stock.

## Set up the first super admin

On a new database with zero users, the local backend creates the first owner automatically. Sign in as `superadmin@raydansolution.com` using the temporary password supplied privately by the project owner. Set a new password of at least 12 characters to open the dashboard. The temporary password works once per installation. The repository contains its BCrypt hash.

The `local` and `mysql-local` profiles enable this setup by default. For a fresh hosted production database, set `RS_ENABLE_TEAM_LOGIN=true` on the backend before first startup to use the team login. Complete sign-in before opening access to other users. Remove the setting after setup. Setting it to `false` prevents automatic provisioning. The flag controls account creation only.

### Use a custom owner instead

If an owner already exists, startup keeps that account and its password. Explicit owner credentials take precedence over the preset on first startup.

In PowerShell in the CartIQ project folder, run the following command. Use a new staff email and a password of at least 12 characters. Email is the login username.

```powershell
.\configuration\Configure-RsStore.ps1 -Setting Owner
```

Restart the local backend using Start-CartIQ.bat. Signing in as super admin opens the owner dashboard. Choose **Admin team → Create admin** to add a store administrator. The **Overview** tab ranks products by confirmed packs ordered and shows sales across all delivery areas. Confirmed order value includes paid online orders and cash due on delivery. Pending and cancelled orders appear separately. Store admins land on **Inventory**. Use **Available** or **Out of stock** to find a pack, **Add product** to publish it for a delivery PIN, and **Edit** or **Restock** to update its price and quantity. Current lower comparable offers appear on the product row. Only a super admin can create another store admin. Public registration creates a customer. Existing customer emails cannot be promoted through bootstrap.

The local helper encrypts settings for the current Windows user in %LOCALAPPDATA%\CartIQ. After the first successful owner login you can remove rs-Owner.dpapi.json from that folder. Subsequent logins use the password hash in the database. For a hosted backend supply RS_SUPER_ADMIN_EMAIL and RS_SUPER_ADMIN_PASSWORD through the deployment secret manager for initial provisioning.

## Shopping and price alerts

Choose a saved shopping location with a delivery PIN and open RS Store on the home screen. RS Store inventory also appears in comparison search. External searches retain their usual confirmation and credit limits. For price matching, use the same brand and variant as the retailer listing and a measurable pack such as 500 g or 1 litre. CartIQ compares equivalent in-stock INR listings from confirmed searches for the same PIN while their prices are fresh. The badge compares item prices before external delivery fees. Management shows current differences. Staff with account notifications enabled also receive an alert when an equivalent listing undercuts RS Store.

## Checkout and payment

The cart is private to the shopper and delivery PIN. At checkout the shopper supplies a delivery address and mobile number. The payment screen shows the RS Store item total. This implementation charges no additional delivery fee. Confirming an order reserves its units and records its line prices. Cash-on-delivery orders appear in the customer’s order history and the owner’s confirmed order value with payment due on delivery.

For Razorpay, use your merchant's Payment Links credentials and configure a webhook for payment_link.paid, payment_link.expired and payment_link.cancelled at the public HTTPS address /api/rs/payments/webhook. Set the same signing secret on both sides. For the Windows launcher run the following command and restart the backend.

```powershell
.\configuration\Configure-RsStore.ps1 -Setting Razorpay
```

Hosted deployments use backend variables RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET. Start with merchant test-mode credentials. The buyer opens the hosted payment link from their order and can return to the order to check its status. A signed webhook or authenticated provider status response must confirm the reference, currency and full amount before the order shows Paid. Provider-confirmed expiry or cancellation releases unpaid stock. CartIQ keeps an uncertain link creation pending for reconciliation. If a provider lookup repeatedly finds no link for the order reference, staff must investigate it before releasing stock. A localhost backend can check payment status on demand. Webhooks require public HTTPS.

### Saved retailer prices

The comparison screen reads saved Blinkit, Zepto and Swiggy Instamart search results from the backend database for the shopper’s delivery PIN and coordinates. Each retailer has its own column. A missing match means the saved results do not contain an equivalent pack. The date beside a saved price records when CartIQ received it.

An exact search for the same retailer and location reuses that day’s result, including an empty result. At midnight in India the search becomes eligible for a new confirmed request. Browsing and the midnight check use no provider credits. Earlier prices remain visible with their dates and are excluded from the lowest-price highlight.
