// Ô nhập số tiền: tự thêm dấu chấm ngăn cách hàng nghìn khi gõ (1000 → 1.000, 10000 → 10.000).
// Áp cho mọi ô inputmode="numeric", trừ ô mã (MCC, số tài khoản, số món). Ô đang có chữ (50k, 1tr) thì để nguyên.
(function () {
  const NO = new Set(['eMcc', 'uMcc', 'uTruMcc', 'aSo', 'vMon']);
  const ok = el => el && el.tagName === 'INPUT' && el.getAttribute('inputmode') === 'numeric' && !NO.has(el.id) && !el.hasAttribute('data-notien');
  const fmt = s => { const neg = /^\s*[-−]/.test(s), d = s.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); return (neg ? '-' : '') + d.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  document.addEventListener('input', e => {
    const el = e.target; if (!ok(el)) return; const v = el.value; if (!/^\s*[-−]?[\d.\s]*$/.test(v)) return;
    const pos = el.selectionStart == null ? v.length : el.selectionStart, right = v.slice(pos).replace(/\D/g, '').length, nv = fmt(v); if (nv === v) return;
    el.value = nv; let i = nv.length; for (let c = 0; c < right && i > 0;) { i--; if (/\d/.test(nv[i])) c++; }
    try { el.setSelectionRange(i, i); } catch (er) { }
  }, true);
})();
