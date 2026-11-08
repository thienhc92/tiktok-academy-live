# Chùa Online — backend LIVE thử nghiệm riêng

Node Listener `tiktok-live-connector@2.5.0` → normalized events → engine/SQLite →
Socket.IO → Admin/Broadcast React của PR #26. Đây là mã chạy thật; không có nguồn
TikTok MOCK trong tiến trình này. Các fixtures chỉ nằm trong tests.

## Phạm vi và giấy phép

Audit dependency không có cảnh báo high/critical sau khi ghim `basic-ftp@6.2.6`
cho dependency gián tiếp của proxy-agent. Không dùng `audit fix --force`.

Chủ sở hữu đã duyệt dùng connector 2.5.0 cho thử nghiệm riêng. Phiên bản đã cài
được ghim trong `package-lock.json`; xem [giấy phép nguyên bản](licenses/tiktok-live-connector-2.5.0.txt).
Mục 18 nêu ngoại lệ tích hợp overlay/game; mục 19 loại trừ các dạng relay/SaaS/hosting
cung cấp cho bên thứ ba và nêu nghĩa vụ AGPL khi ngoại lệ không áp dụng. Giữ phạm vi
thử nghiệm riêng của chủ sở hữu, không cung cấp dịch vụ relay cho khách hàng hoặc
đóng gói thành SaaS. Cần kiểm tra lại nghĩa vụ giấy phép trước khi đổi phạm vi hoặc
phân phối. Tách package này khỏi frontend; không import SDK vào bundle Safari.
Đây không phải kết luận pháp lý cho mọi hình thức vận hành sau này.

Connector unofficial, không có cam kết uptime. Bản 2.5.0 dùng Euler Stream để ký
WebSocket, có hạn mức cộng đồng miễn phí theo README gói. Không bảo đảm hạn mức luôn
còn. Backend từ chối `SIGN_API_KEY` hoặc sign-server URL tùy chỉnh, không bật session
cookie/OAuth/authenticateWs, không gọi sendMessage hoặc trả tiền. Nếu SDK báo rate
limit/premium, hiển thị lỗi và ngừng retry; không tự chuyển gói/dịch vụ khác.

## Chạy thử từ thư mục gốc repository

Yêu cầu Node >=22.19, hai terminal. Giữ port 3002 riêng.

```bash
npm ci
npm ci --prefix trial-server --ignore-scripts
npm run check:trial
```

Terminal 1 — đặt mật khẩu riêng, không echo hoặc lưu vào source/history:

```bash
read -rsp 'Mật khẩu quản trị thử nghiệm (16 ký tự trở lên): ' TRIAL_ADMIN_PASSWORD
export TRIAL_ADMIN_PASSWORD
npm run trial:server
```

Terminal 2:

```bash
npm run dev:trial
```

Mở `http://127.0.0.1:3001/admin/tiktok`, chọn Đăng nhập, dùng mật khẩu trên, nhập
username và nhấn Kết nối. Chỉ khi SDK xác nhận WebSocket vào phòng thành công mới
hiện Đã kết nối và nút Web Broadcast. Broadcast:
`http://127.0.0.1:3001/broadcast/tiktok`. Connect chỉ đọc dữ liệu; phát hình vẫn là
chia sẻ màn hình iPad lên TikTok. Không có chức năng bắt đầu LIVE cho tài khoản.

Mật khẩu chỉ ở biến môi trường server; form đăng nhập native không đọc password
bằng JS. Cookie phiên opaque HttpOnly, SameSite Strict, Secure khi origin HTTPS,
hết hạn 2 giờ; giới hạn 5 lần đăng nhập sai/phút. Không nhập cookie/token TikTok.
Không có mật khẩu mặc định. Thiếu mật khẩu server vẫn chạy nhưng API đóng (503).

## iPad — Codespaces Free theo phiên LIVE

Website vẫn ở Cloudflare Pages; Codespace chỉ chạy Node Listener và SQLite. Không
chạy Vite/website dev trên iPad, không cần port3001. Chỉ gateway3002 được public;
API/login/socket vẫn cần khóa Gateway server và phiên Admin. `/healthz` và proof
chỉ trả trạng thái tiến trình/chữ ký, không trả dữ liệu người xem hoặc quyền Admin.

### Thiết lập một lần (chủ sở hữu thao tác Safari)

1. PR #26 **chưa được merge**. Chủ sở hữu cần duyệt phát hành frontend/proxy trước
   khi các URL Admin/Broadcast mới hoạt động trên domain production. Có thể thử
   trên Cloudflare Preview của PR trước; không thay đổi production trong task này.
2. GitHub → Settings → Codespaces → Secrets: tạo `TRIAL_ADMIN_PASSWORD` (ít nhất
   16 ký tự), `LIVE_GATEWAY_KEY` (ít nhất32 ký tự ngẫu nhiên từ trình quản lý mật
   khẩu); cấp quyền **chỉ repository này**. Không gửi giá trị vào chat, commit,
   terminal command/history hay URL. Không tự ghi đè secret đang có.
3. Cloudflare Pages → project này → Settings → Variables and Secrets: sau khi
   được duyệt cấu hình môi trường tương ứng, đặt `FRONTEND_ORIGIN` bằng chính xác
   origin website (production: `https://tiktok-academy-live.pages.dev`, không slash
   cuối); tạo secret `LIVE_GATEWAY_KEY` cùng giá trị với Codespaces. **Không** dùng
   biến `VITE_*`, không đưa mật khẩu Admin lên Pages. Với chế độ Codespaces, không
   cần `LIVE_BACKEND_ORIGIN`. Các thay đổi binding cần một bản phát hành được duyệt
   một lần; đổi endpoint từng buổi LIVE không cần build/deploy lại.
4. Repository → Code → Codespaces → chọn branch `feature/live-control` khi thử PR,
   hoặc branch đã được duyệt sau này → tạo máy **2-core**, chủ sở hữu billing là
   tài khoản cá nhân. Không tạo prebuild/scheduled job. Không thêm phương thức
   thanh toán; nếu tài khoản đã có thanh toán, kiểm tra budget chặn chi tiêu
   Codespaces ở0 và hạn mức Free trước khi tạo. Chúng tôi chưa tạo tài nguyên này.
5. Mở terminal trong Codespace trên Safari. Nếu dùng Preview, đặt biến không bí mật
   `TRIAL_ORIGIN` bằng origin Preview chính xác trước khi chạy lệnh. Mặc định là
   domain Pages production. Khi thêm Secrets sau khi tạo Codespace, khởi động lại
   Codespace để nhận biến mới. Devcontainer cung cấp Node24 và GitHub CLI.

### Mỗi buổi LIVE: một lệnh

```bash
npm run live:codespaces
```

Lệnh kiểm tra Secrets, cài dependencies backend nếu lockfile thay đổi, khởi động
SQLite/Listener/Socket.IO và yêu cầu GitHub public **duy nhất port3002**. Nếu GitHub
CLI bị403 hoặc chính sách không cho public, mở tab **Ports** →3002 → Port Visibility
→Public bằng Safari; các cổng khác để Private. Không public3001, không tắt xác thực.
Nếu tài khoản/tổ chức cấm public port thì chưa thể nối Pages theo phương án này.
Lệnh chỉ in URL và trạng thái tiến trình, **không tự Connect TikTok**.

- Gateway: `https://<ten-codespace>-3002.app.github.dev` (lệnh in URL thực tế).
- Chọn Gateway: `https://tiktok-academy-live.pages.dev/api/temple/endpoint`.
- Admin: `https://tiktok-academy-live.pages.dev/admin/tiktok`.
- Broadcast: `https://tiktok-academy-live.pages.dev/broadcast/tiktok`.

Mở trang chọn Gateway, dán URL vừa in, bấm **Lưu Gateway** → đăng nhập Admin → nhập
username đang LIVE → **Kết nối**. Chỉ khi SDK xác nhận vào phòng mới hiện **Đã kết
nối** và nút **Mở Web Broadcast**. Chia sẻ màn hình Broadcast lên TikTok bằng cách
của bạn; ứng dụng không bắt đầu LIVE thay tài khoản. Khi kết thúc: **Ngắt kết nối**,
Ctrl+C terminal, rồi GitHub Codespaces → **Stop codespace** để dừng tính giờ máy.

Pages xác minh challenge HMAC từ Gateway trước khi gửi cookie/mật khẩu/khóa tới
endpoint mới, chỉ chấp nhận HTTPS `*-3002.app.github.dev`, không theo redirect.
Endpoint lưu trong cookie HttpOnly/Secure/SameSite Strict có chữ ký, hạn7 ngày;
chọn lại nếu hết hạn hoặc tạo Codespace khác. Admin phiên2 giờ, cần đăng nhập lại
khi hết hạn hoặc restart backend. Cookie cùng domain Pages tránh phụ thuộc cookie
bên thứ ba Safari. Broadcast dùng WSS cùng domain Pages; URL WSS Codespaces trực
tiếp không phải API công khai cho browser. Không cần CORS `*` hoặc token frontend.

### Miễn phí, timeout, dữ liệu và giới hạn

Theo [GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces),
tài khoản cá nhân Free có **120 core-hours/tháng**, tức khoảng **60 giờ máy2-core**,
và **15 GB-month** storage. Không có payment method thì hết quota sẽ bị chặn; nếu
đã có payment method phải kiểm tra budget có chặn chi tiêu, không chỉ cảnh báo.
Codespace dừng vẫn tiêu thụ storage. Không mua quota khi hết, chờ tháng mới.

[Idle timeout](https://docs.github.com/en/codespaces/setting-your-user-preferences/setting-your-timeout-period-for-github-codespaces)
mặc định30 phút, cấu hình cá nhân5–240 phút; vòng đời chạy tối đa12 giờ. Tương tác bàn phím/chuột
và output terminal đặt lại idle timer; chỉ mở forwarded port hoặc nhận WSS im
lặng không bảo đảm giữ máy thức. Không dùng keepalive giả hoặc vô hiệu hóa chính sách;
chủ sở hữu có thể chọn timeout phù hợp buổi LIVE trong quota. Ngủ/stop/iPad mất
mạng: UI báo lỗi, retry có giới hạn; resume rồi chạy lại lệnh và Connect cùng phòng.
Đây không phải dịch vụ24/7; cần kiểm thử buổi LIVE thực tế trước khi tin cậy.

SQLite nằm trong `trial-server/data/` của Codespace, giữ khi Stop/Resume, **mất nếu
xóa Codespace hoặc bị tự dọn**. Sau Disconnect/Ctrl+C để DB đóng sạch, tải thư mục
`trial-server/data` bằng Files →Download về Files trên iPad; không commit DB chứa
người xem. Khôi phục vào cùng thư mục khi Listener đã dừng. Không tự migration/xóa
hoặc ghi đè DB. Không đặt Secrets trong DB/backup. MOCK trên trình duyệt độc lập.

Môi trường Codex hiện tại không phải Codespaces; API đọc Codespaces trả403
`Resource not accessible by integration`. Chưa có URL Codespace thực để xác minh
public HTTPS/WSS hay thiết bị Safari vật lý. Test tự động dùng Chromium viewport
768×1024 và fixtures chỉ trong unit tests; runtime không tạo sự kiện TikTok giả.
Cần chủ sở hữu mở Codespace và một username đang LIVE để xác minh sáu loại sự kiện.

## Dữ liệu, định danh và sự kiện

- JOIN/member, COMMENT/chat, LIKE, FOLLOW, SHARE, GIFT: dùng `WebcastEvent` chính
  thức của **SDK unofficial**, không gọi đây là API TikTok chính thức.
- Payload chuẩn v3: `common.msgId`, `common.roomId`, `user.id`, `gift.type`,
  `gift.diamondCount`, `groupId`, `repeatEnd`, `repeatCount`. Không suy từ nickname,
  không sửa userId 64-bit đã bị làm tròn. Thiếu event ID ổn định/giá quà/streak ID
  bắt buộc thì bỏ và báo `payload-skipped`, không tạo UUID để thưởng lại.
- Không dùng room total likes làm điểm cá nhân. LIKE dùng count của viewer có ID.
  FOLLOW/SHARE ghi nhật ký và presence, không thêm điểm mới. Không suy diễn leave
  khi người im lặng; SDK không hứa feed rời đầy đủ.
- Gifts dùng giá unit từ payload server nhận, intermediate không thưởng; final trả
  unit × repeat ×10 đúng một lần, cùng transaction với receipts. Giữ mọi quy tắc
  contribution/merit/cap/thăng cấp/ghế của engine. Comment niệm Phật gọi cue cũ.
- `processInitialData:false` tránh phát lại lịch sử SDK. Session ổn định theo roomId;
  SQLite riêng lưu từng phòng tại `trial-server/data/live.sqlite` (ignored by Git).
  Có thể đặt `TRIAL_DATA_DIR` ngoài repo. Không mở DB MOCK hoặc học viện; DB lạ bị từ chối.
- WAL + synchronous FULL, giao dịch cập nhật state/receipts/counters atomically.
  Restart rồi Connect lại cùng phòng giữ điểm; đổi phòng dùng bản lưu riêng.
- Vẫn có giới hạn 10000 receipt/1000 profile và cửa sổ trễ30s của engine. Chạm giới
  hạn dừng nhận thay vì xóa receipts. Cần thiết kế lưu giữ/backup trước dùng dài hạn.
- Server retry mạng tối đa5 lần, handshake30s; room offline/not-found/rate-limit
  không retry tự động. Callback cũ không mở lại phiên sau Disconnect.
- Socket gửi state tối đa5 lần/giây, epoch/sequence phục hồi sau reconnect; tối đa6
  effect/20 dòng log. Nhật ký không chứa raw payload, credential hoặc cookie.

## Kiểm chứng và giới hạn

Tests dùng fixtures cấu trúc SDK, không được trình bày như sự kiện LIVE đã nhận.
Đã kiểm tra sáu loại payload, quà streak/replay, SQLite restart, đăng nhập/CSRF/HttpOnly
và socket từ chối không xác thực. Browser768×1024 kiểm tra Node+Vite proxy+Socket.IO,
form đăng nhập và nút Connect; Broadcast không tạo người giả, MOCK108 còn nguyên.

Một lần đọc thử `anhxinloi616` (username tham khảo chủ sở hữu gửi) trả `offline` từ
SDK. Không báo Connected và chưa xác minh nhận sự kiện của một tài khoản đang LIVE.
Cần username đang LIVE để kiểm thử đầu-cuối thực tế; không tạo sự kiện giả để thay thế.
Không gửi chat, quà hoặc đăng nhập TikTok trong phép thử.

Không merge/deploy production trong nhiệm vụ này. Giữ PR #26 để review bản thử nghiệm.
