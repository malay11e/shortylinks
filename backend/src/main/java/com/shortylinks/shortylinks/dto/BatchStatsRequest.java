package com.shortylinks.shortylinks.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BatchStatsRequest {
    @NotNull(message = "shortCodes is required")
    @Size(max = 100, message = "At most 100 short codes per request")
    private List<String> shortCodes;
}
