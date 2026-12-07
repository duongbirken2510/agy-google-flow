# Battle-Tested Google Flow Prompt & Stage Integration Recipes

## 1. Multi-Tier Character Prompts (`9:16` Portrait — `🍌 Nano Banana Pro`)

### Framing & Headroom Law (`15%+` Top Margin)
Always explicitly require **at least 15–18% clean sky/scenery headroom above the tallest crown or headdress** so crowns (`Mũ Cửu Phượng`, `Khăn Đóng`, `Nón Quai Thao`) are never cropped by stage containers:

- **`Cấp 0` — Female Regional Ambassador**:
  > *"Vertical 9:16 semi-realistic cinematic portrait, waist-up medium shot centered with generous 18% sky headroom above the head. A graceful 22-year-old Vietnamese female ambassador from [Province], natural warm smile, wearing authentic [Traditional Costume & Color], soft golden-hour sunlight over a dreamy soft-focus [Landmark] background with warm ivory sky margins (#FBF6EA), crisp studio lighting, 8k photorealistic texture, no text, no watermark."*

- **`Cấp 1` — Male Regional Ambassador**:
  > *"Vertical 9:16 semi-realistic cinematic portrait, waist-up medium shot centered with generous 18% headroom above the turban. A handsome dignified 24-year-old Vietnamese male cultural ambassador from [Province], warm confident smile, wearing [Male Áo Ngũ Thân / Áo Tấc & Khăn Đóng], soft golden-hour sunlight over soft-focus [Landmark] background with warm ivory sky margins, crisp studio lighting, no text, no watermark."*

- **`Cấp 2` — Imperial Coronation Empress (Pass `Cấp 0` in `referenceImagePaths`!)**:
  > *"Keep the exact same face and facial features of the attached reference portrait. Vertical 9:16 semi-realistic royal portrait, waist-up medium shot centered with generous 18% headroom above the tall golden phoenix crown (Mũ Cửu Phượng). She wears magnificent crimson-and-24k-gold embroidered Imperial Empress robes (Nhật Bình Hoàng Hậu) with pearl tassels, warm palace lantern glow, no text, no watermark."*

### Locked-Camera Start-Frame Motion (`flow_generate_video` with `startFramePath`)
- **Female (`_0`, `_2`)**:
  > *"Static locked tripod camera, zero zoom, zero pan. The Vietnamese ambassador stands gracefully in place, gently turns her shoulders 12 degrees, tilts her head with a warm radiant smile, blinks naturally, places one hand respectfully in greeting and bows slightly, while silk sleeves and crown tassels sway softly in a breeze. Smooth natural motion, consistent face."*
- **Male (`_1`)**:
  > *"Static locked tripod camera, zero zoom, zero pan. The male Vietnamese ambassador stands proudly in place, smiles warmly, blinks naturally, clasps both hands respectfully in front of his chest in a traditional greeting bow, while his silk tunic sways gently. Smooth natural motion, consistent face."*

---

## 2. 3D Stage Mascot & VFX Chroma Prompts (`flow_extract_vfx_alpha`)

### Choosing the Exact Chroma Key Color
1. **Subject has emerald/jade green leaves or clothing** (e.g., Blooming Royal Peony, Bamboo, Jade Dragon):
   - Prompt background: **`solid flat pure cobalt blue studio background (#0047FF) with zero blue lighting spill on the subject, centered with 20% empty margin on all 4 sides`**
   - Extract with `flow_extract_vfx_alpha({ keyMode: "blue", ... })`
2. **Subject is gold, crimson, amber, snow-white, or pearl** (e.g., Golden Imperial Dragon, Southern Lion Dance, Floating Phoenix Crown):
   - Prompt background: **`solid flat pure chroma green studio background (#00FF00) with warm neutral studio rim light and zero green spill, centered with 20% empty margin on all 4 sides`**
   - Extract with `flow_extract_vfx_alpha({ keyMode: "green-warm", ... })`
3. **Subject is purple, violet, magenta, or icy sapphire** (e.g., Mystic Purple Smoke Censer, Faceted Blue-Gold Diamond):
   - Prompt background: **`solid flat pure chroma green studio background (#00FF00) with neutral studio lighting and zero green spill, centered with 20% empty margin on all 4 sides`**
   - Extract with `flow_extract_vfx_alpha({ keyMode: "green-cool", ... })`

> **Why `extract_ultimatte_alpha.mjs` beats standard FFmpeg `chromakey`**: AI models (`Nano Banana Pro` / `Omni 1.2 Flash`) frequently tone-map `#00FF00` to muted sage green (`~RGB(64,125,76)`). Naive `chromakey` leaves olive fringes around golden fire and glowing halos. `extract_ultimatte_alpha.mjs` samples the 4 corners of every frame dynamically and solves closed-form linear color unmixing (`P = alpha * F + (1 - alpha) * BG`).

---

## 3. Seamless Feathered Stage Video Integration (React / HTML5)

### Feathered Radial CSS Mask for Scenic Portrait Videos (`No.1` Hero)
Blends a `9:16` scenic character video seamlessly into an ivory/royal stage without hard rectangular edges while keeping `100%` hair and silk fidelity:
```tsx
<video
  key={videoUrl}
  src={videoUrl}
  poster={posterUrl}
  muted
  loop
  playsInline
  autoPlay
  style={{
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: '50% 14%',
    WebkitMaskImage:
      'radial-gradient(ellipse 49% 49% at 50% 47%, #000 66%, rgba(0,0,0,0.82) 79%, rgba(0,0,0,0.28) 91%, transparent 100%)',
    maskImage:
      'radial-gradient(ellipse 49% 49% at 50% 47%, #000 66%, rgba(0,0,0,0.82) 79%, rgba(0,0,0,0.28) 91%, transparent 100%)',
  }}
/>
```

### Transparent `VP9 yuva420p` `.webm` Mascot Overlay
```tsx
<video
  key={vfxWebmUrl}
  src={vfxWebmUrl}
  muted
  loop
  playsInline
  autoPlay
  className="w-[310px] h-[310px] object-contain pointer-events-none select-none drop-shadow-[0_18px_28px_rgba(120,53,15,0.28)]"
/>
```
