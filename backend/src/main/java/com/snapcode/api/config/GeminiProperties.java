package com.snapcode.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "snapcode.gemini")
public record GeminiProperties(
        String apiKey,
        String model,
        String endpoint,
        String apiRevision
) {
    public GeminiProperties {
        model = blankToDefault(model, "gemini-3.8-flash");
        endpoint = blankToDefault(endpoint, "https://generativelanguage.googleapis.com/v1beta/interactions");
        apiRevision = blankToDefault(apiRevision, "2026-05-20");
    }

    private static String blankToDefault(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }
}
