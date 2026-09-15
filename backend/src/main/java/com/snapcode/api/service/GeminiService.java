package com.snapcode.api.service;

import tools.jackson.databind.JsonNode;
import com.snapcode.api.config.GeminiProperties;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class GeminiService {
    private final RestClient restClient;
    private final GeminiProperties properties;

    public GeminiService(RestClient restClient, GeminiProperties properties) {
        this.restClient = restClient;
        this.properties = properties;
    }

    public String solve(List<MultipartFile> images, String language, String responseMode) {
        if (properties.apiKey() == null || properties.apiKey().isBlank()) {
            throw new IllegalStateException("GEMINI_API_KEY is not configured");
        }

        List<Map<String, Object>> input = new ArrayList<>();
        input.add(Map.of(
                "type", "text",
                "text", buildPrompt(language, responseMode, images.size())
        ));

        for (MultipartFile image : images) {
            input.add(toImageInput(image));
        }

        Map<String, Object> requestBody = new LinkedHashMap<>();
        requestBody.put("model", properties.model());
        requestBody.put("input", input);

        JsonNode response = restClient.post()
                .uri(properties.endpoint())
                .contentType(MediaType.APPLICATION_JSON)
                .header("x-goog-api-key", properties.apiKey())
                .header("Api-Revision", properties.apiRevision())
                .body(requestBody)
                .retrieve()
                .body(JsonNode.class);

        String answer = extractText(response);
        if (answer.isBlank()) {
            throw new IllegalStateException("Gemini returned no text response");
        }
        return answer;
    }

    private Map<String, Object> toImageInput(MultipartFile image) {
        try {
            String mimeType = image.getContentType();
            if (mimeType == null || !mimeType.startsWith("image/")) {
                mimeType = "image/jpeg";
            }

            return Map.of(
                    "type", "image",
                    "mime_type", mimeType,
                    "data", Base64.getEncoder().encodeToString(image.getBytes())
            );
        } catch (IOException e) {
            throw new IllegalArgumentException("Unable to read uploaded image", e);
        }
    }

    private String extractText(JsonNode response) {
        if (response == null) return "";

        StringBuilder out = new StringBuilder();
        JsonNode steps = response.path("steps");
        if (!steps.isArray()) return "";

        for (JsonNode step : steps) {
            if (!"model_output".equals(step.path("type").asString())) continue;
            JsonNode content = step.path("content");
            if (!content.isArray()) continue;

            for (JsonNode item : content) {
                if ("text".equals(item.path("type").asString())) {
                    String text = item.path("text").asString("");
                    if (!text.isBlank()) {
                        if (!out.isEmpty()) out.append("\n");
                        out.append(text);
                    }
                }
            }
        }
        return out.toString().trim();
    }

    private String buildPrompt(String language, String responseMode, int imageCount) {
        boolean codeOnly = "code-only".equalsIgnoreCase(responseMode);
        String requestedLanguage = language == null || language.isBlank() ? "TypeScript" : language;

        return """
                You are helping with an authorized programming practice/development task.
                The attached %d image(s) are consecutive or overlapping parts of ONE programming question.

                Solve immediately in ONE response. Do not wait for the user to answer clarification questions first.

                Rules:
                1. Inspect EVERY image before answering.
                2. Reconstruct the complete question; images may overlap or repeat text.
                3. Preserve any function name, class name, signature, input/output format, and constraints visible in the images.
                4. If the question explicitly requests a language, use it. Otherwise use %s.
                5. Produce the fastest correct complete solution you can, with appropriate time and space complexity.
                6. Identify up to 3 short, high-value clarification questions only when the requirements are genuinely ambiguous. Prefer questions about constraints, edge cases, duplicates, ordering, mutability, expected return format, or missing behavior.
                7. Do NOT block on those questions. Make the safest reasonable assumptions and continue with the solution immediately.
                8. Do not invent missing requirements. If a critical part is unreadable and no reasonable assumption is safe, state exactly what is unreadable.
                9. %s
                """.formatted(
                imageCount,
                requestedLanguage,
                codeOnly
                        ? "Return only valid " + requestedLanguage + " code with no Markdown fences. If clarification questions are useful, place them at the very top as short line comments (for example: // Q1: ...), then provide the complete solution immediately. If no clarification is useful, return only the solution code."
                        : "Return a compact response in this order: Clarifying questions (only if useful), assumptions (only if needed), then the complete solution code and a very short complexity explanation."
        );
    }
}
