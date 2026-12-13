package com.shortylinks.shortylinks.services.urlshortner;

import com.shortylinks.shortylinks.dto.ShortenUrlRequest;
import com.shortylinks.shortylinks.dto.ShortenUrlResponse;
import com.shortylinks.shortylinks.dto.UrlAnalyticsResponse;
import com.shortylinks.shortylinks.dto.UrlStatsResponse;
import com.shortylinks.shortylinks.models.ClickEvent;
import com.shortylinks.shortylinks.models.UrlData;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cglib.core.Local;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class UrlShortnerService implements IUrlShortnerService {
    private final RedisTemplate<String, Object> redisTemplate;

    private final Map<String, UrlData> urlMappings = new ConcurrentHashMap<>();

    private final Map<String, List<ClickEvent>> clickEvents = new ConcurrentHashMap<>();
    @Value("${shortylink.base-url}")
    private String baseUrl;
    @Value("${shortylink.short-code.length}")
    private int shortcodeLength;
    @Value("${shortylink.short-code.max-attempts}")
    private int maximumGenerationAttempts;
    @Value("${shortylink.cache.ttl-minutes}")
    private int cacheTtlMinutes;

    private static final String BASE_62_CHARS = "0987654321ABCDEGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

    @Override
    public ShortenUrlResponse shortenUrl(ShortenUrlRequest shortenUrlRequest, String clientIp) {
        String shortCode = shortenUrlRequest.getCustomAlias();
        if (shortCode == null || shortCode.trim().isEmpty()) {
            shortCode = generateUniqueShortCode();
        } else {
            shortCode = shortCode.trim();
            if (shortCodeExists(shortCode)) {
                throw new IllegalArgumentException("Custom Alias already exists!");
            }
        }
        UrlData urlData = UrlData.builder()
                .orginalUrl(shortenUrlRequest.getOriginalUrl())
                .shortCode(shortCode)
                .expiresAt(shortenUrlRequest.getExpiresAt())
                .createdAt(LocalDateTime.now())
                .createdBy(clientIp)
                .clickCount(0)
                .isActive(true)
                .clickEventList(new ArrayList<>())
                .build();
        urlMappings.put(shortCode, urlData);
        clickEvents.put(shortCode, new ArrayList<>());
        cacheUrl(shortCode, shortenUrlRequest.getOriginalUrl());
        log.info("Created short URL: {} -> {}", shortCode, shortenUrlRequest.getOriginalUrl());
        return ShortenUrlResponse.builder()
                .shortUrl(buildShortUrl(shortCode))
                .shortCode(shortCode)
                .originalUrl(shortenUrlRequest.getOriginalUrl())
                .createdAt(urlData.getCreatedAt())
                .expiresAt(urlData.getExpiresAt())
                .build();
    }

    @Override
    public Optional<String> getOriginalUrl(String shortCode) {
        String cachedUrl = getCachedUrl(shortCode);
        if (cachedUrl != null) {
            return Optional.of(cachedUrl);
        }
        UrlData urlData = urlMappings.get(shortCode);
        if (urlData != null && urlData.isActive()) {
            if (isExpired(urlData)) {
                urlData.setActive(false);
                return Optional.empty();
            }
            cacheUrl(shortCode, urlData.getOrginalUrl());
            return Optional.of(urlData.getOrginalUrl());
        }
        return Optional.empty();
    }

    @Override
    public void recordClick(String shortcode, String clientIp, String userAgent, String referrer) {
        UrlData urlData = urlMappings.get(shortcode);

        if (urlData != null && urlData.isActive()) {
            urlData.setClickCount(urlData.getClickCount() + 1);
            ClickEvent clickEvent = ClickEvent.builder().timestamp(LocalDateTime.now())
                    .ipAddress(clientIp)
                    .userAgent(userAgent)
                    .referrer(referrer)
                    .build();
            clickEvents.get(shortcode).add(clickEvent);
            log.debug("Recorded click event for short code: {}", shortcode);
        }
    }

    @Override
    public Optional<UrlStatsResponse> getUrlStats(String shortcode) {
        UrlData urlData = urlMappings.get(shortcode);
        if (urlData == null)
            return Optional.empty();

        return Optional.of(UrlStatsResponse.builder()
                .shortCode(shortcode)
                .originalUrl(urlData.getOrginalUrl())
                .clickCount(urlData.getClickCount())
                .createdAt(urlData.getCreatedAt())
                .expiresAt(urlData.getExpiresAt())
                .isActive(urlData.isActive())
                .createdBy(urlData.getCreatedBy())
                .build());
    }

    @Override
    public Optional<UrlAnalyticsResponse> getUrlAnalytics(String shortcode) {
        UrlData urlData = urlMappings.get(shortcode);
        if (urlData == null)
            return Optional.empty();

        List<ClickEvent> clicks = clickEvents.getOrDefault(shortcode, new ArrayList<>());
        Map<String, Integer> clicksByreferrer = clicks.stream().filter(c -> c.getReferrer() != null)
                .collect(Collectors.groupingBy(ClickEvent::getReferrer, Collectors.summingInt(e -> 1)));

        Map<String, Integer> clicksByHour = clicks.stream()
                .collect(Collectors.groupingBy(c -> c.getTimestamp().getHour() + ":00",
                        Collectors.summingInt(e -> 1)));

        Map<String, Integer> clicksByDay = clicks.stream()
                .collect(Collectors.groupingBy(c -> c.getTimestamp().toLocalDate().toString(),
                        Collectors.summingInt(e -> 1)));

        List<ClickEvent> recentClicks = clicks.stream()
                .sorted((a, b) -> b.getTimestamp().compareTo(a.getTimestamp())).limit(10)
                .toList();
        return Optional.of(
                UrlAnalyticsResponse.builder()
                        .shortCode(shortcode)
                        .originalUrl(urlData.getOrginalUrl())
                        .totalClicks(urlData.getClickCount())
                        .createdAt(urlData.getCreatedAt())
                        .expiresAt(urlData.getExpiresAt())
                        .recentClicks(recentClicks)
                        .clicksByReferrer(clicksByreferrer)
                        .clicksByHour(clicksByHour)
                        .clicksByDay(clicksByDay).build()
        );
    }

    @Override
    public boolean deleteUrl(String shortcode) {
        UrlData urlData = urlMappings.get(shortcode);
        if (urlData != null) {
            urlData.setActive(false);
            deleteCachedUrl(shortcode);
            log.info("Deleted Cached url for {}", shortcode);
            return true;
        }
        return false;
    }

    @Override
    public void cleanUpExpiredUrls() {
        int cleanedCount = 0;
        LocalDateTime now = LocalDateTime.now();

        for (Map.Entry<String, UrlData> entry : urlMappings.entrySet()) {
            UrlData urlData = entry.getValue();
            if (urlData.getExpiresAt() != null && urlData.getExpiresAt().isBefore(now) && urlData.isActive()) {
                urlData.setActive(false);
                deleteCachedUrl(entry.getKey());
                cleanedCount++;
            }
        }

        if (cleanedCount > 0) {
            log.info("Cleaned expired url's count : {}", cleanedCount);
        }
    }

    private void deleteCachedUrl(String shortcode) {
        try {
            redisTemplate.delete("url:" + shortcode);
        } catch (Exception e) {
            log.warn("Failed to delete cached url for {} : {}", shortcode, e.getMessage());
        }
    }

    private boolean isExpired(UrlData urlData) {
        return urlData.getExpiresAt() != null && urlData.getExpiresAt().isBefore(LocalDateTime.now());
    }

    private String getCachedUrl(String shortCode) {
        try {
            return (String) redisTemplate.opsForValue().get("url:" + shortCode);
        } catch (Exception e) {
            log.warn("fail to read cached url for {}: {}", shortCode, e.getMessage());
            return null;
        }
    }

    private String buildShortUrl(String shortCode) {
        // http://localhost:8080 or http://localhost:8080/
        String normalized = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        return normalized + "/api/" + shortCode;
    }

    private void cacheUrl(String shortCode, String originalUrl) {
        try {
            redisTemplate.opsForValue().set("url:" + shortCode, originalUrl, cacheTtlMinutes, TimeUnit.MINUTES);
        } catch (Exception e) {
            log.warn("Failed to cache URL for {}: {}", shortCode, e.getMessage());
        }
    }

    private String generateUniqueShortCode() {
        for (int attempt = 0; attempt < maximumGenerationAttempts; attempt++) {
            String code = generateRandomBase62();
            if (!shortCodeExists(code))
                return code;
        }
        throw new RuntimeException("Failed to genrate short code after " + maximumGenerationAttempts + " attempts");
    }

    private boolean shortCodeExists(String code) {
        return urlMappings.containsKey(code);
    }


    private String generateRandomBase62() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < shortcodeLength; i++) {
            int index = ThreadLocalRandom.current().nextInt(BASE_62_CHARS.length());
            sb.append(BASE_62_CHARS.charAt(index));
        }
        return sb.toString();
    }

}
