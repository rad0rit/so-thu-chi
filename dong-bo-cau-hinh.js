// Cấu hình đồng bộ nhiều máy. DIA_CHI: địa chỉ Cloudflare Worker sau khi chủ app triển khai (vd. https://so-thu-chi.ten-ban.workers.dev).
// Để rỗng thì đồng bộ tắt, sổ chạy như cũ. Người dùng cũng có thể điền ở Cài đặt → Đồng bộ nhiều máy (chỉ lưu trên máy đó, khóa dongbo.url).
// Miền khác *.workers.dev thì phải thêm vào connect-src trong thẻ Content-Security-Policy của index.html.
(() => {
  const DIA_CHI = '';
  const K = 'dongbo.url'; // dong-bo.js đọc khóa này trước, rồi tới window.DONGBO_URL
  const chuan = url => {
    const s = String(url || '').trim(); if (!s) return '';
    let u; try { u = new URL(s); } catch (e) { throw new Error('Địa chỉ máy chủ chưa đúng. Ví dụ: https://so-thu-chi.ten-ban.workers.dev'); }
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) throw new Error('Địa chỉ máy chủ phải bắt đầu bằng https:// và không có phần sau dấu ? hay #.');
    return (u.origin + u.pathname).replace(/\/+$/, '');
  };
  const rieng = () => { try { return localStorage.getItem(K) || ''; } catch (e) { return ''; } };
  window.DONGBO_URL = DIA_CHI;
  window.DONG_BO_CAU_HINH = {
    DIA_CHI, chuan,
    rieng: () => !!rieng(),
    diaChi() { try { return chuan(rieng() || DIA_CHI); } catch (e) { return ''; } },
    datDiaChi(url) {
      const s = chuan(url);
      try { window.DongBo && DongBo.datUrl ? DongBo.datUrl(s) : localStorage.setItem(K, s); if (!s) localStorage.removeItem(K); } catch (e) { throw new Error('Máy hết chỗ lưu nên chưa lưu được địa chỉ.'); }
      return this.diaChi();
    }
  };
})();
