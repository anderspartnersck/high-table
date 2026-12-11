/* netlink.js — PHONES HEAD TO HEAD (Joe 1211: "a head to head connected 2 player version with nearby phones on the same wifi").
   A WebRTC data link between two browsers on one Wi-Fi, paired by two QR codes. No server, no accounts, nothing stored:
     HOST  makes an OFFER  -> shown as a QR that is a LINK to link.html (the guest's camera app opens it)
     GUEST makes an ANSWER -> shown as a QR the host scans in the page (lib/vendor/jsQR.js)
   Codes = the session description, deflated + base64url (CompressionStream). The link is encrypted end to end (DTLS);
   with no STUN server the phones only find each other on the local network (mDNS host candidates hide the real IPs).
   Two channels: 'fast' (unordered, no retransmits: the 60 Hz state + P2's input, the newest wins) and 'sure' (reliable:
   start / keys / anything that must arrive). The API mirrors a BroadcastChannel: link.postMessage(m) + link.onmessage({data}). */
(function(){
  'use strict';
  var FAST={st:1,'in':1};   // message kinds that ride the unreliable channel
  function b64u(buf){ var s='', b=new Uint8Array(buf); for(var i=0;i<b.length;i++) s+=String.fromCharCode(b[i]); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
  function unb64u(t){ t=t.replace(/-/g,'+').replace(/_/g,'/'); while(t.length%4) t+='='; var s=atob(t), b=new Uint8Array(s.length); for(var i=0;i<s.length;i++) b[i]=s.charCodeAt(i); return b; }
  async function pipe(bytes, stream){ var r=new Blob([bytes]).stream().pipeThrough(stream); return new Uint8Array(await new Response(r).arrayBuffer()); }
  // pack: {sdp, ...extra} -> short text. Only the lines a data-channel session needs are kept (no audio/video), then deflated.
  function trimSDP(sdp){ return sdp.split(/\r?\n/).filter(function(l){ return l && !/^a=(extmap|rtcp-fb|ssrc|msid|ice-options:trickle$)/.test(l); }).join('\r\n')+'\r\n'; }
  async function pack(obj){ var o={}; for(var k in obj) o[k]=obj[k]; if(o.sdp) o.sdp=trimSDP(o.sdp);
    return b64u(await pipe(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('deflate-raw'))); }
  async function unpack(text){ if(typeof text!=='string' || !/^[A-Za-z0-9_-]{20,4000}$/.test(text)) throw new Error('not a High Table code');
    var o=JSON.parse(new TextDecoder().decode(await pipe(unb64u(text), new DecompressionStream('deflate-raw'))));
    if(!o || typeof o.sdp!=='string' || (o.type!=='offer'&&o.type!=='answer')) throw new Error('not a High Table code'); return o; }
  function gathered(pc, ms){ return new Promise(function(res){ if(pc.iceGatheringState==='complete') return res();
    var t=setTimeout(res, ms||2500); pc.addEventListener('icegatheringstatechange',function(){ if(pc.iceGatheringState==='complete'){ clearTimeout(t); res(); } }); }); }
  function wire(pc, link){ var ch={}, open=0;
    function hook(c){ ch[c.label]=c; c.onopen=function(){ if(++open===2 && link.onopen) link.onopen(); };
      c.onclose=function(){ if(link.onclose) link.onclose(); };
      c.onmessage=function(e){ var m; try{ m=JSON.parse(e.data); }catch(_){ return; } if(m && typeof m==='object' && link.onmessage) link.onmessage({data:m}); }; }
    link._hook=hook;
    link.postMessage=function(m){ var c=(m&&FAST[m.t])?ch.fast:ch.sure; if(c && c.readyState==='open'){ try{ c.send(JSON.stringify(m)); }catch(_){} } };
    link.close=function(){ try{ pc.close(); }catch(_){} };
    pc.addEventListener('connectionstatechange',function(){ link.state=pc.connectionState; if(link.onstate) link.onstate(pc.connectionState);
      if((pc.connectionState==='failed'||pc.connectionState==='disconnected') && link.onclose) link.onclose(); });
    return hook; }
  var CFG={iceServers:[]};   // on purpose: local network only, nothing leaves the Wi-Fi
  // HOST: returns {link, code (promise of the offer text), accept(answerText)}
  function host(extra){ var pc=new RTCPeerConnection(CFG), link={state:'new'}, hook=wire(pc,link);
    hook(pc.createDataChannel('fast',{ordered:false,maxRetransmits:0})); hook(pc.createDataChannel('sure',{ordered:true}));
    var code=(async function(){ await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
      var o={type:'offer',sdp:pc.localDescription.sdp}; for(var k in (extra||{})) o[k]=extra[k]; return pack(o); })();
    return { link:link, code:code, accept:async function(text){ var o=await unpack(text); if(o.type!=='answer') throw new Error('that is the host code, not the answer');
      await pc.setRemoteDescription({type:'answer',sdp:o.sdp}); } }; }
  // GUEST: from the host's offer text -> {link, code (promise of the answer text), info (the host's extras)}
  async function guest(text){ var o=await unpack(text); if(o.type!=='offer') throw new Error('that is an answer code: scan the HOST');
    var pc=new RTCPeerConnection(CFG), link={state:'new'}, hook=wire(pc,link);
    pc.ondatachannel=function(e){ hook(e.channel); };
    await pc.setRemoteDescription({type:'offer',sdp:o.sdp}); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc);
    var info={}; for(var k in o) if(k!=='sdp'&&k!=='type') info[k]=o[k];
    return { link:link, info:info, code:pack({type:'answer',sdp:pc.localDescription.sdp}) }; }
  var ok=!!(window.RTCPeerConnection && window.CompressionStream && window.DecompressionStream);
  window.HTNet={ ok:ok, host:host, guest:guest, pack:pack, unpack:unpack };
})();
