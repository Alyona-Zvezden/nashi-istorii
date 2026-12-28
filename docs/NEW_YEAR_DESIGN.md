# Новогоднее оформление «Сближение»

Референсы пользователя: снежно-голубые обои со снеговиком и мандаринами, красным шаром на хвойной ветке, стеклянной звездой и снежинкой. Они использованы как направление оформления, их надписи не перенесены в игру.

Все экраны, модальные окна, рулетка, выбор тем, карточки и состояния завершения оформлены в единой зимней палитре. Рубашки карточек — красный шар со снежинкой на хвойном фоне. Тема сохраняет читаемость основного вопроса, отсутствие повторов, автономную работу и существующие сохранения.

Иллюстрация создана встроенным ImageGen, не через CLI. Конечный файл: public/images/holiday-welcome.webp (768×512, прозрачность, около 124 КБ). При подготовке выполнены только техническое уменьшение и кодирование WebP. Изображение включено в полный автономный выпуск; внешних запросов во время игры нет.

## Промпт ImageGen

Use case: stylized-concept. Generate one polished illustration asset for the New Year edition of a Russian family conversation card game. The three attached wallpapers are style and mood references only: icy pale blue, tactile glossy objects, snow, pine needles, red glass ornament and vivid mandarin orange. Create a compact cohesive still life: a friendly small white snowman with a tiny dark hat and green knitted scarf, two bright mandarin segments, a shiny red bauble and a short fresh pine sprig, with a little snowy base. Premium playful realistic 3D render, soft winter daylight, charming and warm, clean contours and subtle texture. Landscape composition about 3:2, all objects fully inside the frame with generous padding. Actual transparent background. No text, letters, logos, watermark, UI or border. This will appear at only 220px wide in a mobile welcome screen, so keep a clear large central silhouette and avoid tiny details.

## Объёмные элементы — уточнение

Встроенным ImageGen созданы три новых ассета: public/images/holiday-icon.webp (512×512), public/images/holiday-lantern.webp (768×512), public/images/holiday-bauble.webp (256×256). Ярлыки установляемого приложения: public/icons/winter-icon-192.png и public/icons/winter-icon-512.png. Изображения технически уменьшены и закодированы с сохранением прозрачности, без программной перерисовки содержимого.

Рулетка и панели оформлены средствами SVG/CSS: золотой обод, объёмный стеклянный центр, направленные блики, затемнение края сектора, фаски и внешние тени. Цвет секторов совпадает с выбранными темами. Анимация рулетки и недоступность тем во время вращения сохранены.

### Промпт ярлыка
Use case: style-transfer. Edit the attached book-and-heart logo into a premium tactile 3D New Year app icon. Preserve its recognizable open book and central heart idea. Replace the flat illustration with a polished sculptural open ivory book whose pages form a glossy ruby red heart with pine green accents, subtle golden page edges. A small snow cap and short frosted pine sprig decorate the book. Pale icy blue rounded-square background filling the square canvas edge to edge, smooth bevel, crisp studio highlights, generous safe margin around central symbol. Front view with mild perspective, strong clear silhouette legible at 48px. Match realistic glossy Christmas ornament aesthetic, not a flat vector. No letters, words, watermark or UI. Square app icon.

### Промпт фонарика
Use case: style-transfer. Edit the supplied lantern-with-heart illustration into a charming realistic 3D Christmas lantern for a family conversation game. Preserve recognizable rounded lantern shape, carrying loop, luminous central heart, but replace flat shading with tactile glossy pine green enamel metal, gold fittings, clear glass reflecting a warm amber candle glow and a ruby red glowing heart. Add small fluffy snow caps on the roof and base, a frosted pine sprig with two small red baubles and a mandarin segment beside its snowy base. Premium holiday product render, friendly, warm, crisp highlights and believable depth. Isolated complete object centered with safe margins, landscape 3:2 composition, actual transparent background. No text, logo, watermark, UI or border.

### Промпт ёлочного шара
Use case: product-mockup. One isolated perfectly round ruby-red glass Christmas bauble with a small gold cap and hanging loop. Front view. Premium realistic tactile 3D product render, bright window reflections on upper-left, deep burgundy shaded lower-right, tiny sparse gold glitter embedded in glass, a little snow dust on cap. Exactly one ornament, no pine, no other objects. Strong clear simple silhouette readable at 40px, centered completely visible with 8% margin. Square composition. Actual transparent background. No text, letters, logo or watermark. Intended as a repeated small theme badge and card back illustration in a New Year mobile game; match glossy glass holiday reference aesthetic.

## Стеклянные фигурки вместо карточек

Встроенным ImageGen созданы шесть отдельных игрушек, каждая с прозрачным фоном, золотым креплением, бликами и эффектом объёмного выдувного стекла. При подготовке выполнены только техническое уменьшение до 384×384 и кодирование WebP с сохранением альфа-канала.

| Тема | Игрушка | Файл |
|---|---|---|
| Детство и воспоминания | Паровозик | public/images/toy-train.webp |
| Я и моя жизнь | Снеговик | public/images/toy-snowman.webp |
| Отношения | Щенок | public/images/toy-puppy.webp |
| Мечты и желания | Ёлка | public/images/toy-tree.webp |
| Ценности и смыслы | Снежинка | public/images/toy-snowflake.webp |
| Неожиданные вопросы | Котёнок | public/images/toy-kitten.webp |

Названия игрушек и файлы закреплены за темами в src/ui/ornaments.ts. Закрытые вопросы отображаются отдельными фигурками без прямоугольной подложки, внутри одной темы фигурки одинаковы. Эти же иллюстрации стоят в плашках тем и секторах рулетки. Выбор открывает вопрос; показанный или пропущенный вопрос повторно не появляется в текущей игре.

### Общий точный промпт коллекции

Use case: product-mockup. Generate exactly one vintage collectible blown-glass Christmas tree ornament shaped as SUBJECT. Entire figurine must clearly be a hollow sculptural GLASS ornament, not a living animal, not plush, not clay or flat art. Thick rounded glass volume, rich enamel colour fused with transparent edges, strong curved studio-window reflections, subtle internal light refraction and glossy shaded depth, tiny hand-painted face where relevant. One small gold metal cap and thin hanging loop fixed to the top. Front-facing three-quarter view with a large clean recognizable silhouette at 70px. Premium tactile realistic 3D holiday product photograph, soft lighting from upper left, consistent collection design. Square canvas, object centered and fully inside frame with 12 percent safe padding, same approximate scale as the other collection pieces. Actual transparent background. No text, numbers, watermark, rectangular card, base, pedestal, snow mound, pine branches, packaging, extra items or cast backdrop. Only the single figurine and its gold cap. The ornament will be a tappable standalone game piece in a mobile family conversation game.

SUBJECT для каждого отдельного вызова:

- train: a charming vintage miniature steam locomotive, ruby red boiler, emerald green cab, small golden wheels
- snowman: a friendly round snowman, frosted milky-white glass with a translucent icy core, tiny ruby-red hat and emerald green scarf
- puppy: a cute sitting puppy with floppy ears, honey-amber translucent glass body, small ruby-red bow
- tree: a classic evergreen Christmas tree silhouette, three rounded tiers of rich emerald translucent glass, subtle golden edges, a tiny ruby ornament
- snowflake: one elegant symmetrical six-armed snowflake made of thick icy-blue transparent crystal glass with a fine gold outline
- kitten: a cute sitting kitten with rounded ears and a curled tail, pearly ivory translucent glass body, small ruby-red bow and warm amber accents
