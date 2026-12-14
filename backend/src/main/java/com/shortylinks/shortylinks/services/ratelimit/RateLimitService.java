package com.shortylinks.shortylinks.services.ratelimit;

import com.shortylinks.shortylinks.dto.RateLimitStatusResponse;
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
        LocalDateTime now = LocalDateTime.now();
        RateLimitData data = loadData(clientIp);
        if (data == null) {
            data = RateLimitData.builder()
                    .minuteCount(0)
                    .hourCount(0)
                    .minuteWindowStart(now)
                    .hourWindowStart(now)
                    .build();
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
        saveData(clientIp, data);
        return true;
    }

    private boolean isWithinMinuteWindow(RateLimitData data, LocalDateTime now) {
        return data.getMinuteWindowStart() != null && ChronoUnit.MINUTES.between(data.getMinuteWindowStart(), now) < 1;
    }


    private boolean isWithinHoursWindow(RateLimitData data, LocalDateTime now) {
        return data.getHourWindowStart() != null && ChronoUnit.HOURS.between(data.getHourWindowStart(), now) < 1;
    }

    /**
     * Redis is the shared store; the local map keeps limits working on this
     * instance when Redis is unreachable instead of failing every request.
     */
    private RateLimitData loadData(String clientIp) {
        RateLimitData fromRedis = getRateLimitDataFromRedis(REDIS_KEY_PREFIX + clientIp);
        return fromRedis != null ? fromRedis : rateLimitData.get(clientIp);
    }

    private void saveData(String clientIp, RateLimitData data) {
        rateLimitData.put(clientIp, data);
        try {
            redisTemplate.opsForValue().set(REDIS_KEY_PREFIX + clientIp, data, 1, TimeUnit.HOURS);
        } catch (Exception e) {
            log.warn("Failed to save rate limit data to Redis, using in-memory fallback: {}", e.getMessage());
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
        RateLimitData data = loadData(clientIp);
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
        return getStatus(clientIp).getRetryAfterSeconds();
    }

    @Override
    public RateLimitStatusResponse getStatus(String clientIp) {
        RateLimitData data = loadData(clientIp);
        LocalDateTime now = LocalDateTime.now();

        boolean minuteOpen = data != null && isWithinMinuteWindow(data, now);
        boolean hourOpen = data != null && isWithinHoursWindow(data, now);
        int minuteRemaining = minuteOpen ? Math.max(0, requestPerMinute - data.getMinuteCount()) : requestPerMinute;
        int hourRemaining = hourOpen ? Math.max(0, requestPerHour - data.getHourCount()) : requestPerHour;

        long retryAfter = 0;
        if (hourOpen && hourRemaining == 0) {
            retryAfter = secondsUntil(now, data.getHourWindowStart().plusHours(1));
        } else if (minuteOpen && minuteRemaining == 0) {
            retryAfter = secondsUntil(now, data.getMinuteWindowStart().plusMinutes(1));
        }

        return RateLimitStatusResponse.builder()
                .minuteLimit(requestPerMinute)
                .minuteRemaining(minuteRemaining)
                .hourLimit(requestPerHour)
                .hourRemaining(hourRemaining)
                .retryAfterSeconds(retryAfter)
                .build();
    }

    private long secondsUntil(LocalDateTime now, LocalDateTime target) {
        // Round up so the client never retries a fraction of a second too early.
        long millis = ChronoUnit.MILLIS.between(now, target);
        return Math.max(1, (millis + 999) / 1000);
    }
}
