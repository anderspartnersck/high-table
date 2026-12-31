/* VICTORY FILMS (Joe 1230: "lets use them for all versions of the game when its a queens or bees victory").
   BEEAT DOWN / THE QUEENS' TABLE play once, full screen, over the winning goal; then the normal result card.
   Joe 1230: only on the TEAM tables (both Rivalry ends, the Honey Hole, the Throne) and only for the bees / queens knockers.
   Render only: it never touches the sim. sync() is called every frame; skip() eats a press while a film is up, so a press can't start a rematch by accident.
   Films: sprites/victory/{bees,queens}.mp4 (tools/render_jumbo_flux.py). Loaded once play starts; if a film can't load or play, the result card simply shows.
   Off for reduced-motion users and automated browsers (?film turns it on for a test, ?nofilm turns it off). */
window.HTVIC=(function(){
  var q=new URLSearchParams(location.search), calm=false; try{ calm=matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  var OFF=!q.has('film')&&(q.has('nofilm')||q.has('demo')||navigator.webdriver||calm);
  var SRC={bees:'sprites/victory/bees.mp4',queens:'sprites/victory/queens.mp4'}, HOME={bee:1,queens:1,bees:1,throne:1,rivalry:1,throneuv:1}, DELAY=700, HOLD=1100, CAP=7000;
  var url={}, asked=false, box=null, vid=null, was=false, up=false, t0=0, timer=0, cap=0;
  function load(){ if(asked||OFF) return; asked=true;
    Object.keys(SRC).forEach(function(k){ fetch(SRC[k]).then(function(r){ if(!r.ok) throw 0; return r.blob(); }).then(function(b){ url[k]=URL.createObjectURL(new Blob([b],{type:'video/mp4'})); }).catch(function(){ if(location.protocol==='file:') url[k]=SRC[k]; }); }); }   // whole file, not byte ranges: the offline worker can keep it
  function make(){ box=document.createElement('div'); box.setAttribute('aria-hidden','true');
    box.style.cssText='position:fixed;inset:0;z-index:15;background:#020206;display:none;opacity:0;transition:opacity .22s;pointer-events:none';
    vid=document.createElement('video'); vid.muted=true; vid.defaultMuted=true; vid.playsInline=true; vid.setAttribute('muted',''); vid.setAttribute('playsinline',''); vid.preload='auto';
    vid.style.cssText='width:100%;height:100%;object-fit:contain;display:block'; vid.addEventListener('ended',stop); vid.addEventListener('error',stop);
    box.appendChild(vid); document.body.appendChild(box); }
  function show(team){ if(!up) return; if(!url[team]){ up=false; return; } if(!box) make();
    vid.src=url[team]; box.dataset.team=team; box.style.display='block'; void box.offsetWidth; box.style.opacity='1';
    var p=vid.play(); if(p&&p.catch) p.catch(function(){ if(up) stop(); }); cap=setTimeout(stop,CAP); }
  function stop(){ up=false; clearTimeout(timer); clearTimeout(cap); if(!box) return; box.style.opacity='0'; try{ vid.pause(); }catch(e){} setTimeout(function(){ if(!up) box.style.display='none'; },240); }
  function sync(win,team,playing){ if(OFF) return; if(playing) load();
    if(win&&!was){ was=true; if(team&&SRC[team]&&url[team]){ up=true; t0=performance.now(); timer=setTimeout(function(){ show(team); },DELAY); } }
    else if(!win&&was){ was=false; if(up) stop(); } }
  function skip(){ if(!up) return false; if(performance.now()-t0>HOLD) stop(); return true; }
  return {home:function(t){ return !!HOME[t]; }, sync:sync, skip:skip, on:function(){ return up; }, ready:function(){ return !!(url.bees&&url.queens); }, video:function(){ return vid; }};
})();
