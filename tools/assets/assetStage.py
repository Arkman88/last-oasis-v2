"""Live stage timings shared by publication and texture conversion."""
from contextlib import contextmanager
from sys import stderr
from time import monotonic


@contextmanager
def assetStage(label):
    started = monotonic()

    print(f'[START] {label}', file=stderr, flush=True)
    try:
        yield
    except BaseException:
        print(f'[FAILED] {label}: {monotonic() - started:.2f}s', file=stderr, flush=True)
        raise
    else:
        print(f'[DONE] {label}: {monotonic() - started:.2f}s', file=stderr, flush=True)
