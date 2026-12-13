from fastapi.testclient import TestClient

import server


def test_health_endpoint_returns_ok():
    response = TestClient(server.app).get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
