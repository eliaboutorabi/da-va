# Pause and victory artwork

The built-in image generator used browser captures of the previous pause and victory screens to explore the two compositions below. The final interface draws the live arena behind four WebP assets in `static/art/arena/`. All controls, player names, scores and accessible headings come from Svelte.

## Victory concept

Use case: game UI concept. Reimagine the attached screenshot of an original Persian mythology 3D fighting game as one beautiful usable 16:9 VICTORY SCREEN mockup. Preserve the figure, pose, viewpoint and fiery sunset Mount Damavand landscape on the LEFT and keep his face completely visible. Remove ALL the existing interface. Place new interface only in empty RIGHT half, a lavish Persian epic AAA game, super clean and cinematic, dark ultramarine and midnight ink sweeping up at the edge with sparse burnished gold flecks and very subtle Persian illuminated manuscript motifs. Ornately engraved golden winged solar disc above a huge luminous hammered gold calligraphic Persian word «پیروزی», a smaller ivory «رستم» and a tiny diamond-separated score ۲ — ۰ below. At the bottom right two spacious right-aligned Persian menu actions on the same open background. Selected option «نبرد دوباره» on an energetic torn-edge irregular horizontal slashing vermilion paint stroke bearing a gold diamond pointer. Unselected «انتخاب مبارز» in ivory with fine gold hairline. Artisan details and bold typographic hierarchy. No rectangle around anything. No app panels, boxes, cards, English, logos, or other characters. Single full-bleed game screenshot, no mockup framing.

## Pause concept

Use case: game UI concept. Reimagine this exact screenshot as one polished, beautiful, clean 16:9 PAUSE MENU of an original Persian epic fighting game. Completely remove the old center panel, unblur the paused world, preserve the two 3D fighters staring each other down in a dusky mountain arena. Recompose BOTH fighters on the LEFT 60%, freeze action, faces clear, graded contrast and blue shadows with sparks and orange glowing sunlight at the edges. Reserve the RIGHT third for a sumptuous yet airy, sharply legible right-to-left console game menu seamlessly brushed into the world. Deep midnight indigo ink wash with a whisper of gold Persian manuscript illumination and vermilion brush slash. A gold winged sun crest and dramatic large hand-inked Persian calligraphy «مکث» above a delicate gold ornamental rule and tiny stage name «دامنهٔ دماوند». Vertical stack of exact right aligned Farsi choices «ادامه» selected on a textured red brush stroke with sharp gold diamond indicator, «راهنما», «انتخاب مبارز», «قطع صدا» in fine ivory ink directly on dark, generous space, no boxes and no digital panels. Elegant clean premium fighting game look with gilded details, deep rich cinematic color, one edge-to-edge screen, no English or watermarks.

## `static/art/arena/glory.webp`

Use case: game UI element, isolated transparent cutout. Extract and redraw ONLY the winged sun emblem and the large Persian title directly under it from the supplied game's menu mockup. One centered lockup, engraved symmetrical gold Persian sun-disk wings floating just above the word, hammered gold foil and sparkling illuminated edges on the elegant long sweeping Persian ink calligraphy. Make the word unambiguously readable, all dots correct! Tight bounding box 5% padding all sides. Landscape 1.65:1 aspect. No other text, no names, no backdrop, no border, no horizontal rule, no UI, no icons beside it, absolutely clear alpha background. Word to preserve exactly: «پیروزی»

## `static/art/arena/pause.webp`

Use case: game UI element, isolated transparent cutout. Extract and redraw ONLY the winged sun emblem and the large Persian title directly under it from the supplied game's menu mockup. One centered lockup, engraved symmetrical gold Persian sun-disk wings floating just above the word, hammered gold foil and sparkling illuminated edges on the elegant long sweeping Persian ink calligraphy. Make the word unambiguously readable, all dots correct! Tight bounding box 5% padding all sides. Landscape 1.65:1 aspect. No other text, no names, no backdrop, no border, no horizontal rule, no UI, no icons beside it, absolutely clear alpha background. Word to preserve exactly: «مکث»

## `static/art/arena/indigo.webp`

Extract only the dark blue background with Persian floral corner ornaments on the right side of this concept menu. A standalone tall 3:4 texture of hand-brushed midnight navy blue ink on silk, almost black, very subtle visible dry brush striations, with fine tiny antique gold illuminated Persian manuscript gilded foliate tendrils and tiny amber flowers only around the lower right and the upper left corners. Ornament touches edges organically. Leave the middle 80% plain midnight ink, no bright marks. Fill whole canvas with navy, completely opaque. Absolutely no text, icons, rules, borders, emblems, wings, scenery, figures or UI.

## `static/art/arena/slash.webp`

Make a transparent game UI element by isolating the red paint brush stroke from under the highlighted action in this reference. Only ONE very wide, thin 6:1 rich cinnabar red slash, strictly horizontal. Brush is long, ragged and feathered at left, with tiny gold flecks, thick and opaque through center and at right, very deep carmine hues. Transparent alpha background. NO letters of any sort, no typography, no UI or diamond, no character. No other elements. Use wide canvas. Center on transparent background.

# Costume materials

The built-in image generator created the following fabric and surface maps. The rose texture used `docs/concepts/fighters/fatemeh-khanum.png` as its reference. The three grayscale maps use repeating texture coordinates attached to the geometry. They load once for each pair of fighters that needs them.

## `static/art/fabric/rose.webp`

Game garment texture for 3D character. Use only the embroidered hot pink skirt textile of this character sheet, arranged flat for UV mapping. Extract and reimagine ONE single repeat of that exact traditional Persian Qajar pink flowered gold embroidery textile in a square tile. The design from TOP edge to BOTTOM edge: upper half of tile is rich raspberry pink silk, with sparse tiny repeating gold embroidered dots and small gold rosebuds. Lower half features exactly one ornate scalloped Persian gilded arch full of gorgeous intricately embroidered large roses, pink and coral silk roses with bright gold leaves and a few emerald leaves, matching this princess's skirt. A narrow intricate horizontal gold embroidered braided border runs from left to right about 5% from the bottom edge. Tile must be seamlessly horizontally repeatable. Fine threads and premium velvet and brocade textures visible. Orthographic square photo of ONLY that textile, fills the entire canvas, no folds or directional lighting, flat diffuse albedo, micro shadow in embroidery. No illustration of the character, no words, no people, no UI or margins.

## `static/art/fabric/brocade.webp`

Square seamless tileable texture map for character cloth, physically based videogame asset. Extreme macro straight-down orthographic photo of a perfectly flat elegant Persian silk brocade jacquard. Neutral medium GRAYSCALE only. Field is 50 percent gray silk. Subtle relief of tiny elegant damask arabesque vines and small boteh paisley motifs, repeating symmetric, a few tiny bright threads. Very fine woven surface with deep thread detail. Broad-scale smooth sheen. Perfectly even diffuse lighting, no wrinkles, no directional light, seamless repeat left/right up/down, elegant and subtle. No borders or central emblem, no text, no folds, no background.

## `static/art/fabric/pelt.webp`

Square seamless tileable GRAYSCALE texture map scanned from a thick somewhat matted warm long fur pelt arranged flat. Natural animal fur. Macro photo straight down, full frame. A real leopard winter coat as a material, but no markings or color pattern, just neutral grey, individual grey and light grey fur hairs in wavy irregular clumps all combed predominantly toward bottom of image, slightly coarser darker strands, shadows showing hair depth. Mean grey around 50%. No text, no ornament. Perfectly even diffuse lighting. Edge-to-edge repeat for videogame materials.

## `static/art/fabric/metal.webp`

Square seamless tileable videogame texture of hand hammered and chased Persian steel, finely worn. Macro photograph of evenly illuminated flat smooth anthracite-gray metal, entirely grayscale with average tone 50% grey. Tiny bright organic hammered facets, subtle directional scratches and age patina with a restrained relief of almost imperceptible miniature chiseled interwoven geometric engraving. Dark pitted crevices. Sophisticated metal texture, no large-scale motif or border, contrast only in fine details and no large background gradient, edge-to-edge repeating, realistic. No people, no props, no text.
