package com.shortylinks.shortylinks.services.ratelimit;

import com.shortylinks.shortylinks.models.RateLimitData;
import lombok.extern.slf4j.Slf4j;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Service
@Slf4j
@RequiredArgsConstructor
public class RateLimitService implements IRateLimitService {

    private final RedisTemplate<String, Object> redisTemplate;

    @Value("${shortyLink.rate-limit.requests-per-minute}")
    private int requestPerMinute;

    @Value("${shortyLink.rate-limit.requests-per-hour}")
    private int requestPerHour;

    private static final String REDIS_KEY_PREFIX = "rateLimit:";

    private final ConcurrentHashMap<String, RateLimitData> rateLimitData = new ConcurrentHashMap<>();

    @Override
    public boolean isAllowed(String clientIp) {
        // rateLimit: ip address
        String redisKey = REDIS_KEY_PREFIX + clientIp;
        LocalDateTime now = LocalDateTime.now();
        RateLimitData data = getRateLimitDataFromRedis(redisKey);
        if (data == null) {
            data = rateLimitData.computeIfAbsent(clientIp, k -> RateLimitData.builder()
                    .minuteCount(0)
                    .hourCount(0)
                    .minuteWindowStart(now)
                    .hourWindowStart(now)
                    .build());
        }

        if (isWithinMinuteWindow(data, now)) {
            if (data.getMinuteCount() >= requestPerMinute) {
                log.warn("Minute limit exceeded for {}", clientIp);
                return false;
            }
        } else {
            data.setMinuteCount(0);
            data.setMinuteWindowStart(now);
        }

        if (isWithinHoursWindow(data, now)) {
            if (data.getHourCount() >= requestPerHour) {
                log.warn("Hour limit exceeded for {}", clientIp);
                return false;
            }
        } else {
            data.setHourCount(0);
            data.setHourWindowStart(now);
        }
        data.setHourCount(data.getHourCount() + 1);
        data.setMinuteCount(data.getMinuteCount() + 1);
        saveRateLimitDataToRedis(redisKey, data);
        return true;
    }

    private boolean isWithinMinuteWindow(RateLimitData data, LocalDateTime now) {
        return data.getMinuteWindowStart() != null && ChronoUnit.MINUTES.between(data.getMinuteWindowStart(), now) < 1;
    }


    private boolean isWithinHoursWindow(RateLimitData data, LocalDateTime now) {
        return data.getHourWindowStart() != null && ChronoUnit.HOURS.between(data.getHourWindowStart(), now) < 1;
    }

    private void saveRateLimitDataToRedis(String redisKey, RateLimitData data) {
        try {
            redisTemplate.opsForValue().set(redisKey, data, 1, TimeUnit.HOURS);
        } catch (Exception e) {
            log.warn("Failed to save rate Limit data to Redis: {}", e.getMessage());
            throw new RuntimeException(e);
        }
    }

    private RateLimitData getRateLimitDataFromRedis(String redisKey) {
        try {
            return (RateLimitData) redisTemplate.opsForValue().get(redisKey);
        } catch (Exception e) {
            log.warn("Failed to get rate limit data from Redis: {}", e.getMessage());
            return null;
        }
    }

    @Override
    public int getRemainingRequest(String clientIp) {
        String redisKey = REDIS_KEY_PREFIX + clientIp;
        RateLimitData data = getRateLimitDataFromRedis(redisKey);
        if (data == null) {
            return requestPerMinute;
        }

        LocalDateTime now = LocalDateTime.now();
        if (!isWithinMinuteWindow(data, now)) {
            return requestPerMinute;
        }

        return Math.max(0, requestPerMinute - data.getMinuteCount());

    }

    @Override
    public long getTimeUntilReset(String clientIp) {
        String redisKey = REDIS_KEY_PREFIX + clientIp;
        RateLimitData data = getRateLimitDataFromRedis(redisKey);
        if (data == null) {
            return 0;
        }

        LocalDateTime now = LocalDateTime.now();
        if (data.getMinuteCount() >= requestPerMinute) {
            LocalDateTime nextMinute = data.getMinuteWindowStart()
                    .plusMinutes(1);
            return ChronoUnit.SECONDS.between(now, nextMinute);
        }
        return 0;
    }
}
