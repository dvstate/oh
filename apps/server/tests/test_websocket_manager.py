import pytest

from app.api.websocket.manager import WebSocketManager


class FakeWebSocket:
    def __init__(self):
        self.accepted = False
        self.closed = False
        self.close_code = None
        self.close_reason = None

    async def accept(self):
        self.accepted = True

    async def close(self, code=1000, reason=None):
        self.closed = True
        self.close_code = code
        self.close_reason = reason


@pytest.mark.asyncio
async def test_connect_rejects_connections_when_limit_is_reached():
    manager = WebSocketManager()

    first = FakeWebSocket()
    second = FakeWebSocket()

    assert await manager.connect(first, max_connections=1) is True
    assert await manager.connect(second, max_connections=1) is False

    assert manager.get_connection_count() == 1
    assert first.accepted is True
    assert first.closed is False
    assert second.accepted is True
    assert second.closed is True
    assert second.close_code == 1008
