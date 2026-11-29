// lib/mediavol.js -- PHONE VOLUME FIX (Joe 1128: "audio was blaring and seemingly multiple tracks playing at once").
//
// ROOT CAUSE: on iPhone / iPad (WebKit on iOS) HTMLMediaElement.volume is READ-ONLY -- every write is ignored and it reads 1.
//   The game's music model is "every bed loops, muted, and we crossfade by .volume" (side.html Music: title / bees / queens /
//   mode-select beds; table_temp_engine + lib/attract.js the same), and every cue/SFX clone sets .volume too. On a phone that
//   meant all four beds played at FULL volume at once from the first tap, with each cue stacked on top at full volume.
//   Desktop browsers honour .volume, which is why every desktop gate stayed green.
//
// FIX: where .volume cannot be written, each <audio> is routed through Web Audio (MediaElementSource -> Gain -> speakers) the
//   first time it plays, and .volume reads/writes that gain. The page code is unchanged: it keeps writing .volume and now gets
//   what it asked for. Browsers that honour .volume (desktop, Android Chrome) are untouched by this file.
//   window.HTMV = { locked, ctx(), resume() }: locked = this browser ignores .volume (the shim is active).
(function () {
  if (window.HTMV) return;
  var P = window.HTMLMediaElement && HTMLMediaElement.prototype, C = window.AudioContext || window.webkitAudioContext;
  var locked = false;
  try { var t = document.createElement('audio'); t.volume = 0.5; locked = Math.abs(t.volume - 0.5) > 0.01; } catch (e) {}
  // 1129: newer iOS can READ BACK a written .volume yet still ignore it, so the probe alone missed it (Joe heard every bed at once).
  //   Any iPhone / iPad (incl. iPadOS posing as a Mac) is treated as locked; routing through a gain is harmless where .volume works.
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (IOS) locked = true;
  var ac = null;
  function ctx() { if (!ac && C) { try { ac = new C(); } catch (e) { ac = null; } } return ac; }
  function resume() { if (ac && ac.state !== 'running' && ac.state !== 'closed') { try { var p = ac.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} } }
  window.HTMV = { locked: locked && !!C && !!P, ctx: ctx, resume: resume };
  if (!window.HTMV.locked) return;
  var VOL = Object.getOwnPropertyDescriptor(P, 'volume');
  function wire(el) {
    if (el.__htSrc) { if (!el.__htOn) { try { el.__htSrc.connect(el.__htGain); el.__htGain.connect(ac.destination); el.__htOn = true; } catch (e) {} } return; }
    if (!ctx()) return;
    try {
      var s = ac.createMediaElementSource(el), g = ac.createGain();   // once per element (the API allows one source per element)
      g.gain.value = el.__htV == null ? 1 : el.__htV;
      s.connect(g); g.connect(ac.destination);
      el.__htSrc = s; el.__htGain = g; el.__htOn = true;
      // a finished one-shot (every SFX/cue is a fresh clone) lets go of the graph so hundreds of slaps don't pile up;
      //   a replay (bed loop restart) reconnects the same nodes above.
      el.addEventListener('ended', function () { if (el.loop) return; try { s.disconnect(); g.disconnect(); } catch (e) {} el.__htOn = false; });
    } catch (e) {}
  }
  Object.defineProperty(P, 'volume', { configurable: true, enumerable: VOL ? VOL.enumerable : true,
    get: function () { return this.__htV == null ? 1 : this.__htV; },
    set: function (v) { v = +v; if (!(v >= 0)) v = 0; if (v > 1) v = 1; this.__htV = v; if (this.__htGain) this.__htGain.gain.value = v; } });
  var play = P.play;
  P.play = function () { wire(this); resume(); return play.apply(this, arguments); };
  // iOS only lets an AudioContext start inside a gesture; touchend / click are the ones it honours (touchstart is not, on iOS 9+)
  ['touchend', 'pointerup', 'click', 'keydown', 'touchstart', 'mousedown'].forEach(function (ev) { addEventListener(ev, resume, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) resume(); });   // back from the lock screen / app switcher
})();
