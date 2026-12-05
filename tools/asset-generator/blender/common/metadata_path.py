"""Metadata uses portable relative paths, including the neighbouring art directory."""
from os.path import relpath


def metadata_path(path, root):
    return relpath(path, root)
