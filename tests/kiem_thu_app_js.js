// kiem_thu_app_js.js — Kiểm thử hẹn giờ và giữ-phần-trả-lời-dở của app.js. Chạy: node kiem_thu_app_js.js
// Cắt ĐÚNG đoạn code thật trong app.js ra chạy với đồng hồ giả (fake timer), không cần trình duyệt.
const fs = require('fs'); // Đọc file.
const vm = require('vm'); // Chạy code trong "hộp cát" riêng.
const path = require('path'); // Ghép đường dẫn.

const nguon = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8'); // Nội dung app.js bản đã vá.
let dat = 0, hong = 0; // Bộ đếm kết quả.
const kiem = (ten, ok) => { ok ? dat++ : hong++; console.log((ok ? '  [ĐẠT] ' : '  [HỎNG] ') + ten); }; // In và đếm một phép kiểm tra.

// ---- Cắt hàm callBackendStreaming thật ra khỏi app.js ----------------------------------
const i0 = nguon.indexOf('async function callBackendStreaming('); // Vị trí bắt đầu hàm.
const i1 = nguon.indexOf('const CLIENT_ID_KEY='); // Vị trí ngay sau hàm.
if (i0 < 0 || i1 < 0) { console.log('  [HỎNG] không tìm thấy callBackendStreaming'); process.exit(1); } // Báo lỗi sớm.
const maHam = nguon.slice(i0, i1); // Mã nguồn của hàm.

// ---- Đồng hồ giả: ghi lại hẹn giờ thay vì chờ thật ------------------------------------
function taoMoiTruong(kichBan) { // kichBan = các gói dữ liệu mà "server giả" sẽ gửi.
  const hen = new Map(); // id -> {ms, fn, hoatDong}
  let dem = 0; // Bộ đếm id.
  const setTimeoutGia = (fn, ms) => { const id = ++dem; hen.set(id, { ms, fn, hoatDong: true }); return id; }; // Đặt hẹn giờ giả.
  const clearTimeoutGia = (id) => { const t = hen.get(id); if (t) t.hoatDong = false; }; // Hủy hẹn giờ giả.
  const dangCho = () => [...hen.values()].filter(t => t.hoatDong); // Các hẹn giờ còn sống.
  const kich = (ms) => { const t = dangCho().find(x => x.ms === ms); if (t) { t.hoatDong = false; t.fn(); } return !!t; }; // Cho hẹn giờ ms "nổ".
  let tinHieu = null; // AbortSignal của request.
  let daAbortSauKhiXong = false; // Có abort sau khi request xong không.
  let xong = false; // Request đã kết thúc chưa.
  const authFetch = async (url, opts) => { // Fetch giả.
    tinHieu = opts.signal; // Giữ tín hiệu hủy.
    tinHieu.addEventListener('abort', () => { if (xong) daAbortSauKhiXong = true; }); // Ghi nhận abort muộn.
    let i = 0; // Vị trí gói đang đọc.
    return { ok: true, body: { getReader: () => ({ read: () => { // Trình đọc giả.
      if (i < kichBan.length) { const g = kichBan[i++]; return Promise.resolve({ done: false, value: Buffer.from(g) }); } // Gửi gói kế tiếp.
      if (kichBan.stall) { // Server im lặng: chỉ kết thúc khi bị abort (giống fetch thật).
        return new Promise((_, tuChoi) => { const e = new Error('aborted'); e.name = 'AbortError'; tinHieu.addEventListener('abort', () => tuChoi(e)); }); // Ném AbortError khi bị hủy.
      }
      return Promise.resolve({ done: true }); // Hết dữ liệu bình thường.
    } }) } };
  };
  const sandbox = { setTimeout: setTimeoutGia, clearTimeout: clearTimeoutGia, AbortController, TextDecoder, Intl, Date, JSON, Promise, Error, // Các thứ hàm cần.
    authFetch, normalizePersonaPayload21: () => ({}), hanContextEpoch: 0, CHAT_STREAM_ENDPOINT: 'x', memoryEnabled: () => false, clientId: 'c', currentConversationId: null }; // Biến toàn cục giả.
  vm.createContext(sandbox); // Tạo hộp cát.
  vm.runInContext(maHam + '\nthis.callBackendStreaming = callBackendStreaming;', sandbox); // Nạp hàm thật vào hộp cát.
  return { sandbox, dangCho, kich, danhDauXong: () => { xong = true; }, laDaAbortMuon: () => daAbortSauKhiXong, tinHieu: () => tinHieu }; // Trả công cụ test.
}
const dong = (o) => JSON.stringify(o) + '\n'; // Một dòng NDJSON.

(async () => {
  console.log('A. Hẹn giờ trong callBackendStreaming (code thật, đồng hồ giả)');

  // 1) Thành công: không còn hẹn giờ nào, không abort muộn.
  let m = taoMoiTruong([dong({ type: 'meta' }), dong({ type: 'delta', index: 0, text: 'Xin chào' }), dong({ type: 'done', reply: 'Xin chào' })]);
  let kq = await m.sandbox.callBackendStreaming('hi', async () => {}, async () => {}, 90000, {}); // Chạy.
  m.danhDauXong(); // Đánh dấu xong.
  kiem('thành công: không còn hẹn giờ nào sống', m.dangCho().length === 0); // Đã dọn.
  kiem('thành công: tín hiệu abort chưa bị kích hoạt', m.tinHieu().aborted === false && !m.laDaAbortMuon()); // Không hủy nhầm.
  kiem('thành công: trả về nội dung', kq.reply === 'Xin chào' && kq.receivedDelta === true); // Kết quả đúng.

  // 2) Thất bại bằng sự kiện error sau khi đã có chữ: vẫn dọn hết hẹn giờ.
  m = taoMoiTruong([dong({ type: 'delta', index: 0, text: 'Một nửa' }), dong({ type: 'error', error: 'lỗi' })]);
  let loi = null; try { await m.sandbox.callBackendStreaming('hi', async () => {}, async () => {}, 90000, {}); } catch (e) { loi = e; } // Chạy, bắt lỗi.
  kiem('lỗi giữa chừng: ném lỗi isStreamError', !!(loi && loi.isStreamError)); // Lỗi đúng loại.
  kiem('lỗi giữa chừng: không còn hẹn giờ nào sống (kể cả hẹn giờ im lặng)', m.dangCho().length === 0); // Đã dọn trong finally.
  kiem('lỗi giữa chừng: không abort muộn', !m.laDaAbortMuon()); // Không hủy sau khi xong.

  // 3) Chờ chữ đầu tiên: chỉ có hạn tổng 90s, CHƯA có hạn im lặng 60s (kể cả khi đã nhận meta).
  let kichBan = [dong({ type: 'meta' })]; kichBan.stall = true; // Có meta rồi im.
  m = taoMoiTruong(kichBan);
  let p = m.sandbox.callBackendStreaming('hi', async () => {}, async () => {}, 90000, {}).catch(e => e); // Chạy nhưng chưa đợi.
  await new Promise(r => setImmediate(r)); // Cho hàm chạy tới lúc chờ.
  const msDangCho = m.dangCho().map(t => t.ms).sort(); // Các hẹn giờ đang sống.
  kiem('chờ chữ đầu: chỉ có hẹn giờ tổng 90.000ms, chưa có hẹn giờ im lặng', msDangCho.length === 1 && msDangCho[0] === 90000); // Phân biệt đúng.
  m.kich(90000); // Cho hạn tổng nổ.
  loi = await p; // Lấy lỗi.
  kiem('chờ chữ đầu quá hạn: báo isTimeout', !!(loi && loi.isTimeout)); // Lỗi đúng loại.
  kiem('chờ chữ đầu quá hạn: dọn hết hẹn giờ', m.dangCho().length === 0); // Đã dọn.

  // 4) Im lặng sau khi đã có chữ: hạn tổng bị thay bằng hạn im lặng 60s.
  kichBan = [dong({ type: 'delta', index: 0, text: 'Mình nghĩ là' })]; kichBan.stall = true; // Có chữ rồi im.
  m = taoMoiTruong(kichBan);
  p = m.sandbox.callBackendStreaming('hi', async () => {}, async () => {}, 90000, {}).catch(e => e); // Chạy.
  await new Promise(r => setImmediate(r)); // Cho hàm chạy.
  const ms2 = m.dangCho().map(t => t.ms); // Hẹn giờ còn sống.
  kiem('sau khi có chữ: hạn tổng 90s đã tắt, chỉ còn hạn im lặng 60s', ms2.length === 1 && ms2[0] === 60000); // Chuyển chế độ đúng.
  m.kich(60000); // Cho hạn im lặng nổ.
  loi = await p; // Lấy lỗi.
  kiem('im lặng quá 60s: báo isTimeout', !!(loi && loi.isTimeout)); // Lỗi đúng loại.
  kiem('im lặng quá 60s: dọn hết hẹn giờ', m.dangCho().length === 0); // Đã dọn.

  // 5) Mỗi chữ mới gia hạn lại: hẹn giờ 60s cũ bị hủy, chỉ còn đúng một cái.
  m = taoMoiTruong([dong({ type: 'delta', index: 0, text: 'a' }), dong({ type: 'delta', index: 1, text: 'b' }), dong({ type: 'delta', index: 2, text: 'c' }), dong({ type: 'done', reply: 'abc' })]);
  await m.sandbox.callBackendStreaming('hi', async () => {}, async () => {}, 90000, {}); // Chạy xong.
  kiem('nhiều chữ liên tiếp: kết thúc không để sót hẹn giờ', m.dangCho().length === 0); // Không rò rỉ.

  // ---- Đoạn giữ phần trả lời dở: cắt từ app.js thật ----
  console.log('\nB. Giữ phần trả lời dở (đoạn code thật trong hàm gửi tin)');
  const a0 = nguon.indexOf('    const hanCancelGoc=streamRenderer.cancel;'); // Bắt đầu đoạn.
  const a1 = nguon.indexOf('    }; // Hết hàm hủy mới.'); // Kết thúc đoạn.
  if (a0 < 0 || a1 < 0) { console.log('  [HỎNG] không tìm thấy đoạn hanCancelGoc'); process.exit(1); } // Báo lỗi.
  const doan = nguon.slice(a0, a1 + '    }; // Hết hàm hủy mới.'.length); // Mã nguồn đoạn.
  const chayDoan = (daNhanChu) => { // Chạy đoạn với renderer giả.
    const dem = { finish: 0, cancelGoc: 0 }; // Đếm số lần gọi.
    const code = `(function(){ let streamStarted=${daNhanChu}, partialKept=false, partialPromise=null;
      const D=__dem; const streamRenderer={ finish(){ D.finish++; return Promise.resolve('x'); }, cancel(){ D.cancelGoc++; } };
      ${doan}
      return { renderer:streamRenderer, ds:()=>({partialKept}) }; })()`; // Bao đoạn thật trong một hàm.
    const kqv = vm.runInNewContext(code, { __dem: dem, Promise }); // Chạy.
    return { dem, kqv }; // Trả kết quả.
  };
  let t = chayDoan(true); // Đã nhận chữ.
  t.kqv.renderer.cancel(); t.kqv.renderer.cancel(); t.kqv.renderer.cancel(); // Gọi cancel nhiều lần (inner catch + outer catch).
  kiem('đã nhận chữ: cancel() x3 chỉ chốt đúng 1 lần (không lưu trùng)', t.dem.finish === 1); // Không trùng.
  kiem('đã nhận chữ: không xóa bong bóng (hàm hủy gốc không được gọi)', t.dem.cancelGoc === 0); // Không mất chữ.
  t = chayDoan(true); // Làm mới.
  await t.kqv.renderer.finish(); await t.kqv.renderer.finish(); // Luồng chính gọi finish hai lần.
  kiem('finish() gọi 2 lần: hàm gốc chỉ chạy 1 lần', t.dem.finish === 1); // Bất biến idempotent.
  t = chayDoan(true); // Làm mới.
  await t.kqv.renderer.finish(); t.kqv.renderer.cancel(); // Đã chốt xong (thành công) rồi mới có lỗi nơi khác.
  kiem('đã chốt xong rồi mới cancel: dùng hàm hủy gốc như cũ, không chốt lần hai', t.dem.cancelGoc === 1 && t.dem.finish === 1); // Giữ hành vi cũ.
  t = chayDoan(false); // Chưa nhận chữ nào.
  t.kqv.renderer.cancel(); // Gọi cancel.
  kiem('chưa nhận chữ: dùng hàm hủy gốc như cũ, không finish()', t.dem.cancelGoc === 1 && t.dem.finish === 0); // Giữ hành vi cũ.

  // ---- C. Chạy BỘ VẼ THẬT (createStreamingReplyRenderer + streamDeliverBotReply) với DOM giả ----
  console.log('\nC. Bộ vẽ thật: phần trả lời dở có vào lịch sử giao diện, không trùng');
  const c0 = nguon.indexOf('function makeStreamingBotBubble('); // Đầu bộ vẽ.
  const c1 = nguon.indexOf('function waitForAudioPlaybackSafe('); // Cuối bộ vẽ.
  const d0 = nguon.indexOf('async function streamDeliverBotReply('); // Đầu hàm giao.
  const d1 = nguon.indexOf('async function callBackendStreaming('); // Cuối hàm giao.
  const mkEl = () => ({ style: {}, children: [], dataset: {}, className: '', appendChild(c) { this.children.push(c); return c; }, remove() { this.removed = true; }, addEventListener() {} }); // Phần tử DOM giả.
  const sb = { document: { createElement: () => mkEl(), createTextNode: (x) => ({ nodeValue: x }) }, chat: mkEl(), formatRelativeTime: () => 'vừa xong', hideTyping: () => {}, // Môi trường giả.
    stripInternalMarkers: (x) => String(x || ''), currentMessages: [], addEvidenceBadge: () => {}, window: {}, statusEl: { textContent: '' }, isVoiceOutputOn: () => false,
    extractTtsSentenceQueue: () => ({ ready: [], carry: '' }), recordReplyPersona21: () => {}, applySafetyUi: () => {}, skinIsEnabled: () => false, applyEmotionSkin: async () => {},
    createStreamingTtsQueue: () => ({ enqueue() {}, flush: async () => {}, stop() {} }), Date, Promise, Intl, console };
  vm.createContext(sb); // Hộp cát.
  vm.runInContext(nguon.slice(c0, c1) + '\n' + nguon.slice(d0, d1), sb); // Nạp code thật của bộ vẽ.
  const khoiThat = doan.replace(/^/, ''); // Khối giữ phần dở (code thật).
  const kichBanThat = (chuoiThaoTac) => vm.runInContext(`(async()=>{ currentMessages.length=0; chat.children.length=0;
    let streamStarted=false, partialKept=false, partialPromise=null; const streamRenderer=await streamDeliverBotReply({persona:{},seq:1});
    ${chuoiThaoTac.truocKhoi || ''}
    ${khoiThat}
    ${chuoiThaoTac.thaoTac}
    return { msgs: currentMessages.map(m=>String(m.text||m.content||'')), bubbles: chat.children.length, bubblesBiXoa: chat.children.filter(b=>b.removed).length };
  })()`, sb); // Chạy một kịch bản và trả trạng thái.
  let r = await kichBanThat({ truocKhoi: `await streamRenderer.push('Mình nghĩ là'); streamStarted=true; const _g=streamRenderer.finish; await _g.call(streamRenderer); await _g.call(streamRenderer);`.replace(/^.*$/s, '') , thaoTac: '' }); // (kịch bản trống để khởi tạo)
  // Kịch bản 0: finish GỐC gọi 2 lần (chưa vá) -> chứng minh nguy cơ lưu trùng có thật.
  r = await vm.runInContext(`(async()=>{ currentMessages.length=0; const rr=await streamDeliverBotReply({persona:{},seq:1}); await rr.push('Mình nghĩ là'); await rr.finish(); await rr.finish(); return currentMessages.length; })()`, sb); // Chưa có lớp bảo vệ.
  kiem('xác nhận: finish() GỐC không idempotent (gọi 2 lần ghi lịch sử 2 lần) => cần lớp bảo vệ', r === 2); // Lý do phải vá.
  r = await kichBanThat({ thaoTac: `await streamRenderer.push('Mình nghĩ là'); streamStarted=true; streamRenderer.cancel(); streamRenderer.cancel(); await partialPromise; await streamRenderer.finish();` }); // Đứt giữa chừng + luồng chính gọi thêm finish.
  kiem('đứt giữa chừng: phần dở vào lịch sử giao diện đúng 1 lần', r.msgs.length === 1 && r.msgs[0].includes('Mình nghĩ là')); // Giữ + không trùng.
  kiem('đứt giữa chừng: bong bóng chat không bị xóa', r.bubbles >= 1 && r.bubblesBiXoa === 0); // Không mất chữ trên màn hình.
  r = await kichBanThat({ thaoTac: `await streamRenderer.push('Trọn vẹn'); streamStarted=true; await streamRenderer.finish(); await streamRenderer.finish();` }); // Luồng thành công.
  kiem('thành công: lịch sử giao diện có đúng 1 bản ghi dù finish() gọi 2 lần', r.msgs.length === 1); // Không trùng.
  r = await kichBanThat({ thaoTac: `streamRenderer.cancel();` }); // Chưa nhận chữ nào.
  kiem('chưa nhận chữ: không ghi gì vào lịch sử giao diện', r.msgs.length === 0); // Không ghi bản rỗng.

  console.log(`\nTỔNG KẾT JS: ${dat} đạt, ${hong} hỏng`); // Tổng kết.
  process.exit(hong ? 1 : 0); // Mã thoát.
})();
