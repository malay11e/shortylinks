package com.shortylinks.shortylinks.models;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UrlData {
    private String orginalUrl;
    private String shortCode;
    private LocalDateTime createdAt;
    private LocalDateTime expiresAt;
    private int clickCount;
    private String createdBy;
    private boolean isActive;
    /** Set when the link was deleted through the API, so it can be told apart from an expired one. */
    private LocalDateTime deletedAt;
    private List<ClickEvent> clickEventList;

}
