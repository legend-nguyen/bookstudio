# Book Studio: sách tranh 3D chỉnh sửa được

Website thương hiệu dưới dạng **cuốn sách tranh 3D nằm trên sàn một căn phòng 3D**. Khách mở sách và lật từng trang. Chủ trang chỉnh sửa trực tiếp ngay trên sách: kéo-thả, tải ảnh lên, sửa chữ và nút, đổi đồ chơi 3D, nút chat, và đổi bối cảnh.

## Chạy dự án

Cần **Node.js 18 trở lên** (kiểm tra bằng lệnh `node -v`).

```bash
npm install
npm run dev        # mở http://localhost:5174
```

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy bản phát triển, tự tải lại khi sửa code |
| `npm run build` | Đóng gói thành thư mục `dist/` để đưa lên host |
| `npm run preview` | Xem thử bản trong `dist/` tại http://localhost:4174 |

> Nếu npm cảnh báo `esbuild ... install scripts not yet covered by allowScripts`, dự án vẫn chạy bình thường. Muốn tắt cảnh báo thì chạy `npm install-scripts approve esbuild`.

## Mở bằng VS Code / Antigravity

1. **File → Open Folder…** rồi chọn thư mục này.
2. Cài các extension được gợi ý khi IDE hỏi (danh sách nằm trong `.vscode/extensions.json`).
3. **Terminal → Run Task… → `dev`**, hoặc gõ `npm run dev` trong terminal.
4. Muốn debug: nhấn **F5** và chọn *Debug trong Chrome* (hoặc *Edge*) để đặt breakpoint trong `src/`.
5. Khi làm việc với Claude Code extension, Claude sẽ tự đọc `CLAUDE.md` để hiểu kiến trúc trước khi sửa.

## Sử dụng

- **Chế độ khách:** bấm vào bìa để mở sách. Bấm nửa phải hoặc trái, kéo mép trang, hay dùng phím ← → để lật.
- **Chỉnh sửa:** bấm nút *✎ Chỉnh sửa sách* ở góc dưới bên trái. Chế độ này có 3 tab:
  - 📖 **Trang sách:** chọn, kéo, đổi kích thước, xoay, nhấp đúp để sửa chữ, thả ảnh từ máy vào trang, thêm trang theo mẫu.
  - 🧸 **Cảnh 3D:** kéo đồ chơi để di chuyển, Shift + lăn chuột để xoay, đổi màu và chữ; chỉnh hướng nắng.
  - 🌐 **Website & chủ đề:** sửa thương hiệu, tiêu đề, nút CTA và chat; chọn bối cảnh; xuất hoặc nhập JSON.
- Mọi thay đổi tự lưu trong trình duyệt (IndexedDB). Muốn chuyển sang máy khác thì dùng **Xuất JSON** rồi **Nhập JSON**.

## Cấu trúc

```
index.html          khung HTML (overlay website + giao diện editor)
src/main.js         khởi động, camera, chế độ khách
src/core/           sách 3D, vẽ trang, mẫu trang, lưu trữ
src/scene/          đồ chơi 3D
src/ui/             editor, chat
src/themes/         các bối cảnh (playroom; sea và nature sắp có)
src/styles/app.css  toàn bộ CSS
```

Chi tiết kỹ thuật và cách thêm bối cảnh mới nằm trong [CLAUDE.md](CLAUDE.md).

## Đưa lên mạng

Chạy `npm run build`, rồi tải thư mục `dist/` lên bất kỳ host tĩnh nào (Netlify, Vercel, GitHub Pages, Cloudflare Pages…). Đường dẫn dùng dạng tương đối nên chạy được cả khi đặt trong thư mục con.
