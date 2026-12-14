package com.shortylinks.shortylinks.dto;

import com.shortylinks.shortylinks.models.LinkStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class UrlStatsResponse {
    private String shortCode;
    private String shortUrl;
    private Boolean isActive;
    private LinkStatus status;
    private Integer clickCount;
    private String originalUrl;
    private LocalDateTime createdAt;
    private LocalDateTime expiresAt;
    private LocalDateTime deletedAt;
    private String createdBy;
}
