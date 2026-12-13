package com.shortylinks.shortylinks.configs;

import com.shortylinks.shortylinks.services.urlshortner.UrlShortnerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class CleanUpScheduler {
    private final UrlShortnerService urlShortnerService;
    @Value("${shortyLink.cleanup.interval-minuites}")
    private int cleanUpIntervalMinutes;

    @Scheduled(fixedRateString = "#{${shortyLink.cleanup.interval-minuites} * 60 * 1000}")
    public void cleanUpExpiredUrls() {
        try {
            log.error("Running scheduled cleanup");
            urlShortnerService.cleanUpExpiredUrls();
        } catch (Exception ex) {
            log.error("Error during scheduled cleanup: {}", ex.getMessage());
        }
    }
}
