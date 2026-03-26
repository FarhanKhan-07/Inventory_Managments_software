const CACHE_NAME = 'zk-mobile-v30';
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './app.js',
    './style.css',
    './tailwind.min.css',
    './Zeeshan Khan Brother-logo-transparent.png',
    './fonts/Inter-Regular.woff2',
    './fonts/Inter-SemiBold.woff2',
    './fonts/Inter-ExtraBold.woff2',
    './libs/tailwind.js',
    './libs/html5-qrcode.min.js',
    './libs/chart.min.js',
    './libs/jsbarcode.min.js',
    './libs/firebase-app-compat.js',
    './libs/firebase-firestore-compat.js',
    './libs/firebase-auth-compat.js'
];

// Install: cache all critical assets
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSETS_TO_CACHE))
            .then(() => self.skipWaiting())
    );
});

// Activate: clean up old caches
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
            )
        ).then(() => self.clients.claim())
    );
});

// Fetch: cache-first strategy for local assets, network-first for API calls
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Let Firebase/Google API calls go straight to network
    if (url.hostname.includes('googleapis.com') ||
        url.hostname.includes('firestore.googleapis.com') ||
        url.hostname.includes('gstatic.com')) {
        return;
    }

    event.respondWith(
        caches.match(event.request)
            .then(cached => cached || fetch(event.request)
                .then(response => {
                    // Cache new requests dynamically
                    if (response.status === 200) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                    }
                    return response;
                })
            )
            .catch(() => {
                // Offline fallback for navigation
                if (event.request.mode === 'navigate') {
                    return caches.match('./index.html');
                }
            })
    );
});
