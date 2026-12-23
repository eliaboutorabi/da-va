# Facial colour maps

The character shader uses a single 512 × 512 sRGB WebP for each mapped fighter. A match loads the two selected heads. Each head uses one material and one draw call. The neutral procedural colours remain available during loading or if a texture fails to load.

The built-in imagegen tool generated three 1254 × 1254 sheets from the existing selection art in `static/art/`. Each reference sheet used four fighters in reading order, with the corresponding filenames listed below. Each generated quadrant was cropped and encoded as `static/art/faces/<fighter id>.webp` using cwebp with `-q 88 -resize 512 512`.

The meshes carry the colour through speech and brow animation. The rig in `src/lib/render/portrait.ts` registers the eye line, nostrils, lip seam and jaw individually against each sculpt. Keep the iris, catchlight, mouth opening, metalwork and headdress clear when changing the colour maps.

## Shared prompt

Make a square 2 x 2 equal-cell face texture atlas for an original cinematic 3D Shahnameh fighting game. Reference only: the four existing characters in the matching positions of the supplied 2x2 concept sheet. Draw only their FOUR DIFFERENT FACES, each as a true orthographic, straight-on unposed facial skin albedo scan for texturing a 3D head. Each square quadrant is filled edge-to-edge with a large face, cropped at mid forehead above (NO hats or crowns) and just below chin below. Center each nose and chin precisely down midline, horizontal level brows, eyes looking straight ahead at 40% height, closed relaxed lips, no head tilt, both ears equally visible. Neutral diffuse illumination, no directional light/shadows, no shine, highly detailed realistic dramatic skin texture, sharp evenly exposed complexion, pores, eye folds, individual hairs. No gutters, text, borders, torsos, necks, props or markings except requested scars.

## Immortals

`rostam-ii.webp`, `zahak-ii.webp`, `ibn-sina-ii.webp`, `jamshid.webp`

Four distinct mature rugged Persian men. Upper left Rostam the hero, broad and sun-bronzed, scars over cheek, scowling bushy brows and forceful full long black beard with flecks of charcoal gray. Upper right Zahak, proud and severe angular Persian villain with a scar, sculpted dark goatee and narrow sculpted black jaw beard. Lower left Ibn Sina, wiry wise mature Iranian physician, arched brows, short closely groomed silver-flecked pepper beard, clear sharp nose. Lower right Jamshid, confident regal king, substantial flowing wavy black and grey beard and noble forehead. Distinctive noses, cheekbones, mouth lines, realistic pores and furrowed brows. All four mouths closed and no helmets.

## Queens

`gordafarid-ii.webp`, `anahita.webp`, `sudabeh.webp`, `rudabeh.webp`

Four different magnificent fierce adult Iranian warrior women. Top left Gordafarid with a tan, upward diagonal paired blade scars on screen-left cheek and natural brows, defiant. Top right Anahita, silver-blue eyes outlined in deep black kohl, lighter ivory complexion, dark hair pulled back, elegant cheekbones, rose lips. Bottom left Sudabeh, sensual dark burgundy lipstick and smoky copper eye makeup, golden olive skin and a small cheek beauty mark, mature elegant and dangerous. Bottom right Rudabeh, dark hair, beautiful determined expression, strong curved Persian brows, terracotta lips, elegant chin and high cheekbones. Clear alabaster to olive skin, individual eyebrow hairs and lifelike eyes. All lips closed.

## Court

`kaveh.webp`, `barbad.webp`, `fatemeh-khanum.webp`, `akvan.webp`

Top left Kaveh, muscular older Persian blacksmith, grey unkempt short stubble and bushy salt and pepper handlebar moustache, deeply furrowed, red bronze weathered and scarred. Top right Barbad the musician, handsome young olive-tan Persian man with upturned thin black curled moustache and small chin tuft, black wavy hair, cheeky confident smile, lips closed. Bottom left Fatemeh Khanum, a stout adult Iranian princess with an expressive Qajar conjoined arched brow, rose red lips, black winged eyeliner, full round cheeks and a double chin, fair skin, cheek beauty mark and a haughty look. Bottom right Akvan, ferocious PURPLE div with luminous blue eyes and curled ivory tusks emerging from lower jaw, painted lavender swirls at his temples, pointed beard and strong charcoal moustache.
