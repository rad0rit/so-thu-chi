// Nhận giọng nói tiếng Việt, viết để chịu được lỗi của Safari trên iPhone: lần nghe thứ hai, thứ ba có thể
// báo "đã bắt đầu" rồi im luôn, không trả chữ, không báo lỗi, không kết thúc (bugs.webkit.org 321436).
// Vì vậy không bao giờ tin trình duyệt sẽ tự kết thúc: mọi phiên đều có đồng hồ canh riêng.
//   const v = createVoice({ onState, onText });  v.start(); await v.stop(); v.cancel();
//   onState(state, reason): 'opening' đang mở · 'listening' micro đã chạy · 'hearing' đã nghe ra chữ · 'idle' đã dừng
//     reason khi idle: 'done' có chữ · 'silent' không nghe thấy gì · 'stalled' micro kẹt · 'denied' · 'blocked' · 'network' · 'error' · 'cancel'
//   onText(text, isFinal): toàn bộ chữ của phiên này, luôn thay cho lần trước
(function (root) {
  root.createVoice = function ({ onState, onText, lang = 'vi-VN', time = {} }) {
    const R = root.SpeechRecognition || root.webkitSpeechRecognition; if (!R) return null;
    const T = { open: 4000, first: 7000, quiet: 2200, max: 30000, stop: 900, rest: 280, ...time };
    let rec = null, run = null, freeAt = 0, sid = 0;

    const fresh = () => { if (rec) { const o = rec; rec = null; o.onstart = o.onaudiostart = o.onspeechstart = o.onresult = o.onerror = o.onend = null; try { o.abort(); } catch (e) { } } };
    const set = (s, st, why) => { if (run === s && s.state !== st) { s.state = st; onState(st, why); } };
    const arm = (s, k, ms, f) => { clearTimeout(s[k]); s[k] = setTimeout(() => run === s && f(), ms); };
    const clear = s => ['tOpen', 'tFirst', 'tQuiet', 'tMax', 'tStop', 'tRest'].forEach(k => clearTimeout(s[k]));

    // Kết thúc đúng một lần cho mỗi phiên, dù trình duyệt có báo hay không
    function finish(s, why, broken) {
      if (run !== s) return; run = null; clear(s); freeAt = Date.now() + T.rest;
      if (broken) fresh(); // bộ nhận đã kẹt: bỏ hẳn, lần sau tạo bộ mới
      if (s.text && why !== 'cancel') onText(s.text, true);
      const r = s.text && why !== 'cancel' ? 'done' : why;
      onState('idle', r); s.done.forEach(f => f(r));
    }
    function open(s) {
      if (run !== s) return;
      const x = rec = rec || new R(); x.lang = lang; x.interimResults = true; x.continuous = false; x.maxAlternatives = 1;
      const mine = f => e => { if (run === s && rec === x) f(e); };
      x.onstart = mine(() => { s.started = true; clearTimeout(s.tOpen); set(s, 'listening'); arm(s, 'tFirst', T.first, () => stalled(s)); });
      x.onaudiostart = x.onspeechstart = mine(() => { s.audio = true; });
      x.onresult = mine(e => {
        clearTimeout(s.tFirst); const t = [...e.results].map(r => r[0].transcript.trim()).join(' ').replace(/\s+/g, ' ').trim();
        if (!t) return; s.text = t; set(s, 'hearing'); onText(t, false);
        // Safari hay giữ phiên mở mãi sau khi đã ra chữ: im một lúc thì tự chốt
        arm(s, 'tQuiet', T.quiet, () => stop(s));
      });
      x.onerror = mine(e => {
        const c = e.error;
        if (c === 'not-allowed') return finish(s, 'denied', true);
        if (c === 'service-not-allowed' || c === 'language-not-supported') return finish(s, 'blocked', true);
        if (c === 'network') return finish(s, 'network', true);
        if (c === 'no-speech') return finish(s, 'silent');
        if (c === 'aborted' && s.stopping) return;
        s.failed = true;
      });
      x.onend = mine(() => {
        if (s.text || s.stopping) return finish(s, 'silent');
        // Đóng ngay khi chưa nghe được gì: thử lại một lần bằng bộ mới
        if ((s.failed || !s.started || Date.now() - s.at < 1200) && !s.retried) return again(s);
        finish(s, s.failed ? 'error' : 'silent', s.failed);
      });
      s.at = Date.now();
      try { x.start(); } catch (e) { return s.retried ? finish(s, 'error', true) : again(s); } // còn kẹt phiên cũ
      arm(s, 'tOpen', T.open, () => stalled(s));
    }
    function again(s) { s.retried = true; s.started = s.failed = s.audio = false; clearTimeout(s.tOpen); clearTimeout(s.tFirst); fresh(); s.state = ''; set(s, 'opening'); arm(s, 'tRest', T.rest, () => open(s)); }
    function stalled(s) { s.retried || s.started ? finish(s, 'stalled', true) : again(s); }
    function stop(s) {
      if (run !== s || s.stopping) return; s.stopping = true; clearTimeout(s.tFirst); clearTimeout(s.tQuiet);
      if (!rec || !s.started) return finish(s, 'cancel', true);
      try { rec.stop(); } catch (e) { return finish(s, 'silent', true); }
      arm(s, 'tStop', T.stop, () => finish(s, 'silent', true)); // không thấy trả lời thì tự đóng
    }
    const api = {
      get active() { return !!run; },
      // Gọi thẳng trong cú chạm của người dùng. Phiên trước vừa đóng thì chờ micro nhả ra rồi mới mở.
      start() {
        if (run) return;
        const s = run = { id: ++sid, text: '', state: '', done: [] }; set(s, 'opening');
        arm(s, 'tMax', T.max, () => stop(s));
        const wait = freeAt - Date.now(); wait > 0 ? arm(s, 'tRest', wait, () => open(s)) : open(s);
      },
      // Chờ những chữ cuối, tối đa T.stop
      stop() { const s = run; return s ? new Promise(r => { s.done.push(r); stop(s); }) : Promise.resolve('idle'); },
      cancel() { if (run) finish(run, 'cancel', true); },
    };
    // Khóa máy hoặc chuyển app thì micro bị hệ thống lấy lại mà không báo
    const gone = () => { if (root.document.hidden) { api.cancel(); fresh(); } };
    if (root.document) { root.document.addEventListener('visibilitychange', gone); root.addEventListener('pagehide', () => { api.cancel(); fresh(); }); }
    return api;
  };
})(typeof window === 'undefined' ? globalThis : window);
