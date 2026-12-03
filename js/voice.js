/* Optional voice: Deepgram streaming speech-to-text in, Aura-2 text-to-speech out.
   Both are browser WebSockets to api.deepgram.com, authenticated with the Sec-WebSocket-Protocol
   header as Deepgram documents for client-side apps:
   https://developers.deepgram.com/docs/using-the-sec-websocket-protocol
   The key lives in a JS variable in app.js for this tab only. Nothing is stored or sent anywhere else. */
(function (root) {
  "use strict";
  var HOST = "wss://api.deepgram.com";
  // local QC only: a page served from localhost may point at a local mock server via ?dgmock=port
  try {
    var mock = new URLSearchParams(location.search).get("dgmock");
    if (mock && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^\d{2,5}$/.test(mock)) HOST = "ws://127.0.0.1:" + mock;
  } catch (e) { /* not in a browser */ }

  // API key -> ["token", key]; a temporary JWT from /v1/auth/grant -> ["bearer", jwt]
  function protocols(key) { return /^eyJ/.test(key) ? ["bearer", key] : ["token", key]; }

  // AudioWorklet that downsamples the mic to 16 kHz mono 16-bit PCM
  var WORKLET = [
    "class Pcm16 extends AudioWorkletProcessor {",
    "  constructor(){ super(); this.ratio = sampleRate / 16000; this.buf = []; this.acc = 0; this.n = 0; this.pos = 0; }",
    "  process(inputs){ var ch = inputs[0] && inputs[0][0]; if (!ch) return true;",
    "    for (var i = 0; i < ch.length; i++) { this.acc += ch[i]; this.n++; this.pos++;",
    "      if (this.pos >= this.ratio) { this.pos -= this.ratio; var v = Math.max(-1, Math.min(1, this.acc / this.n));",
    "        this.buf.push(v < 0 ? v * 0x8000 : v * 0x7fff); this.acc = 0; this.n = 0; } }",
    "    if (this.buf.length >= 1600) { var out = Int16Array.from(this.buf); this.buf = []; this.port.postMessage(out.buffer, [out.buffer]); }",
    "    return true; } }",
    "registerProcessor('pcm16', Pcm16);"
  ].join("\n");

  function listen(key, h) {
    var stopped = false, ws, ctx, stream, node, finals = [], sent = false, opened = false, errored = false;
    function state(s) { h.onState && h.onState(s); }
    function finish() {
      if (sent) return; sent = true;
      var text = finals.join(" ").trim();
      cleanup();
      h.onFinal && h.onFinal(text);
    }
    function cleanup() {
      stopped = true;
      try { node && node.disconnect(); } catch (e) {}
      try { stream && stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { ctx && ctx.close(); } catch (e) {}
      try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ type: "CloseStream" })); ws.close(); } } catch (e) {}
      state("idle");
    }
    state("connecting");
    var url = HOST + "/v1/listen?model=nova-3&language=en&encoding=linear16&sample_rate=16000&channels=1" +
      "&smart_format=true&interim_results=true&endpointing=400&utterance_end_ms=1200";
    try { ws = new WebSocket(url, protocols(key)); } catch (e) { h.onError && h.onError("Could not open the connection: " + e.message); state("idle"); return function () {}; }
    ws.binaryType = "arraybuffer";
    ws.onopen = function () {
      opened = true;
      navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
        .then(function (s) {
          if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
          stream = s; ctx = new (window.AudioContext || window.webkitAudioContext)();
          var url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
          return ctx.audioWorklet.addModule(url).then(function () {
            node = new AudioWorkletNode(ctx, "pcm16");
            node.port.onmessage = function (e) { if (ws.readyState === 1) ws.send(e.data); };
            ctx.createMediaStreamSource(stream).connect(node);
            state("listening");
          });
        })
        .catch(function (e) { h.onError && h.onError("Microphone not available: " + e.message); cleanup(); });
    };
    ws.onmessage = function (e) {
      if (typeof e.data !== "string") return;
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === "Results") {
        var t = (m.channel && m.channel.alternatives && m.channel.alternatives[0] && m.channel.alternatives[0].transcript) || "";
        if (m.is_final && t) finals.push(t);
        h.onInterim && h.onInterim((finals.join(" ") + " " + (m.is_final ? "" : t)).trim());
        if (m.speech_final && finals.length) finish();
      } else if (m.type === "UtteranceEnd" && finals.length) finish();
    };
    ws.onerror = function () {
      if (stopped) return; errored = true;
      h.onError && h.onError(opened ? "The connection to Deepgram dropped." : "Deepgram refused the connection. Check the key or token (temporary tokens expire after their TTL).");
    };
    ws.onclose = function (e) {
      if (!sent && !stopped && !errored && e.code !== 1000) h.onError && h.onError("Connection closed (" + e.code + (e.reason ? ": " + e.reason : "") + ").");
      if (!sent) { stopped = true; state("idle"); }
    };
    return function stop() { if (finals.length) finish(); else cleanup(); };
  }

  // Aura-2 over the /v1/speak WebSocket: send text, receive 24 kHz linear16 audio, play it
  function speak(key, text, onState) {
    return new Promise(function (resolve, reject) {
      var ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
      var at = ctx.currentTime + 0.05, got = false;
      var ws = new WebSocket(HOST + "/v1/speak?model=aura-2-thalia-en&encoding=linear16&sample_rate=24000", protocols(key));
      ws.binaryType = "arraybuffer";
      onState && onState("speaking");
      ws.onopen = function () {
        ws.send(JSON.stringify({ type: "Speak", text: text }));
        ws.send(JSON.stringify({ type: "Flush" }));
      };
      ws.onmessage = function (e) {
        if (typeof e.data === "string") {
          var m; try { m = JSON.parse(e.data); } catch (x) { return; }
          if (m.type === "Flushed") {
            try { ws.send(JSON.stringify({ type: "Close" })); } catch (x) {}
            var wait = Math.max(0, (at - ctx.currentTime) * 1000) + 100;
            setTimeout(function () { ctx.close(); onState && onState("idle"); resolve(); }, wait);
          }
          return;
        }
        var pcm = new Int16Array(e.data), f = new Float32Array(pcm.length);
        for (var i = 0; i < pcm.length; i++) f[i] = pcm[i] / 0x8000;
        if (!f.length) return;
        got = true;
        var buf = ctx.createBuffer(1, f.length, 24000); buf.copyToChannel(f, 0);
        var src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
        at = Math.max(at, ctx.currentTime); src.start(at); at += buf.duration;
      };
      ws.onerror = function () { onState && onState("idle"); try { ctx.close(); } catch (x) {} reject(new Error("Text-to-speech connection refused.")); };
      ws.onclose = function () { if (!got) { onState && onState("idle"); resolve(); } };
    });
  }

  root.AP_VOICE = { listen: listen, speak: speak, host: function () { return HOST; } };
})(this);
