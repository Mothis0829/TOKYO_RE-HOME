# Tokyo Re:Home — Backend Guide

**English** | [中文](README.zh-CN.md)

How to connect to the Tokyo Re:Home backend, what the database looks like, and how each module calls it.

The backend runs on **[Supabase](https://supabase.com)** (PostgreSQL database + Auth + Storage + Realtime). There is no separate API server: the frontend calls the database directly with [`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript), and access rules (Row Level Security) inside the database decide who can read or write what.

> This is **database v1**. If your module needs a new field, a change, or a new function, ask the backend owner (Member 4). Please **don't change tables directly** in the Supabase dashboard, so nobody else's code breaks.

## Contents

- [Part 1 — General](#part-1--general)
  - [Test console](#test-console)
  - [Setup](#setup)
  - [Database overview](#database-overview)
  - [Conventions](#conventions)
  - [Common rules and pitfalls](#common-rules-and-pitfalls)
- [Part 2 — Calls by module](#part-2--calls-by-module)
  - [Authentication & profile (Member 5)](#authentication--profile-member-5)
  - [Furniture listings & photos (Member 2)](#furniture-listings--photos-member-2)
  - [Map & location (Member 3)](#map--location-member-3)
  - [Reservations (Member 6)](#reservations-member-6)
  - [Messaging & notifications (Member 7)](#messaging--notifications-member-7)
  - [UI / pages (Member 1)](#ui--pages-member-1)
- [Database functions reference](#database-functions-reference)

---

# Part 1 — General

## Test console

`rehome_test_console.html` is a single-page tool for trying every backend feature before the real frontend is ready: sign-up / login, posting and editing furniture, map search, reservations, chat, notifications, and a permission self-check.

- Download it and open it in Chrome. Nothing to install.
- Click **📖 User guide** at the top for instructions (中文 / English). The interface supports 中文 / English / 日本語.
- Each section has **🛠 Dev notes** at the bottom: the tables, columns, access rules and example code behind it.
- The **Database Schema** tab lists every table and function.

It's a testing tool and a reference only, not the real frontend. UI, design and libraries are up to each module.

## Setup

```bash
npm install @supabase/supabase-js
```

Create a `.env` file and make sure it's listed in `.gitignore` (**never commit it**):

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=xxxx
```

Ask Member 4 for the Project URL and the key. Then create one shared client:

```js
// src/lib/supabase.js
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,      // Project URL
  import.meta.env.VITE_SUPABASE_ANON_KEY  // anon / publishable key
)
```

- Only use the **anon / publishable key** in the frontend.
- The **secret / service_role key** and the **database password** must never appear in frontend code, Git, or AI tools.
- **Test accounts:** one per member (`member0x@test.com`). Ask Member 4 for the password. Email confirmation is turned off, so new sign-ups are logged in immediately.

## Database overview

Everything is built around `listings`.

```
profiles ──< listings >── bundles
                │
                ├──< listing_photos
                ├─── listing_addresses   (1 : 1)
                ├──< reservations ·····> notifications
                └──< conversations ──< messages ·····> notifications

──<  one-to-many        ·····>  creates automatically (trigger)
```

| Table | What it stores | Who can read / write |
|---|---|---|
| `profiles` | Public user info + verified badge. Created automatically on sign-up | Anyone reads; you edit only your own (not `is_verified`) |
| `profile_private` | Gender and address. Created automatically on sign-up | Only the user themself |
| `listings` | Furniture items | Anyone reads (unlisted: seller only); seller writes |
| `listing_photos` | Photo URLs (files live in Storage) | Anyone reads; seller writes |
| `listing_addresses` | Exact handover address | Seller, and buyers with a confirmed reservation |
| `bundles` | Several items sold together | Anyone reads; seller writes |
| `reservations` | Pickup requests | Buyer and seller only. Status changes via a function |
| `conversations` | Buyer–seller chats, one per (listing, buyer) | The two participants only |
| `messages` | Chat messages (Realtime) | The two participants only |
| `notifications` | Auto-generated alerts (Realtime) | The recipient only. Read-only for the frontend |
| `reports` | User reports | Submit only; nobody can read them from the frontend |

Storage bucket: **`listing-photos`** (public read). Files must be under the uploader's own folder: `<user_id>/...`.

All columns of every table are listed in the test console's **Database Schema** tab.

## Conventions

| Item | Values |
|---|---|
| `listings.category` | `bed`, `desk`, `chair`, `table`, `storage`, `appliance`, `bedding`, `kitchen`, `other` (to be confirmed by the team) |
| `listings.condition` | `new`, `good`, `fair` |
| `listings.status` / `bundles.status` | `available`, `reserved`, `sold`, `removed` |
| `reservations.status` | `pending`, `confirmed`, `completed`, `rejected`, `cancelled` |
| `notifications.type` | `reservation_requested`, `reservation_confirmed`, `reservation_rejected`, `reservation_cancelled`, `reservation_completed`, `new_message` |
| Price | Integer yen. `0` = free giveaway |
| IDs | UUID strings. Every table's primary key is `id` |
| Dates | `date` = `YYYY-MM-DD`; timestamps are ISO strings with time zone |

## Common rules and pitfalls

1. **Never use `select('*')` on `listings`.** The real coordinates (`lat`, `lng`) are write-only for privacy, so `*` returns a permission error. List the columns:

   ```js
   export const LISTING_COLS =
     'id, seller_id, bundle_id, title, description, category, condition, price, status, ' +
     'available_from, available_until, area_name, public_lat, public_lng, created_at'
   ```

2. **Access rules are enforced by the database.** You don't need to check "is this my item?" in the frontend, but do handle what comes back: a blocked write returns an `error`, and a blocked read returns empty data (not an error).

3. **Every call returns `{ data, error }`.** Always check `error`:

   ```js
   const { data, error } = await supabase.from('profiles').select('id, display_name')
   if (error) console.error(error.message)
   ```

4. **Some fields are filled automatically — don't send them:** `profiles` rows on sign-up, `reservations.seller_id` and `status`, `listings.public_lat/lng` and `updated_at`, `conversations.last_message_at`, and all `notifications`.

5. **Embedding:** related rows can be fetched in one call, e.g. `.select('id, status, listings(title)')`.

---

# Part 2 — Calls by module

## Authentication & profile (Member 5)

**Tables:** `profiles` · **Auth:** Supabase Auth

```js
// Sign up — profiles + profile_private rows are created automatically
const { data, error } = await supabase.auth.signUp({
  email,
  password,                       // at least 6 characters
  options: { data: {
    display_name: name,           // → profiles.display_name
    gender,                       // optional: 'prefer_not_to_say' | 'male' | 'female'
    address                       // optional → profile_private.address
  } }
})

// Log in / log out
await supabase.auth.signInWithPassword({ email, password })
await supabase.auth.signOut()

// Current user (null when logged out). user.id = profiles.id; email is user.email
const { data: { user } } = await supabase.auth.getUser()

// React to login / logout (e.g. update the navbar, protect pages)
supabase.auth.onAuthStateChange((event, session) => {
  const user = session?.user ?? null
})
```

```js
// My profile (public part + private part)
const { data: profile } = await supabase.from('profiles')
  .select('id, display_name, avatar_url, university, languages, is_verified')
  .eq('id', user.id).single()
const { data: priv } = await supabase.from('profile_private')
  .select('gender, address')
  .eq('id', user.id).single()

// Edit my profile (editing someone else's has no effect)
await supabase.from('profiles')
  .update({ display_name: 'Alex', university: 'Science Tokyo', languages: ['en', 'ja'] })
  .eq('id', user.id)

// Edit gender / address (only the user can read or change these)
await supabase.from('profile_private')
  .update({ gender: 'female', address: 'Ookayama 1-2-3' })
  .eq('id', user.id)

// Avatar: upload to your own folder, then save the URL
const path = `${user.id}/avatar-${Date.now()}.jpg`
await supabase.storage.from('listing-photos').upload(path, file)
const { data: { publicUrl } } = supabase.storage.from('listing-photos').getPublicUrl(path)
await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', user.id)

// Someone else's public profile (e.g. a seller)
const { data: seller } = await supabase.from('profiles')
  .select('display_name, avatar_url, university, languages, is_verified')
  .eq('id', sellerId).single()
```

| Table | Columns |
|---|---|
| `profiles` (public) | `id`, `display_name`, `avatar_url`, `university`, `languages` (text array), `is_verified`, `created_at` |
| `profile_private` (only the user) | `id`, `gender` (`prefer_not_to_say` default / `male` / `female`), `address`, `updated_at` |

- `is_verified` (default `false`) is for a "verified student" badge. Users **cannot** change it themselves; it can only be set from the backend. How verification works is still to be decided.
- `profile_private` is separate so that gender and address are never visible to other users.

The "university email only" sign-up rule exists but is **turned off**, so any email can sign up. Tell Member 4 if the team decides to turn it on.

## Furniture listings & photos (Member 2)

**Tables:** `listings`, `listing_photos`, `listing_addresses`, `bundles` · **Storage:** `listing-photos` · **Function:** `my_listing_location`

```js
// Post an item. lat/lng = real location (write-only); public_lat/lng are generated (~500 m grid)
const { data: listing, error } = await supabase.from('listings')
  .insert({
    seller_id: user.id, title: 'IKEA desk', category: 'desk', condition: 'good',
    price: 1000, available_from: '2027-03-01', available_until: '2027-03-31',
    area_name: 'Near Ookayama Station', description: '...',
    lat: 35.6074, lng: 139.6853
  })
  .select(LISTING_COLS).single()

// Exact handover address (only the seller and confirmed buyers can see it)
await supabase.from('listing_addresses')
  .upsert({ listing_id: listing.id, address: 'Ookayama Dorm A, Room 101' })

// Photo: upload the file, then save its URL. sort_order 0 = cover photo
const path = `${user.id}/${listing.id}/${Date.now()}.jpg`   // must start with your user id
await supabase.storage.from('listing-photos').upload(path, file)
const { data: { publicUrl } } = supabase.storage.from('listing-photos').getPublicUrl(path)
await supabase.from('listing_photos').insert({ listing_id: listing.id, url: publicUrl, sort_order: 0 })
```

```js
// My listings
const { data: mine } = await supabase.from('listings')
  .select(LISTING_COLS).eq('seller_id', user.id)
  .order('created_at', { ascending: false })

// Detail page: item + photos + seller
const { data: item } = await supabase.from('listings').select(LISTING_COLS).eq('id', id).single()
const { data: photos } = await supabase.from('listing_photos')
  .select('id, url, sort_order').eq('listing_id', id).order('sort_order')

// Edit (load the real location first with my_listing_location)
const { data: loc } = await supabase.rpc('my_listing_location', { listing_id: id })   // [{ lat, lng }]
await supabase.from('listings').update({ title, description, price, lat, lng }).eq('id', id)

// Reorder photos by rewriting sort_order; delete a photo = row + file
await supabase.from('listing_photos').update({ sort_order: 0 }).eq('id', photoId)
await supabase.from('listing_photos').delete().eq('id', photoId)
await supabase.storage.from('listing-photos').remove([pathFromUrl])   // part of url after /listing-photos/

// Unlist / relist / delete
await supabase.from('listings').update({ status: 'removed' }).eq('id', id)
await supabase.from('listings').update({ status: 'available' }).eq('id', id)
await supabase.from('listings').delete().eq('id', id)   // photos rows, address, reservations go too
```

```js
// Bundles
const { data: bundle } = await supabase.from('bundles')
  .insert({ seller_id: user.id, title: 'Moving-out set', bundle_price: 3000 })
  .select().single()
await supabase.from('listings').update({ bundle_id: bundle.id }).eq('id', listingId)   // null = remove
```

Note: deleting a listing deletes its photo rows but not the image files — remove them from Storage first. The address can be changed but not deleted yet.

## Map & location (Member 3)

**Function:** `nearby_listings` · **Table:** `listings` (approximate coordinates only)

```js
const { data: results, error } = await supabase.rpc('nearby_listings', {
  lat: 35.6074, lng: 139.6853,   // search center
  radius_km: 3,
  max_price: 5000,               // optional
  category_filter: 'desk',       // optional
  available_by: '2027-04-01'     // optional: can be picked up by this date
})
// each row: id, title, category, price, area_name, public_lat, public_lng,
//           available_from, available_until, bundle_id, cover_photo, distance_km
// sorted by distance; only status = 'available'
```

- Put markers at `public_lat` / `public_lng` (rounded to a ~500 m grid for privacy).
- The map library and design are entirely up to the map module. Free base maps that need no API key include the GSI map (国土地理院): `https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png`.
- If the map needs a different query (for example "items inside the visible map area"), ask Member 4 and a new function can be added.

## Reservations (Member 6)

**Table:** `reservations` · **Function:** `update_reservation`

```js
// Buyer: request a pickup (seller_id and status are set automatically)
const { error } = await supabase.from('reservations')
  .insert({ listing_id, buyer_id: user.id, pickup_date: '2027-03-20', note: 'Evening is fine' })

// Lists (embed the listing title)
const { data: received } = await supabase.from('reservations')
  .select('id, status, pickup_date, note, buyer_id, seller_id, created_at, listings(title)')
  .eq('seller_id', user.id)        // or .eq('buyer_id', user.id) for "my requests"
  .order('created_at', { ascending: false })

// Every status change goes through this function
await supabase.rpc('update_reservation', { reservation_id: id, action: 'confirm' })
// 'confirm' | 'reject' | 'complete'  (seller)      'cancel'  (buyer or seller)

// Buyer after confirmation: the exact address becomes visible
const { data: addr } = await supabase.from('listing_addresses')
  .select('address, note').eq('listing_id', listingId).maybeSingle()   // null before confirmation
```

Rules enforced by the database:

| Rule | Result |
|---|---|
| Item must be `available`; pickup date ≤ `available_until` | Otherwise the insert returns an error |
| One pending request per buyer per item | Second request returns an error |
| `confirm` | Item → `reserved`; other pending requests for it → `rejected` |
| `cancel` a confirmed reservation | Item → back to `available` |
| `complete` | Item → `sold` |

Notifications for each step are created automatically.

## Messaging & notifications (Member 7)

**Tables:** `conversations`, `messages`, `notifications` · **Realtime:** enabled on `messages` and `notifications`

```js
// Start or reuse a conversation (one per listing + buyer)
const { data: existing } = await supabase.from('conversations')
  .select('id').eq('listing_id', listingId).eq('buyer_id', user.id).maybeSingle()
const conv = existing ?? (await supabase.from('conversations')
  .insert({ listing_id: listingId, buyer_id: user.id, seller_id: sellerId })
  .select('id').single()).data

// Conversation list, newest first
const { data: convs } = await supabase.from('conversations')
  .select('id, buyer_id, seller_id, last_message_at, listings(title)')
  .order('last_message_at', { ascending: false })

// Messages
const { data: msgs } = await supabase.from('messages')
  .select('id, sender_id, body, read_at, created_at')
  .eq('conversation_id', conv.id).order('created_at')
await supabase.from('messages').insert({ conversation_id: conv.id, sender_id: user.id, body: 'Hi!' })

// Real-time: new messages in this conversation
const channel = supabase.channel('chat-' + conv.id)
  .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conv.id}` },
      (payload) => showMessage(payload.new))
  .subscribe()
// when leaving the page: supabase.removeChannel(channel)

// Mark the other person's messages as read
await supabase.from('messages').update({ read_at: new Date().toISOString() })
  .eq('conversation_id', conv.id).neq('sender_id', user.id).is('read_at', null)
```

```js
// Notifications (created automatically — never insert them)
const { data: list } = await supabase.from('notifications')
  .select('id, type, payload, read_at, created_at')
  .order('created_at', { ascending: false }).limit(50)

// Unread badge
const { count } = await supabase.from('notifications')
  .select('id', { count: 'exact', head: true }).is('read_at', null)

// Mark all as read
await supabase.from('notifications').update({ read_at: new Date().toISOString() })
  .eq('user_id', user.id).is('read_at', null)

// Real-time
supabase.channel('notif-' + user.id)
  .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
      (payload) => notify(payload.new.type, payload.new.payload))
  .subscribe()
```

`payload` contains the related `reservation_id` / `listing_id` or `conversation_id` / `message_id`, so a notification can link to the right page.

## UI / pages (Member 1)

No special calls. Use the field names and values in [Database overview](#database-overview) and [Conventions](#conventions) when designing pages, and the shared client from [Setup](#setup). Reporting an item:

```js
await supabase.from('reports')
  .insert({ reporter_id: user.id, target_type: 'listing', target_id: listingId, reason })
// target_type: 'listing' | 'user' | 'message'
```

---

## Database functions reference

Call with `supabase.rpc(name, params)`.

| Function | Parameters | Returns | Notes |
|---|---|---|---|
| `nearby_listings` | `lat`, `lng`, `radius_km = 3`, `max_price?`, `category_filter?`, `available_by?` | Available items near a point, sorted by distance | For the map |
| `update_reservation` | `reservation_id`, `action` | The updated reservation | `confirm` / `reject` / `complete` (seller), `cancel` (both) |
| `my_listing_location` | `listing_id` | `[{ lat, lng }]` | Seller only; empty for others' items |

---

Questions, missing fields, or errors you can't explain → message Member 4 with the error text (or a screenshot of the test console's activity log).
