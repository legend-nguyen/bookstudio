# LLStudio — hướng dẫn sử dụng logo

**Ý tưởng:** chữ L thứ hai là một trang sách đang lật, đúng hiệu ứng lật trang 3D của sản phẩm.
Trang lật được dựng phối cảnh một điểm tụ: mép trên và mép dưới nghiêng đúng 15°.
Các góc được bo nhẹ (góc lồi r = 8, góc lõm r = 4 trên lưới 256) để cùng ngôn ngữ với các đầu nét tròn của Baloo 2.

## Bộ file

| File | Dùng cho |
|---|---|
| `llstudio-horizontal-color.svg` | Logo chính: header, tài liệu, chữ ký email |
| `llstudio-stacked-color.svg` | Không gian vuông: poster, slide bìa, avatar lớn |
| `llstudio-symbol.svg` | Biểu tượng riêng, từ 48 px trở lên |
| `llstudio-symbol-small.svg` | Biểu tượng cỡ 16–32 px (nét dày hơn) |
| `*-dark.svg` | Nền tối: kem + vàng |
| `llstudio-wordmark.svg` | Chỉ có chữ, khi biểu tượng đã xuất hiện gần đó |
| `export/` | Bản đen, trắng, một màu, PNG 1200 px, favicon, app icon, bộ icon web |
| `presentation.html`, `slides/` | Bảng trình bày và mockup |

## Màu

| Tên | HEX | RGB | CMYK (quy đổi, cần đối màu với nhà in) | Vai trò |
|---|---|---|---|---|
| Nâu mực | `#2A1606` | 42 22 6 | 0 48 86 84 | Chữ L thứ nhất, chữ "LLStudio", nền tối |
| Đỏ trang | `#E2452C` | 226 69 44 | 0 69 81 11 | Trang lật trên nền sáng |
| Vàng | `#F6BD22` | 246 189 34 | 0 23 86 4 | Trang lật trên nền tối |
| Kem | `#FFF5E0` | 255 245 224 | 0 4 12 0 | Chữ L và chữ trên nền tối |

Độ tương phản: nâu mực trên trắng 17.3:1, kem trên nâu mực 16:1, vàng trên nâu mực 10:1, đỏ trên trắng 4.1:1 (đạt mức ≥ 3:1 cho đồ họa).
Không dùng đỏ cho đoạn chữ nhỏ trên nền kem (3.8:1).

## Khoảng trống và cỡ tối thiểu

- **Khoảng trống quanh logo:** tối thiểu bằng bề rộng nét đứng của chữ L thứ nhất (40/256 chiều cao biểu tượng), ở cả bốn phía.
- **Cỡ tối thiểu:** biểu tượng 16 px, và dưới 32 px thì dùng bản `small`. Lockup ngang rộng tối thiểu 120 px; lockup dọc cao tối thiểu 64 px.

## Nền được phép

- Nền trắng hoặc kem: bản `color`.
- Nền nâu mực hoặc ảnh tối: bản `dark`.
- Ảnh rối mắt: đặt logo trong ô nền nâu mực, hoặc dùng bản trắng.
- In một màu: bản `black`, `white` hoặc `mono-2a1606`.

## Không được

- Đổi màu hai chữ L cho nhau, hoặc tô cả hai cùng màu đỏ hay vàng.
- Làm thẳng trang lật, nghiêng thêm, xoay hay lật ngược logo.
- Kéo giãn, thêm bóng đổ, gradient hay viền.
- Gõ lại chữ "LLStudio" bằng font khác: chữ trong logo đã được chuyển thành path từ Baloo 2 ExtraBold.
- Cho biểu tượng xoay tròn liên tục. Nếu cần chuyển động, chỉ lật chữ L thứ hai quanh mép trái.

## Dựng lại từ nguồn

```bash
# Font Baloo 2 (SIL OFL, được phép dùng làm logo) — không commit vào git
mkdir -p brand/_font && curl -sSL -o brand/_font/Baloo2.ttf "https://github.com/google/fonts/raw/main/ofl/baloo2/Baloo2%5Bwght%5D.ttf"
python -m pip install --user fonttools
python brand/tools/build_logo.py brand/_font/Baloo2.ttf brand/llstudio
```

Favicon (`export/favicon.svg`) là bản `small-dark` đặt trong ô vuông nâu mực bo góc 56/256.
File trong `apps/web/public/` được chép từ `export/`.

**Còn mở:** cần tra cứu nhãn hiệu cho tên "LLStudio" trước khi dùng thương mại.
