package com.snapcode.api.model;

public record SolveResponse(
        String answer,
        String model,
        int imageCount
) {}
