EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
BCRYPT_MAX_PASSWORD_BYTES = 72


def validate_bcrypt_password(password: str) -> str:
    if len(password.encode("utf-8")) > BCRYPT_MAX_PASSWORD_BYTES:
        raise ValueError(
            f"Password cannot exceed {BCRYPT_MAX_PASSWORD_BYTES} UTF-8 bytes when using bcrypt"
        )
    return password
