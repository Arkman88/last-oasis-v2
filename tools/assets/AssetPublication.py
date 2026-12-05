"""Recoverable publication: immutable GLBs first, atomic manifest pointer last."""
from hashlib import sha256
from json import dumps, loads
from os import fsync, replace


class AssetPublication:
    def __init__(self, root, manifest):
        self.root = root
        self.manifest = manifest
        self.journal = root / 'assets/.publish-transaction.json'

    def recover(self):
        if self.journal.exists():
            transaction = loads(self.journal.read_text())
            completed = []

            for item in transaction['created']:
                destination = (self.root / item['path']).resolve()

                if destination.is_relative_to(self.root / 'apps/client/public/assets'):
                    completed.append(destination.is_file() and sha256(destination.read_bytes()).hexdigest() == item['sha256'])
                else:
                    raise ValueError('Unsafe publication journal path')
            committed = sha256(self.manifest.read_bytes()).hexdigest() == transaction['manifestSha256'] and all(completed)

            if committed is False:
                for item in transaction['created']:
                    destination = (self.root / item['path']).resolve()

                    if destination.is_relative_to(self.root / 'apps/client/public/assets'):
                        if destination.is_file():
                            destination.unlink()
                    else:
                        raise ValueError('Unsafe publication journal path')
            self.journal.unlink()
        self.manifest.with_suffix('.publish.tmp').unlink(missing_ok=True)
        self.journal.with_suffix('.tmp').unlink(missing_ok=True)

    def commit(self, manifest_bytes, artifacts):
        created = []
        manifest_temporary = self.manifest.with_suffix('.publish.tmp')
        journal_temporary = self.journal.with_suffix('.tmp')
        transaction = {'manifestSha256': sha256(manifest_bytes).hexdigest(), 'created': []}

        for destination, payload in artifacts:
            if destination.exists():
                if destination.read_bytes() != payload:
                    raise FileExistsError(f'Immutable asset path has different contents: {destination}')
            else:
                created.append((destination, payload))
                transaction['created'].append({'path': destination.relative_to(self.root).as_posix(), 'sha256': sha256(payload).hexdigest()})
        try:
            with journal_temporary.open('wb') as output:
                output.write((dumps(transaction, indent=2) + '\n').encode())
                output.flush()
                fsync(output.fileno())
            replace(journal_temporary, self.journal)
            for destination, payload in created:
                destination.parent.mkdir(parents=True, exist_ok=True)
                with destination.open('xb') as output:
                    output.write(payload)
                    output.flush()
                    fsync(output.fileno())
            with manifest_temporary.open('wb') as output:
                output.write(manifest_bytes)
                output.flush()
                fsync(output.fileno())
            replace(manifest_temporary, self.manifest)
        finally:
            self.recover()
