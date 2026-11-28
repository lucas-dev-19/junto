import type { NextConfig } from "next";
const config: NextConfig = {
  // Permite abrir o app em desenvolvimento por um túnel temporário (teste com outras pessoas, veja o README).
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok-free.dev", "*.loca.lt"],
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "microphone=(self), camera=(self)" },
      ],
    }];
  },
};
export default config;
