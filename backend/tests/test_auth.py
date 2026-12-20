"""Unit tests for Cognito ID token verification with mocked JWKS."""

from __future__ import annotations

import base64
import json
import time

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app import auth
from app.api import app
from app.journeys_store import _memory_store

client = TestClient(app)


def _b64uint(value: int) -> str:
    raw = value.to_bytes((value.bit_length() + 7) // 8, "big")
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _make_key_and_jwks(kid: str = "test-kid-1"):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = private_key.public_key().public_numbers()
    jwks = {
        "keys": [
            {
                "kty": "RSA",
                "kid": kid,
                "use": "sig",
                "alg": "RS256",
                "n": _b64uint(numbers.n),
                "e": _b64uint(numbers.e),
            }
        ]
    }
    return private_key, jwks


def _sign_token(private_key, *, kid: str, iss: str, aud: str, sub: str, token_use: str = "id") -> str:
    now = int(time.time())
    payload = {
        "sub": sub,
        "iss": iss,
        "aud": aud,
        "token_use": token_use,
        "iat": now,
        "exp": now + 3600,
    }
    return jwt.encode(payload, private_key, algorithm="RS256", headers={"kid": kid})


def setup_function() -> None:
    _memory_store.clear()
    auth.clear_jwks_cache()


def test_cognito_valid_token_isolates_by_sub(monkeypatch) -> None:
    pool_id = "ap-south-1_TestPool123"
    client_id = "testclientid123"
    issuer = f"https://cognito-idp.ap-south-1.amazonaws.com/{pool_id}"
    private_key, jwks = _make_key_and_jwks()

    monkeypatch.setenv("COGNITO_USER_POOL_ID", pool_id)
    monkeypatch.setenv("COGNITO_CLIENT_ID", client_id)
    monkeypatch.setenv("COGNITO_REGION", "ap-south-1")
    monkeypatch.delenv("FOGMODE_TABLE", raising=False)
    monkeypatch.setattr(auth, "fetch_jwks", lambda _url: jwks)

    tok = _sign_token(private_key, kid="test-kid-1", iss=issuer, aud=client_id, sub="sub-alice")

    # Missing token rejected when Cognito is configured
    missing = client.get("/journeys")
    assert missing.status_code == 401

    res = client.post(
        "/journeys",
        json={
            "label": "Alice Trip",
            "origin": "NDLS",
            "interchange": "CNB",
            "destination": "LKO",
        },
        headers={"Authorization": f"Bearer {tok}", "X-Passenger-Id": "spoofed-header"},
    )
    assert res.status_code == 201
    assert res.json()["passengerId"] == "sub-alice"

    listed = client.get("/journeys", headers={"Authorization": f"Bearer {tok}"})
    assert listed.status_code == 200
    assert len(listed.json()) == 1


def test_cognito_rejects_wrong_audience_and_issuer(monkeypatch) -> None:
    pool_id = "ap-south-1_TestPool123"
    client_id = "testclientid123"
    issuer = f"https://cognito-idp.ap-south-1.amazonaws.com/{pool_id}"
    private_key, jwks = _make_key_and_jwks()

    monkeypatch.setenv("COGNITO_USER_POOL_ID", pool_id)
    monkeypatch.setenv("COGNITO_CLIENT_ID", client_id)
    monkeypatch.setenv("COGNITO_REGION", "ap-south-1")
    monkeypatch.setattr(auth, "fetch_jwks", lambda _url: jwks)

    bad_aud = _sign_token(private_key, kid="test-kid-1", iss=issuer, aud="wrong-aud", sub="u1")
    assert client.get("/journeys", headers={"Authorization": f"Bearer {bad_aud}"}).status_code == 401

    bad_iss = _sign_token(
        private_key,
        kid="test-kid-1",
        iss="https://cognito-idp.ap-south-1.amazonaws.com/wrong",
        aud=client_id,
        sub="u1",
    )
    assert client.get("/journeys", headers={"Authorization": f"Bearer {bad_iss}"}).status_code == 401

    access_tok = _sign_token(
        private_key,
        kid="test-kid-1",
        iss=issuer,
        aud=client_id,
        sub="u1",
        token_use="access",
    )
    assert (
        client.get("/journeys", headers={"Authorization": f"Bearer {access_tok}"}).status_code == 401
    )


def test_guest_fallback_when_cognito_unset(monkeypatch) -> None:
    monkeypatch.delenv("COGNITO_USER_POOL_ID", raising=False)
    monkeypatch.delenv("COGNITO_CLIENT_ID", raising=False)
    monkeypatch.delenv("FOGMODE_TABLE", raising=False)
    assert json.loads(client.get("/journeys", headers={"X-Passenger-Id": "g-1"}).text) == []
