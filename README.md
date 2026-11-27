# Sweetnoms website

A dessert shop site with three parts, hosted for free:

| Page | File | What it does |
|---|---|---|
| Showcase | `index.html` | Menu with categories, favourites, "Add to box", Instagram feed |
| Ordering | `order.html` | Guest checkout: name, mobile (01XXXXXXXXX), address, area/thana, district, optional date and note. Cash on delivery. |
| Admin | `admin.html` | Password-protected. See and update orders, print/download order slips, add/edit/hide desserts with photos |

It's plain HTML/CSS/JS (no build step), with [Supabase](https://supabase.com) (free tier) as the database, login and photo storage.

**Try it first:** open the folder with any static server (for example `python3 -m http.server`) and visit `index.html`. With no keys in `config.js` it runs in **demo mode**: everything works, but data stays in that browser and the admin accepts any password.

---

## Go live in about 20 minutes

### 1. Create the database (Supabase, free)
1. Sign up at supabase.com and create a new project. Pick the **Singapore** region (closest to Bangladesh).
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, press **Run**. This creates the tables, security rules, the order function, the photo bucket and 8 starter desserts.
3. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up" (so only you can log in).
4. **Authentication → Users → Add user**: your email + a strong password, tick *Auto Confirm*.
5. Back in SQL Editor, make that user an admin:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```
6. **Project Settings → API**: copy the *Project URL* and the *anon public* key.

### 2. Fill in `config.js`
- Paste `supabaseUrl` and `supabaseAnonKey` (the anon key is safe to be public; the database rules protect orders).
- Set your shop phone, WhatsApp number (`8801…`), address.

### 3. Instagram live feed (free)
Instagram doesn't allow sites to read a feed without a key, so a free widget service does it:
- **Behold** (behold.so, free plan): sign up, connect @sweetnoms.bd (it must be a Business or Creator account, which is free to switch to in the Instagram app), create a feed, copy the Feed ID → `instagramFeed: { provider: "behold", id: "…" }`
- or **LightWidget** (lightwidget.com, free): connect, create a widget, copy the id from its embed URL → `instagramFeed: { provider: "lightwidget", id: "…" }`

New posts show up on the site automatically. Until it's set, a "Follow on Instagram" card shows instead.

### 4. Put the site online (free)
Easiest, no Git needed: **Netlify Drop** (app.netlify.com/drop) or **Cloudflare Pages → Upload assets**. Drag the whole `sweetnoms` folder in. You get a free address like `sweetnoms.netlify.app` or `sweetnoms.pages.dev`.
(GitHub Pages works too if you put the folder in a repository.)

### 5. Domain
The hosting is free, but **`sweetnoms.bd` itself is not**: `.bd` / `.com.bd` domains are bought yearly from BTCL (the Bangladesh registry) or a reseller. Once bought, add it under *Custom domains* in Netlify/Cloudflare and follow their DNS instructions. The free `.netlify.app` / `.pages.dev` address works in the meantime.

---

### 6. New-order alerts on your phone
In the admin page, open the **Settings** tab. The database sends these itself the moment an order is saved, so they work even when no one has the admin page open.
- **WhatsApp (free, recommended):** uses CallMeBot, a free service for personal alerts. Save the bot number shown on callmebot.com's WhatsApp page, send it `I allow callmebot to send me messages` from your WhatsApp, and it replies with an API key. Paste your number and the key, then press **Send test alert**. You get the full order (name, phone, address, items, total, note) on WhatsApp.
- **SMS to your number (paid):** sign up with any Bangladeshi SMS gateway that has an HTTP API (BulkSMSBD, Alpha SMS, SMS.net.bd and others). They typically charge well under ৳1 per plain-English SMS, but check your gateway's current rate and its sender-ID rules. Copy the API address and parameters from their API docs, writing `{to}` for the number and `{message}` for the text. The SMS is short: order number, name, phone, area and total.
- **On this computer:** tick the box to get a sound and a pop-up while the admin page is open.

If you set Supabase up before alerts or editable delivery charges existed, just run `supabase/schema.sql` again. It's safe to re-run and keeps your data.

## Daily use
- **Admin:** go to `yoursite/admin.html`. New orders appear automatically (checked every 30 seconds) with a count on the Orders tab.
- **Order slips:** press **🧾 Download slip** on an order. It opens the print dialog with an A5 slip (customer name, phone, address, items, cash to collect, note). Choose your printer, or **Save as PDF** to download it. **Slips for shown** prints every order in the current filter (one per page), handy for a day's deliveries.
- Change an order's status (New → Confirmed → Preparing → Out for delivery → Delivered/Cancelled), add a private note, call or WhatsApp the customer.
- **Desserts tab:** add, edit, hide/show, delete, upload photos (under 3 MB), mark favourites, set display order.

## Good to know
- **Prices can't be tampered with:** totals are calculated in the database from your menu prices, not from the customer's browser.
- **Delivery charges:** start at ৳70 inside Dhaka district and ৳130 outside. Change them any time in the admin page under **Settings → Delivery charges**. The new charge shows at checkout right away, and orders already placed keep their original charge.
- **Spam guard:** at most 5 orders per phone number per hour.
- **Supabase free tier pauses a project after about a week with no activity.** Regular orders or admin logins keep it awake; if it does pause, press *Restore* in the Supabase dashboard.
- Customers' details are remembered in their own browser for faster repeat orders.
