"""Filesystem contract for this checkout and the external art library."""
from os import environ
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
RUNTIME_ROOT = Path(environ.get('LAST_OASIS_ROOT', PROJECT_ROOT)).expanduser().resolve()
ART_ROOT = Path(environ.get('LAST_OASIS_ART_ROOT', PROJECT_ROOT.parent / 'last-oasis-art')).expanduser().resolve()
DONOR_ROOT = (PROJECT_ROOT.parent / 'last-oasis').resolve()

if RUNTIME_ROOT != PROJECT_ROOT:
    raise ValueError('LAST_OASIS_ROOT must point to this last-oasis-v2 checkout; donor writes are forbidden.')
if ART_ROOT == RUNTIME_ROOT or RUNTIME_ROOT in ART_ROOT.parents or ART_ROOT in RUNTIME_ROOT.parents:
    raise ValueError('LAST_OASIS_ART_ROOT must be separate from the game checkout.')
if ART_ROOT == DONOR_ROOT or DONOR_ROOT in ART_ROOT.parents:
    raise ValueError('LAST_OASIS_ART_ROOT must not point into the donor project.')
