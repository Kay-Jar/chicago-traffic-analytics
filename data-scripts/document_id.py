import hashlib


def documentID(*parts):
    value = "|".join(str(part) for part in parts)
    return hashlib.sha256(value.encode()).hexdigest()