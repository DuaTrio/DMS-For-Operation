"""Antarmuka storage. Tahap ini hanya LocalAdapter; SFTP/FTPS menyusul (docs/06-storage.md)."""

import hashlib
import os
import shutil
import uuid
from pathlib import Path
from typing import Protocol


class UnsafePathError(ValueError):
    pass


class StorageAdapter(Protocol):
    def put(self, local_path: Path, remote_path: str) -> None: ...
    def move(self, source: str, target: str) -> None: ...
    def exists(self, remote_path: str) -> bool: ...
    def sha256(self, remote_path: str) -> str: ...
    def delete(self, remote_path: str) -> None: ...


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


class LocalAdapter:
    def __init__(self, root: str | Path):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def resolve(self, remote_path: str) -> Path:
        parts = remote_path.split("/")
        if any(p in ("", ".", "..") or "\\" in p or ":" in p or "\x00" in p for p in parts):
            raise UnsafePathError(f"Path tidak aman: {remote_path!r}")
        # Komponen sudah divalidasi, jadi hasil gabungan pasti di bawah root. resolve() tidak dipakai:
        # di Windows hasilnya bisa berubah bentuk saat folder dibuat paralel. Link ditolak satu per satu.
        target = self.root
        for part in parts:
            target = target / part
            if target.is_symlink() or os.path.isjunction(target):
                raise UnsafePathError(f"Path melewati link: {remote_path!r}")
        return target

    @staticmethod
    def _publish(source: Path, target: Path) -> None:
        """Memindahkan source ke target tanpa pernah menimpa (FileExistsError bila target ada)."""
        try:
            os.link(source, target)
        except FileExistsError:
            raise
        except OSError:
            # Filesystem tanpa hard link (mis. sebagian share jaringan): buat eksklusif lalu salin.
            with open(source, "rb") as reader, open(target, "xb") as writer:
                try:
                    shutil.copyfileobj(reader, writer)
                except BaseException:
                    writer.close()
                    target.unlink(missing_ok=True)
                    raise
        source.unlink()

    def put(self, local_path: Path, remote_path: str) -> None:
        target = self.resolve(remote_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        partial = target.parent / f".{uuid.uuid4().hex}.part"
        try:
            shutil.copyfile(local_path, partial)
            self._publish(partial, target)
        finally:
            partial.unlink(missing_ok=True)

    def move(self, source: str, target: str) -> None:
        destination = self.resolve(target)
        destination.parent.mkdir(parents=True, exist_ok=True)
        self._publish(self.resolve(source), destination)

    def local_path(self, remote_path: str) -> Path:
        return self.resolve(remote_path)

    def exists(self, remote_path: str) -> bool:
        return self.resolve(remote_path).exists()

    def sha256(self, remote_path: str) -> str:
        return file_sha256(self.resolve(remote_path))

    def delete(self, remote_path: str) -> None:
        self.resolve(remote_path).unlink(missing_ok=True)
