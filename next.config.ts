import type { NextConfig } from "next";

/**
 * Cabeçalhos de segurança de todas as respostas. A Content-Security-Policy fica no middleware, porque leva um nonce
 * novo a cada pedido (src/lib/seguranca.ts).
 */
const SEGURANCA = [
  // Só HTTPS por 2 anos, inclusive subdomínios (o navegador nem tenta http://).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Janela aberta por outro site não consegue mexer nesta (e vice-versa).
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  // Microfone e câmera só para o próprio Junto (chamadas); o resto, que o app não usa, fica desligado.
  {
    key: "Permissions-Policy",
    value: "microphone=(self), camera=(self), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), browsing-topics=()",
  },
];

const config: NextConfig = {
  // Não anunciar "X-Powered-By: Next.js".
  poweredByHeader: false,
  // Permite abrir o app em desenvolvimento por um túnel temporário (teste com outras pessoas, veja o README).
  allowedDevOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok-free.dev", "*.loca.lt"],
  async headers() {
    return [{ source: "/(.*)", headers: SEGURANCA }];
  },
};
export default config;
