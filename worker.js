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

const ALLOWED_ORIGINS = [
  "https://abundantsolutions.co.za",
  "https://www.abundantsolutions.co.za",
  // "http://localhost:8787", // Uncomment for local development
  // "http://127.0.0.1:8787"
];

function getCorsHeaders(origin) {
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

function jsonResponse(data, status = 200, origin = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...getCorsHeaders(origin) }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");

    // Strict Origin Check
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response("Forbidden", { status: 403, headers: getCorsHeaders(origin) });
    }

    const url = new URL(request.url);
    let path = url.pathname;
    if (path.endsWith('/') && path.length > 1) {
      path = path.slice(0, -1);
    }
    const method = request.method;

    if (method === "OPTIONS") {
      return new Response(null, { headers: getCorsHeaders(origin) });
    }

    // Wrap jsonResponse to automatically pass origin
    const _jsonResponse = (data, status = 200) => jsonResponse(data, status, origin);

    if (!env || !env.ABUNDANT_KV) {
      return _jsonResponse({ success: false, error: "Database not configured (ABUNDANT_KV binding missing)" }, 500);
    }

    // --- Authentication ---
    if (path === "/api/login" && method === "POST") {
      try {
        const { username, password } = await request.json();
        const usersStr = await env.ABUNDANT_KV.get("admin:users");
        if (!usersStr) return _jsonResponse({ success: false, error: "No users found" }, 401);

        const usersData = JSON.parse(usersStr);
        const user = usersData.users.find(u => u.username === username);

        if (!user) return _jsonResponse({ success: false, error: "Invalid credentials" }, 401);

        const hashedPassword = await hashPassword(password);
        if (user.passwordHash !== hashedPassword) {
          return _jsonResponse({ success: false, error: "Invalid credentials" }, 401);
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

        return _jsonResponse({ success: true, token, user: sessionData });
      } catch (e) {
        return _jsonResponse({ success: false, error: e.message }, 500);
      }
    }

    if (path === "/api/logout" && method === "POST") {
      const authHeader = request.headers.get("Authorization");
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.split(" ")[1];
        await env.ABUNDANT_KV.delete(`session:${token}`);
      }
      return _jsonResponse({ success: true });
    }

    // --- Public API ---
    const publicSections = ["home", "about", "solutions", "impact", "portfolio", "contact", "products", "news", "team", "clients", "gallery", "testimonials", "settings"];
    if (path.startsWith("/api/") && !path.startsWith("/api/admin")) {
      const route = path.replace("/api/", "");
      if (publicSections.includes(route)) {
        if (method === "GET") {
          try {
            const dataStr = await env.ABUNDANT_KV.get(`site:${route}`);
            if (!dataStr) return _jsonResponse({ success: false, error: "Record not found" }, 404);
            return _jsonResponse({ success: true, data: JSON.parse(dataStr) });
          } catch (e) {
            return _jsonResponse({ success: false, error: "Internal Server Error" }, 500);
          }
        }
      }
    }

    // --- Admin API (Protected) ---
    if (path.startsWith("/api/admin")) {
      // Middleware: Check Session
      const authHeader = request.headers.get("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return _jsonResponse({ success: false, error: "Unauthorized" }, 401);
      }
      const token = authHeader.split(" ")[1];
      const sessionStr = await env.ABUNDANT_KV.get(`session:${token}`);
      if (!sessionStr) {
        return _jsonResponse({ success: false, error: "Unauthorized or session expired" }, 401);
      }
      const session = JSON.parse(sessionStr);

      if (path === "/api/admin/me" && method === "GET") {
        return _jsonResponse({ success: true, user: session });
      }

      // Enforce Server-Side RBAC
      const requiresFullAccess = (p, m) => {
          if (p.startsWith("/api/admin/users")) return true;
          if (p.startsWith("/api/admin/drafts/action")) return true;
          if (p.startsWith("/api/admin/migrate")) return true;
          return false;
      };

      if (requiresFullAccess(path, method) && !session.permissions?.fullAccess) {
          return _jsonResponse({ success: false, error: "Forbidden: Full Access required" }, 403);
      }

      // Enforce publish restrictions
      if (path === "/api/admin/content" && method === "POST") {
          const bodyClone = await request.clone().json();
          if (bodyClone.status === 'publish' && !session.permissions?.fullAccess) {
              // Check granular permissions for publish
              const section = bodyClone.section;
              if (!session.permissions?.[section]?.publish) {
                  return _jsonResponse({ success: false, error: "Forbidden: You do not have permission to publish changes directly. Save as draft instead." }, 403);
              }
          }
      }

      if (path === "/api/admin/content" && method === "GET") {
         const section = url.searchParams.get("section");
         if (!section) return _jsonResponse({ success: false, error: "Missing section" }, 400);
         const dataStr = await env.ABUNDANT_KV.get(`site:${section}`);
         return _jsonResponse({ success: true, data: dataStr ? JSON.parse(dataStr) : {} });
      }

      if (path === "/api/admin/content" && method === "POST") {
         try {
           const { section, data, status } = await request.json(); // status: 'draft' or 'publish'
           if (!section || !data) return _jsonResponse({ success: false, error: "Missing section or data" }, 400);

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
             return _jsonResponse({ success: true, message: "Draft submitted for review" });
           } else {
             // Save directly to live site
             await env.ABUNDANT_KV.put(`site:${section}`, JSON.stringify(data));
             return _jsonResponse({ success: true, message: "Changes published directly" });
           }
         } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/drafts" && method === "GET") {
        const draftsStr = await env.ABUNDANT_KV.get("site:drafts");
        return _jsonResponse({ success: true, data: draftsStr ? JSON.parse(draftsStr) : { items: [] } });
      }

      if (path === "/api/admin/drafts/action" && method === "POST") {
        try {
          const { draftId, action } = await request.json(); // action: 'approve' or 'reject'
          const draftsStr = await env.ABUNDANT_KV.get("site:drafts");
          let drafts = draftsStr ? JSON.parse(draftsStr) : { items: [] };
          const draftIndex = drafts.items.findIndex(d => d.id === draftId);
          if (draftIndex === -1) return _jsonResponse({ success: false, error: "Draft not found" }, 404);

          const draft = drafts.items[draftIndex];

          if (action === 'approve') {
             await env.ABUNDANT_KV.put(`site:${draft.section}`, JSON.stringify(draft.data));
             drafts.items.splice(draftIndex, 1);
             await env.ABUNDANT_KV.put("site:drafts", JSON.stringify(drafts));
             return _jsonResponse({ success: true, message: "Draft approved and published" });
          } else if (action === 'reject') {
             drafts.items.splice(draftIndex, 1);
             await env.ABUNDANT_KV.put("site:drafts", JSON.stringify(drafts));
             return _jsonResponse({ success: true, message: "Draft rejected" });
          }
        } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
        }
      }

      if (path === "/api/admin/trash" && method === "GET") {
        const trashStr = await env.ABUNDANT_KV.get("site:trash");
        return _jsonResponse({ success: true, data: trashStr ? JSON.parse(trashStr) : { items: [] } });
      }

      if (path === "/api/admin/trash/add" && method === "POST") {
         try {
           const { section, itemData, path: itemPath } = await request.json();
           const trashStr = await env.ABUNDANT_KV.get("site:trash");
           let trash = trashStr ? JSON.parse(trashStr) : { items: [] };
           trash.items.push({
             id: `trash-${Date.now()}`,
             section,
             itemData,
             path: itemPath, // Store path for restoration
             deletedBy: session.username,
             timestamp: Date.now()
           });
           await env.ABUNDANT_KV.put("site:trash", JSON.stringify(trash));
           return _jsonResponse({ success: true });
         } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/trash/restore" && method === "POST") {
         try {
           const { trashId } = await request.json();
           const trashStr = await env.ABUNDANT_KV.get("site:trash");
           let trash = trashStr ? JSON.parse(trashStr) : { items: [] };

           const trashIndex = trash.items.findIndex(t => t.id === trashId);
           if (trashIndex === -1) return _jsonResponse({ success: false, error: "Trash item not found" }, 404);

           const item = trash.items[trashIndex];

           // Fetch the section data
           const sectionStr = await env.ABUNDANT_KV.get(`site:${item.section}`);
           if (sectionStr) {
               let sectionData = JSON.parse(sectionStr);

               // Restore using path
               if (item.path && item.path.length > 0) {
                   let target = sectionData;
                   // Navigate to the array (path gives us the full path to the item, including index, so we go up to path.length - 1)
                   for (let i = 0; i < item.path.length - 1; i++) {
                       if (target[item.path[i]]) {
                           target = target[item.path[i]];
                       }
                   }
                   if (Array.isArray(target)) {
                       target.push(item.itemData);
                   }
               } else {
                   // Fallback guess
                   let arrayFound = false;
                   for (let key in sectionData) {
                       if (Array.isArray(sectionData[key])) {
                           sectionData[key].push(item.itemData);
                           arrayFound = true;
                           break;
                       }
                   }
                   if (!arrayFound && sectionData.sections && Array.isArray(sectionData.sections)) {
                       sectionData.sections.push(item.itemData);
                   }
               }

               await env.ABUNDANT_KV.put(`site:${item.section}`, JSON.stringify(sectionData));
           }

           // Remove from trash
           trash.items.splice(trashIndex, 1);
           await env.ABUNDANT_KV.put("site:trash", JSON.stringify(trash));

           return _jsonResponse({ success: true });
         } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/trash/delete" && method === "POST") {
         try {
           const { trashId } = await request.json();
           const trashStr = await env.ABUNDANT_KV.get("site:trash");
           let trash = trashStr ? JSON.parse(trashStr) : { items: [] };

           const trashIndex = trash.items.findIndex(t => t.id === trashId);
           if (trashIndex === -1) return _jsonResponse({ success: false, error: "Trash item not found" }, 404);

           // Remove permanently
           trash.items.splice(trashIndex, 1);
           await env.ABUNDANT_KV.put("site:trash", JSON.stringify(trash));

           return _jsonResponse({ success: true, message: "Item permanently deleted" });
         } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/migrate" && method === "POST") {
         try {
           const payload = await request.json();

           // Iterate through payload and put into KV
           for (const [key, value] of Object.entries(payload)) {
             // Skip admin:users to preserve credentials
             if (key === "admin:users") continue;

             await env.ABUNDANT_KV.put(key, JSON.stringify(value));
           }

           return _jsonResponse({ success: true, message: "Migration completed successfully." });
         } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      if (path === "/api/admin/users" && method === "GET") {
        const usersStr = await env.ABUNDANT_KV.get("admin:users");
        const usersData = usersStr ? JSON.parse(usersStr) : { users: [] };
        // Don't return password hashes
        usersData.users.forEach(u => delete u.passwordHash);
        return _jsonResponse({ success: true, data: usersData });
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
           return _jsonResponse({ success: true });
         } catch (e) {
           return _jsonResponse({ success: false, error: e.message }, 500);
         }
      }

      // ImgBB Upload Proxy
      if (path === "/api/admin/upload" && method === "POST") {
        try {
          const formData = await request.formData();
          const imageFile = formData.get("image");
          if (!imageFile) return _jsonResponse({ success: false, error: "No image provided" }, 400);

          const imgbbFormData = new FormData();
          imgbbFormData.append("image", imageFile);

          const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${env.IMGBB_API_KEY}`, {
            method: "POST",
            body: imgbbFormData
          });

          const imgbbData = await imgbbRes.json();
          if (imgbbData.success) {
            return _jsonResponse({ success: true, url: imgbbData.data.url });
          } else {
            return _jsonResponse({ success: false, error: "ImgBB upload failed" }, 500);
          }
        } catch (e) {
          return _jsonResponse({ success: false, error: e.message }, 500);
        }
      }
    }

    return _jsonResponse({ success: false, error: "Not found" }, 404);
  }
};