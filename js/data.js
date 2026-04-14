/* ============================================================
   NEXPEER — Database Layer (Supabase ESM)
   All reads/writes go through the DB object.
   ============================================================ */
import { supabase } from './supabase.js';

// Local alias so all existing sb.* calls continue to work
const sb = supabase;

export const DB = {

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     PRODUCTS
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  products: {

    /* Build the base query — safe minimal join, only columns guaranteed to exist */
    _base() {
      return sb.from('products').select(`
        *,
        seller:users!seller_id ( id, name, email ),
        category:categories ( id, name, icon ),
        images:product_images ( id, image_url )
      `);
    },

    /* Images + categories join — skips the users join that often fails due to RLS/missing rows */
    _baseImages() {
      return sb.from('products').select(`
        *,
        category:categories ( id, name, icon ),
        images:product_images ( id, image_url )
      `);
    },

    /* Base query with no joins at all — last resort */
    _baseNoJoin() {
      return sb.from('products').select('*');
    },

    /* Get all approved products with optional filters */
    async getApproved({ category, location, priceRange, sort, search } = {}) {
      // Build query — try with joins (to get category name + images); fall back to no-join
      const buildQuery = (base) => {
        let q = base.eq('status', 'approved');
        if (location) q = q.eq('location', location);
        if (search)   q = q.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
        switch (sort) {
          case 'price-asc':  q = q.order('price', { ascending: true });  break;
          case 'price-desc': q = q.order('price', { ascending: false }); break;
          default:           q = q.order('created_at', { ascending: false });
        }
        return q;
      };

      let { data, error } = await buildQuery(this._base());
      if (error) {
        console.warn('[DB.products.getApproved] _base() failed, retrying with images-only join:', error.message);
        ({ data, error } = await buildQuery(this._baseImages()));
      }
      if (error) {
        console.warn('[DB.products.getApproved] _baseImages() failed, retrying without join:', error.message);
        ({ data, error } = await buildQuery(this._baseNoJoin()));
      }
      if (error) { console.error('[DB.products.getApproved]', error); return []; }

      let products = (data || []).map(p => this._normalize(p));

      // Category filter — compare against normalized name
      if (category) products = products.filter(p => p.category === category);

      // Price range filter
      if (priceRange) {
        const ranges = {
          'under500':   p => p.price < 500,
          '500-2000':   p => p.price >= 500 && p.price <= 2000,
          '2000-5000':  p => p.price > 2000 && p.price <= 5000,
          'over5000':   p => p.price > 5000,
        };
        if (ranges[priceRange]) products = products.filter(ranges[priceRange]);
      }

      return products;
    },

    /* Get single product by UUID */
    async get(id) {
      let { data, error } = await this._base().eq('id', id).maybeSingle();
      if (error) {
        console.warn('[DB.products.get] _base() error, retrying with images-only join:', error.message);
        ({ data, error } = await this._baseImages().eq('id', id).maybeSingle());
      }
      if (error) {
        console.warn('[DB.products.get] _baseImages() error, retrying without join:', error.message);
        ({ data, error } = await this._baseNoJoin().eq('id', id).maybeSingle());
      }
      if (error) { console.error('[DB.products.get]', error); return null; }
      return data ? this._normalize(data) : null;
    },

    /* Get products by seller */
    async getBySeller(sellerId) {
      let { data, error } = await this._base().eq('seller_id', sellerId).order('created_at', { ascending: false });
      if (error) {
        console.warn('[DB.products.getBySeller] _base() error, retrying with images-only join:', error.message);
        ({ data, error } = await this._baseImages().eq('seller_id', sellerId).order('created_at', { ascending: false }));
      }
      if (error) {
        console.warn('[DB.products.getBySeller] _baseImages() error, retrying without join:', error.message);
        ({ data, error } = await this._baseNoJoin().eq('seller_id', sellerId).order('created_at', { ascending: false }));
      }
      if (error) { console.error('[DB.products.getBySeller]', error); return []; }
      return (data || []).map(p => this._normalize(p));
    },

    /* Get pending products (admin only) */
    async getPending() {
      let { data, error } = await this._base().eq('status', 'pending').order('created_at', { ascending: true });
      if (error) {
        console.warn('[DB.products.getPending] _base() failed, retrying with images-only join:', error.message);
        ({ data, error } = await this._baseImages().eq('status', 'pending').order('created_at', { ascending: true }));
      }
      if (error) {
        console.warn('[DB.products.getPending] _baseImages() failed, retrying without join:', error.message);
        ({ data, error } = await this._baseNoJoin().eq('status', 'pending').order('created_at', { ascending: true }));
      }
      if (error) { console.error('[DB.products.getPending]', error); return []; }
      return (data || []).map(p => this._normalize(p));
    },

    /* Get all products (admin only) */
    async getAll() {
      let { data, error } = await this._base().order('created_at', { ascending: false });
      if (error) {
        console.warn('[DB.products.getAll] _base() failed, retrying with images-only join:', error.message);
        ({ data, error } = await this._baseImages().order('created_at', { ascending: false }));
      }
      if (error) {
        console.warn('[DB.products.getAll] _baseImages() failed, retrying without join:', error.message);
        ({ data, error } = await this._baseNoJoin().order('created_at', { ascending: false }));
      }
      if (error) { console.error('[DB.products.getAll]', error); return []; }
      return (data || []).map(p => this._normalize(p));
    },

    /* Insert new product */
    async add({ title, description, price, condition, categoryId, location, sellerId, badge = '' }) {
      // Use sellerId from the caller directly — the caller (initAddProduct) already
      // validates auth via Auth.getUser(). Calling sb.auth.getSession() here can
      // trigger a background token refresh that hangs if the network is slow.
      if (!sellerId) {
        console.error('[DB.products.add] No sellerId provided');
        return null;
      }

      const payload = {
        title,
        description,
        price:       Number(price),
        condition,
        category_id: categoryId || null,
        location,
        seller_id:   sellerId,
        status:      'pending',
        badge
      };

      console.log('[DB.products.add] Inserting with seller_id:', sellerId);
      console.log('[DB.products.add] Payload:', payload);

      const { data, error } = await sb.from('products').insert(payload).select().single();
      if (error) {
        console.error('[DB.products.add] INSERT ERROR:', error);
        return null;
      }
      console.log('[DB.products.add] Success:', data);
      return data;
    },

    /* Update product */
    async update(id, changes) {
      const { data, error } = await sb.from('products').update(changes).eq('id', id).select().single();
      if (error) { console.error('[DB.products.update]', error); return null; }
      return data;
    },

    /* Delete product */
    async delete(id) {
      const { error } = await sb.from('products').delete().eq('id', id);
      if (error) { console.error('[DB.products.delete]', error); return false; }
      return true;
    },

    /* Normalize DB row â†’ app-friendly object */
    _normalize(p) {
      const primaryImg = p.images?.[0];
      return {
        ...p,
        image:    primaryImg?.image_url || '',
        images:   (p.images || []).map(i => ({ url: i.image_url })),
        category: p.category?.name || '',
        seller:   p.seller || null,
      };
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     PRODUCT IMAGES
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  images: {

    /* Upload image file to Supabase Storage, return public URL */
    async upload(file, sellerId) {
      const ext  = file.name.split('.').pop();
      const path = `${sellerId}/${Date.now()}.${ext}`;
      const { error } = await sb.storage.from('product-images').upload(path, file, { upsert: false });
      if (error) { console.error('[DB.images.upload]', error); return null; }
      const { data } = sb.storage.from('product-images').getPublicUrl(path);
      return data.publicUrl;
    },

    /* Associate uploaded image URL with a product */
    async add(productId, imageUrl) {
      const { data, error } = await sb.from('product_images').insert({
        product_id: productId, image_url: imageUrl
      }).select().single();
      if (error) { console.error('[DB.images.add]', error); return null; }
      return data;
    },

    /* Delete all images for a product */
    async deleteByProduct(productId) {
      const { error } = await sb.from('product_images').delete().eq('product_id', productId);
      if (error) console.error('[DB.images.deleteByProduct]', error);
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     USERS
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  users: {

    async get(id) {
      const { data, error } = await sb.from('users').select('*').eq('id', id).maybeSingle();
      if (error) { console.error('[DB.users.get]', error); return null; }
      return data;
    },

    async getAll() {
      const { data, error } = await sb.from('users').select('*').order('created_at', { ascending: false });
      if (error) { console.error('[DB.users.getAll]', error); return []; }
      return data || [];
    },

    async update(id, changes) {
      const { data, error } = await sb.from('users').update(changes).eq('id', id).select().single();
      if (error) { console.error('[DB.users.update]', error); return null; }
      return data;
    },

    /* Upload avatar and update profile */
    async uploadAvatar(file, userId) {
      const ext  = file.name.split('.').pop();
      const path = `avatars/${userId}.${ext}`;
      const { error } = await sb.storage.from('product-images').upload(path, file, { upsert: true });
      if (error) { console.error('[DB.users.uploadAvatar]', error); return null; }
      const { data } = sb.storage.from('product-images').getPublicUrl(path);
      await this.update(userId, { avatar_url: data.publicUrl });
      return data.publicUrl;
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     MESSAGES
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  messages: {

    /* Fetch all conversations for a user (latest per partner) */
    async getConversations(userId) {
      let { data, error } = await sb.from('messages').select(`
        *,
        sender:users!sender_id ( id, name, avatar_url ),
        receiver:users!receiver_id ( id, name, avatar_url ),
        product:products ( id, title )
      `)
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: false });

      // Fall back to no-join if users table causes an error
      if (error) {
        console.warn('[DB.messages.getConversations] join failed, retrying without join:', error.message);
        ({ data, error } = await sb.from('messages').select('*')
          .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
          .order('created_at', { ascending: false }));
      }
      if (error) { console.error('[DB.messages.getConversations]', error); return []; }
      const msgs = data || [];

      // Collapse into unique conversations (one per partner)
      const seen = new Map();
      for (const m of msgs) {
        const partnerId = m.sender_id === userId ? m.receiver_id : m.sender_id;
        if (!seen.has(partnerId)) {
          const partner = m.sender_id === userId ? m.receiver : m.sender;
          const unread  = false; // no 'read' column in DB
          seen.set(partnerId, { partnerId, partner, lastMsg: m, unread });
        }
      }

      // In no-join fallback partner info will be undefined — batch-fetch from public.users
      const needsUser = Array.from(seen.values()).filter(c => !c.partner).map(c => c.partnerId);
      if (needsUser.length) {
        const { data: users } = await sb.from('users').select('id, name, avatar_url').in('id', needsUser);
        const userMap = Object.fromEntries((users || []).map(u => [u.id, u]));
        for (const [id, conv] of seen.entries()) {
          if (!conv.partner) conv.partner = userMap[id] || { id, name: 'User', avatar_url: '' };
        }
      }

      return Array.from(seen.values());
    },

    /* Fetch full thread between two users */
    async getThread(userA, userB) {
      let { data, error } = await sb.from('messages').select(`
        *,
        sender:users!sender_id ( id, name, avatar_url )
      `)
      .or(`and(sender_id.eq.${userA},receiver_id.eq.${userB}),and(sender_id.eq.${userB},receiver_id.eq.${userA})`)
      .order('created_at', { ascending: true });

      // Fall back to no-join if users table causes an error
      if (error) {
        console.warn('[DB.messages.getThread] join failed, retrying without join:', error.message);
        ({ data, error } = await sb.from('messages').select('*')
          .or(`and(sender_id.eq.${userA},receiver_id.eq.${userB}),and(sender_id.eq.${userB},receiver_id.eq.${userA})`)
          .order('created_at', { ascending: true }));
      }
      if (error) { console.error('[DB.messages.getThread]', error); return []; }
      const msgs = data || [];

      // Normalise .message → .content on every row for consistent UI access
      for (const m of msgs) { if (m.message !== undefined) m.content = m.message; }

      // In no-join fallback, sender will be undefined — batch-fetch from public.users
      const missingIds = [...new Set(msgs.filter(m => !m.sender).map(m => m.sender_id))];
      if (missingIds.length) {
        const { data: users } = await sb.from('users').select('id, name, avatar_url').in('id', missingIds);
        const userMap = Object.fromEntries((users || []).map(u => [u.id, u]));
        for (const m of msgs) {
          if (!m.sender) m.sender = userMap[m.sender_id] || { id: m.sender_id, name: 'User', avatar_url: '' };
        }
      }

      return msgs;
    },

    /* Send a message — native fetch to avoid SDK hang + upsert sender for FK safety */
    async send({ senderId, receiverId, productId, content, senderName, senderEmail, receiverName }) {
      // DB column is 'message', we accept 'content' as the caller-facing name
      const message = (content || '').trim();
      if (!message) return null;

      // Upsert sender into public.users so the FK constraint passes
      try {
        await sb.from('users').upsert(
          { id: senderId, name: senderName || 'User', email: senderEmail || `${senderId}@nexpeer.local` },
          { onConflict: 'id', ignoreDuplicates: false }
        );
      } catch (_) {}

      // Upsert receiver if we have their name (no-op if already exists)
      if (receiverName) {
        try {
          await sb.from('users').upsert(
            { id: receiverId, name: receiverName },
            { onConflict: 'id', ignoreDuplicates: true }
          );
        } catch (_) {}
      }

      // Get auth token from localStorage (avoids SDK hang)
      let accessToken = null;
      try {
        const stored = localStorage.getItem('sb-mvxaocebjvrlszcevqir-auth-token');
        if (stored) accessToken = JSON.parse(stored)?.access_token;
      } catch (_) {}
      if (!accessToken) {
        try {
          const { data: { session } } = await sb.auth.getSession();
          accessToken = session?.access_token;
        } catch (_) {}
      }
      if (!accessToken) { console.error('[DB.messages.send] No auth token'); return null; }

      const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im12eGFvY2VianZybHN6Y2V2cWlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU4MTYxNDksImV4cCI6MjA5MTM5MjE0OX0.XnI_C6CqYms2kbxo-63qLAyWutwf97wCgaxEQnvwiS4';
      const BASE     = 'https://mvxaocebjvrlszcevqir.supabase.co';

      const doInsert = async (pid) => fetch(`${BASE}/rest/v1/messages`, {
        method: 'POST',
        headers: {
          'apikey':        ANON_KEY,
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type':  'application/json',
          'Prefer':        'return=representation',
        },
        body: JSON.stringify({
          sender_id:   senderId,
          receiver_id: receiverId,
          product_id:  pid,
          message,
        }),
      });

      // Try with product_id first; if FK fails fall back to null
      let res = await doInsert(productId || null);
      if (!res.ok && productId) {
        console.warn('[DB.messages.send] retrying without product_id');
        res = await doInsert(null);
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('[DB.messages.send] failed:', res.status, err);
        return null;
      }
      const rows = await res.json().catch(() => []);
      const row  = rows?.[0] || null;
      // Normalise: expose as .content so UI code is consistent
      if (row) {
        row.content = row.message;
        row.sender  = { id: senderId, name: senderName || 'Me', avatar_url: '' };
      }
      return row;
    },

    /* markRead — no 'read' column in DB, kept as no-op to avoid breaking callers */
    async markRead(_senderId, _receiverId) {},

    /* countUnread — no 'read' column in DB */
    async countUnread(_userId) { return 0; }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     FAVORITES
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  favorites: {

    async getByUser(userId) {
      const { data, error } = await sb.from('favorites').select(`
        *, product:products(*, images:product_images(image_url), category:categories(name))
      `).eq('user_id', userId);
      if (error) { console.error('[DB.favorites.getByUser]', error); return []; }
      return data || [];
    },

    async toggle(userId, productId) {
      // Check if already favorited
      const { data: existing } = await sb.from('favorites')
        .select('id').eq('user_id', userId).eq('product_id', productId).maybeSingle();

      if (existing) {
        await sb.from('favorites').delete().eq('id', existing.id);
        return false; // removed
      } else {
        await sb.from('favorites').insert({ user_id: userId, product_id: productId });
        return true; // added
      }
    },

    async check(userId, productId) {
      const { data } = await sb.from('favorites')
        .select('id').eq('user_id', userId).eq('product_id', productId).maybeSingle();
      return !!data;
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     REVIEWS
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  reviews: {

    async getBySeller(sellerId) {
      const { data, error } = await sb.from('reviews').select(`
        *, reviewer:users!reviewer_id(id,name,avatar_url)
      `).eq('seller_id', sellerId).order('created_at', { ascending: false });
      if (error) { console.error('[DB.reviews.getBySeller]', error); return []; }
      return data || [];
    },

    async add({ reviewerId, sellerId, productId, rating, comment }) {
      const { data, error } = await sb.from('reviews').insert({
        reviewer_id: reviewerId, seller_id: sellerId,
        product_id: productId || null, rating, comment: comment || ''
      }).select().single();
      if (error) { console.error('[DB.reviews.add]', error); return null; }
      // Update seller's average rating
      const { data: reviews } = await sb.from('reviews').select('rating').eq('seller_id', sellerId);
      if (reviews?.length) {
        const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
        await sb.from('users').update({ rating: Math.round(avg * 10) / 10 }).eq('id', sellerId);
      }
      return data;
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     REPORTS
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  reports: {

    async submit({ reporterId, productId, reportedUserId, reason, description }) {
      const { data, error } = await sb.from('reports').insert({
        reporter_id: reporterId,
        product_id:  productId || null,
        reported_user_id: reportedUserId || null,
        reason, description: description || ''
      }).select().single();
      if (error) { console.error('[DB.reports.submit]', error); return null; }
      return data;
    },

    async getAll() {
      const { data, error } = await sb.from('reports').select(`
        *, reporter:users!reporter_id(id,name),
        product:products(id,title),
        reported_user:users!reported_user_id(id,name)
      `).order('created_at', { ascending: false });
      if (error) { console.error('[DB.reports.getAll]', error); return []; }
      return data || [];
    },

    async updateStatus(id, status) {
      const { error } = await sb.from('reports').update({ status }).eq('id', id);
      if (error) console.error('[DB.reports.updateStatus]', error);
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     CATEGORIES
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  categories: {
    async getAll() {
      const { data, error } = await sb.from('categories').select('*').order('name');
      if (error) { console.error('[DB.categories.getAll]', error); return []; }
      return data || [];
    }
  },

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     ADMIN STATS
  â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  admin: {
    async getStats() {
      const [users, products, pending, messages, reports] = await Promise.all([
        sb.from('users').select('id', { count: 'exact', head: true }),
        sb.from('products').select('id', { count: 'exact', head: true }),
        sb.from('products').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        sb.from('messages').select('id', { count: 'exact', head: true }),
        sb.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
      return {
        users:    users.count    || 0,
        products: products.count || 0,
        pending:  pending.count  || 0,
        messages: messages.count || 0,
        reports:  reports.count  || 0,
      };
    },

    /* Approve a product */
    async approveProduct(id) {
      const { data, error } = await sb.from('products').update({ status: 'approved' }).eq('id', id).select('id');
      if (error) { console.error('[DB.admin.approveProduct]', error); return false; }
      if (!data || data.length === 0) { console.error('[DB.admin.approveProduct] RLS blocked — 0 rows updated'); return false; }
      return true;
    },

    /* Reject a product */
    async rejectProduct(id) {
      const { data, error } = await sb.from('products').update({ status: 'rejected' }).eq('id', id).select('id');
      if (error) { console.error('[DB.admin.rejectProduct]', error); return false; }
      if (!data || data.length === 0) { console.error('[DB.admin.rejectProduct] RLS blocked — 0 rows updated'); return false; }
      return true;
    },

    /* Get daily stats for charts (last 7 days) */
    async getDailyStats() {
      const since = new Date(Date.now() - 6 * 86400000).toISOString();
      const [newProducts, newUsers] = await Promise.all([
        sb.from('products').select('created_at').gte('created_at', since),
        sb.from('users').select('created_at').gte('created_at', since),
      ]);
      return { newProducts: newProducts.data || [], newUsers: newUsers.data || [] };
    }
  },

  /* ============================================================
     OFFERS  (Buyer ↔ Seller negotiation)
  ============================================================ */
  offers: {

    /** Buyer submits an offer. seller_id is always fetched server-side to prevent spoofing. */
    async submit({ productId, buyerId, amount, note }) {
      const { data: product, error: pErr } = await sb.from('products')
        .select('seller_id').eq('id', productId).maybeSingle();
      if (pErr || !product) { console.error('[DB.offers.submit] product fetch failed', pErr); return null; }

      const { data, error } = await sb.from('offers').insert({
        product_id: productId,
        buyer_id:   buyerId,
        seller_id:  product.seller_id,
        amount:     Number(amount),
        note:       note || '',
      }).select().single();
      if (error) { console.error('[DB.offers.submit]', error); return null; }
      return data;
    },

    /** List all offers a buyer sent */
    async getByBuyer(buyerId) {
      const { data, error } = await sb.from('offers').select(`
        *, product:products(id, title, price, images:product_images(image_url))
      `).eq('buyer_id', buyerId).order('created_at', { ascending: false });
      if (error) { console.error('[DB.offers.getByBuyer]', error); return []; }
      return data || [];
    },

    /** List all offers a seller received */
    async getBySeller(sellerId) {
      const { data, error } = await sb.from('offers').select(`
        *, product:products(id, title, price, images:product_images(image_url)),
        buyer:users!buyer_id(id, name, avatar_url)
      `).eq('seller_id', sellerId).order('created_at', { ascending: false });
      if (error) {
        // Fallback: no join on buyer
        const { data: d2, error: e2 } = await sb.from('offers').select(`
          *, product:products(id, title, price, images:product_images(image_url))
        `).eq('seller_id', sellerId).order('created_at', { ascending: false });
        if (e2) { console.error('[DB.offers.getBySeller]', e2); return []; }
        return d2 || [];
      }
      return data || [];
    },

    /** Seller accepts / rejects an offer. Status must be 'accepted' or 'rejected'. */
    async updateStatus(offerId, status) {
      const { data, error } = await sb.from('offers')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', offerId).select().single();
      if (error) { console.error('[DB.offers.updateStatus]', error); return null; }
      return data;
    },

    /** Buyer cancels their own pending offer */
    async cancel(offerId, buyerId) {
      const { error } = await sb.from('offers')
        .delete().eq('id', offerId).eq('buyer_id', buyerId).eq('status', 'pending');
      if (error) { console.error('[DB.offers.cancel]', error); return false; }
      return true;
    }
  },

  /* ============================================================
     CART
  ============================================================ */
  cart: {

    async getItems(userId) {
      const { data, error } = await sb.from('cart_items').select(`
        *, product:products(id, title, price, condition, location, status, seller_id,
          images:product_images(image_url), category:categories(name))
      `).eq('user_id', userId);
      if (error) { console.error('[DB.cart.getItems]', error); return []; }
      return data || [];
    },

    async add(userId, productId, quantity) {
      quantity = quantity || 1;
      const { data, error } = await sb.from('cart_items').upsert(
        { user_id: userId, product_id: productId, quantity },
        { onConflict: 'user_id,product_id', ignoreDuplicates: false }
      ).select().single();
      if (error) { console.error('[DB.cart.add]', error); return null; }
      return data;
    },

    async remove(userId, productId) {
      const { error } = await sb.from('cart_items')
        .delete().eq('user_id', userId).eq('product_id', productId);
      if (error) { console.error('[DB.cart.remove]', error); return false; }
      return true;
    },

    async clear(userId) {
      const { error } = await sb.from('cart_items').delete().eq('user_id', userId);
      if (error) { console.error('[DB.cart.clear]', error); return false; }
      return true;
    },

    async count(userId) {
      const { count, error } = await sb.from('cart_items')
        .select('id', { count: 'exact', head: true }).eq('user_id', userId);
      if (error) return 0;
      return count || 0;
    }
  },

  /* ============================================================
     ORDERS + ESCROW
  ============================================================ */
  orders: {

    /** Create order from cart items, insert escrow record, clear cart. */
    async checkout(userId, cartItems) {
      if (!cartItems || !cartItems.length) return null;

      const totalAmount = cartItems.reduce(
        (sum, ci) => sum + (ci.product ? ci.product.price : 0) * (ci.quantity || 1), 0
      );

      const { data: order, error: oErr } = await sb.from('orders').insert({
        buyer_id:     userId,
        total_amount: totalAmount,
        status:       'pending',
      }).select().single();
      if (oErr || !order) { console.error('[DB.orders.checkout] order insert failed', oErr); return null; }

      const items = cartItems.map(ci => ({
        order_id:   order.id,
        product_id: ci.product_id,
        seller_id:  ci.product ? ci.product.seller_id : null,
        quantity:   ci.quantity || 1,
        unit_price: ci.product ? ci.product.price : 0,
      }));
      const { error: iiErr } = await sb.from('order_items').insert(items);
      if (iiErr) console.error('[DB.orders.checkout] order_items insert failed', iiErr);

      const { error: escErr } = await sb.from('escrow').insert({
        order_id: order.id,
        amount:   totalAmount,
        status:   'held',
      });
      if (escErr) console.error('[DB.orders.checkout] escrow insert failed', escErr);

      await sb.from('cart_items').delete().eq('user_id', userId);

      return order;
    },

    async getByBuyer(userId) {
      const { data, error } = await sb.from('orders').select(`
        *, items:order_items(*, product:products(id, title, images:product_images(image_url))),
        escrow(status, amount)
      `).eq('buyer_id', userId).order('created_at', { ascending: false });
      if (error) { console.error('[DB.orders.getByBuyer]', error); return []; }
      return data || [];
    },

    /** Mark an order as shipped (seller action) — releases escrow */
    async markShipped(orderId, sellerId) {
      const { data: item } = await sb.from('order_items')
        .select('id').eq('order_id', orderId).eq('seller_id', sellerId).maybeSingle();
      if (!item) { console.warn('[DB.orders.markShipped] seller not part of this order'); return false; }
      await sb.from('orders').update({ status: 'shipped', updated_at: new Date().toISOString() }).eq('id', orderId);
      await sb.from('escrow').update({ status: 'released', updated_at: new Date().toISOString() }).eq('order_id', orderId);
      return true;
    },

    /** Cancel an order (buyer action) — refunds escrow */
    async cancel(orderId, buyerId) {
      await sb.from('orders')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', orderId).eq('buyer_id', buyerId);
      await sb.from('escrow').update({ status: 'refunded', updated_at: new Date().toISOString() }).eq('order_id', orderId);
      return true;
    }
  }
};
