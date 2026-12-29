/**
 * Exact Sliding Window Log over a single Redis sorted set.
 *
 * KEYS[1] bucket
 * ARGV[1] limit
 * ARGV[2] window in milliseconds
 * ARGV[3] unique member suffix
 *
 * Returns { allowed, remaining, retryAfterMs, resetAt }.
 */
export const SLIDING_WINDOW_LOG_SCRIPT = `
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)

redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])

if count >= limit then
  local index = count - limit
  local oldest = tonumber(redis.call('ZRANGE', KEYS[1], index, index, 'WITHSCORES')[2])
  local resetAt = oldest + window
  return { 0, 0, math.max(1, resetAt - now), resetAt }
end

redis.call('ZADD', KEYS[1], now, now .. ':' .. ARGV[3])
redis.call('PEXPIRE', KEYS[1], window)
local oldest = tonumber(redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')[2])
return { 1, limit - count - 1, 0, oldest + window }
`;
