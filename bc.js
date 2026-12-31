// Báo cáo nhiều tab: Tháng (có sẵn trong app.js) và các tab ở bc-*.js. Mỗi tệp tab gọi BC.reg(id, nhãn, thứ tự, ve).
// ve(ctx) trả về HTML; ctx = { all, ym, today, srcs, rules, S (window.SO), H (BAO.h), mShort, short }.
// Bấm phần tử có data-bcat="Danh mục" thì app mở Giao dịch lọc theo danh mục đó (như tab Tháng).
(function () {
  const KEY = 'sothuchi.bc.tab', tabs = [{ id: 'thang', ten: 'Tháng', o: 0, ve: null }];
  let cur = 'thang'; try { cur = localStorage.getItem(KEY) || 'thang'; } catch (e) { }
  window.BC = {
    reg(id, ten, o, ve) { const i = tabs.findIndex(t => t.id === id); const t = { id, ten, o, ve }; i >= 0 ? tabs[i] = t : tabs.push(t); tabs.sort((a, b) => a.o - b.o); },
    tabs: () => tabs.slice(),
    cur: () => tabs.some(t => t.id === cur) ? cur : 'thang',
    chon(id) { cur = id; try { localStorage.setItem(KEY, id); } catch (e) { } },
    ve(id, ctx) { const t = tabs.find(x => x.id === id); if (!t || !t.ve) return ''; try { return t.ve(ctx); } catch (e) { console.error(e); return '<p class="empty">Chưa vẽ được báo cáo này. Tải lại trang giúp nhé.</p>'; } },
  };
})();
// Chân trang mọi màn: số phiên bản đang chạy, để biết máy đã nhận bản mới chưa. Đặt ngay trong phần thân (trước khoảng chừa cho thanh menu)
addEventListener('DOMContentLoaded', () => {
  const m = document.querySelector('script[src^="app.js?v="]'), v = m ? m.getAttribute('src').split('v=')[1] : ''; if (!v) return;
  document.querySelectorAll('section.view').forEach(sec => { const b = sec.querySelector('.body'); if (!b || sec.querySelector('.verF')) return; const p = document.createElement('p'); p.className = 'verF'; p.textContent = 'Sổ thu chi · phiên bản ' + v; b.after(p); });
});
