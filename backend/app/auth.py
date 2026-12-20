"""Amazon Cognito ID token verification for Fog Mode ``/journeys`` endpoints.

When ``COGNITO_USER_POOL_ID`` and ``COGNITO_CLIENT_ID`` are configured, every
request must present a valid ``Authorization: Bearer <id_token>`` verified
against the pool's JWKS, issuer, and audience. When unset (local development
and unit tests), requests fall back to ``X-Passenger-Id`` or ``"guest"``.
"""

from __future__ import annotations

import json
import os
import threading
import urllib.request
from typing import Any, Dict, Optional

import jwt
from fastapi import HTTPException

_jwks_lock = threading.Lock()
_jwks_cache: Dict[str, Dict[str, Any]] = {}


def _cognito_config() -> Optional[Dict[str, str]]:
    pool_id = os.getenv("COGNITO_USER_POOL_ID", "").strip()
    client_id = os.getenv("COGNITO_CLIENT_ID", "").strip()
    if not pool_id or not client_id:
        return None
    region = os.getenv("COGNITO_REGION", "").strip() or pool_id.split("_", 1)[0]
    issuer = f"https://cognito-idp.{region}.amazonaws.com/{pool_id}"
    return {
        "pool_id": pool_id,
        "client_id": client_id,
        "region": region,
        "issuer": issuer,
        "jwks_url": f"{issuer}/.well-known/jwks.json",
    }


def fetch_jwks(jwks_url: str) -> Dict[str, Any]:
    """Fetch and cache the Cognito User Pool JWKS document."""
    with _jwks_lock:
        cached = _jwks_cache.get(jwks_url)
        if cached is not None:
            return cached
    with urllib.request.urlopen(jwks_url, timeout=5) as response:
        data = json.loads(response.read().decode("utf-8"))
    with _jwks_lock:
        _jwks_cache[jwks_url] = data
    return data


def clear_jwks_cache() -> None:
    with _jwks_lock:
        _jwks_cache.clear()


def verify_cognito_id_token(token: str, cfg: Dict[str, str]) -> str:
    """Verify a Cognito ID JWT and return its ``sub`` claim."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid token header.") from exc

    kid = header.get("kid")
    if not kid:
        raise HTTPException(status_code=401, detail="Token missing key id.")

    try:
        jwks = fetch_jwks(cfg["jwks_url"])
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Unable to load signing keys.") from exc

    jwk = next((k for k in jwks.get("keys", []) if k.get("kid") == kid), None)
    if jwk is None:
        # Refresh once in case keys rotated.
        clear_jwks_cache()
        try:
            jwks = fetch_jwks(cfg["jwks_url"])
        except Exception as exc:
            raise HTTPException(status_code=401, detail="Unable to load signing keys.") from exc
        jwk = next((k for k in jwks.get("keys", []) if k.get("kid") == kid), None)
    if jwk is None:
        raise HTTPException(status_code=401, detail="Signing key not found.")

    try:
        public_key = jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(jwk))
        claims = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            audience=cfg["client_id"],
            issuer=cfg["issuer"],
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail=f"Token verification failed: {exc}") from exc

    if claims.get("token_use") != "id":
        raise HTTPException(status_code=401, detail="Expected a Cognito ID token.")

    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise HTTPException(status_code=401, detail="Token missing passenger subject.")
    return sub.strip()


def resolve_passenger_id(
    authorization: Optional[str],
    x_passenger_id: Optional[str],
) -> str:
    """Resolve authenticated Cognito ``sub`` or fall back to guest header locally."""
    cfg = _cognito_config()
    if cfg is not None:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(status_code=401, detail="Missing bearer ID token.")
        token = authorization.split(" ", 1)[1].strip()
        if not token:
            raise HTTPException(status_code=401, detail="Empty bearer ID token.")
        return verify_cognito_id_token(token, cfg)

    guest = (x_passenger_id or "").strip()
    return guest or "guest"
