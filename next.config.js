/** @type {import('next').NextConfig} */

// KMR software products run as their own apps and are shown under www.kmr-groups.com/it/…
// Visitors only ever see www.kmr-groups.com. Set CONSOLE_ORIGIN in Vercel if the Console's address changes.
const CONSOLE_ORIGIN = (process.env.CONSOLE_ORIGIN || "https://kmr-console.vercel.app").replace(/\/+$/, "");

// Security headers for every page (no strict Content-Security-Policy: Razorpay checkout, Google Maps and fonts load from other sites)
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\" \"https://api.razorpay.com\")" },
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/((?!it/).*)", headers: SECURITY_HEADERS },
      // app files carry a version (?v=…, given by scripts/speed-guard.mjs at every build): the browser keeps them for a year and never asks again until the version changes
      { source: "/it/apps/:file*", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" }
    ]
  },
  async rewrites() {
    return {
      // "beforeFiles" so these win over any page of the website
      beforeFiles: [
        // nerigroup.in tab icon = Esbee emblem (the shared KMR icon files would otherwise win)
        { source: "/favicon.ico", has: [{ type: "host", value: "(www\\.)?nerigroup\\.in" }], destination: "/esbee/favicon.ico" },
        { source: "/icon.png", has: [{ type: "host", value: "(www\\.)?nerigroup\\.in" }], destination: "/esbee/emblem.png" },
        { source: "/apple-icon.png", has: [{ type: "host", value: "(www\\.)?nerigroup\\.in" }], destination: "/esbee/emblem.png" },
        // nerigroup.in = Esbee Precision Industries website (app/esbee); the form posts to /api/esbee-rfq
        { source: "/((?!api/|_next/|esbee|favicon|icon|apple-icon|robots|sitemap|manifest).*)", has: [{ type: "host", value: "(www\\.)?nerigroup\\.in" }], destination: "/esbee" },
        // Aurum gold research app, hosted independently and served on the KMR domain.
        { source: "/it/aurum", destination: "https://aurum-gold-signals.vercel.app/it/aurum" },
        { source: "/it/aurum/:path*", destination: "https://aurum-gold-signals.vercel.app/it/aurum/:path*" },
        // GST Return Desk: static page in public/it
        { source: "/it/gst", destination: "/it/gst.html" },
        // biometric machines (eSSL / ZKTeco "Cloud Server Setting") always call /iclock/... on the root of the address and cannot be given a path; the Console receives them for the HRM & Payroll app
        { source: "/iclock/:path*", destination: `${CONSOLE_ORIGIN}/it/console/api/hrm/iclock/:path*` },
        // one link per customer: www.kmr-groups.com/it/app/<customer> → the KMR Apps portal page
        { source: "/it/app/:customer", destination: "/it/apps.html" },
        { source: "/it/console", destination: `${CONSOLE_ORIGIN}/it/console` },
        { source: "/it/console/:path*", destination: `${CONSOLE_ORIGIN}/it/console/:path*` },
      ],
    };
  },
  async redirects() {
    return [
      { source: "/it/hrm", destination: "/it/hrm.html", permanent: false },
      { source: "/it/console.html", destination: "/it/console", permanent: false },
      // people type /login: take them to the sign-in of the KMR apps
      { source: "/login", destination: "/it/apps.html", permanent: false },
      { source: "/signin", destination: "/it/apps.html", permanent: false },
      // older addresses of the website
      { source: "/verticals", destination: "/businesses", permanent: true },
      { source: "/products", destination: "/shop", permanent: true },
      { source: "/legal/:slug", destination: "/policies/:slug", permanent: true },
      { source: "/admin/:path*", destination: "/", permanent: false },
    ];
  },
};
module.exports = nextConfig;

