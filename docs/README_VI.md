<div align="center">
  <img src="../assets/logo.svg" width="88" height="88" alt="Agy Google Flow Logo" />
  <h1>Agy Google Flow (Bản Tiếng Việt)</h1>
  <p><strong>Plugin Antigravity + MCP Server giữ Chrome Profile cố định cho Google Flow (Nano Banana Pro + Omni 1.2 Flash / Veo) &amp; Bộ tách nền VFX trong suốt Ultimatte</strong></p>

  <p>
    <a href="../README.md">🇬🇧 English</a> · <strong>🇻🇳 Tiếng Việt</strong> · <a href="../INSTALL_AGENT.md">🤖 Hướng dẫn cài bằng Agent</a> · <a href="#-ủng-hộ-tác-giả-donate">☕ Donate (MBBank / PayPal)</a>
  </p>
</div>

---

## 1. Vì sao cần `agy-google-flow`?

Mặc định, trình duyệt tích hợp sẵn của Google Antigravity cô lập cookie theo từng tài khoản Antigravity (*Isolated persistent profile per Antigravity account*). Mỗi lần bạn mở dự án mới hoặc đổi tài khoản Antigravity để xoay quota model, các Agent lại bị mất phiên Google Flow và bắt đăng nhập lại `accounts.google.com`.

**`agy-google-flow` giải quyết triệt để vấn đề này:**
- **Đăng nhập 1 lần duy nhất, dùng mãi mãi:** Khởi chạy trình duyệt **Google Chrome thật** trên máy (`chrome.exe` / `Google Chrome.app` — tuyệt đối **không** gắn cờ `--enable-automation`) vào một thư mục hồ sơ cố định duy nhất tại:
  ```text
  ~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile
  ```
- **Xuyên suốt mọi dự án & mọi tài khoản Antigravity:** Dù bạn chuyển sang project nào hay đăng nhập tài khoản Antigravity nào, mọi Agent đều kết nối chung về đúng Chrome Profile đã đăng nhập sẵn Google Flow.
- **Khóa hàng đợi đơn luồng chống chạm hạn mức (`reCAPTCHA Enterprise`):** Tự động xếp hàng tuần tự trên 1 tab Google Flow duy nhất và tái sử dụng project có sẵn (`reuseProject: true`).
- **Tích hợp sẵn 3 bộ hậu kỳ FFmpeg & Ultimatte Alpha:** Tự động nén video thô `8–15 MB` thành vòng lặp `ping-pong` mượt `400–900 KB` hoặc tách phông xanh lá `#00FF00` / xanh lam `#0047FF` ra video trong suốt **`VP9 yuva420p` `.webm` + `PNG-32`** không viền rêu.

---

## 2. Cài đặt nhanh trong 1 bước

### Cách 1: Dán 1 câu lệnh trực tiếp cho Agent trong Antigravity (Khuyên dùng)

> Cài đặt plugin Agy Google Flow từ https://github.com/duongbirken2510/agy-google-flow . Đọc `INSTALL_AGENT.md` trước và chạy `install.ps1` (Windows) hoặc `install.sh` (macOS/Linux). Không chỉnh sửa `~/.gemini/config/config.json`.

### Cách 2: Cài qua Terminal / PowerShell

**Windows (PowerShell):**
```powershell
git clone https://github.com/duongbirken2510/agy-google-flow.git
cd agy-google-flow
.\install.ps1
```

**macOS / Linux:**
```bash
git clone https://github.com/duongbirken2510/agy-google-flow.git
cd agy-google-flow
chmod +x install.sh && ./install.sh
```

---

## 3. Đăng nhập Google Flow lần đầu tiên

1. Tại bất kỳ cửa sổ chat Antigravity nào, nhắn cho Agent:
   > *"Mở Google Flow để mình đăng nhập 1 lần vào profile cố định nhé"*
2. Cửa sổ Google Chrome thật bật lên tại `https://flow.google.com` -> Bạn đăng nhập tài khoản Google AI **1 lần duy nhất**.
3. Hoàn tất! Từ nay mọi Agent ở mọi dự án mới đều tự tạo ảnh `Nano Banana Pro`, tạo video `Omni 1.2 Flash` và tách nền VFX trực tiếp.

---

## 4. 👨‍💻 Tác giả & Liên hệ — Dương Birken (*Lê Thái Bình Dương*)

- **🌐 Website chính thức & Hồ sơ sản phẩm:** [**https://duongbirken.deta.vn**](https://duongbirken.deta.vn)
- **💻 GitHub:** [**https://github.com/duongbirken2510**](https://github.com/duongbirken2510)
- **📘 Facebook cá nhân:** [**https://www.facebook.com/duongbirken**](https://www.facebook.com/duongbirken)
- **📱 Zalo hỗ trợ & kết nối:** [**0931.159.428**](https://zalo.me/0931159428)

---

## ☕ Ủng Hộ Tác Giả (Donate)

Nếu **`agy-google-flow`** giúp công việc sáng tạo & lập trình cùng AI của bạn nhanh hơn, bạn có thể mời **Dương Birken** một ly cà phê qua **VietQR MBBank** hoặc **PayPal** bên dưới nhé! Cảm ơn bạn rất nhiều! 🙏

<div align="center">
<table>
  <thead>
    <tr>
      <th align="center" width="360">🇻🇳 Ngân hàng Việt Nam (VietQR — MBBank)</th>
      <th align="center" width="360">🌍 Quốc tế (PayPal · Apple Pay · Thẻ Visa/Master)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <br />
        <img src="../assets/donate-mbbank-qr.png" width="220" alt="VietQR MBBank 537888686 - LE THAI BINH DUONG" />
        <br /><br />
        <strong>Ngân hàng:</strong> <code>MBBank</code> (Quân Đội)<br />
        <strong>Số tài khoản:</strong> <code>537888686</code><br />
        <strong>Chủ tài khoản:</strong> <code>LE THAI BINH DUONG</code><br />
        <strong>Nội dung CK:</strong> <code>DONATE AGY FLOW</code>
        <br /><br />
      </td>
      <td align="center">
        <br />
        <a href="https://www.paypal.com/ncp/payment/8LQLMDKZAMULA" target="_blank">
          <img src="../assets/donate-paypal-qr.png" width="200" alt="PayPal Donate QR - Duong Birken" />
        </a>
        <br /><br />
        <a href="https://www.paypal.com/ncp/payment/8LQLMDKZAMULA" target="_blank">
          <img src="https://img.shields.io/badge/Donate_qua_PayPal-003087?style=for-the-badge&logo=paypal&logoColor=white" alt="Donate via PayPal" />
        </a>
        <br /><br />
        <strong>Cổng PayPal / Apple Pay / Thẻ Quốc Tế:</strong><br />
        <a href="https://www.paypal.com/ncp/payment/8LQLMDKZAMULA"><code>paypal.com/ncp/payment/8LQLMDKZAMULA</code></a>
        <br /><br />
      </td>
    </tr>
  </tbody>
</table>
</div>
