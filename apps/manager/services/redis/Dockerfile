FROM redis:7-alpine

# Copy custom Redis configuration
COPY services/redis/redis.conf /usr/local/etc/redis/redis.conf

CMD ["redis-server", "/usr/local/etc/redis/redis.conf"]
