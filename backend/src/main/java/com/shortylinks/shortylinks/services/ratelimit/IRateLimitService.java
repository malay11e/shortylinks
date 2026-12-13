package com.shortylinks.shortylinks.services.ratelimit;

public interface IRateLimitService {
    boolean isAllowed(String clientIp);

    int getRemainingRequest(String clientIp);

    long getTimeUntilReset(String clientIp);
}
