# Tokyo Re:Home — 后端使用指南

[English](README.md) | **中文**

说明如何连接 Tokyo Re:Home 的后端、数据库结构是怎样的，以及各个模块如何调用。

后端运行在 **[Supabase](https://supabase.com)** 上（PostgreSQL 数据库 + 登录认证 + 文件存储 + 实时推送）。没有单独的 API 服务器：前端用 [`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript) 直接调用数据库，谁能读写什么由数据库里的访问规则（Row Level Security，行级安全）决定。

> 这是**第一版数据库**。如果你的模块需要新字段、修改或新函数，请找后端负责人（成员 4）。请**不要直接在 Supabase 后台改表**，以免影响其他人的代码。

## 目录

- [第一部分：通用](#第一部分通用)
  - [测试网页](#测试网页)
  - [环境配置](#环境配置)
  - [数据库概览](#数据库概览)
  - [取值约定](#取值约定)
  - [通用规则与常见问题](#通用规则与常见问题)
- [第二部分：各模块调用方法](#第二部分各模块调用方法)
  - [认证与个人资料（成员 5）](#认证与个人资料成员-5)
  - [家具发布与照片（成员 2）](#家具发布与照片成员-2)
  - [地图与位置（成员 3）](#地图与位置成员-3)
  - [预约（成员 6）](#预约成员-6)
  - [消息与通知（成员 7）](#消息与通知成员-7)
  - [UI / 页面（成员 1）](#ui--页面成员-1)
- [数据库函数速查](#数据库函数速查)

---

# 第一部分：通用

## 测试网页

`rehome_test_console.html` 是一个单页测试工具，在正式前端完成之前就能试用后端的所有功能：注册登录、发布和编辑家具、地图搜索、预约、聊天、通知，以及权限自检。

- 下载后用 Chrome 直接打开，不需要安装任何东西。
- 点顶部的 **📖 使用说明** 查看操作方法（中文 / English），界面支持中文、English、日本語。
- 每个功能卡片底部有 **🛠 开发说明**：列出它用到的表、字段、权限规则和示例代码。
- **数据库结构** 标签页里有所有表和函数。

它只是测试工具和调用参考，不是正式前端。各模块的界面、设计和使用的库由各自决定。

## 环境配置

```bash
npm install @supabase/supabase-js
```

新建 `.env` 文件，并确认它已写进 `.gitignore`（**绝对不要提交**）：

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=xxxx
```

Project URL 和 key 找成员 4 要。然后创建一个全项目共用的客户端：

```js
// src/lib/supabase.js
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,      // Project URL
  import.meta.env.VITE_SUPABASE_ANON_KEY  // anon / publishable key
)
```

- 前端只能用 **anon / publishable key**。
- **secret / service_role key** 和**数据库密码**绝对不能出现在前端代码、Git 或 AI 工具里。
- **测试账号：** 每个成员一个（`member0x@test.com`），密码找成员 4 要。邮箱验证已关闭，新注册的账号会直接处于登录状态。

## 数据库概览

整个结构以 `listings`（家具）为中心。

```
profiles ──< listings >── bundles
                │
                ├──< listing_photos
                ├─── listing_addresses   (1 : 1)
                ├──< reservations ·····> notifications
                └──< conversations ──< messages ·····> notifications

──<  一对多        ·····>  自动生成（触发器）
```

| 表 | 存什么 | 谁能读 / 写 |
|---|---|---|
| `profiles` | 用户公开资料和认证标记，注册时自动创建 | 所有人可读；只能改自己的（`is_verified` 除外） |
| `profile_private` | 性别和地址，注册时自动创建 | 只有本人 |
| `listings` | 家具 | 所有人可读（已下架的只有卖家能看）；卖家可写 |
| `listing_photos` | 照片地址（文件本身在 Storage） | 所有人可读；卖家可写 |
| `listing_addresses` | 精确交接地址 | 卖家，以及预约已确认的买家 |
| `bundles` | 打包出售 | 所有人可读；卖家可写 |
| `reservations` | 取货预约 | 只有买卖双方；状态只能通过函数修改 |
| `conversations` | 买卖双方的对话，每个（家具, 买家）一个 | 只有对话双方 |
| `messages` | 聊天消息（实时推送） | 只有对话双方 |
| `notifications` | 自动生成的通知（实时推送） | 只有接收人；前端只读 |
| `reports` | 举报 | 只能提交；前端读不到任何举报 |

存储桶：**`listing-photos`**（公开可读）。上传的文件必须放在上传者自己的文件夹下：`<user_id>/...`。

每张表的完整字段，见测试网页的 **数据库结构** 标签页。

## 取值约定

| 项目 | 取值 |
|---|---|
| `listings.category` | `bed`、`desk`、`chair`、`table`、`storage`、`appliance`、`bedding`、`kitchen`、`other`（待全组确认） |
| `listings.condition` | `new`、`good`、`fair` |
| `listings.status` / `bundles.status` | `available`（在售）、`reserved`（已预约）、`sold`（已售出）、`removed`（已下架） |
| `reservations.status` | `pending`（申请中）、`confirmed`（已确认）、`completed`（已完成）、`rejected`（已拒绝）、`cancelled`（已取消） |
| `notifications.type` | `reservation_requested`、`reservation_confirmed`、`reservation_rejected`、`reservation_cancelled`、`reservation_completed`、`new_message` |
| 价格 | 日元整数，`0` = 免费赠送 |
| ID | UUID 字符串，每张表的主键都叫 `id` |
| 日期 | `date` 为 `YYYY-MM-DD`；时间为带时区的 ISO 字符串 |

## 通用规则与常见问题

1. **不要对 `listings` 用 `select('*')`。** 为保护隐私，真实坐标（`lat`、`lng`）只能写不能读，用 `*` 会报权限错误。请写明需要的字段：

   ```js
   export const LISTING_COLS =
     'id, seller_id, bundle_id, title, description, category, condition, price, status, ' +
     'available_from, available_until, area_name, public_lat, public_lng, created_at'
   ```

2. **访问规则由数据库执行。** 前端不需要自己判断"这是不是我的家具"，但要处理返回结果：被拦下的写操作会返回 `error`，被拦下的读操作会返回空数据（不报错）。

3. **每个调用都返回 `{ data, error }`。** 记得检查 `error`：

   ```js
   const { data, error } = await supabase.from('profiles').select('id, display_name')
   if (error) console.error(error.message)
   ```

4. **以下字段会自动填写，不要自己传：** 注册时的 `profiles` 记录、`reservations.seller_id` 和 `status`、`listings.public_lat/lng` 和 `updated_at`、`conversations.last_message_at`，以及所有 `notifications`。

5. **关联查询：** 可以一次查出关联数据，例如 `.select('id, status, listings(title)')`。

---

# 第二部分：各模块调用方法

## 认证与个人资料（成员 5）

**表：** `profiles` · **认证：** Supabase Auth

```js
// 注册：会自动创建 profiles 和 profile_private 记录
const { data, error } = await supabase.auth.signUp({
  email,
  password,                       // 至少 6 位
  options: { data: {
    display_name: name,           // → profiles.display_name
    gender,                       // 可选：'prefer_not_to_say' | 'male' | 'female'
    address                       // 可选 → profile_private.address
  } }
})

// 登录 / 退出
await supabase.auth.signInWithPassword({ email, password })
await supabase.auth.signOut()

// 当前用户（未登录时为 null）。user.id = profiles.id；邮箱是 user.email
const { data: { user } } = await supabase.auth.getUser()

// 监听登录 / 退出（例如更新导航栏、保护需要登录的页面）
supabase.auth.onAuthStateChange((event, session) => {
  const user = session?.user ?? null
})
```

```js
// 我的资料（公开部分 + 私密部分）
const { data: profile } = await supabase.from('profiles')
  .select('id, display_name, avatar_url, university, languages, is_verified')
  .eq('id', user.id).single()
const { data: priv } = await supabase.from('profile_private')
  .select('gender, address')
  .eq('id', user.id).single()

// 修改我的资料（改别人的不会生效）
await supabase.from('profiles')
  .update({ display_name: 'Alex', university: 'Science Tokyo', languages: ['en', 'ja'] })
  .eq('id', user.id)

// 修改性别 / 地址（只有本人能看、能改）
await supabase.from('profile_private')
  .update({ gender: 'female', address: 'Ookayama 1-2-3' })
  .eq('id', user.id)

// 头像：上传到自己的文件夹，再保存地址
const path = `${user.id}/avatar-${Date.now()}.jpg`
await supabase.storage.from('listing-photos').upload(path, file)
const { data: { publicUrl } } = supabase.storage.from('listing-photos').getPublicUrl(path)
await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', user.id)

// 别人的公开资料（例如卖家）
const { data: seller } = await supabase.from('profiles')
  .select('display_name, avatar_url, university, languages, is_verified')
  .eq('id', sellerId).single()
```

| 表 | 字段 |
|---|---|
| `profiles`（公开） | `id`、`display_name`、`avatar_url`、`university`、`languages`（文本数组）、`is_verified`、`created_at` |
| `profile_private`（仅本人） | `id`、`gender`（默认 `prefer_not_to_say` / `male` / `female`）、`address`、`updated_at` |

- `is_verified`（默认 `false`）用来显示"已认证学生"徽章。用户**不能**自己修改，只能由后端设置。具体怎么认证还待确认。
- `profile_private` 单独成表，是为了让性别和地址不会被其他用户看到。

"只允许大学邮箱注册"的规则已经写好但**目前是关闭的**，任何邮箱都能注册。如果组里决定开启，请告诉成员 4。

## 家具发布与照片（成员 2）

**表：** `listings`、`listing_photos`、`listing_addresses`、`bundles` · **存储：** `listing-photos` · **函数：** `my_listing_location`

```js
// 发布家具。lat/lng 是真实位置（只写）；public_lat/lng 自动生成（约 500 米网格）
const { data: listing, error } = await supabase.from('listings')
  .insert({
    seller_id: user.id, title: 'IKEA desk', category: 'desk', condition: 'good',
    price: 1000, available_from: '2027-03-01', available_until: '2027-03-31',
    area_name: 'Near Ookayama Station', description: '...',
    lat: 35.6074, lng: 139.6853
  })
  .select(LISTING_COLS).single()

// 精确交接地址（只有卖家和预约已确认的买家能看到）
await supabase.from('listing_addresses')
  .upsert({ listing_id: listing.id, address: 'Ookayama Dorm A, Room 101' })

// 照片：先上传文件，再保存地址。sort_order 0 = 封面
const path = `${user.id}/${listing.id}/${Date.now()}.jpg`   // 必须以自己的用户 id 开头
await supabase.storage.from('listing-photos').upload(path, file)
const { data: { publicUrl } } = supabase.storage.from('listing-photos').getPublicUrl(path)
await supabase.from('listing_photos').insert({ listing_id: listing.id, url: publicUrl, sort_order: 0 })
```

```js
// 我发布的家具
const { data: mine } = await supabase.from('listings')
  .select(LISTING_COLS).eq('seller_id', user.id)
  .order('created_at', { ascending: false })

// 详情页：家具 + 照片
const { data: item } = await supabase.from('listings').select(LISTING_COLS).eq('id', id).single()
const { data: photos } = await supabase.from('listing_photos')
  .select('id, url, sort_order').eq('listing_id', id).order('sort_order')

// 编辑（先用 my_listing_location 读出真实位置）
const { data: loc } = await supabase.rpc('my_listing_location', { listing_id: id })   // [{ lat, lng }]
await supabase.from('listings').update({ title, description, price, lat, lng }).eq('id', id)

// 调整照片顺序：改写 sort_order；删除照片 = 删记录 + 删文件
await supabase.from('listing_photos').update({ sort_order: 0 }).eq('id', photoId)
await supabase.from('listing_photos').delete().eq('id', photoId)
await supabase.storage.from('listing-photos').remove([pathFromUrl])   // 地址里 /listing-photos/ 后面的部分

// 下架 / 重新上架 / 删除
await supabase.from('listings').update({ status: 'removed' }).eq('id', id)
await supabase.from('listings').update({ status: 'available' }).eq('id', id)
await supabase.from('listings').delete().eq('id', id)   // 照片记录、地址、预约会一起删除
```

```js
// 打包出售
const { data: bundle } = await supabase.from('bundles')
  .insert({ seller_id: user.id, title: 'Moving-out set', bundle_price: 3000 })
  .select().single()
await supabase.from('listings').update({ bundle_id: bundle.id }).eq('id', listingId)   // 设为 null = 移出打包
```

注意：删除家具时会删掉照片记录，但不会删除图片文件，请先从 Storage 删掉文件。交接地址目前可以修改，但不能删除。

## 地图与位置（成员 3）

**函数：** `nearby_listings` · **表：** `listings`（只有大致坐标）

```js
const { data: results, error } = await supabase.rpc('nearby_listings', {
  lat: 35.6074, lng: 139.6853,   // 搜索中心
  radius_km: 3,
  max_price: 5000,               // 可选
  category_filter: 'desk',       // 可选
  available_by: '2027-04-01'     // 可选：希望在这天之前能取到
})
// 每一行：id, title, category, price, area_name, public_lat, public_lng,
//         available_from, available_until, bundle_id, cover_photo, distance_km
// 按距离排序；只返回 status = 'available' 的家具
```

- 地图标记放在 `public_lat` / `public_lng`（为保护隐私，已取整到约 500 米网格）。
- 用哪个地图库、怎么设计完全由地图模块决定。不需要 API key 的免费底图，例如国土地理院地图：`https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png`。
- 如果地图需要别的查询方式（比如"当前可视范围内的家具"），找成员 4 加一个新函数。

## 预约（成员 6）

**表：** `reservations` · **函数：** `update_reservation`

```js
// 买家：申请取货（seller_id 和 status 会自动填写）
const { error } = await supabase.from('reservations')
  .insert({ listing_id, buyer_id: user.id, pickup_date: '2027-03-20', note: 'Evening is fine' })

// 预约列表（一起查出家具标题）
const { data: received } = await supabase.from('reservations')
  .select('id, status, pickup_date, note, buyer_id, seller_id, created_at, listings(title)')
  .eq('seller_id', user.id)        // 查"我发出的申请"时改成 .eq('buyer_id', user.id)
  .order('created_at', { ascending: false })

// 所有状态变更都通过这个函数
await supabase.rpc('update_reservation', { reservation_id: id, action: 'confirm' })
// 'confirm' | 'reject' | 'complete'（卖家）      'cancel'（买家或卖家）

// 买家：预约确认后可以看到精确地址
const { data: addr } = await supabase.from('listing_addresses')
  .select('address, note').eq('listing_id', listingId).maybeSingle()   // 确认之前为 null
```

数据库会自动执行以下规则：

| 规则 | 结果 |
|---|---|
| 家具必须是 `available`；取货日期 ≤ `available_until` | 否则插入时返回错误 |
| 同一买家对同一家具只能有一个申请中的预约 | 重复申请返回错误 |
| `confirm`（确认） | 家具变为 `reserved`；同一家具的其他申请自动变为 `rejected` |
| `cancel` 已确认的预约 | 家具恢复为 `available` |
| `complete`（完成） | 家具变为 `sold` |

每一步都会自动生成通知。

## 消息与通知（成员 7）

**表：** `conversations`、`messages`、`notifications` · **实时推送：** `messages` 和 `notifications` 已开启

```js
// 发起或复用对话（每个家具 + 买家只有一个对话）
const { data: existing } = await supabase.from('conversations')
  .select('id').eq('listing_id', listingId).eq('buyer_id', user.id).maybeSingle()
const conv = existing ?? (await supabase.from('conversations')
  .insert({ listing_id: listingId, buyer_id: user.id, seller_id: sellerId })
  .select('id').single()).data

// 对话列表，最新的在前
const { data: convs } = await supabase.from('conversations')
  .select('id, buyer_id, seller_id, last_message_at, listings(title)')
  .order('last_message_at', { ascending: false })

// 消息
const { data: msgs } = await supabase.from('messages')
  .select('id, sender_id, body, read_at, created_at')
  .eq('conversation_id', conv.id).order('created_at')
await supabase.from('messages').insert({ conversation_id: conv.id, sender_id: user.id, body: 'Hi!' })

// 实时：这个对话里的新消息
const channel = supabase.channel('chat-' + conv.id)
  .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conv.id}` },
      (payload) => showMessage(payload.new))
  .subscribe()
// 离开页面时：supabase.removeChannel(channel)

// 把对方发来的消息标为已读
await supabase.from('messages').update({ read_at: new Date().toISOString() })
  .eq('conversation_id', conv.id).neq('sender_id', user.id).is('read_at', null)
```

```js
// 通知（自动生成，前端不要插入）
const { data: list } = await supabase.from('notifications')
  .select('id, type, payload, read_at, created_at')
  .order('created_at', { ascending: false }).limit(50)

// 未读数量（用于角标）
const { count } = await supabase.from('notifications')
  .select('id', { count: 'exact', head: true }).is('read_at', null)

// 全部标为已读
await supabase.from('notifications').update({ read_at: new Date().toISOString() })
  .eq('user_id', user.id).is('read_at', null)

// 实时推送
supabase.channel('notif-' + user.id)
  .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
      (payload) => notify(payload.new.type, payload.new.payload))
  .subscribe()
```

`payload` 里有相关的 `reservation_id` / `listing_id` 或 `conversation_id` / `message_id`，点击通知时可以跳转到对应页面。

## UI / 页面（成员 1）

没有专门的调用。设计页面时参考 [数据库概览](#数据库概览) 和 [取值约定](#取值约定) 里的字段名和取值，并使用 [环境配置](#环境配置) 里的共用客户端。举报家具：

```js
await supabase.from('reports')
  .insert({ reporter_id: user.id, target_type: 'listing', target_id: listingId, reason })
// target_type: 'listing' | 'user' | 'message'
```

---

## 数据库函数速查

用 `supabase.rpc(函数名, 参数)` 调用。

| 函数 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `nearby_listings` | `lat`、`lng`、`radius_km = 3`、`max_price?`、`category_filter?`、`available_by?` | 某点附近在售的家具，按距离排序 | 给地图用 |
| `update_reservation` | `reservation_id`、`action` | 更新后的预约 | `confirm` / `reject` / `complete`（卖家），`cancel`（双方） |
| `my_listing_location` | `listing_id` | `[{ lat, lng }]` | 只有卖家本人能读；别人的家具返回空 |

---

有问题、缺字段，或者遇到看不懂的报错，请把报错信息（或测试网页操作日志的截图）发给成员 4。
