/** Modern application routes enabled explicitly for Odim, Infotec and Nunes. */
export const odimModernRewrites = [
  { source: "/nova/api/crm/active-users", destination: "http://127.0.0.1:3031/nova/api/crm/active-users" },
  { source: "/nova/odim/:path*", destination: "http://127.0.0.1:3031/nova/odim/:path*" },
  { source: "/nova/_next/:path*", destination: "http://127.0.0.1:3031/nova/_next/:path*" },
  { source: "/nova/fonts/:path*", destination: "http://127.0.0.1:3031/nova/fonts/:path*" },
  ...["manifest.webmanifest", "icon", "apple-icon", "favicon.ico", "chat-interno.mp3", "file.svg", "globe.svg", "next.svg", "notification-sound_wpp.mp3", "notification-sound.wav", "notify-chat.mp3", "notify-mention.mp3", "notify-message.mp3", "vercel.svg", "window.svg"].map(name => ({ source: `/nova/${name}`, destination: `http://127.0.0.1:3031/nova/${name}` })),
  { source: "/api/ai/:path*", destination: "http://127.0.0.1:8008/api/ai/:path*" },
  { source: "/nova/infotec/:path*", destination: "http://127.0.0.1:3031/nova/infotec/:path*" },
  { source: "/nova/nunes/:path*", destination: "http://127.0.0.1:3032/nova/nunes/:path*" },
];

export const odimModernRedirects = [
  { source: "/odim/:path*", destination: "/nova/odim/:path*", permanent: false },
  { source: "/nova", destination: "/nova/odim", permanent: false },
  { source: "/infotec/:path*", destination: "/nova/infotec/:path*", permanent: false },
  { source: "/nunes/:path*", destination: "/nova/nunes/:path*", permanent: false },
];
