package com.shortylinks.shortylinks.services.ratelimit;

import com.shortylinks.shortylinks.dto.RateLimitStatusResponse;

public interface IRateLimitService {
    boolean isAllowed(String clientIp);

    int getRemainingRequest(String clientIp);

    long getTimeUntilReset(String clientIp);

    RateLimitStatusResponse getStatus(String clientIp);
}
