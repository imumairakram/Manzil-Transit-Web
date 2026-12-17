# Hero Video Encoding Guide (`ffmpeg`)

`ffmpeg` was not installed on this machine during setup, so the mobile and desktop MP4 encodes were not generated automatically. Until those files exist in `client/public/videos/`, `HeroVideo` cleanly serves the poster (`client/public/videos/hero-mobile-poster.jpg`) as the LCP element and falls back to the original `/assets/hero-banner-video.mp4` (`object-cover`) once the browser is idle.

Run the commands below from the repository root (`d:\Manzil - Website`) once `ffmpeg` is installed. **Never delete or overwrite the original `client/public/assets/hero-banner-video.mp4`.**

---

## Prerequisites

- Original source: `client/public/assets/hero-banner-video.mp4` (1280×720, 24 fps, H.264 `avc1`, 15.0s, no audio, 5.63 MB)
- Output directory: `client/public/videos/`

```powershell
New-Item -ItemType Directory -Force -Path "client/public/videos" | Out-Null
```

---

## 1. Mobile Encode — `hero-mobile.mp4` (9:16, 540×960, target ≤ 1.2 MB)

Crops the center 9:16 vertical slice, scales to `540×960` at `24 fps`, encodes H.264 Main Profile (`yuv420p`, `crf 30`), strips audio (`-an`), and moves the `moov` atom to the front (`+faststart`) for fast streaming startup.

```bash
ffmpeg -y -i "client/public/assets/hero-banner-video.mp4" \
  -vf "crop=ih*9/16:ih,scale=540:960:flags=lanczos,fps=24" \
  -c:v libx264 -profile:v main -level 3.1 -pix_fmt yuv420p \
  -preset slow -crf 30 -maxrate 620k -bufsize 1240k \
  -an -movflags +faststart \
  "client/public/videos/hero-mobile.mp4"
```

*(If the resulting file exceeds 1.2 MB, increase `-crf` to `31`–`32` or lower `-maxrate` to `550k`.)*

---

## 2. Desktop Encode — `hero-desktop.mp4` (16:9, 1280×720, target ≤ 3.0 MB)

Scales to `1280×720` (`scale=1280:-2`), encodes H.264 Main Profile (`yuv420p`, `crf 28`), strips audio (`-an`), and enables `+faststart`.

```bash
ffmpeg -y -i "client/public/assets/hero-banner-video.mp4" \
  -vf "scale=1280:-2:flags=lanczos,fps=24" \
  -c:v libx264 -profile:v main -level 4.0 -pix_fmt yuv420p \
  -preset slow -crf 28 -maxrate 1500k -bufsize 3000k \
  -an -movflags +faststart \
  "client/public/videos/hero-desktop.mp4"
```

*(If the resulting file exceeds 3.0 MB, increase `-crf` to `29`–`30` or lower `-maxrate` to `1300k`.)*

---

## 3. Poster Frame — `hero-mobile-poster.jpg`

Extracts a representative frame at `t = 3.0s` (avoiding the end fade-to-black at `14.1s`) as a clean JPEG poster for `next/image` (`priority`, `sizes="100vw"`, `quality={60}`).

```bash
ffmpeg -y -ss 00:00:03.000 -i "client/public/assets/hero-banner-video.mp4" \
  -frames:v 1 -vf "crop=ih*9/16:ih,scale=540:960:flags=lanczos" \
  -q:v 4 \
  "client/public/videos/hero-mobile-poster.jpg"
```

*(Or use `-vf "scale=1280:-2:flags=lanczos"` if sharing a single poster image across both mobile and desktop viewports; `next/image` automatically serves viewport-sized AVIF/WebP variants via `sizes="100vw"`.)*

---

## 4. Verify Output Metadata & Sizes

```bash
ffprobe -v error -select_streams v:0 \
  -show_entries stream=codec_name,profile,width,height,r_frame_rate,pix_fmt \
  -show_entries format=duration,size \
  -of default=noprint_wrappers=1 \
  "client/public/videos/hero-mobile.mp4"

ffprobe -v error -select_streams v:0 \
  -show_entries stream=codec_name,profile,width,height,r_frame_rate,pix_fmt \
  -show_entries format=duration,size \
  -of default=noprint_wrappers=1 \
  "client/public/videos/hero-desktop.mp4"
```

Once `client/public/videos/hero-mobile.mp4` and `client/public/videos/hero-desktop.mp4` exist, `HomePage` and `HeroVideo` automatically detect and serve them via `matchMedia('(max-width: 767px)')` with no code changes required.
