# Blender asset generator

## Структура и зависимости
- `generate_*.py` строят модели; `run_*.py` запускают отдельный Blender-процесс на ассет.
- Перенесены 16 генераторов, 15 runners; pump запускается через `run_water_v2.py`.
- `common/`: geometry, materials/materials_v2, bake/export, preview, пути и защита вывода.
- `render_preview.py` делает один изометрический кадр из существующего GLB.
- macOS: Blender 5.3.0, `/Applications/Blender.app/Contents/MacOS/Blender`.
- Runners: Python 3 + stdlib; генераторы: встроенные bpy, bmesh, mathutils + stdlib.
- KTX2 отдельно: `tools/assets/convertGlbKtx2.py` и `GlbDocument.py`, Python stdlib,
  glTF Transform CLI 4.2.1 и KTX Software 4.4.2 в PATH. Установка не автоматизирована.

## Пути и защита
- `LAST_OASIS_ROOT` по умолчанию — этот checkout last-oasis-v2; иное значение отклоняется.
- `LAST_OASIS_ART_ROOT` по умолчанию — существующий `../last-oasis-art`.
- Используйте `RUNTIME_ROOT`, `asset_path`, `texture_directory`, `metadata_path` из common.
- GLB: `assets/models/<category>/<slug>.glb` в игровом корне, без публикации в клиент.
- BLEND: `<art>/source/<category>/<slug>.blend`; PNG: `<art>/textures/<category>/<slug>/`.
- Превью: `<art>/previews/<category>/`; JSON: `<art>/metadata/<category>/<slug>.asset.json`.
- Художественные файлы не копируются в checkout; пути в JSON относительны игровому корню.
- Существующие BLEND/GLB/JSON/текстуры/превью блокируют экспорт без `--overwrite`.
- `--overwrite` — намеренная замена, включая общую art-библиотеку; для новой работы берите новый slug.
- Старый tools_v2 не экспортирует hammer/pliers/adjustable_wrench/caliper/drill;
  для этих ID используйте hammer_v3 и tools_v21. Не запускайте всю библиотеку без необходимости.
- Donor last-oasis не является выходным каталогом. KTX2 не меняет исходные GLB;
  для замены готового результата при изменившемся кеше также нужен `--overwrite`.

## Контракт нового генератора
- Единицы экспорта — метры; Blender: Z вверх, GLB: Y вверх (`export_yup=True`).
- Pivot — опорная плоскость, нижняя граница Z=0 до экспорта; локальные оси задаются моделью.
- Собирайте исходные MESH, затем вызывайте подходящий common `bake_export_and_preview`.
- Экспорт: GLB 2.0, выбранные объекты, применённые transforms, без анимации;
  стабильный root `<SLUG>.upper()`, extras asset_id/seed/revision/units, портовые Empty сохраняются.
- GLB самодостаточен: встроенные изображения, UV, normals, tangents, треугольники.
- Процедурные авторские материалы запекаются в PBR-атлас: basecolor sRGB,
  ORM (R=AO, G=roughness, B=metallic) и tangent normal — Non-Color; PNG 512/1024/2048.
- Переиспользуйте common materials; не меняйте стиль/материалы существующих генераторов.
- Экспортёр проверяет GLB через повторный импорт; preview освещение не попадает в GLB.
- Имена: snake_case + стабильный код (`pliers_s004`, `pump_m001`); существующий ID не переименовывать.
- Новая версия алгоритма — `generate_<family>_vN.py` + runner; seed/revision хранить в metadata.

## Команды из корня last-oasis-v2 (не выполнялись при переносе)
Один актуальный генератор; без перезаписи и без превью:
```sh
python3 tools/asset-generator/blender/run_tools_v21.py --asset pliers_s004 --no-previews
```
Один изометрический кадр существующего GLB; модель и metadata не перезаписываются:
```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 --python tools/asset-generator/blender/render_preview.py -- --input assets/models/survival/pliers_s004.glb
```
Проверка переноса ограничена синтаксисом и статическими импортами, без Blender/генерации/рендера.

## Публикация одной модели
```sh
python3 tools/assets/publishAsset.py --input apps/client/public/assets/models/workbench_p006.glb --asset-id workbench_p006 --category props --overwrite --dry-run
python3 tools/assets/publishAsset.py --input apps/client/public/assets/models/workbench_p006.glb --asset-id workbench_p006 --category props --overwrite
```
CLI сохраняет версии по хешу в `apps/client/public/assets/models[-ktx2]/<category>/<assetId>/`, затем атомарно обновляет `assets/manifest.json`; assetId стабилен. `--overwrite` нужен и для повторной публикации. Устаревшие версии автоматически не удаляются. Хеши исходника, результата и политики позволяют пропустить неизменённую конвертацию. Ошибки до commit не меняют manifest; журнал восстанавливается при следующем запуске публикации после аварийного завершения. Dry-run не пишет файлы и не запускает конвертер. После публикации каталог редактора обновляется при перезагрузке страницы (для production нужна новая сборка).
Бюджеты CLI предупреждают: 100000 треугольников, 8 текстур, 2048 px, original 20 MiB / KTX2 10 MiB; настраиваются `--max-*`, разрешение не снижается. Опционально: `--name`, `--preview` (только URL). Текущая KTX2-политика требует встроенные PNG или JPEG с уникальными именами и поддерживаемыми PBR-слотами; GLB без текстур копируется без конвертации. Внешние изображения и несовместимые роли отвергаются явно. Нужны glTF Transform 4.2.1 и KTX Software 4.4.2; при их отсутствии публикация останавливается с командами установки.
