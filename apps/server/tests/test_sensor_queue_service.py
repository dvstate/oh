from datetime import datetime, timezone
from unittest.mock import MagicMock

import pytest

from shared.models import SensorData
from shared.services.sensor_queue_service import SensorQueueService


class FakeRedisList:
    def __init__(self):
        self.items = []
        self.rpop_calls = []

    async def lpush(self, key, value):
        self.items.insert(0, value)
        return len(self.items)

    async def rpop(self, key, count=None):
        self.rpop_calls.append((key, count))
        if not self.items:
            return []

        if count is None:
            return self.items.pop()

        popped = []
        for _ in range(min(count, len(self.items))):
            popped.append(self.items.pop())
        return popped

    async def llen(self, key):
        return len(self.items)


def make_sensor(sensor_id: str) -> SensorData:
    return SensorData(
        SensorId=sensor_id,
        Time=datetime.now(timezone.utc),
        Tags={},
        Fields={"value": 1},
    )


@pytest.mark.asyncio
async def test_get_sensor_data_batch_uses_atomic_rpop_and_preserves_fifo_order():
    redis_client = FakeRedisList()
    redis_manager = MagicMock(redis_client=redis_client)
    service = SensorQueueService(redis_manager)

    await service.queue_sensor_data(make_sensor("sensor_one"))
    await service.queue_sensor_data(make_sensor("sensor_two"))
    await service.queue_sensor_data(make_sensor("sensor_three"))

    batch = await service.get_sensor_data_batch(batch_size=2)

    assert [item.SensorId for item in batch] == ["sensor_one", "sensor_two"]
    assert redis_client.rpop_calls == [(service.QUEUE_KEY, 2)]
    assert await service.get_queue_length() == 1


@pytest.mark.asyncio
async def test_get_sensor_data_batch_returns_empty_for_non_positive_batch_size():
    redis_client = FakeRedisList()
    redis_manager = MagicMock(redis_client=redis_client)
    service = SensorQueueService(redis_manager)

    assert await service.get_sensor_data_batch(batch_size=0) == []
    assert redis_client.rpop_calls == []
