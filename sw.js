// 인터넷이 끊겨도 앱이 열리도록 앱 파일을 휴대폰에 보관해요.
// 아기 기록은 여기에서 다루지 않아요.
const CACHE = "agaya-app-v1";
// 크고 잘 바뀌지 않는 카드 파일. 파일을 새로 바꾸면 아래 숫자를 하나 올려요
const CARDS = "agaya-app-cards-v2";
const CARD_FILES = /\/(ort[\w.-]+\.mjs|(model|engine)-part-\d+\.bin|text-data\.json|text-[a-z]+(-part-\d+)?\.bin|card-data\.json|sound-[a-z]+\.wav)$/;
const FILES = ["./", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("agaya-app-") && key !== CACHE && key !== CARDS).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// 새 파일을 먼저 받아 보고, 4초 안에 못 받으면 보관해 둔 파일을 써요
async function freshFirst(event, key) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(event.request, { cache: "no-cache" }).then(async answer => {
    if (!answer.ok) throw new Error("bad answer");
    await cache.put(key, answer.clone());
    return answer;
  });
  event.waitUntil(fresh.catch(() => {}));
  const saved = await cache.match(key);
  if (!saved) return fresh;
  const late = new Promise(done => setTimeout(() => done(saved), 4000));
  return Promise.race([fresh.catch(() => saved), late]);
}

// 글꼴과 카드 파일은 한 번 받으면 보관해 둔 것을 써요
async function savedFirst(event, name) {
  const { request } = event, cache = await caches.open(name);
  const saved = await cache.match(request);
  if (saved) return saved;
  const answer = await fetch(request);
  if (answer.ok || answer.type === "opaque") event.waitUntil(cache.put(request, answer.clone()).catch(() => {}));
  return answer;
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url), home = new URL("./", self.location).href;
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(savedFirst(event, CACHE));
  } else if (url.href.startsWith(home) && CARD_FILES.test(url.pathname)) {
    event.respondWith(savedFirst(event, CARDS));
  } else if (request.mode === "navigate" && (url.href.split(/[?#]/)[0] === home || url.pathname === new URL("index.html", home).pathname)) {
    event.respondWith(freshFirst(event, home));
  } else if (FILES.slice(1).some(file => new URL(file, home).href === url.href)) {
    event.respondWith(freshFirst(event, url.href));
  }
});
