package com.snapcode.api.controller;

import com.snapcode.api.config.GeminiProperties;
import com.snapcode.api.model.SolveResponse;
import com.snapcode.api.service.GeminiService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class SolveController {
    private static final int MAX_IMAGES = 8;
    private static final long MAX_IMAGE_BYTES = 8L * 1024L * 1024L;

    private final GeminiService geminiService;
    private final GeminiProperties properties;

    public SolveController(GeminiService geminiService, GeminiProperties properties) {
        this.geminiService = geminiService;
        this.properties = properties;
    }

    @PostMapping(value = "/solve", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public SolveResponse solve(
            @RequestParam("images") List<MultipartFile> images,
            @RequestParam(defaultValue = "TypeScript") String language,
            @RequestParam(defaultValue = "code-only") String responseMode
    ) {
        validate(images);
        String answer = geminiService.solve(images, language, responseMode);
        return new SolveResponse(answer, properties.model(), images.size());
    }

    private void validate(List<MultipartFile> images) {
        if (images == null || images.isEmpty()) {
            throw new IllegalArgumentException("At least one image is required");
        }
        if (images.size() > MAX_IMAGES) {
            throw new IllegalArgumentException("A maximum of " + MAX_IMAGES + " images is allowed per request");
        }

        for (MultipartFile image : images) {
            if (image.isEmpty()) {
                throw new IllegalArgumentException("Empty image upload is not allowed");
            }
            if (image.getSize() > MAX_IMAGE_BYTES) {
                throw new IllegalArgumentException("Each image must be 8 MB or smaller");
            }
            String contentType = image.getContentType();
            if (contentType != null && !contentType.startsWith("image/")) {
                throw new IllegalArgumentException("Only image uploads are allowed");
            }
        }
    }
}
