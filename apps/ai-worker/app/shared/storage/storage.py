import hashlib
import ipaddress
import os
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse
import httpx
from ...config import settings


def _validate_external_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Invalid URL scheme or host")
    host = parsed.hostname.lower()
    if host in ("localhost", "metadata.google.internal") or host.endswith(".local"):
        raise ValueError("Blocked internal hostname")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved:
            raise ValueError("Blocked non-public IP address")
    except ValueError as exc:
        if "Blocked" in str(exc):
            raise


def _resolve_safe_path(base_dir: str, relative_path: str) -> str:
    base = Path(base_dir).resolve()
    target = (base / relative_path).resolve()
    if not target.is_relative_to(base):
        raise ValueError("Path traversal detected")
    return str(target)


class StorageService:
    @staticmethod
    def compute_sha256(data: bytes) -> str:
        return hashlib.sha256(data).hexdigest()

    @staticmethod
    async def load_image_bytes(
        file_path: Optional[str] = None,
        url: Optional[str] = None,
    ) -> bytes:
        if file_path and os.path.exists(file_path):
            with open(file_path, "rb") as f:
                return f.read()

        if url:
            _validate_external_url(url)
            async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                if len(resp.content) > 20 * 1024 * 1024:
                    raise ValueError("Downloaded image exceeds 20MB limit")
                return resp.content

        raise ValueError("Neither valid file_path nor url was provided or file does not exist")

    @staticmethod
    def save_bytes(data: bytes, target_path: str) -> str:
        Path(os.path.dirname(target_path)).mkdir(parents=True, exist_ok=True)
        with open(target_path, "wb") as f:
            f.write(data)
        return target_path

    @staticmethod
    def get_tmp_path(filename: str) -> str:
        return _resolve_safe_path(settings.ai_tmp_dir, filename)

    @staticmethod
    def get_upload_path(relative_path: str) -> str:
        return _resolve_safe_path(settings.shared_upload_dir, relative_path)
