"""Noninteractive, bounded child process groups, including encoder descendants."""
from os import killpg
from shlex import join
from signal import SIGKILL, SIGTERM
from subprocess import CalledProcessError, DEVNULL, PIPE, Popen, TimeoutExpired
from sys import stderr
from time import monotonic


def runAssetCommand(command, timeout, capture=False):
    started = monotonic()
    process = None
    output = None
    errors = None

    print(f'[COMMAND timeout={timeout:g}s stdin=DEVNULL] {join(command)}', file=stderr, flush=True)
    try:
        process = Popen(command, stdin=DEVNULL, stdout=PIPE if capture else None,
                        stderr=PIPE if capture else None, text=True, start_new_session=True)
        while process.returncode is None:
            remaining = timeout - (monotonic() - started)

            if remaining > 0:
                try:
                    output, errors = process.communicate(timeout=min(10, remaining))
                except TimeoutExpired:
                    print(f'[RUNNING] pid={process.pid} {monotonic() - started:.1f}s: {join(command)}', file=stderr, flush=True)
            else:
                raise TimeoutExpired(command, timeout)
        if process.returncode == 0:
            return output or ''
        if errors:
            print(errors, file=stderr, flush=True)
        raise CalledProcessError(process.returncode, command, output=output, stderr=errors)
    finally:
        if process is not None:
            try:
                killpg(process.pid, SIGTERM)
            except ProcessLookupError:
                pass
            try:
                process.wait(timeout=8)
            except (TimeoutExpired, KeyboardInterrupt):
                pass
            finally:
                try:
                    killpg(process.pid, SIGKILL)
                except ProcessLookupError:
                    pass
                process.wait(timeout=8)
