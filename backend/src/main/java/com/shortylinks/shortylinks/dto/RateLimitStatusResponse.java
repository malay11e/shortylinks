package com.shortylinks.shortylinks.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RateLimitStatusResponse {
    private int minuteLimit;
    private int minuteRemaining;
    private int hourLimit;
    private int hourRemaining;
    /** Seconds until a new link can be shortened; 0 when allowed now. */
    private long retryAfterSeconds;
}
