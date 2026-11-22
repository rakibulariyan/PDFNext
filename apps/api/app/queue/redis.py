from redis import Redis, RedisError
from rq import Queue
from app.core.config import settings

_redis_conn = None

def get_redis_connection() -> Redis:
    global _redis_conn
    if _redis_conn is None:
        _redis_conn = Redis.from_url(
            settings.REDIS_URL,
            socket_connect_timeout=0.5,
            socket_timeout=0.5,
        )
    return _redis_conn

def get_queue(name: str = "default") -> Queue:
    conn = get_redis_connection()
    # Ping to verify active connection before queue operations
    conn.ping()
    return Queue(name, connection=conn)
