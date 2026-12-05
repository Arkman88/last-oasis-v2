#!/usr/bin/env python3
"""Publish one self-contained GLB with the existing texture-only KTX2 policy."""
from argparse import ArgumentParser
from fcntl import LOCK_EX, LOCK_UN, flock
from hashlib import sha256
from json import dumps, loads
from os import environ
from pathlib import Path, PurePosixPath
from re import fullmatch
from subprocess import CalledProcessError, TimeoutExpired
from sys import executable, stderr
from struct import error as StructError
from math import isfinite
from tempfile import TemporaryDirectory, gettempdir
import sys

sys.dont_write_bytecode = True

from AssetPublication import AssetPublication
from inspectGlb import inspectGlb
from assetStage import assetStage
from runAssetCommand import runAssetCommand

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'apps/client/public'
MANIFEST = ROOT / 'assets/manifest.json'
CONVERTER = Path(__file__).with_name('convertGlbKtx2.py')


def publish(args):
    source = args.input.expanduser().resolve()
    manifest_bytes = MANIFEST.read_bytes()
    definitions = loads(manifest_bytes)
    ids = set()
    with assetStage('Проверка исходника'):
        original, metadata = inspectGlb(source)
    source_hash = sha256(original.bytes).hexdigest()
    policy_hash = sha256(CONVERTER.read_bytes() + Path(__file__).with_name('GlbDocument.py').read_bytes() + Path(__file__).with_name('imageDimensions.py').read_bytes()).hexdigest()
    existing = None
    encoded_bytes = None
    reused = False
    textured = len(original.document.get('images', [])) > 0

    if Path(environ.get('LAST_OASIS_ROOT', ROOT)).expanduser().resolve() != ROOT:
        raise ValueError('LAST_OASIS_ROOT must point to this last-oasis-v2 checkout.')
    if fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]*', args.asset_id) is None or fullmatch(r'[a-z0-9][a-z0-9_-]*', args.category) is None:
        raise ValueError('assetId/category must be safe single path components (letters, digits, underscore, dash).')
    if isinstance(definitions, list) is False:
        raise ValueError('Manifest must be an array')
    for definition in definitions:
        asset_id = definition['assetId']

        if isinstance(asset_id, str) and asset_id and asset_id not in ids:
            ids.add(asset_id)
        else:
            raise ValueError('Manifest assetId must be nonempty and unique')
        if isinstance(definition.get('category'), str) is False or isinstance(definition.get('originalUrl'), str) is False:
            raise ValueError('Manifest requires category and originalUrl strings')
        for key in ('originalUrl', 'ktx2Url'):
            if key in definition:
                relative = PurePosixPath(definition[key])

                if relative.is_absolute() or '..' in relative.parts or relative.parts[:1] != ('assets',):
                    raise ValueError(f'Invalid manifest URL: {definition[key]}')
        if asset_id == args.asset_id:
            existing = definition
    if existing is not None and args.overwrite is False:
        raise FileExistsError(f'{args.asset_id} already exists; use --overwrite explicitly (also for dry-run).')
    if textured is False:
        encoded_bytes = original.bytes
    if textured and existing is not None and existing.get('sourceSha256') == source_hash and existing.get('publisherPolicySha256') == policy_hash and 'ktx2Url' in existing:
        cached = (PUBLIC / existing['ktx2Url']).resolve()

        if cached.is_relative_to(PUBLIC / 'assets') and cached.is_file():
            cached_bytes = cached.read_bytes()

            if sha256(cached_bytes).hexdigest() == existing.get('ktx2Sha256'):
                optimized, _ = inspectGlb(cached)
                if original.transplant_images(optimized) == cached_bytes:
                    encoded_bytes = cached_bytes
                    reused = True
    for value, limit, label in [
        (metadata['triangles'], args.max_triangles, 'triangles'),
        (metadata['textureCount'], args.max_textures, 'textures'),
        (max((max(size) for size in metadata['textureResolutions']), default=0), args.max_texture_size, 'texture dimension'),
        (len(original.bytes), args.max_original_mib * 1024 * 1024, 'original bytes'),
    ]:
        if value > limit:
            print(f'WARNING budget: {label}: {value} > {limit}; model will not be modified.', file=stderr)
    if args.dry_run:
        print(dumps({
            'dryRun': True, 'assetId': args.asset_id, 'category': args.category,
            'source': str(source), 'sourceSha256': source_hash, 'originalBytes': len(original.bytes),
            'metadata': metadata, 'conversion': 'cached' if reused else 'required' if textured else 'not-needed',
            'manifest': str(MANIFEST), 'writes': False,
        }, indent=2))
    else:
        with TemporaryDirectory(prefix='.publish-', dir=ROOT / 'assets') as temporary:
            stage = Path(temporary)
            input_root = stage / 'original'
            input_path = input_root / f'{args.asset_id}.glb'
            output_root = stage / 'ktx2'
            output_path = output_root / input_path.name

            if encoded_bytes is None:
                with assetStage('Подготовка текстур: временный исходник'):
                    input_root.mkdir()
                    input_path.write_bytes(original.bytes)
                with assetStage('Конвертация KTX2'):
                    runAssetCommand([executable, '-u', str(CONVERTER), '--input', str(input_path), '--input-root', str(input_root), '--output-dir', str(output_root), '--timeout', str(args.timeout)], args.timeout * 2 + 120)
                with assetStage('Проверка результата: геометрия, материалы и KHR_texture_basisu'):
                    optimized, _ = inspectGlb(output_path)
                    encoded_bytes = optimized.bytes
                    if original.transplant_images(optimized) != encoded_bytes:
                        raise ValueError('Optimized GLB changed non-image data or violated the KTX2 policy')
            if len(encoded_bytes) > args.max_ktx2_mib * 1024 * 1024:
                print(f'WARNING budget: KTX2 bytes: {len(encoded_bytes)} > {args.max_ktx2_mib} MiB; file will not be modified.', file=stderr)
            optimized_hash = sha256(encoded_bytes).hexdigest()
            original_url = f'assets/models/{args.category}/{args.asset_id}/{source_hash}.glb'
            optimized_url = f'assets/models-ktx2/{args.category}/{args.asset_id}/{optimized_hash}.glb'
            definition = {
                **(existing or {}), 'assetId': args.asset_id, 'category': args.category,
                'originalUrl': original_url, 'ktx2Url': optimized_url, **metadata,
                'originalBytes': len(original.bytes), 'ktx2Bytes': len(encoded_bytes),
                'sourceSha256': source_hash, 'ktx2Sha256': optimized_hash,
                'publisherPolicySha256': policy_hash,
            }
            if textured is False:
                for key in ('ktx2Url', 'ktx2Bytes', 'ktx2Sha256'):
                    definition.pop(key, None)
            if args.name is not None:
                definition['displayName'] = args.name
            if args.preview is not None:
                definition['previewUrl'] = args.preview
            updated = [definition if item['assetId'] == args.asset_id else item for item in definitions]
            if existing is None:
                updated.append(definition)
            next_manifest = (dumps(updated, ensure_ascii=False, indent=2) + '\n').encode()
            artifacts = [(PUBLIC / original_url, original.bytes)]
            if textured:
                artifacts.append((PUBLIC / optimized_url, encoded_bytes))

            if MANIFEST.read_bytes() != manifest_bytes:
                raise RuntimeError('Manifest changed during publication; retry against the current version')
            for destination, _ in artifacts:
                if destination.resolve().is_relative_to(PUBLIC / 'assets') is False:
                    raise ValueError('Output escapes the V2 public asset directory')
            with assetStage('Обновление manifest'):
                AssetPublication(ROOT, MANIFEST).commit(next_manifest, artifacts)
            print(dumps({'assetId': args.asset_id, 'originalBytes': len(original.bytes), 'ktx2Bytes': len(encoded_bytes) if textured else None, 'conversion': 'cached' if reused else 'converted' if textured else 'not-needed', 'KHR_texture_basisu': textured, 'originalUrl': original_url, 'ktx2Url': optimized_url if textured else None}, indent=2))


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--asset-id', required=True)
    parser.add_argument('--category', required=True)
    parser.add_argument('--overwrite', action='store_true')
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--timeout', type=float, default=600, help='Timeout in seconds per codec (default: 600); converter total is bounded to 2*timeout+120.')
    parser.add_argument('--name')
    parser.add_argument('--preview', help='Existing preview URL; no art files are copied or modified.')
    parser.add_argument('--max-triangles', type=int, default=100000)
    parser.add_argument('--max-textures', type=int, default=8)
    parser.add_argument('--max-texture-size', type=int, default=2048)
    parser.add_argument('--max-original-mib', type=float, default=20)
    parser.add_argument('--max-ktx2-mib', type=float, default=10)
    args = parser.parse_args()
    lock_path = Path(gettempdir()) / f'last-oasis-publish-{sha256(str(ROOT).encode()).hexdigest()}.lock'

    try:
        budgets = [args.max_triangles, args.max_textures, args.max_texture_size, args.max_original_mib, args.max_ktx2_mib, args.timeout]

        if all(isfinite(value) and value > 0 for value in budgets) is False:
            raise ValueError('Budget limits must be finite and positive')
        if args.dry_run:
            publish(args)
        else:
            with lock_path.open('a') as lock:
                flock(lock.fileno(), LOCK_EX)
                try:
                    with assetStage('Восстановление состояния после прерывания'):
                        AssetPublication(ROOT, MANIFEST).recover()
                    publish(args)
                finally:
                    flock(lock.fileno(), LOCK_UN)
    except KeyboardInterrupt:
        parser.exit(130, 'Publication interrupted; child process groups stopped.\n')
    except (OSError, ValueError, KeyError, TypeError, IndexError, RuntimeError, CalledProcessError, TimeoutExpired, StructError) as cause:
        parser.exit(1, f'Publication failed: {cause}\n')


if __name__ == '__main__':
    main()
