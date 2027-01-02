let stream, peer, tunnel, sessionUrl, scanned, linked, publishing=false, changing=false, scanning=false, alive=true;
const $=id=>document.getElementById(id);
const endpointStorageKey='pwa-camera.whip-endpoint';
const track=()=>stream?.getVideoTracks()[0];
// 4K unless the operator chose less: component markings and tracks need the pixels.
const resolutionStorageKey='pwa-camera.resolution';
const resolutions={'2160':{width:{ideal:3840},height:{ideal:2160}},'1080':{width:{ideal:1920},height:{ideal:1080}}};
const resolution=()=>resolutions[$('resolution').value]??resolutions['2160'];
const bitrate=()=>$('resolution').value==='1080'?8_000_000:16_000_000;
const status=message=>{$('status').textContent=message};
const streamStatus=message=>{$('streamStatus').textContent=message};
const phases=navigator.language.startsWith('it')?{
 confirm:host=>'Il link che hai aperto chiede di inviare il video a '+host+'. Continuare solo se il link viene dal tuo computer.',
 scan:'Inquadra il QR code\nche vedi sullo schermo del computer',
 connecting:'QR letto. Mi collego al computer…',
 live:'● IN DIRETTA',
 tunnel:'Il computer è su un\'altra rete.\nMando il video attraverso il tunnel…',
  liveTunnel:'● IN DIRETTA · tunnel',
  unreachable:'Il video non arriva al computer. Collega il telefono alla stessa Wi-Fi del computer, spegni dati mobili e VPN, poi riprova.',
 expired:'Il computer non risponde. Fai partire una nuova scansione e inquadra il nuovo QR code.'
}:{
 confirm:host=>'The link you opened asks to send the video to '+host+'. Continue only if the link comes from your computer.',
 scan:'Point at the QR code\nshown on the computer screen',
 connecting:'QR code read. Connecting to the computer…',
 live:'● LIVE',
 tunnel:'The computer is on another network.\nSending the video through the tunnel…',
  liveTunnel:'● LIVE · tunnel',
  unreachable:'The video cannot reach the computer. Connect the phone to the same Wi-Fi as the computer, with mobile data and VPN off, then try again.',
 expired:'The computer does not answer. Start a new scan there and point at its new QR code.'
};
// KiCad MCP may lead the operator over the board, square by square: it says where to move, and takes the
// pictures by itself from the frames it receives. Asked for while streaming; other receivers do not answer.
const guideWords=navigator.language.startsWith('it')?{
 whole:'Inquadra tutta la scheda dall\'alto e tieni fermo',closer:'Avvicinati',farther:'Allontanati un poco',
 hold:'Più piano…',still:'Tieni fermo…',lost:'Allontanati un poco',finished:'✓ Fatto: scheda coperta',
 move:'Sposta il telefono ',square:(n,done,total)=>'Riquadro '+n+' · '+done+' su '+total,skip:'Salta',
 directions:['a destra','in basso a destra','in basso','in basso a sinistra','a sinistra','in alto a sinistra','in alto','in alto a destra']
}:{
 whole:'Frame the whole board from above and hold still',closer:'Move closer',farther:'Move back a little',
 hold:'Slower…',still:'Hold still…',lost:'Move back a little',finished:'✓ Done: the board is covered',
 move:'Move the phone ',square:(n,done,total)=>'Square '+n+' · '+done+' of '+total,skip:'Skip',
 directions:['right','down right','down','down left','left','up left','up','up right']
};
let guide,guideTaken,guideMapShown;
function showGuide(state,address){
 const on=!!state?.active;
 document.querySelector('.camera-app').classList.toggle('guiding',on);
 $('guide').hidden=!on;
 if(!on){$('guideBox').setAttribute('hidden','');$('guideArrow').hidden=$('guideMap').hidden=true;guideTaken=guideMapShown=undefined;return;}
 const tiles=state.step==='tiles';
 // 'hold' is "slower" on a square, but "keep still" while the whole board is being pictured.
 const text=guideWords[state.step==='whole'&&state.say==='hold'?'still':state.say]??'';
 // One line. On a square the arrow shows the way: the words are added only when there is something else to do.
 $('guideText').textContent=tiles?[guideWords.square(state.target,state.done.length,state.total),state.say==='move'?'':text].filter(Boolean).join(' · ')
  :state.say!=='move'?text:state.arrow===null?'':text+guideWords.directions[Math.round(state.arrow/45)%8];
 $('guide').dataset.say=state.say;
 $('guideSkip').hidden=!tiles;
 $('guideArrow').hidden=state.say!=='move'||state.arrow===null;
 $('guideArrow').style.transform='translate(-50%,-50%) rotate('+(state.arrow??0)+'deg)';
 // The square's outline over the live picture: the frame's coordinates, cropped as the video is.
 const video=$('preview'),box=$('guideBox'),[width,height]=state.frame;
 if(state.quad&&video.videoWidth&&(width>height)===(video.videoWidth>video.videoHeight)){
  box.setAttribute('viewBox','0 0 '+video.videoWidth+' '+video.videoHeight);
  box.firstElementChild.setAttribute('points',state.quad.map(([x,y])=>x*video.videoWidth+','+y*video.videoHeight).join(' '));
  box.dataset.say=state.say;box.removeAttribute('hidden');
 }else box.setAttribute('hidden','');
 $('guideMap').hidden=!state.map;
 if(state.map){
  const shown=address+'.jpg?v='+state.map;
  if(shown!==guideMapShown)$('guideImg').src=guideMapShown=shown;
  const cells=$('guideCells');cells.style.gridTemplate='repeat('+state.rows+',1fr) / repeat('+state.columns+',1fr)';
  cells.replaceChildren(...Array.from({length:state.columns*state.rows},(_,i)=>{
   const cell=document.createElement('span'),n=i+1;cell.textContent=n;
   cell.className=state.done.includes(n)?'done':state.skipped.includes(n)?'skipped':n===state.target?'target':'';
   return cell;
  }));
 }
 if(state.taken>guideTaken){const flash=document.querySelector('.camera-app');flash.classList.remove('taken');void flash.offsetWidth;flash.classList.add('taken');}
 guideTaken=state.taken;
}
async function watchGuide(endpoint){
 const watching=guide={address:endpoint.href.replace(/\/whip$/,'/guide')};
 let answered=false,failures=0,held;
 while(guide===watching){
  let state;
  try{
   const response=await fetch(watching.address,{cache:'no-store',signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   state=await response.json();answered=true;failures=0;
  }catch{
   // Another receiver never answers; a tunnel may miss a few.
   if(++failures>=20&&!answered)return;
  }
  if(guide!==watching)return;
  // A fault in showing one instruction must not stop the next ones, nor go unseen.
  if(state||failures>3)try{showGuide(state,watching.address);}catch(e){streamStatus('Guide: '+e.message);}
  // The guide pictures the whole board once the view sits still, which a shaking hand or a slow link may
  // never give it: then ask for that picture, so nobody has to press anything.
  if(state?.step==='whole'&&state.say==='hold'){
   held??=performance.now();
   if(performance.now()-held>4000){held=undefined;askGuide('shoot');}
  }else held=undefined;
  await new Promise(resolve=>setTimeout(resolve,state?.active&&state.step!=='finished'?300:1500));
 }
}
function endGuide(){guide=undefined;showGuide();}
function askGuide(action){
 if(guide)fetch(guide.address,{method:'POST',body:action,signal:AbortSignal.timeout(5000)}).catch(()=>{});
}
function phase(name){
 if(name)closePicture();
 $('phase').textContent=phases[name]??'';$('phase').hidden=!name;
 document.querySelector('.camera-app').dataset.phase=name??'';
}
function buttons(){
 const active=track()?.readyState==='live';
 $('start').disabled=active||changing;
 $('stop').disabled=!active||changing||publishing;
 $('camera').disabled=!active||changing||publishing||!!peer||!!tunnel;
 $('snapshot').disabled=!active;
 $('scan').disabled=$('stream').disabled=active||changing;
 $('publish').disabled=changing||publishing||scanning||!!peer||!!tunnel;
 $('disconnect').disabled=!(peer||tunnel)||publishing;
}
function diagnostic(){
 $('diagnostics').textContent=JSON.stringify({settings:track()?.getSettings(),capabilities:track()?.getCapabilities?.()},null,2);
}
async function setControl(key,value){
 try{
 const t=track(); if(!t) return;
 let constraint={[key]:value};
 if(key==='focusDistance'&&t.getCapabilities?.().focusMode?.includes('manual')) constraint.focusMode='manual';
 await t.applyConstraints({advanced:[constraint]});
 const actual=t.getSettings()[key];
 status(actual===undefined?'Command sent; the browser did not confirm the value.':key+': '+actual);
 diagnostic();
 }catch(e){status(e.message)}
}
function bindZoom(input, output, cameraTrack) {
 let pending, applying = false;
 const display = value => { output.value = value + '×'; };
 display(input.value);
 input.oninput = async () => {
  pending = input.valueAsNumber;
  display(input.value);
  if (applying) return;
  applying = true;
  try {
   while (pending !== undefined && track() === cameraTrack && input.isConnected) {
    const requested = pending;
    pending = undefined;
    try {
     await cameraTrack.applyConstraints({advanced: [{zoom: requested}]});
     if (track() !== cameraTrack || !input.isConnected) return;
     const actual = cameraTrack.getSettings().zoom;
     if (pending === undefined && actual !== undefined) {
      input.value = actual;
      display(actual);
     }
     diagnostic();
    } catch (error) {
     if (track() !== cameraTrack || !input.isConnected) return;
     if (pending === undefined) {
      const actual = cameraTrack.getSettings().zoom;
      if (actual !== undefined) {
       input.value = actual;
       display(actual);
      }
      status(error.message);
     }
    }
   }
  } finally {
   applying = false;
  }
 };
}
function controls(){
 const root=$('controls'); root.replaceChildren();
 const zoomRoot=$('zoom-control'); zoomRoot.replaceChildren();
 const t=track(); const caps=t?.getCapabilities?.()??{}; const settings=t?.getSettings()??{};
 for(const [key,title] of Object.entries({zoom:'Zoom',focusMode:'Focus mode',focusDistance:'Focus distance',exposureMode:'Exposure mode',exposureCompensation:'Exposure compensation',torch:'Torch'})){
 const cap=caps[key]; if(cap===undefined)continue;
 const label=document.createElement('label');label.textContent=title;
 let input;
 if(Array.isArray(cap)&&key!=='torch'){
 input=document.createElement('select');for(const mode of cap)input.add(new Option(mode,mode));input.value=settings[key]??cap[0];
 }else if(key==='torch'){
 if(cap===false||(Array.isArray(cap)&&!cap.includes(true)))continue;
 input=document.createElement('input'); input.type='checkbox';input.checked=!!settings[key];
 }else if(typeof cap==='object'&&Number.isFinite(cap.min)&&Number.isFinite(cap.max)&&cap.max>cap.min){
 input=document.createElement('input');input.type='range';input.min=cap.min;input.max=cap.max;input.step=cap.step||'any';input.value=settings[key]??cap.min;
 }else continue;
 if(key==='zoom'){
  const output=document.createElement('output');
  label.append(' ', output, input);
  zoomRoot.append(label);
  bindZoom(input, output, t);
  continue;
 }
 if(key==='torch'){
  label.className='torch';label.prepend(input);zoomRoot.append(label);
  input.onchange=async()=>{try{await t.applyConstraints({advanced:[{torch:input.checked}]});status('');diagnostic();}catch(e){input.checked=!input.checked;status(e.message);}};
  continue;
 }
 input.onchange=()=>setControl(key,input.type==='range'?Number(input.value):input.value);
 label.append(input);root.append(label);
 }
 diagnostic();
}
async function openCamera(id){
 if(changing||publishing||peer||tunnel)return;
 changing=true;buttons();
 try{
 if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('A trusted HTTPS connection is required to access the camera.');
 stream?.getTracks().forEach(t=>t.stop());stream=undefined;$('preview').srcObject=null; controls();
 const constraints={...resolution(),frameRate:{ideal:30},...(id?{deviceId:{exact:id}}:{facingMode:{ideal:'environment'}})};
 stream=await navigator.mediaDevices.getUserMedia({video:constraints,audio:false});
 if(!alive){stream.getTracks().forEach(t=>t.stop());stream=undefined;return;}
 $('preview').srcObject=stream;await $('preview').play();
 const cameras=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
 $('camera').replaceChildren();cameras.forEach((d,i)=>$('camera').add(new Option(d.label||'Camera '+(i+1),d.deviceId)));
 $('camera').value=track().getSettings().deviceId??'';
 controls();status('');
 }catch(e){stream?.getTracks().forEach(t=>t.stop());stream=undefined;$('preview').srcObject=null;controls();status(e.message)}
 finally{changing=false;buttons()}
}
// Applied to the running camera, so it can be changed while streaming.
async function setResolution(){
 try{localStorage.setItem(resolutionStorageKey,$('resolution').value);}catch{}
 const t=track();if(!t)return;
 try{
  await t.applyConstraints({...resolution(),frameRate:{ideal:30}});const got=t.getSettings();status(got.width+'×'+got.height);diagnostic();
  const sender=peer?.getSenders()[0],parameters=sender?.getParameters();
  if(parameters?.encodings?.length){parameters.encodings[0].maxBitrate=bitrate();await sender.setParameters(parameters);}
 }catch(e){status(e.message)}
}
// The picture just taken stays on the screen until the operator saves it or goes back to the camera.
function snapshot(){
 const video=$('preview'),still=$('still');if(!video.videoWidth){status('Wait for the first frame.');return;}
 still.width=video.videoWidth;still.height=video.videoHeight;still.getContext('2d').drawImage(video,0,0);
 still.hidden=$('stillActions').hidden=false;
}
function closePicture(){
 const still=$('still');if(!still||still.hidden)return;
 still.hidden=$('stillActions').hidden=true;still.width=still.height=0;
}
// The browser itself says where the file goes, or asks.
function savePicture(){
 $('still').toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='pwa-camera-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
 closePicture();
}
async function qrReader(){
 if('BarcodeDetector' in window&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code')){
  const detector=new BarcodeDetector({formats:['qr_code']});
  return async video=>(await detector.detect(video)).map(code=>code.rawValue);
 }
 // Safari has no BarcodeDetector.
 if(!window.jsQR)await new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='lib/jsqr/jsQR.js';
  script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('The QR code reader could not be loaded.'));};
  document.head.append(script);
 });
 const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d',{willReadFrequently:true});
 return async video=>{
  const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
  canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
  ctx.drawImage(video,0,0,canvas.width,canvas.height);
  const code=jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'});
  return code?[code.data]:[];
 };
}
function whipEndpoint(text){
 try{
  const endpoint=new URL(new URLSearchParams(new URL(text).hash.slice(1)).get('whip'));
  return endpoint.protocol==='https:'?endpoint.href:undefined;
 }catch{}
}
async function scan(){
 if(changing||publishing||scanning||peer||tunnel)return;
 // An address that came with the page's link was not read by this camera: anyone can make such a link.
 if(scanned&&scanned===linked){
  if(!confirm(phases.confirm(new URL(linked).host))){scanned=linked=undefined;return;}
  linked=undefined;
 }
 if(scanned)return publish(scanned);
 if(track()?.readyState!=='live')await openCamera();
 if(track()?.readyState!=='live')return;
 scanning=true;buttons();phase('scan');streamStatus('');
 let endpoint;
 try{
  const read=await qrReader();const video=$('preview');
  while(scanning&&(changing||track()?.readyState==='live')){
   if(!changing&&video.videoWidth)endpoint=(await read(video)).map(whipEndpoint).find(Boolean);
   if(endpoint)break;
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  if(!scanning)endpoint=undefined;
 }catch(e){await stop();streamStatus(e.message)}
 finally{scanning=false;phase();buttons()}
 if(endpoint){scanned=endpoint;await publish(endpoint);}
}
async function closePeer(){
 const old=peer;peer=undefined;old?.close();
 const url=sessionUrl;sessionUrl=undefined;if(url)try{await fetch(url,{method:'DELETE',signal:AbortSignal.timeout(5000)});}catch{}
}
async function disconnect(){
 endGuide();tunnel?.abort();tunnel=undefined;
 await closePeer();
 phase();streamStatus('');buttons();
}
// The receiver answered over the internet, but WebRTC's video found no way to it: the two are on different
// networks. KiCad MCP also takes JPEG frames at the same HTTPS address; other receivers refuse them.
async function throughTunnel(pc,endpoint){
 if(peer!==pc)return;
 const sending=tunnel=new AbortController();
 phase('tunnel');buttons();
 await closePeer();
 const address=endpoint.href.replace(/\/whip$/,'/frame');
 const video=$('preview');const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d');
 let live=false,lost;
 while(tunnel===sending&&track()?.readyState==='live'){
  const began=performance.now();
  try{
   if(!video.videoWidth)throw Error('No frame yet.');
   canvas.width=video.videoWidth;canvas.height=video.videoHeight;ctx.drawImage(video,0,0);
   const frame=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
   const response=await fetch(address,{method:'POST',headers:{'Content-Type':'image/jpeg'},body:frame,signal:AbortSignal.any?.([sending.signal,AbortSignal.timeout(15000)])??sending.signal});
   if(!response.ok)throw Error('HTTP '+response.status);
   if(tunnel!==sending)return;
   lost=undefined;if(!live){live=true;phase('liveTunnel');}
  }catch{
   if(tunnel!==sending)return;
   lost??=began;
   // Mobile data comes and goes: give it time before giving up.
   if(performance.now()-lost>(live?20000:6000))break;
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,200-(performance.now()-began))));
 }
 if(tunnel!==sending)return;
 const retry=scanned;await stop();scanned=retry;
 phase(live?'expired':'unreachable');
}
async function publish(address=$('endpoint').value){
 if(changing||publishing||scanning||peer||tunnel)return;
 if(track()?.readyState!=='live'){
  await openCamera();
  if(track()?.readyState!=='live'||publishing||peer||tunnel)return;
 }
 publishing=true;buttons();phase('connecting');streamStatus('');
 let endpoint;
 try{
 endpoint=new URL(address);
 if(endpoint.protocol!=='https:')throw Error('An HTTPS endpoint is required.');
 const pc=new RTCPeerConnection();peer=pc;
 watchGuide(endpoint);
 // Component markings need every pixel: under load drop frames, not resolution. KiCad MCP looks at 5
 // frames a second; sending few more leaves the Wi-Fi room, as a lost packet spoils the picture.
 track().contentHint='detail';
 const {sender}=pc.addTransceiver(track(),{direction:'sendonly',streams:[stream],sendEncodings:[{maxBitrate:bitrate(),maxFramerate:10}]});
 try{await sender.setParameters({...sender.getParameters(),degradationPreference:'maintain-resolution'});}catch{}
 pc.onconnectionstatechange=()=>{
  if(peer!==pc)return;
  if(pc.connectionState==='failed')throughTunnel(pc,endpoint);
  else phase(pc.connectionState==='connected'?'live':'connecting');
 };
 await pc.setLocalDescription(await pc.createOffer());
 await new Promise((resolve,reject)=>{
  if(pc.iceGatheringState==='complete'){resolve();return;}
  const timeout=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',check);reject(Error('ICE gathering timed out.'));},12000);
  function check(){if(pc.iceGatheringState==='complete'){clearTimeout(timeout);pc.removeEventListener('icegatheringstatechange',check);resolve();}}
  pc.addEventListener('icegatheringstatechange',check);check();
 });
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/sdp'},body:pc.localDescription.sdp,signal:AbortSignal.timeout(15000)});
 if(response.status!==201)throw Error('WHIP HTTP '+response.status);
 const location=response.headers.get('Location');if(location){
  const resource=new URL(location,endpoint);
  if(resource.origin!==endpoint.origin)throw Error('Unexpected WHIP session origin.');
  sessionUrl=resource.href;
 }
 await pc.setRemoteDescription({type:'answer',sdp:await response.text()});
 if(address!==scanned)try{localStorage.setItem(endpointStorageKey,endpoint.href);}catch{}
 setTimeout(()=>{if(pc.connectionState!=='connected')throughTunnel(pc,endpoint);},6000);
 }catch(e){
  const qr=address===scanned;await stop();
  if(qr)phase('expired');
  streamStatus(e.message);
 }
 finally{publishing=false;buttons()}
}
async function stop(){
 scanning=false;scanned=undefined;closePicture();
 await disconnect();stream?.getTracks().forEach(t=>t.stop());stream=undefined;$('preview').srcObject=null;controls();status('');buttons();
}
function openEndpoint(){
 document.querySelector('.camera-settings').open=true;
 $('endpoint').scrollIntoView({block:'center'});$('endpoint').focus();
}
// Opened from a QR code, a phone can lay the page out while its window is still growing, and keep that
// smaller height as the page never scrolls: measure again.
function fit(){document.documentElement.style.setProperty('--screen-height',innerHeight+'px');}
const fitEvents=[[window,'resize'],[window,'orientationchange'],[window,'pageshow'],[document,'visibilitychange'],...(window.visualViewport?[[visualViewport,'resize']]:[])];
// On iOS only turning the phone cures that: make WebKit work the viewport out again, as turning it does.
let viewportContent;
function unstick(){for(const ms of [300,1500])setTimeout(()=>{
 const meta=document.querySelector('meta[name=viewport]'),video=$('preview');if(!meta||!video)return;
 viewportContent??=meta.content;meta.content=viewportContent.replaceAll('-scale=1,','-scale=1.001,');video.style.height='99.9%';
 setTimeout(()=>{meta.content=viewportContent;video.style.height='';scrollTo(0,0);fit();},100);},ms);}
function refit(){fit();for(const ms of [100,400,1000,2500])setTimeout(fit,ms);}
// The link in KiCad MCP's QR code carries the address: opening it is enough to start, after a confirmation.
async function openLink(){
 const endpoint=whipEndpoint(location.href);
 if(!endpoint)return;
 if(peer||tunnel||scanning)await stop();
 scanned=linked=endpoint;
 await scan();
}
export function initialize(){
 try{$('endpoint').value=localStorage.getItem(endpointStorageKey)??'';}catch{}
 try{$('resolution').value=localStorage.getItem(resolutionStorageKey)??'2160';}catch{}
 $('resolution').onchange=setResolution;
 // iOS keeps the smaller height it used while the settings or one of their menus were open.
 const settings=document.querySelector('.camera-settings');
 for(const name of ['toggle','focusout'])settings.addEventListener(name,()=>{refit();unstick();});
 alive=true;$('start').onclick=()=>openCamera();$('camera').onchange=e=>openCamera(e.target.value);
 $('stop').onclick=stop;$('snapshot').onclick=snapshot;const italian=navigator.language.startsWith('it');$('save').textContent=italian?'Salva':'Save';$('save').onclick=savePicture;$('back').textContent=italian?'Indietro':'Back';$('back').onclick=closePicture;$('filter').onchange=e=>$('preview').style.filter=e.target.value;
 $('stream').onclick=openEndpoint;
 // The progress and any error show on the main screen, which the settings cover.
 $('publish').onclick=()=>{document.querySelector('.camera-settings').open=false;publish();};$('scan').onclick=scan;$('disconnect').onclick=disconnect;buttons();
 $('guideSkip').textContent=guideWords.skip;
 $('guideSkip').onclick=()=>askGuide('skip');
 for(const [target,name] of fitEvents)target.addEventListener(name,refit);refit();unstick();$('preview').addEventListener('playing',()=>{refit();unstick();});
 addEventListener('hashchange',openLink);openLink();
 // Without it the app works all the same, but only with a network.
 navigator.serviceWorker?.register('service-worker.js',{updateViaCache:'none'}).catch(()=>{});
}
export async function dispose(){alive=false;removeEventListener('hashchange',openLink);for(const [target,name] of fitEvents)target.removeEventListener(name,refit);await stop();}
