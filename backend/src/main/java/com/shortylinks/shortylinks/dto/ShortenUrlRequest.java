package com.shortylinks.shortylinks.dto;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ShortenUrlRequest {
    @NotBlank(message = "Original Url is required")
    @Size(max = 2048, message = "URL must be at most 2048 characters")
    @Pattern(regexp = "^https?://.*", message = "URL must start with http or https")
    private String originalUrl;

    @Pattern(regexp = "^\\s*$|^\\s*[A-Za-z0-9_-]{3,32}\\s*$",
            message = "Alias must be 3-32 letters, numbers, - or _")
    private String customAlias;

    @Future(message = "Expiry must be in the future")
    private LocalDateTime expiresAt;
}
