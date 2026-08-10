export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: corsHeaders
      });
    }

    if (path.startsWith("/api/")) {
      const route = path.replace("/api/", "");
      let kvKey = "";

      switch(route) {
        case "home":
          kvKey = "site:home";
          break;
        case "about":
          kvKey = "site:about";
          break;
        case "solutions":
          kvKey = "site:solutions";
          break;
        case "impact":
          kvKey = "site:impact";
          break;
        case "portfolio":
          kvKey = "site:portfolio";
          break;
        case "contact":
          kvKey = "site:contact";
          break;
        default:
          return new Response(JSON.stringify({ success: false, error: "Not found" }), {
            status: 404,
            headers: { "Content-Type": "application/json", ...corsHeaders }
          });
      }

      try {
        const dataStr = await env.ABUNDANT_KV.get(kvKey);
        if (!dataStr) {
          return new Response(JSON.stringify({ success: false, error: "Record not found" }), {
            status: 404,
            headers: { "Content-Type": "application/json", ...corsHeaders }
          });
        }

        return new Response(JSON.stringify({ success: true, data: JSON.parse(dataStr) }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      } catch (e) {
        return new Response(JSON.stringify({ success: false, error: "Internal Server Error" }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
    }

    return new Response("Not found", { status: 404 });
  }
};
