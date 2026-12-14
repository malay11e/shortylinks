package com.shortylinks.shortylinks.controllers;

import com.shortylinks.shortylinks.dto.BatchStatsRequest;
import com.shortylinks.shortylinks.dto.RateLimitStatusResponse;
import com.shortylinks.shortylinks.dto.ShortenUrlRequest;
import com.shortylinks.shortylinks.dto.ShortenUrlResponse;
import com.shortylinks.shortylinks.dto.UrlAnalyticsResponse;
import com.shortylinks.shortylinks.dto.UrlStatsResponse;
import com.shortylinks.shortylinks.services.ratelimit.IRateLimitService;
import com.shortylinks.shortylinks.services.urlshortner.IUrlShortnerService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@RestController
@RequestMapping("/api")
@Slf4j
@RequiredArgsConstructor
public class UrlShortnerController {
    private final IUrlShortnerService urlShortnerService;
    private final IRateLimitService rateLimitService;

    @PostMapping("/shorten")
    public ResponseEntity<?> shortenUrl(@Valid @RequestBody ShortenUrlRequest shortenUrlRequest, HttpServletRequest httpServletRequest) {
        String clientIp = getClientIp(httpServletRequest);
        if (!rateLimitService.isAllowed(clientIp)) {
            RateLimitStatusResponse limit = rateLimitService.getStatus(clientIp);
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(limit.getRetryAfterSeconds()))
                    .body(Map.of("error", "Rate limit exceeded",
                            "remainingRequests", limit.getMinuteRemaining(),
                            "timeUntilReset", limit.getRetryAfterSeconds(),
                            "rateLimit", limit));
        }
        try {
            ShortenUrlResponse response = urlShortnerService.shortenUrl(shortenUrlRequest, clientIp);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Internal Server Error"));
        }
    }

    @GetMapping("/{shortcode}")
    public ResponseEntity<Void> redirectToUrl(@PathVariable String shortcode, HttpServletRequest request, HttpServletResponse response) {
        String clientIp = getClientIp(request);
        String userAgent = request.getHeader("User-Agent");
        String referrer = request.getHeader(HttpHeaders.REFERER);

        Optional<String> originalUrl = urlShortnerService.getOriginalUrl(shortcode);

        if (originalUrl.isPresent()) {
            urlShortnerService.recordClick(shortcode, clientIp, userAgent, referrer);
            response.setHeader("Location", originalUrl.get());
            return ResponseEntity.status(HttpStatus.FOUND).build();
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
    }

    private String getClientIp(HttpServletRequest httpServletRequest) {
        String xForwardedFor = httpServletRequest.getHeader("X-Forwarded-For");
        if (!Objects.isNull(xForwardedFor) && !xForwardedFor.isEmpty()) {
            return xForwardedFor.split(",")[0].trim();
        }

        String xRealIp = httpServletRequest.getHeader("X-Real-IP");
        if (!Objects.isNull(xRealIp) && !xRealIp.isEmpty())
            return xRealIp;

        return httpServletRequest.getRemoteAddr();
    }

    /** Current caller's remaining quota, for the "x of 2 left this minute" meter. */
    @GetMapping("/rate-limit")
    public ResponseEntity<RateLimitStatusResponse> getRateLimit(HttpServletRequest request) {
        return ResponseEntity.ok(rateLimitService.getStatus(getClientIp(request)));
    }

    /**
     * Stats for many codes in one call (My Links refresh). Codes the server
     * doesn't know are simply left out of the result.
     */
    @PostMapping("/stats/batch")
    public ResponseEntity<List<UrlStatsResponse>> getUrlStatsBatch(@Valid @RequestBody BatchStatsRequest request) {
        return ResponseEntity.ok(urlShortnerService.getUrlStats(request.getShortCodes()));
    }

    @GetMapping("/stats/{shortcode}")
    public ResponseEntity<?> getUrlStats(@PathVariable String shortcode) {
        Optional<UrlStatsResponse> stats = urlShortnerService.getUrlStats(shortcode);
        if (stats.isPresent()) {
            return ResponseEntity.ok(stats.get());
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Short code not found"));
        }
    }

    @GetMapping("/analytics/{shortcode}")
    public ResponseEntity<?> getUrlAnalytics(@PathVariable String shortcode) {
        Optional<UrlAnalyticsResponse> analytics = urlShortnerService.getUrlAnalytics(shortcode);
        if (analytics.isPresent()) {
            return ResponseEntity.ok(analytics.get());
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Short code not found"));
        }
    }

    @DeleteMapping("/delete/{shortcode}")
    public ResponseEntity<?> deleteUrl(@PathVariable String shortcode) {
        boolean deleted = urlShortnerService.deleteUrl(shortcode);
        if (deleted) {
            return ResponseEntity.ok(Map.of("message", "url deleted succesfully"));
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "Short code not found"));
        }
    }

}
