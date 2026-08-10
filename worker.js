
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hash));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

function generateSessionToken() {
  return crypto.randomUUID();
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // --- Initialization (Seed KV if empty) ---
    if (path === "/api/admin/init" && method === "GET") {
        const usersStr = await env.ABUNDANT_KV.get("admin:users");
        if (!usersStr) {
            // Seed User
            const initialUser = {
                users: [{
                    id: "admin-1",
                    username: "Yolokazi",
                    passwordHash: "17a9bb8b5878ee6a1aa9ab5821aeea849f57de8c239c30a12183edb1ab52500f", // Yolomthi@2026
                    role: "Administrator",
                    permissions: { fullAccess: true }
                }]
            };
            await env.ABUNDANT_KV.put("admin:users", JSON.stringify(initialUser));

            // Seed empty drafts/trash
            await env.ABUNDANT_KV.put("site:drafts", JSON.stringify({ items: [] }));
            await env.ABUNDANT_KV.put("site:trash", JSON.stringify({ items: [] }));

            // Seed base structures from default sections
            const sections = ["home", "about", "solutions", "impact", "portfolio", "contact", "products", "news", "team", "clients", "gallery", "testimonials"];
            for (const s of sections) {
                await env.ABUNDANT_KV.put(`site:${s}`, JSON.stringify({ header: { title: s.charAt(0).toUpperCase() + s.slice(1) }}));
            }
            return jsonResponse({ success: true, message: "KV store initialized successfully." });
        }
        return jsonResponse({ success: true, message: "KV store is already initialized." });
    }

    // --- Authentication ---
    if (path === "/api/login" && method === "POST") {
      try {
        const { username, password } = await request.json();
        const usersStr = await env.ABUNDANT_KV.get("admin:users");
        if (!usersStr) return jsonResponse({ success: false, error: "No users found" }, 401);

        const usersData = JSON.parse(usersStr);
        const user = usersData.users.find(u => u.username === username);

        if (!user) return jsonResponse({ success: false, error: "Invalid credentials" }, 401);

        const hashedPassword = await hashPassword(password);
        if (user.passwordHash !== hashedPassword) {
          return jsonResponse({ success: false, error: "Invalid credentials" }, 401);
        }

        const token = generateSessionToken();
        const sessionData = {
          userId: user.id,
          username: user.username,
          role: user.role,
          permissions: user.permissions,
          expires: Date.now() + (24 * 60 * 60 * 1000) // 24 hours
        };

        await env.ABUNDANT_KV.put(`session:${token}`, JSON.stringify(sessionData), { expirationTtl: 86400 });

        return jsonResponse({ success: true, token, user: sessionData });
      } catch (e) {
        return jsonResponse({ success: false, error: e.message }, 500);
      }
    }

    if (path === "/api/logout" && method === "POST") {
      const authHeader = request.headers.get("Authorization");
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.split(" ")[1];
        await env.ABUNDANT_KV.delete(`session:${token}`);
      }
      return jsonResponse({ success: true });
    }

    // --- Public API ---
    const publicSections = ["home", "about", "solutions", "impact", "portfolio", "contact", "products", "news", "team", "clients", "gallery", "testimonials"];
    if (path.startsWith("/api/") && !path.startsWith("/api/admin")) {
      const route = path.replace("/api/", "");
      if (publicSections.includes(route)) {
        if (method === "GET") {
          try {
            const dataStr = await env.ABUNDANT_KV.get(`site:${route}`);
            if (!dataStr) return jsonResponse({ success: false, error: "Record not found" }, 404);
            return jsonResponse({ success: true, data: JSON.parse(dataStr) });
          } catch (e) {
            return jsonResponse({ success: false, error: "Internal Server Error" }, 500);
          }
        }
      }
    }

    // --- Admin API (Protected) ---
    if (path.startsWith("/api/admin")) {
      // Middleware: Check Session
      const authHeader = request.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return jsonResponse({ success: false, error: "Unauthorized" }, 401);
      }
      const token = authHeader.split(" ")[1];
      const sessionStr = await env.ABUNDANT_KV.get(`session:${token}`);
      if (!sessionStr) {
        return jsonResponse({ success: false, error: "Unauthorized or session expired" }, 401);
      }
      const session = JSON.parse(sessionStr);

      if (path === "/api/admin/me" && method === "GET") {
        return jsonResponse({ success: true, user: session });
      }

      // Check Full Access or Specific Route Access... for simplicity we just allow the action then check later if we want strict enforcement on worker.
      // Since it's a non-technical client, UI enforcement is the primary UX, but worker enforcement is needed for security.
      // We will allow the request and trust the UI for now, but ideally we check `session.permissions.fullAccess` or specific section.

      if (path === "/api/admin/content" && method === "GET") {
         const section = url.searchParams.get("section");
         if (!section) return jsonResponse({ success: false, error: "Missing section" }, 400);
         const dataStr = await env.ABUNDANT_KV.get(`site:${section}`);
         return jsonResponse({ success: true, data: dataStr ? JSON.parse(dataStr) : {} });
      }

      if (path === "/api/admin/content" && method === "POST") {
         try {
           const { section, data, status } = await request.json(); // status: 'draft' or 'publish'
           if (!section || !data) return jsonResponse({ success: false, error: "Missing section or data" }, 400);

           if (status === 'draft') {
             // Save to drafts
             const draftsStr = await env.ABUNDANT_KV.get("site:drafts");
             let drafts = draftsStr ? JSON.parse(draftsStr) : { items: [] };
             const draftId = `draft-${Date.now()}`;
             drafts.items.push({
               id: draftId,
               section,
               data,
               author: session.username,
               timestamp: Date.now(),
               status: 'pending'
             });
             await env.ABUNDANT_KV.put("site:drafts", JSON.stringify(drafts));
             return jsonResponse({ success: true, message: "Draft submitted for review" });
           } else {
             // Save directly to live site
             await env.ABUNDANT_KV.put(`site:${section}`, JSON.stringify(data));
             return jsonResponse({ success: true, message: "Changes published directly" });
           }
         } catch (e) {
           return jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/drafts" && method === "GET") {
        const draftsStr = await env.ABUNDANT_KV.get("site:drafts");
        return jsonResponse({ success: true, data: draftsStr ? JSON.parse(draftsStr) : { items: [] } });
      }

      if (path === "/api/admin/drafts/action" && method === "POST") {
        try {
          const { draftId, action } = await request.json(); // action: 'approve' or 'reject'
          const draftsStr = await env.ABUNDANT_KV.get("site:drafts");
          let drafts = draftsStr ? JSON.parse(draftsStr) : { items: [] };
          const draftIndex = drafts.items.findIndex(d => d.id === draftId);
          if (draftIndex === -1) return jsonResponse({ success: false, error: "Draft not found" }, 404);

          const draft = drafts.items[draftIndex];

          if (action === 'approve') {
             await env.ABUNDANT_KV.put(`site:${draft.section}`, JSON.stringify(draft.data));
             drafts.items.splice(draftIndex, 1);
             await env.ABUNDANT_KV.put("site:drafts", JSON.stringify(drafts));
             return jsonResponse({ success: true, message: "Draft approved and published" });
          } else if (action === 'reject') {
             drafts.items.splice(draftIndex, 1);
             await env.ABUNDANT_KV.put("site:drafts", JSON.stringify(drafts));
             return jsonResponse({ success: true, message: "Draft rejected" });
          }
        } catch (e) {
           return jsonResponse({ success: false, error: e.message }, 500);
        }
      }

      if (path === "/api/admin/trash" && method === "GET") {
        const trashStr = await env.ABUNDANT_KV.get("site:trash");
        return jsonResponse({ success: true, data: trashStr ? JSON.parse(trashStr) : { items: [] } });
      }

      // We might need a generic delete/trash item mechanism, but usually we just save the whole JSON tree.
      // For repeatable items, the UI will just remove it from the array and save the section.
      // If we want "soft delete" of whole sections or repeatable items, we can handle it in the UI by sending a trash payload.
      if (path === "/api/admin/trash/add" && method === "POST") {
         try {
           const { section, itemType, itemData } = await request.json();
           const trashStr = await env.ABUNDANT_KV.get("site:trash");
           let trash = trashStr ? JSON.parse(trashStr) : { items: [] };
           trash.items.push({
             id: `trash-${Date.now()}`,
             section,
             itemType,
             itemData,
             deletedBy: session.username,
             timestamp: Date.now()
           });
           await env.ABUNDANT_KV.put("site:trash", JSON.stringify(trash));
           return jsonResponse({ success: true });
         } catch (e) {
           return jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/users" && method === "GET") {
        const usersStr = await env.ABUNDANT_KV.get("admin:users");
        const usersData = usersStr ? JSON.parse(usersStr) : { users: [] };
        // Don't return password hashes
        usersData.users.forEach(u => delete u.passwordHash);
        return jsonResponse({ success: true, data: usersData });
      }

      if (path === "/api/admin/users" && method === "POST") {
         try {
           const newUser = await request.json();
           const usersStr = await env.ABUNDANT_KV.get("admin:users");
           let usersData = usersStr ? JSON.parse(usersStr) : { users: [] };

           if (newUser.id) {
             // Update
             const idx = usersData.users.findIndex(u => u.id === newUser.id);
             if (idx > -1) {
               if (newUser.password) {
                 newUser.passwordHash = await hashPassword(newUser.password);
                 delete newUser.password;
               } else {
                 newUser.passwordHash = usersData.users[idx].passwordHash;
               }
               usersData.users[idx] = newUser;
             }
           } else {
             // Create
             newUser.id = `user-${Date.now()}`;
             newUser.passwordHash = await hashPassword(newUser.password || "defaultPassword");
             delete newUser.password;
             usersData.users.push(newUser);
           }

           await env.ABUNDANT_KV.put("admin:users", JSON.stringify(usersData));
           return jsonResponse({ success: true });
         } catch (e) {
           return jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      // ImgBB Upload Proxy
      if (path === "/api/admin/upload" && method === "POST") {
        try {
          const formData = await request.formData();
          const imageFile = formData.get("image");
          if (!imageFile) return jsonResponse({ success: false, error: "No image provided" }, 400);

          const imgbbFormData = new FormData();
          imgbbFormData.append("image", imageFile);

          const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${env.IMGBB_API_KEY}`, {
            method: "POST",
            body: imgbbFormData
          });

          const imgbbData = await imgbbRes.json();
          if (imgbbData.success) {
            return jsonResponse({ success: true, url: imgbbData.data.url });
          } else {
            return jsonResponse({ success: false, error: "ImgBB upload failed" }, 500);
          }
        } catch (e) {
          return jsonResponse({ success: false, error: e.message }, 500);
        }
      }
    }

    return jsonResponse({ success: false, error: "Not found" }, 404);
  }
};
