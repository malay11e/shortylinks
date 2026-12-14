package com.shortylinks.shortylinks.services.urlshortner;

import com.shortylinks.shortylinks.dto.ShortenUrlRequest;
import com.shortylinks.shortylinks.dto.ShortenUrlResponse;
import com.shortylinks.shortylinks.dto.UrlAnalyticsResponse;
import com.shortylinks.shortylinks.dto.UrlStatsResponse;
import jakarta.validation.Valid;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface IUrlShortnerService {

    ShortenUrlResponse shortenUrl(@Valid ShortenUrlRequest shortenUrlRequest, String clientIp);

    Optional<String> getOriginalUrl(String shortCode);

    void recordClick(String shortcode, String clientIp, String userAgent, String referrer);

    Optional<UrlStatsResponse> getUrlStats(String shortcode);

    List<UrlStatsResponse> getUrlStats(Collection<String> shortcodes);

    Optional<UrlAnalyticsResponse> getUrlAnalytics(String shortcode);

    boolean deleteUrl(String shortcode);

    void cleanUpExpiredUrls();
}
