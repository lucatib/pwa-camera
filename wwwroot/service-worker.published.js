// Keeps a copy of the app, to open it without a network. With one, the network comes first: a new version
// shows at once. The list of files and its version are written by the SDK when publishing.
self.importScripts('./service-worker-assets.js');
const prefix='pwa-camera-';
const cacheName=prefix+self.assetsManifest.version;
// The name of these files changes with their content: the copy is always right.
const fingerprinted=/\/_framework\/.+\.[a-z0-9]{10}\.(wasm|js|dat)$/;
// A network may be there and lead nowhere, as a router without internet.
const patience=4000;
// Waited for in vain: the page's other files come from the copy at once. Every opening tries again.
let silent=false;

self.addEventListener('install',event=>event.waitUntil(install()));
self.addEventListener('activate',event=>event.waitUntil(activate()));
self.addEventListener('fetch',event=>{
 const {request}=event;
 // Receivers are at other addresses: their traffic is left alone.
 if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
 event.respondWith(answer(request));
});

async function install(){
 const files=self.assetsManifest.assets.filter(asset=>!asset.url.startsWith('service-worker'));
 const cache=await caches.open(cacheName);
 await cache.addAll(files.map(asset=>new Request(asset.url,{integrity:asset.hash,cache:'no-cache'})));
 await self.skipWaiting();
}
async function activate(){
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
 await self.clients.claim();
}
async function answer(request){
 const cache=await caches.open(cacheName);
 // camera.js and app.css are asked for with their version, which the list does not have.
 const opening=request.mode==='navigate';
 const copy=await cache.match(opening?'index.html':request,{ignoreSearch:true});
 if(!copy)return fetch(request);
 if(opening)silent=false;
 if(silent||fingerprinted.test(new URL(request.url).pathname))return copy;
 let timer;
 const late=new Promise(resolve=>{timer=setTimeout(()=>{silent=true;resolve(copy);},patience);});
 try{return await Promise.race([fetch(request),late]);}
 catch{return copy;}
 finally{clearTimeout(timer);}
}
