let stream, peer, sessionUrl, publishing=false, changing=false, scanning=false, alive=true;
const $=id=>document.getElementById(id);
const endpointStorageKey='pwa-camera.whip-endpoint';
const track=()=>stream?.getVideoTracks()[0];
const status=message=>{$('status').textContent=message};
const streamStatus=message=>{$('streamStatus').textContent=message};
const phases=navigator.language.startsWith('it')?{
 scan:'Inquadra il QR code\nche vedi sullo schermo del computer',
 connecting:'QR letto. Mi collego al computer…',
 live:'● IN DIRETTA sul computer\nOra inquadra la scheda',
 unreachable:'Il video non arriva al computer. Collega il telefono alla stessa Wi-Fi del computer, spegni dati mobili e VPN, poi premi Publish.'
}:{
 scan:'Point at the QR code\nshown on the computer screen',
 connecting:'QR code read. Connecting to the computer…',
 live:'● LIVE on the computer\nNow frame the board',
 unreachable:'The video cannot reach the computer. Connect the phone to the same Wi-Fi as the computer, with mobile data and VPN off, then press Publish.'
};
function phase(name){
 $('phase').textContent=phases[name]??'';$('phase').hidden=!name;
 document.querySelector('.camera-app').dataset.phase=name??'';
}
function buttons(){
 const active=track()?.readyState==='live';
 $('start').disabled=active||changing;
 $('stop').disabled=!active||changing||publishing;
 $('camera').disabled=!active||changing||publishing||!!peer;
 $('snapshot').disabled=!active;
 $('publish').disabled=$('scan').disabled=changing||publishing||scanning||!!peer;
 $('disconnect').disabled=!peer||publishing;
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
 input.onchange=()=>setControl(key,input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value);
 label.append(input);root.append(label);
 }
 diagnostic();
}
async function openCamera(id){
 if(changing||publishing||peer)return;
 changing=true;buttons();
 try{
 if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('A trusted HTTPS connection is required to access the camera.');
 stream?.getTracks().forEach(t=>t.stop());stream=undefined;$('preview').srcObject=null; controls();
 const constraints={width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30},...(id?{deviceId:{exact:id}}:{facingMode:{ideal:'environment'}})};
 stream=await navigator.mediaDevices.getUserMedia({video:constraints,audio:false});
 if(!alive){stream.getTracks().forEach(t=>t.stop());stream=undefined;return;}
 $('preview').srcObject=stream;await $('preview').play();
 const cameras=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
 $('camera').replaceChildren();cameras.forEach((d,i)=>$('camera').add(new Option(d.label||'Camera '+(i+1),d.deviceId)));
 $('camera').value=track().getSettings().deviceId??'';
 controls();status(track().label||'Camera active.');
 }catch(e){stream?.getTracks().forEach(t=>t.stop());stream=undefined;$('preview').srcObject=null;controls();status(e.message)}
 finally{changing=false;buttons()}
}
function snapshot(){
 const video=$('preview');if(!video.videoWidth){status('Wait for the first frame.');return;}
 const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 const ctx=canvas.getContext('2d');ctx.drawImage(video,0,0);
 canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='pwa-camera-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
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
// KiCad MCP opens a new address of this kind for each scan, so an old one is not worth keeping.
const temporary=endpoint=>endpoint.hostname.endsWith('.trycloudflare.com');
function whipEndpoint(text){
 try{
  const endpoint=new URL(new URLSearchParams(new URL(text).hash.slice(1)).get('whip'));
  return endpoint.protocol==='https:'?endpoint.href:undefined;
 }catch{}
}
async function scan(){
 if(changing||publishing||scanning||peer)return;
 if(track()?.readyState!=='live')await openCamera();
 if(track()?.readyState!=='live')return;
 scanning=true;buttons();phase('scan');streamStatus('Looking for the QR code shown by KiCad MCP…');
 let endpoint;
 try{
  const read=await qrReader();const video=$('preview');
  while(scanning&&(changing||track()?.readyState==='live')){
   if(!changing&&video.videoWidth)endpoint=(await read(video)).map(whipEndpoint).find(Boolean);
   if(endpoint)break;
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  if(!scanning)endpoint=undefined;
 }catch(e){streamStatus(e.message)}
 finally{scanning=false;phase();buttons()}
 if(endpoint){$('endpoint').value=endpoint;await publish();}
}
async function disconnect(){
 const old=peer;peer=undefined;old?.close();
 const url=sessionUrl;sessionUrl=undefined;if(url)try{await fetch(url,{method:'DELETE',signal:AbortSignal.timeout(5000)});}catch{}
 phase();streamStatus('Disconnected.');buttons();
}
// The receiver answered over the internet, but the video goes to it over the local network.
async function unreachable(pc){
 if(peer!==pc)return;
 await disconnect();
 phase('unreachable');
}
async function publish(){
 if(changing||publishing||scanning||peer)return;
 if(!$('endpoint').value)return scan();
 if(track()?.readyState!=='live'){
  await openCamera();
  if(track()?.readyState!=='live'||publishing||peer)return;
 }
 publishing=true;buttons();phase('connecting');streamStatus('Connecting…');
 let endpoint;
 try{
 endpoint=new URL($('endpoint').value);
 if(endpoint.protocol!=='https:')throw Error('An HTTPS endpoint is required.');
 const pc=new RTCPeerConnection();peer=pc;
 // Component markings need every pixel: under load drop frames, not resolution. KiCad MCP looks at 5
 // frames a second; sending few more leaves the Wi-Fi room, as a lost packet spoils the picture.
 track().contentHint='detail';
 const {sender}=pc.addTransceiver(track(),{direction:'sendonly',streams:[stream],sendEncodings:[{maxBitrate:8_000_000,maxFramerate:10}]});
 try{await sender.setParameters({...sender.getParameters(),degradationPreference:'maintain-resolution'});}catch{}
 pc.onconnectionstatechange=()=>{
  if(peer!==pc)return;
  if(pc.connectionState==='failed')unreachable(pc);
  else{phase(pc.connectionState==='connected'?'live':'connecting');streamStatus('WebRTC: '+pc.connectionState);}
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
 if(!temporary(endpoint))try{localStorage.setItem(endpointStorageKey,endpoint.href);}catch{}
 streamStatus('WebRTC: '+pc.connectionState);
 setTimeout(()=>{if(pc.connectionState!=='connected')unreachable(pc);},12000);
 }catch(e){
  await disconnect();
  if(endpoint&&temporary(endpoint)){$('endpoint').value='';streamStatus(e.message+' Press Publish to scan the QR code again.');}
  else streamStatus(e.message);
 }
 finally{publishing=false;buttons()}
}
async function stop(){
 scanning=false;
 await disconnect();stream?.getTracks().forEach(t=>t.stop());stream=undefined;$('preview').srcObject=null;controls();status('Camera stopped.');buttons();
}
export function initialize(){
 const suppliedEndpoint=new URLSearchParams(location.hash.slice(1)).get('whip');
 if(suppliedEndpoint){
  $('endpoint').value=suppliedEndpoint;
 }else{
  try{$('endpoint').value=localStorage.getItem(endpointStorageKey)??'';}catch{}
 }
 alive=true;$('start').onclick=()=>openCamera();$('camera').onchange=e=>openCamera(e.target.value);
 $('stop').onclick=stop;$('snapshot').onclick=snapshot;$('filter').onchange=e=>$('preview').style.filter=e.target.value;
 $('publish').onclick=publish;$('scan').onclick=scan;$('disconnect').onclick=disconnect;buttons();
}
export async function dispose(){alive=false;await stop();}
