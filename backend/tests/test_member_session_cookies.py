from starlette.requests import Request

import server


def _request(scheme):
    return Request({
        "type": "http",
        "http_version": "1.1",
        "method": "POST",
        "scheme": scheme,
        "path": "/",
        "headers": [],
        "client": ("127.0.0.1", 12345),
        "server": ("api.nalayak.store", 443 if scheme == "https" else 80),
    })


def test_member_session_cookie_is_cross_site_secure_on_https():
    assert server._member_session_cookie_settings(_request("https")) == {
        "secure": True,
        "samesite": "none",
    }


def test_member_session_cookie_uses_lax_for_local_http(monkeypatch):
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)

    assert server._member_session_cookie_settings(_request("http")) == {
        "secure": False,
        "samesite": "lax",
    }


def test_member_session_cookie_is_secure_behind_render_proxy(monkeypatch):
    monkeypatch.setenv(
        "RENDER_EXTERNAL_URL",
        "https://nalayak-24zv.onrender.com",
    )

    assert server._member_session_cookie_settings(_request("http")) == {
        "secure": True,
        "samesite": "none",
    }
