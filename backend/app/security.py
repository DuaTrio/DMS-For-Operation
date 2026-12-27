import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

MIN_PASSWORD_LENGTH = 8

_hasher = PasswordHasher()  # Argon2id dengan parameter default argon2-cffi
# Hash dummy untuk menyamakan waktu respons saat username tidak ada.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def verify_dummy(password: str) -> None:
    verify_password(_DUMMY_HASH, password)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def password_problem(password: str) -> str | None:
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"Password minimal {MIN_PASSWORD_LENGTH} karakter"
    if len(password) > 256:
        return "Password terlalu panjang"
    missing = [
        label
        for label, found in (
            ("huruf kapital", any(c.isupper() for c in password)),
            ("huruf kecil", any(c.islower() for c in password)),
            ("angka", any(c.isdigit() for c in password)),
            ("simbol", any(not c.isalnum() and not c.isspace() for c in password)),
        )
        if not found
    ]
    if missing:
        return "Password harus memuat " + ", ".join(missing)
    return None
